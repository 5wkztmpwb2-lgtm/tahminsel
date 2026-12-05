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
    leagues
  };
  writeFileSync("pool-stats.json", JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({
    status: report.status,
    updatedAt: report.updatedAt,
    totalArchivedMatches: report.totalArchivedMatches,
    totalExpectedFinishedMatches: report.totalExpectedFinishedMatches,
    verifiedLeagueCount: report.verifiedLeagueCount
  }, null, 2));
} finally {
  await pool.end();
}
