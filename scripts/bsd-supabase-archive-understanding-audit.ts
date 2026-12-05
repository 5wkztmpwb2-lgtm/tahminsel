// Read-only production archive audit; never writes to Supabase or requests BSD API data.
import { readFileSync } from "node:fs";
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

  console.log(JSON.stringify({
    status: "success",
    mode: "read-only-archive-understanding-audit",
    totalFinishedArchiveRows,
    finishedMatchesWithStats: totalFinishedWithStats,
    finishedMatchStatsCoveragePercent: totalFinishedArchiveRows === 0 ? 0 :
      Number((totalFinishedWithStats / totalFinishedArchiveRows * 100).toFixed(2)),
    archiveRowsScanned: scannedRecords,
    rowsMappedToObservations: mappedRecords,
    mappingCoveragePercent: scannedRecords === 0 ? 0 : Number((mappedRecords / scannedRecords * 100).toFixed(2)),
    normalizedObservationRows: observationCount,
    sourceAuthority: "secondary",
    metricObservationCounts: Object.fromEntries([...metrics].sort(([a], [b]) => a.localeCompare(b))),
    periodObservationCounts: Object.fromEntries([...periods].sort(([a], [b]) => a.localeCompare(b))),
    finishedMatchesWithStatsByLeagueId: Object.fromEntries(leagues),
    finishedArchiveCoverageByLeagueId: leagueCoverage,
    writesPerformed: 0,
    note: "BSD remains the canonical fixture/archive provider. These BSD stat mappings are secondary-authority diagnostic observations and are not production pricing evidence."
  }, null, 2));
} finally {
  await pool.end();
}
