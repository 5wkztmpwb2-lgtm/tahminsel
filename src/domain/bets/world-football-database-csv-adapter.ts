import { parseCsvRows } from "./open-matchday-csv-adapter.js";
import {
  mapImportedArchiveToObservations,
  type ImportedArchiveMatch,
  type ImportedArchiveObservationResult,
} from "./imported-archive-observation-adapter.js";
import type { ExternalMatchIdentity } from "./match-identity-registry.js";

export interface WorldFootballDatabaseImportOptions {
  /** Immutable dataset release identifier, e.g. v1.0.0-2026-11-21. */
  datasetRelease: string;
  /** Exact source competition_id -> Tahminsel competition key. */
  competitionKeyBySourceId: Readonly<Record<string, string>>;
  /** Exact source season string -> Tahminsel season key. */
  seasonKeyByCompetitionAndSourceSeason: Readonly<Record<string, string>>;
  /** Exact source team name -> Tahminsel team UUID. No fuzzy/alias matching. */
  teamIdByExactSourceName: Readonly<Record<string, string>>;
}
export interface WorldFootballDatabaseImportResult extends ImportedArchiveObservationResult {
  records: ImportedArchiveMatch[];
  sourceIdentities: ExternalMatchIdentity[];
  rejectedRows: Array<{ row: number; reason: string }>;
}
function blank(reason: string): WorldFootballDatabaseImportResult {
  return { records: [], sourceIdentities: [], observations: [], acceptedRecords: 0,
    rejectedRecords: [], rejectedRows: [{ row: 0, reason }] };
}
function integer(value: string | undefined): number | undefined {
  if (value === undefined || !/^\d+$/.test(value.trim())) return undefined;
  const n = Number(value.trim());
  return Number.isSafeInteger(n) ? n : undefined;
}
function csvCell(cells: string[], indexes: Map<string, number>, key: string): string {
  return cells[indexes.get(key) ?? -1] ?? "";
}
function scorePair(home: string, away: string): { home: number; away: number } | undefined {
  const h = integer(home), a = integer(away);
  return h === undefined || a === undefined ? undefined : { home: h, away: a };
}
function isCc0License(value: string): boolean {
  const compact = value.trim().toLowerCase().replace(/[\s_]/g, "");
  return compact === "cc0-1.0" || compact === "cc01.0" ||
    compact === "cc0-1.0universal" || compact === "cc01.0universal" ||
    compact === "https://creativecommons.org/publicdomain/zero/1.0/";
}

/**
 * Imports the World Football Database openly licensed historical results subset.
 * match_id is scoped to the immutable dataset release because cross-release
 * stability is not promised by the published schema. Team names require exact,
 * curator-maintained mappings. Date-only records are never cross-linked by
 * kickoff fingerprint. The source contains results/HT scores, not match stats.
 */
export function importWorldFootballDatabaseCsv(
  csv: string,
  options: WorldFootballDatabaseImportOptions,
): WorldFootballDatabaseImportResult {
  if (!csv.trim() || !options?.datasetRelease?.trim() ||
      !options.competitionKeyBySourceId || !options.seasonKeyByCompetitionAndSourceSeason ||
      !options.teamIdByExactSourceName) return blank("invalid_csv_or_import_options");
  let rows: string[][];
  try { rows = parseCsvRows(csv); } catch { return blank("malformed_wfd_csv"); }
  const header = rows[0];
  if (!header || rows.length < 2) return blank("wfd_csv_has_no_data_rows");
  const columns = header.map(x => x.trim().replace(/^\uFEFF/, ""));
  if (new Set(columns).size !== columns.length) return blank("duplicate_wfd_headers");
  const indexes = new Map(columns.map((x, i) => [x, i]));
  const required = ["match_id","competition_id","season","date","home_team","away_team","home_goals","away_goals","upstream_source","upstream_source_url","upstream_licence"];
  const missing = required.filter(x => !indexes.has(x));
  if (missing.length) return blank("missing_wfd_columns:" + missing.join(","));

  const records: ImportedArchiveMatch[] = [];
  const sourceIdentities: ExternalMatchIdentity[] = [];
  const rejectedRows: WorldFootballDatabaseImportResult["rejectedRows"] = [];
  const seen = new Set<string>();
  rows.slice(1).forEach((cells, offset) => {
    const row = offset + 2;
    const matchId = csvCell(cells, indexes, "match_id").trim();
    const competitionId = csvCell(cells, indexes, "competition_id").trim();
    const sourceSeason = csvCell(cells, indexes, "season").trim();
    const date = csvCell(cells, indexes, "date").trim();
    const homeName = csvCell(cells, indexes, "home_team").trim();
    const awayName = csvCell(cells, indexes, "away_team").trim();
    const homeTeamId = options.teamIdByExactSourceName[homeName];
    const awayTeamId = options.teamIdByExactSourceName[awayName];
    const competitionKey = options.competitionKeyBySourceId[competitionId];
    const seasonKey = options.seasonKeyByCompetitionAndSourceSeason[competitionId + "::" + sourceSeason];
    const fullTimeScore = scorePair(csvCell(cells, indexes, "home_goals"), csvCell(cells, indexes, "away_goals"));
    const upstreamSource = csvCell(cells, indexes, "upstream_source").trim();
    const upstreamSourceUrl = csvCell(cells, indexes, "upstream_source_url").trim();
    const upstreamLicence = csvCell(cells, indexes, "upstream_licence").trim();
    const validUpstreamEvidence = Boolean(upstreamSource) &&
      /^https:\/\/[^\s]+$/i.test(upstreamSourceUrl) && isCc0License(upstreamLicence);
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date + "T00:00:00Z"));
    if (!matchId || !competitionId || !sourceSeason || !homeTeamId || !awayTeamId ||
        homeTeamId === awayTeamId || !competitionKey || !seasonKey || !validDate || !fullTimeScore || !validUpstreamEvidence) {
      rejectedRows.push({ row, reason: "unresolved_mapping_result_or_cc0_provenance" });
      return;
    }
    const scopedMatchKey = competitionId + "::" + matchId;
    if (seen.has(scopedMatchKey)) {
      rejectedRows.push({ row, reason: "duplicate_match_id_within_competition_release" });
      return;
    }
    seen.add(scopedMatchKey);
    const htHomeRaw = csvCell(cells, indexes, "ht_home_goals");
    const htAwayRaw = csvCell(cells, indexes, "ht_away_goals");
    const halfTimeScore = htHomeRaw.trim() === "" && htAwayRaw.trim() === ""
      ? undefined : scorePair(htHomeRaw, htAwayRaw);
    if ((htHomeRaw.trim() !== "" || htAwayRaw.trim() !== "") &&
        (!halfTimeScore || halfTimeScore.home > fullTimeScore.home || halfTimeScore.away > fullTimeScore.away)) {
      rejectedRows.push({ row, reason: "inconsistent_half_time_score" });
      return;
    }
    records.push({
      sourceId: "world-football-database@release:" + options.datasetRelease.trim() + ":competition:" + competitionId,
      sourceEventId: matchId,
      sourceEventIdKind: "provider",
      matchId,
      playedAt: date,
      homeTeamId,
      awayTeamId,
      fullTimeScore,
      ...(halfTimeScore ? { halfTimeScore } : {}),
    });
    sourceIdentities.push({
      provider: "world-football-database",
      providerMatchId: matchId,
      providerMatchIdKind: "provider",
      providerScope: "release:" + options.datasetRelease.trim() + ":competition:" + competitionId,
      sourceVersion: options.datasetRelease.trim(),
      providerCompetitionId: competitionId,
      providerSeasonId: sourceSeason,
      providerHomeTeamId: homeName,
      providerAwayTeamId: awayName,
      evidence: {
        upstreamSource,
        upstreamSourceUrl,
        upstreamLicence,
        notes: csvCell(cells, indexes, "notes").trim() || null,
      },
      competitionKey,
      seasonKey,
      homeTeamId,
      awayTeamId,
      kickoffPrecision: "date_only",
    });
  });
  const mapped = mapImportedArchiveToObservations(records);
  return { records, sourceIdentities, observations: mapped.observations,
    acceptedRecords: mapped.acceptedRecords, rejectedRecords: mapped.rejectedRecords, rejectedRows };
}
