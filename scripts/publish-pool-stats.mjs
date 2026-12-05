import { readFileSync, writeFileSync } from "node:fs";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) throw new Error("DATABASE_URL secret is required.");
const ca = readFileSync("scripts/certs/supabase-prod-ca-2021.crt", "utf8");
const url = new URL(databaseUrl);
for (const key of ["sslmode", "sslrootcert", "sslcert", "sslkey"]) url.searchParams.delete(key);
const pool = new Pool({
  connectionString: url.toString(),
  ssl: { ca, rejectUnauthorized: true },
  max: 1,
  connectionTimeoutMillis: 15000,
  statement_timeout: 15000
});

const leagueNames = {
  11: "Türkiye · Süper Lig",
  1: "İngiltere · Premier League",
  3: "İspanya · La Liga",
  5: "Almanya · Bundesliga",
  4: "İtalya · Serie A",
  6: "Fransa · Ligue 1",
  14: "Belçika · Pro League",
  10: "Hollanda · Eredivisie",
  84: "Danimarka · Superliga",
  55: "Finlandiya · Veikkausliiga"
};

try {
  const result = await pool.query(`
    SELECT c.league_id,
      COUNT(*)::integer AS season_count,
      COALESCE(SUM(c.expected_finished_count), 0)::bigint AS expected_finished_matches,
      COALESCE(SUM(c.next_offset), 0)::bigint AS checkpoint_archived_matches,
      COUNT(*) FILTER (WHERE c.status = 'complete')::integer AS completed_seasons,
      COUNT(*) FILTER (WHERE c.status = 'pending')::integer AS pending_seasons,
      COALESCE(SUM(e.archived_count), 0)::bigint AS stored_event_rows
    FROM bsd_archive_checkpoints c
    LEFT JOIN (
      SELECT league_id, season_id, COUNT(*)::bigint AS archived_count
      FROM bsd_archive_events
      WHERE source_id = 'bsd'
      GROUP BY league_id, season_id
    ) e ON e.league_id = c.league_id AND e.season_id = c.season_id
    WHERE c.source_id = 'bsd' AND c.league_id = ANY($1::bigint[])
    GROUP BY c.league_id
    ORDER BY c.league_id
  `, [Object.keys(leagueNames).map(Number)]);

  // Read-only archive integrity audit: compare durable offsets, event ledger and stored payloads.
  const integrityResult = await pool.query(`
    WITH scoped_checkpoints AS (
      SELECT source_id, league_id, season_id, expected_finished_count, next_offset
      FROM bsd_archive_checkpoints
      WHERE source_id = 'bsd' AND league_id = ANY($1::bigint[])
    ),
    ledger_counts AS (
      SELECT source_id, league_id, season_id, COUNT(*)::bigint AS ledger_count
      FROM bsd_archive_checkpoint_events
      WHERE source_id = 'bsd' AND league_id = ANY($1::bigint[])
      GROUP BY source_id, league_id, season_id
    ),
    event_counts AS (
      SELECT source_id, league_id, season_id, COUNT(*)::bigint AS event_count
      FROM bsd_archive_events
      WHERE source_id = 'bsd' AND league_id = ANY($1::bigint[])
      GROUP BY source_id, league_id, season_id
    ),
    checkpoint_health AS (
      SELECT c.*,
        COALESCE(l.ledger_count, 0) AS ledger_count,
        COALESCE(e.event_count, 0) AS event_count
      FROM scoped_checkpoints c
      LEFT JOIN ledger_counts l USING (source_id, league_id, season_id)
      LEFT JOIN event_counts e USING (source_id, league_id, season_id)
    ),
    ledger_event_links AS (
      SELECT l.event_id, l.league_id, l.season_id,
        e.source_event_id AS matched_event_id
      FROM bsd_archive_checkpoint_events l
      LEFT JOIN bsd_archive_events e
        ON e.source_id = l.source_id
       AND e.source_event_id = l.event_id
       AND e.league_id = l.league_id
       AND e.season_id = l.season_id
      WHERE l.source_id = 'bsd' AND l.league_id = ANY($1::bigint[])
    ),
    duplicate_event_ids AS (
      SELECT event_id
      FROM bsd_archive_checkpoint_events
      WHERE source_id = 'bsd' AND league_id = ANY($1::bigint[])
      GROUP BY event_id
      HAVING COUNT(*) > 1
    )
    SELECT
      (SELECT COUNT(*)::integer FROM checkpoint_health) AS checkpoint_season_count,
      (SELECT COUNT(*)::integer FROM checkpoint_health WHERE ledger_count <> next_offset) AS ledger_offset_mismatch_count,
      (SELECT COUNT(*)::integer FROM checkpoint_health WHERE event_count <> ledger_count) AS stored_event_count_mismatch_count,
      (SELECT COUNT(*)::integer FROM checkpoint_health WHERE next_offset > expected_finished_count) AS offset_beyond_expected_count,
      (SELECT COUNT(*)::integer FROM ledger_event_links WHERE matched_event_id IS NULL) AS ledger_event_link_mismatch_count,
      (SELECT COUNT(*)::integer FROM duplicate_event_ids) AS duplicate_event_id_count
  `, [Object.keys(leagueNames).map(Number)]);

  const integrityRow = integrityResult.rows[0] ?? {};
  const integrity = {
    auditedSeasonCount: Number(integrityRow.checkpoint_season_count ?? 0),
    ledgerOffsetMismatchCount: Number(integrityRow.ledger_offset_mismatch_count ?? 0),
    storedEventCountMismatchCount: Number(integrityRow.stored_event_count_mismatch_count ?? 0),
    offsetBeyondExpectedCount: Number(integrityRow.offset_beyond_expected_count ?? 0),
    ledgerEventLinkMismatchCount: Number(integrityRow.ledger_event_link_mismatch_count ?? 0),
    duplicateEventIdCount: Number(integrityRow.duplicate_event_id_count ?? 0)
  };
  integrity.issueCount = integrity.ledgerOffsetMismatchCount +
    integrity.storedEventCountMismatchCount +
    integrity.offsetBeyondExpectedCount +
    integrity.ledgerEventLinkMismatchCount +
    integrity.duplicateEventIdCount;

  const leagues = result.rows.map(row => ({
    leagueId: Number(row.league_id),
    name: leagueNames[Number(row.league_id)] ?? `Lig ${row.league_id}`,
    seasons: Number(row.season_count),
    archivedMatches: Number(row.stored_event_rows),
    checkpointMatches: Number(row.checkpoint_archived_matches),
    expectedFinishedMatches: Number(row.expected_finished_matches),
    completedSeasons: Number(row.completed_seasons),
    pendingSeasons: Number(row.pending_seasons)
  }));
  const report = {
    status: "success",
    source: "Supabase PostgreSQL read-only aggregate",
    updatedAt: new Date().toISOString(),
    totalArchivedMatches: leagues.reduce((sum, league) => sum + league.archivedMatches, 0),
    totalExpectedFinishedMatches: leagues.reduce((sum, league) => sum + league.expectedFinishedMatches, 0),
    verifiedLeagueCount: leagues.length,
    integrity,
    leagues
  };
  writeFileSync("pool-stats.json", JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({
    status: report.status,
    updatedAt: report.updatedAt,
    totalArchivedMatches: report.totalArchivedMatches,
    totalExpectedFinishedMatches: report.totalExpectedFinishedMatches,
    verifiedLeagueCount: report.verifiedLeagueCount,
    integrity
  }, null, 2));
} finally {
  await pool.end();
}
