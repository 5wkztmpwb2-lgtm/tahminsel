import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { createBsdApiClient } from "../src/domain/bets/bsd-api-client.ts";
import { ingestBsdArchivePage } from "../src/domain/bets/bsd-archive-ingest.ts";
import { createPostgresBsdArchivePersistence } from "../src/domain/bets/bsd-postgres-archive-persistence.ts";
import { createPostgresBsdApiQuotaGuard } from "../src/domain/bets/bsd-api-quota-guard.ts";

const databaseUrl = process.env.DATABASE_URL?.trim();
const token = process.env.BSD_API_KEY?.trim();
if (!databaseUrl || !token) throw new Error("DATABASE_URL and BSD_API_KEY must be configured as Actions secrets.");

const leagueId = 3;
const seasonId = 290;
const initialEventIds = [319964, 319965, 319966, 319967, 319968, 319969, 319970, 319971, 319972, 319973, 319974];
const ca = readFileSync(new URL("./certs/supabase-prod-ca-2021.crt", import.meta.url), "utf8");
const connectionUrl = new URL(databaseUrl);
for (const key of ["sslmode", "sslrootcert", "sslcert", "sslkey"]) connectionUrl.searchParams.delete(key);
const pool = new Pool({
  connectionString: connectionUrl.toString(),
  ssl: { ca, rejectUnauthorized: true },
  max: 1,
  connectionTimeoutMillis: 15_000,
  idleTimeoutMillis: 10_000
});

let statementSequence = 0;
const executor = {
  query: (sql: string, values?: readonly unknown[]) => pool.query({
    name: `tahminsel_small_batch_${++statementSequence}`,
    text: sql,
    values: values ? [...values] : undefined
  }),
  async transaction<T>(work: (tx: typeof executor) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    const tx = {
      query: (sql: string, values?: readonly unknown[]) => client.query({
        name: `tahminsel_small_batch_${++statementSequence}`,
        text: sql,
        values: values ? [...values] : undefined
      })
    };
    try {
      await client.query("BEGIN");
      const result = await work(tx);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
};

try {
  const persistence = createPostgresBsdArchivePersistence(executor);
  const checkpoint = await persistence.loadCheckpoint(leagueId, seasonId);
  if (!checkpoint) throw new Error("No verified BSD archive checkpoint exists for this league-season.");
  // Keep this workflow genuinely bounded: archive at most five new finished events per run.
  const targetOffset = Math.min(checkpoint.nextOffset + 5, checkpoint.expectedFinishedCount);
  if (checkpoint.pageSize !== 1 ||
      checkpoint.nextOffset < 11 || checkpoint.nextOffset > targetOffset ||
      initialEventIds.some(id => !checkpoint.processedEventIds.includes(id))) {
    throw new Error("Expected the verified eleven-event baseline and a valid season checkpoint; refusing unrelated archive work.");
  }
  const quotaGuard = createPostgresBsdApiQuotaGuard(executor, {
    quotaWindowKey: `utc-${new Date().toISOString().slice(0, 10)}`,
    dailyLimit: 7500,
    maxRequestsPerSecond: 5
  });
  const api = createBsdApiClient({ token });
  const startingOffset = checkpoint.nextOffset;
  const addedEventIds: number[] = [];
  let totalApiRequests = 0;

  let current = checkpoint;
  while (current.nextOffset < targetOffset) {
    const result = await ingestBsdArchivePage(current, api, persistence, {
      maxEvents: 1,
      maxApiRequests: 10,
      quotaGuard
    });
    if (result.eventCount !== 1 || result.upsertedEventIds.length !== 1 ||
        current.processedEventIds.includes(result.upsertedEventIds[0]) ||
        addedEventIds.includes(result.upsertedEventIds[0])) {
      throw new Error("A bounded batch page did not produce exactly one new unique finished event.");
    }
    addedEventIds.push(result.upsertedEventIds[0]);
    totalApiRequests += result.apiRequests;
    current = result.checkpoint;
  }

  const persistedCheckpoint = await persistence.loadCheckpoint(leagueId, seasonId);
  if (!persistedCheckpoint || persistedCheckpoint.nextOffset !== targetOffset ||
      persistedCheckpoint.processedEventIds.length !== targetOffset ||
      addedEventIds.some(id => !persistedCheckpoint.processedEventIds.includes(id))) {
    throw new Error("Final checkpoint and event ledger do not match the complete finished-match season.");
  }

  const verify = await pool.query(
    `SELECT source_event_id, match_status, present_sections,
       coverage->'oddsMarkets' AS odds_markets
     FROM bsd_archive_events
     WHERE source_id = 'bsd' AND league_id = $1 AND season_id = $2
       AND source_event_id = ANY($3::bigint[])
     ORDER BY source_event_id`,
    [leagueId, seasonId, persistedCheckpoint.processedEventIds]
  );
  if (verify.rowCount !== targetOffset || verify.rows.length !== targetOffset ||
      verify.rows.some(row => row.match_status !== "finished" ||
        !Array.isArray(row.present_sections) || !row.present_sections.includes("event"))) {
    throw new Error("Read-after-write verification failed for the complete finished-match season.");
  }

  const integrity = await persistence.createCoverageAndIntegrityReport(leagueId, seasonId);
  if (integrity.integrity.integrityIssueCount !== 0) {
    throw new Error("Archive integrity report found issues after the bounded batch.");
  }

  console.log(JSON.stringify({
    status: "success",
    source: "BSD Football API v2",
    destination: "Supabase PostgreSQL",
    mode: "five-event-resumable-batch",
    leagueId,
    seasonId,
    startingOffset,
    endingOffset: persistedCheckpoint.nextOffset,
    expectedFinishedMatchCount: targetOffset,
    totalArchivedFinishedMatches: verify.rowCount,
    newlyArchivedEventIds: addedEventIds,
    allEventIds: persistedCheckpoint.processedEventIds,
    newlyArchivedOddsMarketCounts: verify.rows
      .filter(row => Array.isArray(row.odds_markets) && row.odds_markets.length > 0)
      .map(row => ({ eventId: row.source_event_id, marketCount: row.odds_markets.length })),
    apiRequestsForNewEvents: totalApiRequests,
    coverage: integrity.coverage,
    integrityIssueCount: integrity.integrity.integrityIssueCount,
    note: "Archives at most five new finished matches per run; rerun to continue from the persisted checkpoint. Quota guard remains active."
  }, null, 2));
} finally {
  await pool.end();
}
