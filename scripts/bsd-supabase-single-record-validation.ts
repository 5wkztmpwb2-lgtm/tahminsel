import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { readBsdArchiveObservationPage } from "../src/domain/bets/bsd-archive-observation-reader.ts";

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) throw new Error("DATABASE_URL secret is required for the read-only one-record check.");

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

try {
  // Locate exactly one eligible archive identity; no bulk scan, BSD API call, or database write.
  // This workflow is intentionally the only live-database validation entry point.
  const target = await pool.query(
    `SELECT league_id, season_id
       FROM bsd_archive_events
      WHERE source_id = 'bsd'
        AND match_status = 'finished'
        AND present_sections @> ARRAY['stats']::text[]
      ORDER BY source_event_id
      LIMIT 1`
  );
  const row = target.rows[0] as { league_id?: number | string; season_id?: number | string | null } | undefined;
  if (!row || row.league_id == null || row.season_id == null) {
    console.log(JSON.stringify({
      status: "blocked",
      reason: "No finished BSD archive record with stats and a season ID was found.",
      rowsSelected: 0,
      writesPerformed: 0
    }, null, 2));
    process.exitCode = 2;
  } else {
    const page = await readBsdArchiveObservationPage(
      { query: (sql, values) => pool.query(sql, values ? [...values] : undefined) },
      {
        leagueId: String(row.league_id),
        seasonId: String(row.season_id),
        limit: 1,
        offset: 0
      }
    );
    const metrics = [...new Set(page.observations.map(item => item.metric))].sort();
    const passed = page.scannedRecords === 1 && page.mappedRecords === 1 &&
      page.rejectedRecords === 0 && page.observations.length > 0;
    console.log(JSON.stringify({
      status: passed ? "success" : "blocked",
      mode: "read-only-single-record-validation",
      rowsSelectedByLocator: 1,
      rowsScannedByReader: page.scannedRecords,
      mappedRecords: page.mappedRecords,
      rejectedRecords: page.rejectedRecords,
      normalizedObservationCount: page.observations.length,
      mappedMetrics: metrics,
      writesPerformed: 0,
      bsdApiCalls: 0
    }, null, 2));
    if (!passed) process.exitCode = 2;
  }
} finally {
  await pool.end();
}
