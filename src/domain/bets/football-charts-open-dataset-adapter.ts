import { parseCsvRows } from "./open-matchday-csv-adapter.js";
import {
  mapImportedArchiveToObservations,
  type ImportedArchiveMatch,
  type ImportedArchiveObservationResult,
} from "./imported-archive-observation-adapter.js";
import type { ExternalMatchIdentity } from "./match-identity-registry.js";

export interface FootballChartsOpenDatasetOptions {
  /** Immutable snapshot identifier, including the pinned dataset commit/version. */
  datasetRelease: string;
  /** Exact Football Charts league code -> Tahminsel competition key. */
  competitionKeyByLeague: Readonly<Record<string, string>>;
  /** Exact league::season key -> Tahminsel season key. */
  seasonKeyByLeagueAndSeason: Readonly<Record<string, string>>;
  /** Exact league::source team name key -> Tahminsel team UUID. */
  teamIdByLeagueAndExactSourceName: Readonly<Record<string, string>>;
}
export interface FootballChartsGoalTimingRecord {
  sourceId: string;
  sourceEventId: string;
  minutes: number[];
  firstGoalMinute: number;
}
export interface FootballChartsOpenDatasetResult extends ImportedArchiveObservationResult {
  records: ImportedArchiveMatch[];
  sourceIdentities: ExternalMatchIdentity[];
  goalTimingRecords: FootballChartsGoalTimingRecord[];
  rejectedRows: Array<{ row: number; reason: string }>;
  rejectedGoalTimingRows: Array<{ row: number; reason: string }>;
}
function blank(reason: string): FootballChartsOpenDatasetResult {
  return {
    records: [], sourceIdentities: [], goalTimingRecords: [], observations: [],
    acceptedRecords: 0, rejectedRecords: [], rejectedRows: [{ row: 0, reason }],
    rejectedGoalTimingRows: [],
  };
}
function cell(cells: string[], indexes: Map<string, number>, key: string): string {
  return cells[indexes.get(key) ?? -1] ?? "";
}
function score(value: string): { home: number; away: number } | undefined {
  const match = /^(\d+):(\d+)$/.exec(value.trim());
  if (!match) return undefined;
  const home = Number(match[1]), away = Number(match[2]);
  return Number.isSafeInteger(home) && Number.isSafeInteger(away) ? { home, away } : undefined;
}
function integer(value: string): number | undefined {
  if (!/^\d+$/.test(value.trim())) return undefined;
  const parsed = Number(value.trim());
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}
function validUtcTime(value: string): boolean {
  return /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value);
}
function makeRowKey(parts: string[]): string {
  return parts.map((part) => encodeURIComponent(part)).join("::");
}

/**
 * Imports the pinned Football Charts CC BY 4.0 results/goal-timing snapshot.
 * The published CSV has no universal match ID, so this adapter creates a
 * release-scoped DERIVED row key. It is never represented as a provider-issued
 * event ID and can never be auto-linked to another source. Half-time score is
 * authoritative for half splits; goal minutes are retained only as validated
 * event timing and are never split at minute 45.
 */
export function importFootballChartsOpenDatasetCsv(
  csv: string,
  options: FootballChartsOpenDatasetOptions,
): FootballChartsOpenDatasetResult {
  if (!csv.trim() || !options?.datasetRelease?.trim() ||
      !options.competitionKeyByLeague || !options.seasonKeyByLeagueAndSeason ||
      !options.teamIdByLeagueAndExactSourceName) return blank("invalid_csv_or_import_options");
  let rows: string[][];
  try { rows = parseCsvRows(csv); } catch { return blank("malformed_football_charts_csv"); }
  const header = rows[0];
  if (!header || rows.length < 2) return blank("football_charts_csv_has_no_data_rows");
  const columns = header.map((value) => value.trim().replace(/^\uFEFF/, ""));
  if (new Set(columns).size !== columns.length) return blank("duplicate_football_charts_headers");
  const indexes = new Map(columns.map((value, index) => [value, index]));
  const required = ["league", "season", "match_date", "home_team", "away_team", "home_goals", "away_goals", "ht_result", "ft_result"];
  const missing = required.filter((name) => !indexes.has(name));
  if (missing.length) return blank("missing_football_charts_columns:" + missing.join(","));

  const records: ImportedArchiveMatch[] = [];
  const sourceIdentities: ExternalMatchIdentity[] = [];
  const goalTimingRecords: FootballChartsGoalTimingRecord[] = [];
  const rejectedRows: FootballChartsOpenDatasetResult["rejectedRows"] = [];
  const rejectedGoalTimingRows: FootballChartsOpenDatasetResult["rejectedGoalTimingRows"] = [];
  const seen = new Set<string>();

  rows.slice(1).forEach((cells, offset) => {
    const row = offset + 2;
    const league = cell(cells, indexes, "league").trim();
    const season = cell(cells, indexes, "season").trim();
    const date = cell(cells, indexes, "match_date").trim();
    const homeName = cell(cells, indexes, "home_team").trim();
    const awayName = cell(cells, indexes, "away_team").trim();
    const time = cell(cells, indexes, "time").trim();
    const homeTeamId = options.teamIdByLeagueAndExactSourceName[league + "::" + homeName];
    const awayTeamId = options.teamIdByLeagueAndExactSourceName[league + "::" + awayName];
    const competitionKey = options.competitionKeyByLeague[league];
    const seasonKey = options.seasonKeyByLeagueAndSeason[league + "::" + season];
    const homeGoals = integer(cell(cells, indexes, "home_goals"));
    const awayGoals = integer(cell(cells, indexes, "away_goals"));
    const fullTimeScore = homeGoals === undefined || awayGoals === undefined ? undefined : { home: homeGoals, away: awayGoals };
    const htRaw = cell(cells, indexes, "ht_result").trim();
    const ftRaw = cell(cells, indexes, "ft_result").trim();
    const halfTimeScore = htRaw ? score(htRaw) : undefined;
    const ftScore = ftRaw ? score(ftRaw) : undefined;
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date + "T00:00:00Z"));
    const validTime = !time || validUtcTime(time);
    const totalGoals = homeGoals === undefined || awayGoals === undefined ? undefined : homeGoals + awayGoals;
    const totalRaw = cell(cells, indexes, "total_goals").trim();
    const declaredTotal = totalRaw ? integer(totalRaw) : undefined;
    const resultCode = cell(cells, indexes, "result").trim().toUpperCase();
    const expectedResult = homeGoals === undefined || awayGoals === undefined ? "" : homeGoals > awayGoals ? "H" : homeGoals < awayGoals ? "A" : "D";

    if (!league || !season || !homeName || !awayName || !homeTeamId || !awayTeamId ||
        homeTeamId === awayTeamId || !competitionKey || !seasonKey || !validDate || !validTime ||
        !fullTimeScore || !ftScore || ftScore.home !== fullTimeScore.home || ftScore.away !== fullTimeScore.away ||
        (htRaw && (!halfTimeScore || halfTimeScore.home > fullTimeScore.home || halfTimeScore.away > fullTimeScore.away)) ||
        (declaredTotal !== undefined && declaredTotal !== totalGoals) ||
        (resultCode && resultCode !== expectedResult)) {
      rejectedRows.push({ row, reason: "unresolved_exact_mapping_or_inconsistent_match_result" });
      return;
    }

    const rowKey = makeRowKey([league, season, date, time || "date-only", homeTeamId, awayTeamId]);
    if (seen.has(rowKey)) {
      rejectedRows.push({ row, reason: "duplicate_derived_row_key_within_release" });
      return;
    }
    seen.add(rowKey);

    const kickoffAt = time
      ? new Date(date + "T" + (time.length === 5 ? time + ":00" : time) + "Z").toISOString()
      : undefined;
    const sourceId = "football-charts-open-dataset@" + options.datasetRelease.trim();
    records.push({
      sourceId, sourceEventId: rowKey, sourceEventIdKind: "derived", matchId: rowKey,
      playedAt: kickoffAt ?? date, homeTeamId, awayTeamId, fullTimeScore,
      ...(halfTimeScore ? { halfTimeScore } : {}),
    });
    sourceIdentities.push({
      provider: "football-charts-open-dataset",
      providerMatchId: rowKey,
      providerMatchIdKind: "derived",
      providerScope: "release:" + options.datasetRelease.trim(),
      sourceVersion: options.datasetRelease.trim(),
      providerCompetitionId: league,
      providerSeasonId: season,
      providerHomeTeamId: homeName,
      providerAwayTeamId: awayName,
      evidence: {
        datasetDoi: "10.5281/zenodo.22295583",
        datasetLicense: "CC-BY-4.0",
        goalTimingPresent: Boolean(cell(cells, indexes, "all_goal_times").trim()),
      },
      competitionKey, seasonKey, homeTeamId, awayTeamId,
      ...(kickoffAt ? { kickoffAt } : {}),
      kickoffPrecision: kickoffAt ? "minute" : "date_only",
    });

    const allGoalTimesRaw = cell(cells, indexes, "all_goal_times").trim();
    const firstGoalRaw = cell(cells, indexes, "first_goal_time").trim();
    if (allGoalTimesRaw) {
      const tokens = allGoalTimesRaw.split(",").map((part) => part.trim());
      const minutes = tokens.map(integer);
      const validMinutes = minutes.every((minute) => minute !== undefined && minute >= 1 && minute <= 130);
      const sorted = minutes.filter((minute): minute is number => minute !== undefined).sort((a, b) => a - b);
      const firstGoalMinute = firstGoalRaw ? integer(firstGoalRaw) : sorted[0];
      if (!validMinutes || sorted.length !== totalGoals || firstGoalMinute === undefined || firstGoalMinute !== sorted[0]) {
        rejectedGoalTimingRows.push({ row, reason: "goal_timing_count_or_first_goal_mismatch" });
      } else {
        goalTimingRecords.push({ sourceId, sourceEventId: rowKey, minutes: sorted, firstGoalMinute });
      }
    } else if (firstGoalRaw) {
      rejectedGoalTimingRows.push({ row, reason: "first_goal_present_without_complete_goal_timing_list" });
    }
  });

  const mapped = mapImportedArchiveToObservations(records);
  return {
    records, sourceIdentities, goalTimingRecords, observations: mapped.observations,
    acceptedRecords: mapped.acceptedRecords, rejectedRecords: mapped.rejectedRecords,
    rejectedRows, rejectedGoalTimingRows,
  };
}
