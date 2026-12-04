import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { createPostgresBsdArchivePersistence } from "../src/domain/bets/bsd-postgres-archive-persistence.ts";

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) throw new Error("DATABASE_URL must be configured as an Actions secret.");

const leagueId = 3;
const seasonId = 290;
const expectedEventIds = [319973, 319974];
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
    name: `tahminsel_audit_${++statementSequence}`,
    text: sql,
    values: values ? [...values] : undefined
  })
};

try {
  const persistence = createPostgresBsdArchivePersistence(executor);
  const checkpoint = await persistence.loadCheckpoint(leagueId, seasonId);
  if (!checkpoint || checkpoint.nextOffset !== 2 || checkpoint.processedEventIds.length !== 2 ||
      expectedEventIds.some(id => !checkpoint.processedEventIds.includes(id))) {
    throw new Error("Expected exactly the two verified event IDs in the persisted checkpoint ledger.");
  }

  const result = await pool.query(
    `SELECT source_event_id, match_status, present_sections, coverage,
       raw_record->'sectionFetchStatus' AS section_fetch_status,
       jsonb_object_keys(raw_record->'sections') AS section_key
     FROM bsd_archive_events
     WHERE source_id = 'bsd' AND league_id = $1 AND season_id = $2
       AND source_event_id = ANY($3::bigint[])
     ORDER BY source_event_id`,
    [leagueId, seasonId, expectedEventIds]
  );
  if (result.rowCount !== 2 || result.rows.length !== 2) {
    throw new Error("Read-only audit expected exactly two persisted event records.");
  }

  const report = await persistence.createCoverageAndIntegrityReport(leagueId, seasonId);
  if (report.integrity.integrityIssueCount !== 0) {
    throw new Error("Archive integrity report found structural or identity mismatches.");
  }

  const events = result.rows.map(row => ({
    eventId: Number(row.source_event_id),
    status: row.match_status,
    presentSections: row.present_sections,
    coverage: row.coverage,
    sectionFetchStatus: row.section_fetch_status
  }));
  console.log(JSON.stringify({
    status: "success",
    mode: "read-only",
    leagueId,
    seasonId,
    archivedRecordCount: report.integrity.archivedRecordCount,
    finishedRecordCount: report.integrity.finishedRecordCount,
    checkpointOffset: checkpoint.nextOffset,
    checkpointEventIds: checkpoint.processedEventIds,
    events,
    coverageReport: report.coverage,
    integrity: report.integrity,
    note: "Read-only audit; no BSD API requests and no database writes."
  }, null, 2));
} finally {
  await pool.end();
}
