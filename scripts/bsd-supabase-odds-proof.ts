import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { createBsdApiClient } from "../src/domain/bets/bsd-api-client.ts";
import { ingestBsdArchivePage } from "../src/domain/bets/bsd-archive-ingest.ts";
import { createPostgresBsdArchivePersistence, loadOrCreateBsdArchiveCheckpoint } from "../src/domain/bets/bsd-postgres-archive-persistence.ts";
import { createPostgresBsdApiQuotaGuard } from "../src/domain/bets/bsd-api-quota-guard.ts";

const databaseUrl = process.env.DATABASE_URL?.trim();
const token = process.env.BSD_API_KEY?.trim();
if (!databaseUrl || !token) throw new Error("DATABASE_URL and BSD_API_KEY must be configured as Actions secrets.");

const leagueId = 29;
const seasonId = 1900;
// Narrow proof only: verifies one known odds-positive event without bulk-importing its season.
const expectedEventId = 656535;
const pageSize = 1;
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
    name: `tahminsel_odds_proof_${++statementSequence}`,
    text: sql,
    values: values ? [...values] : undefined
  }),
  async transaction<T>(work: (tx: typeof executor) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    const tx = {
      query: (sql: string, values?: readonly unknown[]) => client.query({
        name: `tahminsel_odds_proof_${++statementSequence}`,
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
    `/events/?league_id=${leagueId}&season_id=${seasonId}&status=finished&limit=1&offset=0`
  );
  await quotaGuard.observeResponse(preflight.rateLimit);
  if (!Number.isSafeInteger(preflight.data?.count) || !Array.isArray(preflight.data?.results) ||
      preflight.data.results.length !== 1 || Number(preflight.data.results[0].id) !== expectedEventId) {
    throw new Error("BSD preflight did not return the sampled odds-positive event at offset zero.");
  }

  const persistence = createPostgresBsdArchivePersistence(executor);
  const existing = await persistence.loadCheckpoint(leagueId, seasonId);
  if (existing) throw new Error("An archive checkpoint already exists for this league/season; refusing to overwrite or skip data.");
  const checkpoint = await loadOrCreateBsdArchiveCheckpoint(persistence, {
    leagueId,
    seasonId,
    expectedFinishedCount: preflight.data.count,
    pageSize
  });
  const result = await ingestBsdArchivePage(checkpoint, api, persistence, {
    maxEvents: 1,
    maxApiRequests: 12,
    quotaGuard
  });
  if (result.upsertedEventIds.length !== 1 || result.upsertedEventIds[0] !== expectedEventId) {
    throw new Error("Ingestion did not archive exactly the selected odds-positive event.");
  }

  const verify = await pool.query(
    `SELECT source_event_id, match_status, present_sections,
       coverage->'oddsMarkets' AS odds_markets,
       raw_record->'sections'->'odds' AS odds_payload,
       raw_record->'sectionFetchStatus'->'odds' AS odds_fetch_status
     FROM bsd_archive_events
     WHERE source_id = 'bsd' AND league_id = $1 AND season_id = $2 AND source_event_id = $3`,
    [leagueId, seasonId, expectedEventId]
  );
  const saved = verify.rows[0];
  const markets = saved?.odds_markets;
  const oddsPayload = saved?.odds_payload;
  if (verify.rowCount !== 1 || !saved || saved.match_status !== "finished" ||
      !Array.isArray(saved.present_sections) || !saved.present_sections.includes("event") ||
      !Array.isArray(markets) || markets.length === 0 ||
      !oddsPayload || typeof oddsPayload !== "object" ||
      saved.odds_fetch_status?.state !== "fetched") {
    throw new Error("Supabase odds read-after-write verification failed: expected non-empty odds payload and market keys.");
  }
  const persistedCheckpoint = await persistence.loadCheckpoint(leagueId, seasonId);
  if (!persistedCheckpoint || persistedCheckpoint.nextOffset !== 1 ||
      !persistedCheckpoint.processedEventIds.includes(expectedEventId)) {
    throw new Error("Supabase checkpoint/ledger verification failed for the odds-positive event.");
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
    oddsFetchStatus: saved.odds_fetch_status,
    oddsMarkets: markets,
    oddsPayloadTopLevelKeys: Object.keys(oddsPayload as Record<string, unknown>),
    checkpointOffset: persistedCheckpoint.nextOffset,
    apiRequestsIncludingPreflight: result.apiRequests + 1,
    integrityIssueCount: integrity.integrity.integrityIssueCount,
    note: "Exactly one odds-positive historical event archived and read back; bulk import and scheduling remain disabled."
  }, null, 2));
} finally {
  await pool.end();
}
