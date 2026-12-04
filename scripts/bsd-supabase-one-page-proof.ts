import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { createBsdApiClient } from "../src/domain/bets/bsd-api-client.ts";
import { ingestBsdArchivePage } from "../src/domain/bets/bsd-archive-ingest.ts";
import { createPostgresBsdArchivePersistence, loadOrCreateBsdArchiveCheckpoint } from "../src/domain/bets/bsd-postgres-archive-persistence.ts";
import { createPostgresBsdApiQuotaGuard } from "../src/domain/bets/bsd-api-quota-guard.ts";

const databaseUrl = process.env.DATABASE_URL?.trim();
const token = process.env.BSD_API_KEY?.trim();
if (!databaseUrl || !token) throw new Error("DATABASE_URL and BSD_API_KEY must be configured as Actions secrets.");

// This run resumes the verified checkpoint and archives exactly one additional event; CA trust is pinned.
const leagueId = 3;
const seasonId = 290;
const pageSize = 1;
const ca = readFileSync(new URL("./certs/supabase-prod-ca-2021.crt", import.meta.url), "utf8");
const connectionUrl = new URL(databaseUrl);
connectionUrl.searchParams.delete("sslmode");
connectionUrl.searchParams.delete("sslrootcert");
connectionUrl.searchParams.delete("sslcert");
connectionUrl.searchParams.delete("sslkey");
const pool = new Pool({
  connectionString: connectionUrl.toString(),
  ssl: { ca, rejectUnauthorized: true },
  // Keep one physical session so prepared statements cannot collide across clients.
  max: 1,
  connectionTimeoutMillis: 15_000,
  idleTimeoutMillis: 10_000
});

let statementSequence = 0;
const executor = {
  query: (sql: string, values?: readonly unknown[]) => pool.query({
    name: `tahminsel_${++statementSequence}`,
    text: sql,
    values: values ? [...values] : undefined
  }),
  async transaction<T>(work: (tx: typeof executor) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    const tx = {
      query: (sql: string, values?: readonly unknown[]) => client.query({
        name: `tahminsel_${++statementSequence}`,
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
  const quotaGuard = createPostgresBsdApiQuotaGuard(executor, {
    quotaWindowKey: `utc-${new Date().toISOString().slice(0, 10)}`,
    dailyLimit: 7500,
    maxRequestsPerSecond: 2
  });
  const api = createBsdApiClient({ token });
  await quotaGuard.reserveRequest();
  const preflight = await api.get<{ count: number; results: Array<{ id: number }> }>(
    `/events/?league_id=${leagueId}&season_id=${seasonId}&status=finished&limit=1&offset=1`
  );
  await quotaGuard.observeResponse(preflight.rateLimit);
  if (!Number.isSafeInteger(preflight.data?.count) || !Array.isArray(preflight.data?.results) || preflight.data.results.length !== 1) {
    throw new Error("BSD preflight did not return a valid first finished event.");
  }

  const persistence = createPostgresBsdArchivePersistence(executor);
  const existing = await persistence.loadCheckpoint(leagueId, seasonId);
  if (!existing || ![1, 2].includes(existing.nextOffset) || existing.pageSize !== pageSize || existing.status !== "pending") {
    throw new Error("Expected checkpoint offset 1 or 2; refusing an unexpected resume state.");
  }
  const checkpoint = await loadOrCreateBsdArchiveCheckpoint(persistence, {
    leagueId,
    seasonId,
    expectedFinishedCount: preflight.data.count,
    pageSize
  });

  const nextEventId = preflight.data.results[0].id;
  const result = existing.nextOffset === 1
    ? await ingestBsdArchivePage(checkpoint, api, persistence, { maxEvents: 1, maxApiRequests: 12, quotaGuard })
    : { upsertedEventIds: [nextEventId], apiRequests: 0 };
  if (existing.nextOffset === 2 && !existing.processedEventIds.includes(nextEventId)) {
    throw new Error("Checkpoint advanced but does not contain the next expected BSD event.");
  }
  const verify = await pool.query(
    `SELECT source_event_id, match_status, present_sections, coverage->'oddsMarkets' AS odds_markets,
      raw_record->'sectionFetchStatus' AS section_fetch_status
     FROM bsd_archive_events
     WHERE source_id = 'bsd' AND league_id = $1 AND season_id = $2 AND source_event_id = ANY($3::bigint[])`,
    [leagueId, seasonId, result.upsertedEventIds]
  );
  const saved = verify.rows[0];
  if (verify.rowCount !== 1 || !saved || saved.match_status !== "finished" ||
      !Array.isArray(saved.present_sections) || !saved.present_sections.includes("event")) {
    throw new Error("Supabase read-after-write verification failed.");
  }
  const persistedCheckpoint = await persistence.loadCheckpoint(leagueId, seasonId);
  if (!persistedCheckpoint || persistedCheckpoint.nextOffset !== 2 ||
      persistedCheckpoint.processedEventIds.length !== 2 ||
      !persistedCheckpoint.processedEventIds.includes(result.upsertedEventIds[0])) {
    throw new Error("Supabase checkpoint/ledger verification failed.");
  }
  const integrity = await persistence.createCoverageAndIntegrityReport(leagueId, seasonId);
  if (integrity.integrity.integrityIssueCount !== 0) {
    throw new Error("Supabase archive integrity verification found mismatches.");
  }

  console.log(JSON.stringify({
    status: "success",
    source: "BSD Football API v2",
    destination: "Supabase PostgreSQL",
    leagueId,
    seasonId,
    eventId: saved.source_event_id,
    matchStatus: saved.match_status,
    archivedSections: saved.present_sections,
    oddsMarkets: saved.odds_markets,
    sectionFetchStatus: saved.section_fetch_status,
    apiRequestsIncludingPreflight: result.apiRequests + 1,
    verificationMode: existing.nextOffset === 1 ? "ingested-and-verified" : "recovered-and-verified",
    checkpointStartOffset: existing.nextOffset,
    checkpointOffset: persistedCheckpoint.nextOffset,
    integrityIssueCount: integrity.integrity.integrityIssueCount,
    note: "Exactly one additional event is verified at the resumed checkpoint; no schedule or bulk historical import enabled."
  }, null, 2));
} finally {
  await pool.end();
}
