// V1 release-readiness audit trigger; this script remains strictly read-only.
// Read-only production archive audit; never writes to Supabase or requests BSD API data.
import { readFileSync, writeFileSync } from "node:fs";
import { Pool } from "pg";
import { readBsdArchiveObservationPage } from "../src/domain/bets/bsd-archive-observation-reader.ts";

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) throw new Error("DATABASE_URL must be configured as an Actions secret.");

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

const archiveExecutor = {
  query: (sql: string, values?: readonly unknown[]) =>
    pool.query(sql, values ? [...values] : undefined)
};

try {
  const sampleResult = await pool.query(
    `SELECT raw_record FROM bsd_archive_events
     WHERE source_id = 'bsd' AND match_status = 'finished'
       AND present_sections @> ARRAY['stats']::text[]
     ORDER BY source_event_id LIMIT 1`
  );
  const sampleRaw = sampleResult.rows[0]?.raw_record;
  const sample = typeof sampleRaw === "string" ? JSON.parse(sampleRaw) : sampleRaw;
  const sampleObject = sample && typeof sample === "object" ? sample as Record<string, unknown> : {};
  const sampleSections = sampleObject.sections && typeof sampleObject.sections === "object"
    ? sampleObject.sections as Record<string, unknown> : {};
  const sampleEvent = sampleSections.event && typeof sampleSections.event === "object"
    ? sampleSections.event as Record<string, unknown> : {};
  const sampleStats = sampleSections.stats && typeof sampleSections.stats === "object"
    ? sampleSections.stats as Record<string, unknown> : {};
  const nestedStats = sampleStats.stats && typeof sampleStats.stats === "object"
    ? sampleStats.stats as Record<string, unknown> : {};
  const shape = (value: unknown, depth = 0): unknown => {
    if (depth > 3 || value === null || typeof value !== "object") return typeof value;
    if (Array.isArray(value)) return { type: "array", sample: value.length ? shape(value[0], depth + 1) : "empty" };
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .slice(0, 80).map(([key, child]) => [key, shape(child, depth + 1)]));
  };
  console.log(JSON.stringify({
    archiveEnvelopeKeys: Object.keys(sampleObject).sort(),
    sectionKeys: Object.keys(sampleSections).sort(),
    eventKeys: Object.keys(sampleEvent).sort(),
    statsKeys: Object.keys(sampleStats).sort(),
    nestedStatsKeys: Object.keys(nestedStats).sort(),
    nestedStatsShape: shape(nestedStats),
    sectionFetchStatusKeys: sampleObject.sectionFetchStatus && typeof sampleObject.sectionFetchStatus === "object"
      ? Object.keys(sampleObject.sectionFetchStatus as Record<string, unknown>).sort() : []
  }));

  const metrics = new Map<string, number>();
  const periods = new Map<string, number>();
  const leagues = new Map<string, number>();
  let offset = 0;
  let scannedRecords = 0;
  let mappedRecords = 0;
  let observationCount = 0;
  for (;;) {
    const page = await readBsdArchiveObservationPage(archiveExecutor, { limit: 1000, offset });
    scannedRecords += page.scannedRecords;
    mappedRecords += page.mappedRecords;
    observationCount += page.observations.length;
    for (const item of page.observations) {
      metrics.set(item.metric, (metrics.get(item.metric) ?? 0) + 1);
      periods.set(item.period, (periods.get(item.period) ?? 0) + 1);
    }
    offset = page.nextOffset ?? 0;
    if (page.nextOffset === null) break;
  }

  const totals = await pool.query(
    `SELECT league_id,
       COUNT(*)::int AS total_finished_matches,
       COUNT(*) FILTER (WHERE present_sections @> ARRAY['stats']::text[])::int AS finished_matches_with_stats
     FROM bsd_archive_events
     WHERE source_id = 'bsd' AND match_status = 'finished'
     GROUP BY league_id ORDER BY league_id`
  );
  const leagueCoverage: Record<string, { totalFinishedMatches: number; finishedMatchesWithStats: number; statsCoveragePercent: number }> = {};
  let totalFinishedArchiveRows = 0;
  let totalFinishedWithStats = 0;
  for (const row of totals.rows as Array<{
    league_id: number | string | null;
    total_finished_matches: number | string;
    finished_matches_with_stats: number | string;
  }>) {
    const total = Number(row.total_finished_matches);
    const withStats = Number(row.finished_matches_with_stats);
    const leagueId = String(row.league_id ?? "unknown");
    totalFinishedArchiveRows += total;
    totalFinishedWithStats += withStats;
    leagueCoverage[leagueId] = {
      totalFinishedMatches: total,
      finishedMatchesWithStats: withStats,
      statsCoveragePercent: total === 0 ? 0 : Number((withStats / total * 100).toFixed(2))
    };
    leagues.set(leagueId, withStats);
  }

  const quotaResult = await pool.query(
    `SELECT quota_window_key, daily_limit, consumed_count, server_remaining,
       blocked, updated_at, next_allowed_at
     FROM bsd_api_quota_windows
     WHERE source_id = 'bsd'
     ORDER BY updated_at DESC
     LIMIT 5`
  );
  const quotaWindows = quotaResult.rows.map((row: Record<string, unknown>) => ({
    quotaWindowKey: String(row.quota_window_key),
    dailyLimit: Number(row.daily_limit),
    consumedCount: Number(row.consumed_count),
    serverRemaining: row.server_remaining === null ? null : Number(row.server_remaining),
    blocked: Boolean(row.blocked),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
    nextAllowedAt: row.next_allowed_at instanceof Date ? row.next_allowed_at.toISOString() : String(row.next_allowed_at)
  }));

  const checkpointResult = await pool.query(
    `SELECT c.league_id,
       COUNT(*)::int AS season_count,
       COALESCE(SUM(c.expected_finished_count), 0)::bigint AS expected_finished_matches,
       COALESCE(SUM(c.next_offset), 0)::bigint AS checkpoint_archived_matches,
       COUNT(*) FILTER (WHERE c.status = 'complete')::int AS completed_seasons,
       COUNT(*) FILTER (WHERE c.status = 'pending')::int AS pending_seasons,
       COALESCE(SUM(e.archived_count), 0)::bigint AS stored_event_rows
     FROM bsd_archive_checkpoints c
     LEFT JOIN (
       SELECT league_id, season_id, COUNT(*)::bigint AS archived_count
       FROM bsd_archive_events
       WHERE source_id = 'bsd'
       GROUP BY league_id, season_id
     ) e ON e.league_id = c.league_id AND e.season_id = c.season_id
     WHERE c.source_id = 'bsd'
       AND c.league_id = ANY(ARRAY[11,1,3,5,4,6,14,10,84,55]::bigint[])
     GROUP BY c.league_id
     ORDER BY c.league_id`
  );
  const backfillByLeague = (checkpointResult.rows as Array<Record<string, number | string>>).map(row => ({
    leagueId: Number(row.league_id),
    seasonCount: Number(row.season_count),
    expectedFinishedMatches: Number(row.expected_finished_matches),
    checkpointArchivedMatches: Number(row.checkpoint_archived_matches),
    completedSeasons: Number(row.completed_seasons),
    pendingSeasons: Number(row.pending_seasons),
    storedEventRows: Number(row.stored_event_rows)
  }));
  const backfillTotals = backfillByLeague.reduce((sum, row) => ({
    seasonCount: sum.seasonCount + row.seasonCount,
    expectedFinishedMatches: sum.expectedFinishedMatches + row.expectedFinishedMatches,
    checkpointArchivedMatches: sum.checkpointArchivedMatches + row.checkpointArchivedMatches,
    completedSeasons: sum.completedSeasons + row.completedSeasons,
    pendingSeasons: sum.pendingSeasons + row.pendingSeasons,
    storedEventRows: sum.storedEventRows + row.storedEventRows
  }), {
    seasonCount: 0, expectedFinishedMatches: 0, checkpointArchivedMatches: 0,
    completedSeasons: 0, pendingSeasons: 0, storedEventRows: 0
  });

  const report = {
    status: "success",
    mode: "read-only-archive-understanding-audit",
    totalFinishedArchiveRows,
    quotaWindows,
    backfillCheckpointTotals: backfillTotals,
    backfillCheckpointByLeague: backfillByLeague,
    finishedMatchesWithStats: totalFinishedWithStats,
    finishedMatchStatsCoveragePercent: totalFinishedArchiveRows === 0 ? 0 :
      Number((totalFinishedWithStats / totalFinishedArchiveRows * 100).toFixed(2)),
    archiveRowsScanned: scannedRecords,
    rowsMappedToObservations: mappedRecords,
    mappingCoveragePercent: scannedRecords === 0 ? 0 : Number((mappedRecords / scannedRecords * 100).toFixed(2)),
    normalizedObservationRows: observationCount,
    sourceAuthority: "primary_provider",
    metricObservationCounts: Object.fromEntries([...metrics].sort(([a], [b]) => a.localeCompare(b))),
    periodObservationCounts: Object.fromEntries([...periods].sort(([a], [b]) => a.localeCompare(b))),
    finishedMatchesWithStatsByLeagueId: Object.fromEntries(leagues),
    finishedArchiveCoverageByLeagueId: leagueCoverage,
    writesPerformed: 0,
    note: "Maçkolik supplies upcoming fixtures and live scores. BSD Supabase is the separate historical archive; mapped observations retain BSD primary-provider provenance."
  };
  writeFileSync(new URL("../data/bsd-archive-status.json", import.meta.url), JSON.stringify(report, null, 2) + "\n", "utf8");
  console.log(JSON.stringify(report, null, 2));
} finally {
  await pool.end();
}
