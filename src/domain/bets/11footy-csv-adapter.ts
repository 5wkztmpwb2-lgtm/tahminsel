import { parseCsvRows } from "./open-matchday-csv-adapter.js";
import {
  mapImportedArchiveToObservations,
  type ImportedArchiveMatch,
  type ImportedArchiveMetric,
  type ImportedArchiveObservationResult,
} from "./imported-archive-observation-adapter.js";
import type { ExternalMatchIdentity, KickoffPrecision } from "./match-identity-registry.js";

export type ElevenFootyCompetitionKind = "league" | "cup" | "nations";
export interface ElevenFootyImportOptions {
  /** Release build timestamp from the dataset's format_version table. */
  datasetBuildAt: string;
  /** Exact 11footy team_id -> Tahminsel team UUID mapping. No name matching. */
  teamIdBySourceTeamId: Readonly<Record<string, string>>;
  /** Exact 11footy competition_code -> Tahminsel competition key mapping. */
  competitionKeyByCode: Readonly<Record<string, string>>;
  /** Exact 11footy season_id -> Tahminsel season key mapping. */
  seasonKeyBySourceSeasonId: Readonly<Record<string, string>>;
  /** Source competition kind controls report/feed selection. */
  competitionKindByCode?: Readonly<Record<string, ElevenFootyCompetitionKind>>;
}
export interface ElevenFootyImportResult extends ImportedArchiveObservationResult {
  records: ImportedArchiveMatch[];
  sourceIdentities: ExternalMatchIdentity[];
  datasetBuildAt: string;
  rejectedRows: Array<{ row: number; reason: string }>;
  rejectedStatsRows: Array<{ row: number; reason: string }>;
}
interface MatchRow {
  matchId: string;
  sourceSeasonId: string;
  competitionCode: string;
  homeSourceTeamId: string;
  awaySourceTeamId: string;
  homeTeamId: string;
  awayTeamId: string;
  competitionKey: string;
  seasonKey: string;
  playedAt: string;
  kickoffAt?: string;
  kickoffPrecision: KickoffPrecision;
  fullTimeScore: { home: number; away: number };
  halfTimeScore?: { home: number; away: number };
}
interface TeamStatRow {
  matchId: string;
  teamId: string;
  layer: "report" | "feed";
  values: Partial<Record<ImportedArchiveMetric, number>>;
}
const STAT_COLUMNS: ReadonlyArray<{ column: string; metric: ImportedArchiveMetric; decimal?: boolean }> = [
  { column: "shots", metric: "shots" },
  { column: "shots_on_target", metric: "shots_on_target" },
  { column: "corners", metric: "corners" },
  { column: "fouls", metric: "fouls" },
  { column: "offsides", metric: "offsides" },
  { column: "yellow_cards", metric: "yellow_cards" },
  { column: "red_cards", metric: "red_cards" },
  { column: "saves", metric: "saves" },
  { column: "possession_percent", metric: "possession", decimal: true },
];
function integer(value: string | undefined): number | undefined {
  if (value === undefined || !/^\d+$/.test(value.trim())) return undefined;
  const parsed = Number(value.trim());
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}
function numeric(value: string | undefined, decimal = false): number | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  if (!(decimal ? /^\d+(?:\.\d+)?$/ : /^\d+$/).test(value.trim())) return undefined;
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? parsed : undefined;
}
function kickoffPrecision(value: string | undefined): KickoffPrecision {
  switch ((value ?? "").trim().toLowerCase()) {
    case "exact": return "exact";
    case "minute": return "minute";
    case "date": return "date_only";
    default: return "unknown";
  }
}
function blankResult(reason: string): ElevenFootyImportResult {
  return {
    records: [], sourceIdentities: [], datasetBuildAt: "", observations: [], acceptedRecords: 0,
    rejectedRecords: [], rejectedRows: [{ row: 0, reason }], rejectedStatsRows: [],
  };
}
function headersFor(rows: string[][]): { headers: string[]; index: Map<string, number> } | undefined {
  const header = rows[0];
  if (!header) return undefined;
  const headers = header.map((value) => value.trim().replace(/^\uFEFF/, ""));
  if (new Set(headers).size !== headers.length) return undefined;
  return { headers, index: new Map(headers.map((value, index) => [value, index])) };
}
function cell(cells: string[], index: Map<string, number>, key: string): string {
  return cells[index.get(key) ?? -1] ?? "";
}
function selectedStatsLayer(
  home: TeamStatRow | undefined,
  away: TeamStatRow | undefined,
  kind: ElevenFootyCompetitionKind | undefined,
): "report" | "feed" | undefined {
  if (!home || !away) return undefined;
  if (kind === "league") {
    if (home.layer === "report" && away.layer === "report") return "report";
    if (home.layer === "feed" && away.layer === "feed") return "feed";
    return undefined;
  }
  if (kind === "cup" || kind === "nations") {
    if (home.layer === "feed" && away.layer === "feed") return "feed";
    return undefined;
  }
  // Unknown competition type is not guessed to be a cup or league.
  return undefined;
}

/**
 * Imports 11footy VDF 1 matches.csv and optional match_team_statistics.csv.
 * 11footy match_id is retained as a provider-scoped global ID; it is never
 * assigned to Tahminsel's canonical match UUID. The dataset's documented
 * minute/date kickoff precision is preserved and is not treated as exact.
 */
export function importElevenFootyCsv(
  matchesCsv: string,
  statsCsv: string | undefined,
  options: ElevenFootyImportOptions,
): ElevenFootyImportResult {
  if (!matchesCsv.trim() || !options?.datasetBuildAt ||
      !Number.isFinite(Date.parse(options.datasetBuildAt)) ||
      !options.teamIdBySourceTeamId || !options.competitionKeyByCode ||
      !options.seasonKeyBySourceSeasonId) return blankResult("invalid_csv_or_import_options");

  let matchRows: string[][];
  try { matchRows = parseCsvRows(matchesCsv); }
  catch { return blankResult("malformed_matches_csv"); }
  if (matchRows.length < 2) return blankResult("matches_csv_has_no_data_rows");
  const matchHeader = headersFor(matchRows);
  if (!matchHeader) return blankResult("invalid_matches_csv_header");
  const required = ["match_id", "season_id", "competition_code", "kickoff_utc", "kickoff_precision", "local_date", "home_team_id", "away_team_id", "status", "home_goals", "away_goals"];
  const missing = required.filter((key) => !matchHeader.index.has(key));
  if (missing.length) return blankResult("missing_matches_columns:" + missing.join(","));

  const parsedMatches: MatchRow[] = [];
  const rejectedRows: ElevenFootyImportResult["rejectedRows"] = [];
  const seenIds = new Set<string>();
  matchRows.slice(1).forEach((cells, offset) => {
    const row = offset + 2;
    const matchId = cell(cells, matchHeader.index, "match_id").trim();
    const seasonId = cell(cells, matchHeader.index, "season_id").trim();
    const code = cell(cells, matchHeader.index, "competition_code").trim();
    const homeSourceTeamId = cell(cells, matchHeader.index, "home_team_id").trim();
    const awaySourceTeamId = cell(cells, matchHeader.index, "away_team_id").trim();
    const homeTeamId = options.teamIdBySourceTeamId[homeSourceTeamId];
    const awayTeamId = options.teamIdBySourceTeamId[awaySourceTeamId];
    const competitionKey = options.competitionKeyByCode[code];
    const seasonKey = options.seasonKeyBySourceSeasonId[seasonId];
    const status = cell(cells, matchHeader.index, "status").trim().toLowerCase();
    const homeGoals = integer(cell(cells, matchHeader.index, "home_goals"));
    const awayGoals = integer(cell(cells, matchHeader.index, "away_goals"));
    const kickoffRaw = cell(cells, matchHeader.index, "kickoff_utc").trim();
    const localDate = cell(cells, matchHeader.index, "local_date").trim();
    const kickoffTimestamp = kickoffRaw && Number.isFinite(Date.parse(kickoffRaw)) ? new Date(kickoffRaw).toISOString() : undefined;
    const precision = kickoffTimestamp ? kickoffPrecision(cell(cells, matchHeader.index, "kickoff_precision")) : "unknown";
    const playedAt = kickoffTimestamp ?? localDate;

    if (!/^\d+$/.test(matchId) || !/^\d+$/.test(seasonId) || !/^\d+$/.test(homeSourceTeamId) || !/^\d+$/.test(awaySourceTeamId) ||
        !homeTeamId || !awayTeamId || homeTeamId === awayTeamId || !competitionKey || !seasonKey ||
        (status !== "played") || homeGoals === undefined || awayGoals === undefined ||
        !/^\d{4}-\d{2}-\d{2}/.test(playedAt) || !Number.isFinite(Date.parse(playedAt))) {
      rejectedRows.push({ row, reason: "unresolved_identity_or_not_a_played_result" });
      return;
    }
    if (seenIds.has(matchId)) {
      rejectedRows.push({ row, reason: "duplicate_11footy_global_match_id" });
      return;
    }
    seenIds.add(matchId);

    const htHome = integer(cell(cells, matchHeader.index, "home_goals_half_time"));
    const htAway = integer(cell(cells, matchHeader.index, "away_goals_half_time"));
    if ((htHome === undefined) !== (htAway === undefined) ||
        (htHome !== undefined && htHome > homeGoals) || (htAway !== undefined && htAway > awayGoals)) {
      rejectedRows.push({ row, reason: "inconsistent_half_time_score" });
      return;
    }
    parsedMatches.push({
      matchId, sourceSeasonId: seasonId, competitionCode: code, homeSourceTeamId, awaySourceTeamId,
      homeTeamId, awayTeamId, competitionKey, seasonKey, playedAt, ...(kickoffTimestamp ? { kickoffAt: kickoffTimestamp } : {}),
      kickoffPrecision: precision, fullTimeScore: { home: homeGoals, away: awayGoals },
      ...(htHome !== undefined && htAway !== undefined ? { halfTimeScore: { home: htHome, away: htAway } } : {}),
    });
  });

  const statByKey = new Map<string, TeamStatRow>();
  const duplicateStatsKeys = new Set<string>();
  const rejectedStatsRows: ElevenFootyImportResult["rejectedStatsRows"] = [];
  if (statsCsv?.trim()) {
    let rows: string[][];
    try { rows = parseCsvRows(statsCsv); }
    catch {
      rejectedStatsRows.push({ row: 0, reason: "malformed_stats_csv" });
      rows = [];
    }
    if (rows.length) {
      const header = headersFor(rows);
      if (!header) rejectedStatsRows.push({ row: 0, reason: "invalid_stats_csv_header" });
      else {
        const missingStats = ["match_id", "team_id", "layer"].filter((key) => !header.index.has(key));
        if (missingStats.length) rejectedStatsRows.push({ row: 1, reason: "missing_stats_columns:" + missingStats.join(",") });
        else rows.slice(1).forEach((cells, offset) => {
          const row = offset + 2;
          const matchId = cell(cells, header.index, "match_id").trim();
          const teamId = cell(cells, header.index, "team_id").trim();
          const layer = cell(cells, header.index, "layer").trim().toLowerCase();
          if (!/^\d+$/.test(matchId) || !/^\d+$/.test(teamId) || (layer !== "report" && layer !== "feed")) {
            rejectedStatsRows.push({ row, reason: "invalid_stats_identity_or_layer" });
            return;
          }
          const values: Partial<Record<ImportedArchiveMetric, number>> = {};
          for (const mapping of STAT_COLUMNS) {
            if (!header.index.has(mapping.column)) continue;
            const value = numeric(cell(cells, header.index, mapping.column), mapping.decimal);
            if (value !== undefined) values[mapping.metric] = value;
          }
          const key = matchId + "::" + teamId + "::" + layer;
          if (duplicateStatsKeys.has(key) || statByKey.has(key)) {
            rejectedStatsRows.push({ row, reason: "duplicate_match_team_layer_stats" });
            statByKey.delete(key);
            duplicateStatsKeys.add(key);
            return;
          }
          statByKey.set(key, { matchId, teamId, layer, values });
        });
      }
    }
  }

  const records: ImportedArchiveMatch[] = [];
  const sourceIdentities: ExternalMatchIdentity[] = [];
  for (const match of parsedMatches) {
    const homeTeamId = match.homeTeamId;
    const awayTeamId = match.awayTeamId;
    const homeReport = statByKey.get(match.matchId + "::" + match.homeSourceTeamId + "::report");
    const awayReport = statByKey.get(match.matchId + "::" + match.awaySourceTeamId + "::report");
    const homeFeed = statByKey.get(match.matchId + "::" + match.homeSourceTeamId + "::feed");
    const awayFeed = statByKey.get(match.matchId + "::" + match.awaySourceTeamId + "::feed");
    const kind = options.competitionKindByCode?.[match.competitionCode];
    const layer = selectedStatsLayer(homeReport, awayReport, kind) === "report" ? "report"
      : selectedStatsLayer(homeFeed, awayFeed, kind) === "feed" ? "feed" : undefined;
    const homeStats = layer === "report" ? homeReport : layer === "feed" ? homeFeed : undefined;
    const awayStats = layer === "report" ? awayReport : layer === "feed" ? awayFeed : undefined;
    const homeValues = { ...(homeStats?.values ?? {}) };
    const awayValues = { ...(awayStats?.values ?? {}) };
    // The report layer is preferred for league counts, but the source defines
    // offsides/possession/saves only in the feed layer; supplement only those.
    if (layer === "report" && homeFeed && awayFeed) {
      for (const metric of ["offsides", "possession", "saves"] as const) {
        if (homeFeed.values[metric] !== undefined) homeValues[metric] = homeFeed.values[metric];
        if (awayFeed.values[metric] !== undefined) awayValues[metric] = awayFeed.values[metric];
      }
    }
    if (layer === "feed" && homeValues.corners === 0 && homeValues.fouls === 0 &&
        awayValues.corners === 0 && awayValues.fouls === 0) {
      delete homeValues.corners; delete homeValues.fouls;
      delete awayValues.corners; delete awayValues.fouls;
    }
    records.push({
      sourceId: "11footy", sourceEventId: match.matchId, sourceEventIdKind: "provider", matchId: match.matchId,
      playedAt: match.playedAt, homeTeamId, awayTeamId, fullTimeScore: match.fullTimeScore,
      ...(match.halfTimeScore ? { halfTimeScore: match.halfTimeScore } : {}),
      ...((Object.keys(homeValues).length || Object.keys(awayValues).length) ? {
        stats: {
          ...(Object.keys(homeValues).length ? { home: { full_time: homeValues } } : {}),
          ...(Object.keys(awayValues).length ? { away: { full_time: awayValues } } : {}),
        },
      } : {}),
    });
    sourceIdentities.push({
      provider: "11footy", providerMatchId: match.matchId, providerMatchIdKind: "provider", providerScope: "global", sourceVersion: options.datasetBuildAt,
      providerCompetitionId: match.competitionCode, providerSeasonId: match.sourceSeasonId,
      providerHomeTeamId: match.homeSourceTeamId, providerAwayTeamId: match.awaySourceTeamId,
      competitionKey: match.competitionKey,
      seasonKey: match.seasonKey,
      homeTeamId, awayTeamId,
      ...(match.kickoffAt ? { kickoffAt: match.kickoffAt } : {}),
      kickoffPrecision: match.kickoffPrecision,
    });
  }
  const mapped = mapImportedArchiveToObservations(records);
  return {
    records, sourceIdentities, datasetBuildAt: options.datasetBuildAt, observations: mapped.observations, acceptedRecords: mapped.acceptedRecords,
    rejectedRecords: mapped.rejectedRecords, rejectedRows, rejectedStatsRows,
  };
}
