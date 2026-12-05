import { readFileSync } from "node:fs";
import { appendFile, writeFile } from "node:fs/promises";
import { Pool } from "pg";
import { BsdApiError, createBsdApiClient } from "../src/domain/bets/bsd-api-client.ts";
import { ingestBsdArchivePage } from "../src/domain/bets/bsd-archive-ingest.ts";
import {
  createPostgresBsdArchivePersistence,
  loadOrCreateBsdArchiveCheckpoint
} from "../src/domain/bets/bsd-postgres-archive-persistence.ts";
import { createPostgresBsdApiQuotaGuard } from "../src/domain/bets/bsd-api-quota-guard.ts";

const DATABASE_URL = process.env.DATABASE_URL?.trim();
const BSD_API_KEY = process.env.BSD_API_KEY?.trim();
if (!DATABASE_URL || !BSD_API_KEY) {
  throw new Error("DATABASE_URL and BSD_API_KEY must be configured as GitHub Actions secrets.");
}

const APPROVED_LEAGUES = [
  { id: 11, country: ["turkey", "turkiye"], name: /super\s*lig|super\s*league/ },
  { id: 1, country: ["england"], name: /premier\s*league/ },
  { id: 3, country: ["spain"], name: /la\s*liga|primera\s*division|laliga/ },
  { id: 5, country: ["germany"], name: /bundesliga/ },
  { id: 4, country: ["italy"], name: /serie\s*a/ },
  { id: 6, country: ["france"], name: /ligue\s*1/ },
  { id: 14, country: ["belgium"], name: /pro\s*league|jupiler/ },
  { id: 10, country: ["netherlands", "holland"], name: /eredivisie/ },
  { id: 84, country: ["denmark"], name: /superliga|super\s*league/ },
  { id: 55, country: ["finland"], name: /veikkausliiga/ }
] as const;

const MAX_API_REQUESTS = 7000; // Leave at least 500 requests of the provider's 7,500 daily cap unused.
const PAGE_SIZE = 1; // One event per transaction; safe, resumable checkpoints.
const QUOTA_WINDOW_KEY = `utc-${new Date().toISOString().slice(0, 10)}`; // BSD reset is 00:00 UTC / 03:00 Türkiye.

function normalize(value: unknown): string {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function textValue(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (value && typeof value === "object") {
    const row = value as Record<string, unknown>;
    return [row.name, row.country_name, row.title].filter(Boolean).map(String).join(" ");
  }
  return "";
}
function isQuotaStop(error: unknown): boolean {
  if (error instanceof BsdApiError && error.status === 429) return true;
  const message = error instanceof Error ? error.message : String(error);
  return /quota.*(exhaust|refus|blocked)|request budget exceeded/i.test(message);
}
function rowsOf<T>(result: unknown): T[] {
  if (!result || typeof result !== "object" || !("rows" in result) ||
      !Array.isArray((result as { rows: unknown }).rows)) {
    throw new Error("PostgreSQL query did not return rows.");
  }
  return (result as { rows: T[] }).rows;
}

const ca = readFileSync(new URL("./certs/supabase-prod-ca-2021.crt", import.meta.url), "utf8");
const connectionUrl = new URL(DATABASE_URL);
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
    name: `tahminsel_ten_league_${++statementSequence}`,
    text: sql,
    values: values ? [...values] : undefined
  }),
  async transaction<T>(work: (tx: typeof executor) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    const tx = {
      query: (sql: string, values?: readonly unknown[]) => client.query({
        name: `tahminsel_ten_league_${++statementSequence}`,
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

const report: Record<string, unknown> = {
  source: "BSD Football API v2",
  destination: "Supabase PostgreSQL",
  scope: "Only the ten approved top-tier leagues; all returned seasons",
  quota_window_key: QUOTA_WINDOW_KEY,
  request_budget: MAX_API_REQUESTS,
  league_results: [],
  season_results: [],
  ingestion_errors: []
};

try {
  const persistence = createPostgresBsdArchivePersistence(executor);
  const quotaGuard = createPostgresBsdApiQuotaGuard(executor, {
    quotaWindowKey: QUOTA_WINDOW_KEY,
    dailyLimit: 7500,
    maxRequestsPerSecond: 5
  });
  const api = createBsdApiClient({ token: BSD_API_KEY });
  let apiRequests = 0;
  let quotaStopped = false;

  async function metadataGet<T>(path: string): Promise<T> {
    if (apiRequests >= MAX_API_REQUESTS) throw new Error("Local daily request budget reached.");
    await quotaGuard.reserveRequest();
    apiRequests += 1;
    const response = await api.get<T>(path);
    await quotaGuard.observeResponse(response.rateLimit);
    return response.data;
  }

  const trackedApi = {
    async get<T>(path: string) {
      try {
        const response = await api.get<T>(path);
        apiRequests += 1;
        return response;
      } catch (error) {
        apiRequests += 1;
        throw error;
      }
    }
  };

  // One catalogue request only; no season or event endpoint is called for any other league.
  let catalogue: { results?: Array<Record<string, unknown>> } = { results: [] };
  try {
    catalogue = await metadataGet<{ results?: Array<Record<string, unknown>> }>(
      "/leagues/?limit=200&offset=0"
    );
  } catch (error) {
    if (isQuotaStop(error)) quotaStopped = true;
    else throw error;
  }
  if (!quotaStopped && !Array.isArray(catalogue?.results)) {
    throw new Error("BSD league catalogue has an unexpected response shape.");
  }

  const verifiedLeagues: Array<{ id: number; label: string }> = [];
  if (!quotaStopped) for (const approved of APPROVED_LEAGUES) {
    const matches = catalogue.results.filter(row => Number(row.id) === approved.id);
    if (matches.length !== 1) {
      (report.league_results as unknown[]).push({
        league_id: approved.id, status: "not-verified-in-catalogue", matches: matches.length
      });
      continue;
    }
    const row = matches[0]!;
    const country = normalize(textValue(row.country));
    const leagueName = normalize(row.name);
    const countryOk = approved.country.some(alias => country.includes(alias));
    const nameOk = approved.name.test(leagueName);
    if (!countryOk || !nameOk) {
      (report.league_results as unknown[]).push({
        league_id: approved.id, status: "identity-mismatch",
        catalogue_country: textValue(row.country), catalogue_name: textValue(row.name)
      });
      continue;
    }
    verifiedLeagues.push({ id: approved.id, label: `${textValue(row.country)} — ${textValue(row.name)}` });
    (report.league_results as unknown[]).push({
      league_id: approved.id, status: "verified",
      catalogue_country: textValue(row.country), catalogue_name: textValue(row.name)
    });
  }
  if (!quotaStopped && verifiedLeagues.length === 0) throw new Error("No approved league identity could be verified; refusing to ingest.");

  const seasonTargets: Array<{
    leagueId: number; leagueLabel: string; seasonId: number; seasonName: string; finishedCount: number;
    checkpoint?: Awaited<ReturnType<typeof loadOrCreateBsdArchiveCheckpoint>>;
  }> = [];

  for (const league of verifiedLeagues) {
    if (apiRequests >= MAX_API_REQUESTS) break;
    try {
      const payload = await metadataGet<unknown>(`/leagues/${league.id}/seasons/`);
      const seasons = Array.isArray(payload) ? payload
        : payload && typeof payload === "object" && Array.isArray((payload as { results?: unknown }).results)
          ? (payload as { results: unknown[] }).results
          : payload && typeof payload === "object" && Array.isArray((payload as { seasons?: unknown }).seasons)
            ? (payload as { seasons: unknown[] }).seasons
            : payload && typeof payload === "object" && Number.isSafeInteger(Number((payload as { id?: unknown }).id))
              ? [payload] : null;
      if (!seasons) throw new Error("Season endpoint response shape is unknown.");
      for (const season of seasons) {
        if (!season || typeof season !== "object") continue;
        const item = season as Record<string, unknown>;
        const seasonId = Number(item.id);
        if (!Number.isSafeInteger(seasonId) || seasonId <= 0) continue;
        if (apiRequests >= MAX_API_REQUESTS) break;
        try {
          const eventList = await metadataGet<{ count?: unknown; results?: unknown }>(
            `/events/?league_id=${league.id}&season_id=${seasonId}&status=finished&limit=1&offset=0`
          );
          if (!Number.isSafeInteger(eventList.count) || !Array.isArray(eventList.results)) {
            throw new Error("Finished-match count response shape is invalid.");
          }
          const finishedCount = Number(eventList.count);
          const checkpoint = await loadOrCreateBsdArchiveCheckpoint(persistence, {
            leagueId: league.id, seasonId, expectedFinishedCount: finishedCount, pageSize: PAGE_SIZE
          });
          seasonTargets.push({
            leagueId: league.id, leagueLabel: league.label, seasonId,
            seasonName: textValue(item.name) || String(item.year ?? seasonId),
            finishedCount, checkpoint
          });
        } catch (error) {
          if (isQuotaStop(error)) { quotaStopped = true; break; }
          (report.ingestion_errors as unknown[]).push({
            league_id: league.id, season_id: seasonId,
            stage: "season-count-or-checkpoint", error: error instanceof Error ? error.message : String(error)
          });
        }
      }
      if (quotaStopped) break;
    } catch (error) {
      if (isQuotaStop(error)) { quotaStopped = true; break; }
      (report.ingestion_errors as unknown[]).push({
        league_id: league.id, stage: "season-discovery",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  // Fair round-robin: no one league consumes the whole daily budget.
  let archivedThisRun = 0;
  let madeProgress = true;
  const blockedSeasonKeys = new Set<string>();
  while (!quotaStopped && apiRequests + 10 <= MAX_API_REQUESTS && madeProgress) {
    madeProgress = false;
    for (const target of seasonTargets) {
      if (quotaStopped || apiRequests + 10 > MAX_API_REQUESTS) break;
      let checkpoint = target.checkpoint!;
      const seasonKey = `${target.leagueId}:${target.seasonId}`;
      if (checkpoint.status === "complete" || blockedSeasonKeys.has(seasonKey)) continue;
      try {
        const result = await ingestBsdArchivePage(checkpoint, trackedApi, persistence, {
          maxEvents: 1,
          maxApiRequests: 10,
          quotaGuard
        });
        target.checkpoint = result.checkpoint;
        archivedThisRun += result.eventCount;
        madeProgress = true;
      } catch (error) {
        if (isQuotaStop(error) || (error instanceof BsdApiError && error.status === 429)) {
          quotaStopped = true;
          break;
        }
        (report.ingestion_errors as unknown[]).push({
          league_id: target.leagueId, season_id: target.seasonId, stage: "event-ingestion",
          offset: checkpoint.nextOffset,
          error: error instanceof Error ? error.message : String(error)
        });
        // A failed page never advances its checkpoint. Quarantine this season for
        // the rest of this run so a persistent provider/page error cannot burn quota
        // on the same offset repeatedly; the next scheduled run can retry it.
        blockedSeasonKeys.add(seasonKey);
        target.checkpoint = { ...checkpoint, status: "pending" };
      }
    }
  }

  // Re-read durable checkpoints before building the report. The in-memory
  // round-robin targets may be stale if another authorized worker advanced a
  // checkpoint while this run was active.
  for (const target of seasonTargets) {
    const latestCheckpoint = await persistence.loadCheckpoint(target.leagueId, target.seasonId);
    if (!latestCheckpoint) {
      throw new Error(`BSD checkpoint disappeared for league ${target.leagueId}, season ${target.seasonId}`);
    }
    target.checkpoint = latestCheckpoint;
  }

  const totals = rowsOf<Record<string, unknown>>(await executor.query(
    `SELECT c.league_id,
       COUNT(*)::integer AS season_count,
       COALESCE(SUM(c.expected_finished_count),0)::bigint AS expected_finished_matches,
       COALESCE(SUM(c.next_offset),0)::bigint AS checkpoint_archived_matches,
       COUNT(*) FILTER (WHERE c.status='complete')::integer AS completed_seasons,
       COUNT(*) FILTER (WHERE c.status='pending')::integer AS pending_seasons,
       COALESCE(SUM(e.archived_count),0)::bigint AS stored_event_rows
     FROM bsd_archive_checkpoints c
     LEFT JOIN (
       SELECT league_id, season_id, COUNT(*)::bigint AS archived_count
       FROM bsd_archive_events WHERE source_id='bsd' GROUP BY league_id, season_id
     ) e ON e.league_id=c.league_id AND e.season_id=c.season_id
     WHERE c.source_id='bsd' AND c.league_id = ANY($1::bigint[])
     GROUP BY c.league_id ORDER BY c.league_id`,
    [APPROVED_LEAGUES.map(x => x.id)]
  ));

  const seasonReport = seasonTargets.map(target => ({
    league_id: target.leagueId, league: target.leagueLabel,
    season_id: target.seasonId, season: target.seasonName,
    finished_matches: target.finishedCount,
    archived_offset: target.checkpoint?.nextOffset ?? 0,
    status: target.checkpoint?.status ?? "unknown"
  }));

  Object.assign(report, {
    verified_league_count: verifiedLeagues.length,
    seasons_discovered_and_checkpointed: seasonTargets.length,
    api_requests_used: apiRequests,
    archived_matches_this_run: archivedThisRun,
    quota_stopped_safely: quotaStopped,
    database_totals_by_league: totals,
    season_results: seasonReport,
    finished_match_count_total: totals.reduce((sum, row) => sum + Number(row.expected_finished_matches ?? 0), 0),
    archived_checkpoint_total: totals.reduce((sum, row) => sum + Number(row.checkpoint_archived_matches ?? 0), 0),
    season_report_offset_total: seasonReport.reduce((sum, row) => sum + row.archived_offset, 0),
    season_report_offset_mismatch: seasonReport.reduce((sum, row) => sum + row.archived_offset, 0) !==
      totals.reduce((sum, row) => sum + Number(row.checkpoint_archived_matches ?? 0), 0)
  });

  await writeFile("bsd-ten-league-backfill.json", JSON.stringify(report, null, 2));
  const lines = [
    "## Tahminsel ten-league historical data pool",
    "",
    `- Verified approved leagues: **${verifiedLeagues.length}/10**`,
    `- Seasons discovered and checkpointed: **${seasonTargets.length}**`,
    `- Finished matches represented by those seasons: **${report.finished_match_count_total}**`,
    `- Archived matches this run: **${archivedThisRun}**`,
    `- Archive progress (checkpoint offsets): **${report.archived_checkpoint_total}**`,
    `- BSD API requests used: **${apiRequests}/${MAX_API_REQUESTS}**`,
    `- Quota stop: **${quotaStopped ? "yes — stopped safely" : "no"}**`,
    "",
    "| League ID | Seasons | Expected finished | Checkpoint archived | Complete seasons | Pending seasons |",
    "|---:|---:|---:|---:|---:|---:|",
    ...totals.map(row => `| ${row.league_id} | ${row.season_count} | ${row.expected_finished_matches} | ${row.checkpoint_archived_matches} | ${row.completed_seasons} | ${row.pending_seasons} |`),
    "",
    "Only verified approved league IDs were queried. Match payloads and available sections are stored in Supabase; unavailable sections are recorded as unavailable, not fabricated."
  ];
  await appendFile(process.env.GITHUB_STEP_SUMMARY!, lines.join("\n") + "\n");
  console.log(JSON.stringify({
    status: "success",
    verifiedLeagueCount: verifiedLeagues.length,
    seasons: seasonTargets.length,
    apiRequestsUsed: apiRequests,
    archivedMatchesThisRun: archivedThisRun,
    quotaStoppedSafely: quotaStopped,
    databaseTotalsByLeague: totals
  }, null, 2));
} finally {
  await pool.end();
}
