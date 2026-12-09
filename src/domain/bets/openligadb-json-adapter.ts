import {
  mapImportedArchiveToObservations,
  type ImportedArchiveMatch,
  type ImportedArchiveObservationResult,
} from "./imported-archive-observation-adapter.js";
import type { ExternalMatchIdentity } from "./match-identity-registry.js";

export interface OpenLigaDbImportOptions {
  /** Exact source teamId -> Tahminsel team UUID mapping. */
  teamIdBySourceTeamId: Readonly<Record<string, string>>;
  /** Exact leagueShortcut -> Tahminsel competition key. */
  competitionKeyByLeagueShortcut: Readonly<Record<string, string>>;
  /** Exact leagueShortcut:leagueSeason -> Tahminsel season key. */
  seasonKeyByLeagueAndSeason: Readonly<Record<string, string>>;
}
export interface OpenLigaDbImportResult extends ImportedArchiveObservationResult {
  records: ImportedArchiveMatch[];
  sourceIdentities: ExternalMatchIdentity[];
  rejectedRows: Array<{ row: number; reason: string }>;
}
interface OpenLigaDbResult { resultTypeID?: number; pointsTeam1?: number; pointsTeam2?: number; }
interface OpenLigaDbTeam { teamId?: number; }
interface OpenLigaDbMatch {
  matchID?: number; leagueId?: number; leagueShortcut?: string; leagueSeason?: number;
  matchDateTimeUTC?: string | null; matchIsFinished?: boolean;
  team1?: OpenLigaDbTeam | null; team2?: OpenLigaDbTeam | null;
  matchResults?: OpenLigaDbResult[] | null;
}
function empty(reason: string): OpenLigaDbImportResult {
  return { records: [], sourceIdentities: [], observations: [], acceptedRecords: 0,
    rejectedRecords: [], rejectedRows: [{ row: 0, reason }] };
}
function validId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
function validScore(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/**
 * Imports already-retrieved OpenLigaDB JSON. No HTTP request is performed.
 * The external matchID is scoped by league shortcut + season. Exact source
 * team IDs are required. Final/half-time results are selected by resultTypeID,
 * not array order. Unfinished fixtures are ignored, never converted to 0-0.
 */
export function importOpenLigaDbMatches(
  payload: unknown,
  options: OpenLigaDbImportOptions,
): OpenLigaDbImportResult {
  if (!Array.isArray(payload) || !options?.teamIdBySourceTeamId ||
      !options.competitionKeyByLeagueShortcut || !options.seasonKeyByLeagueAndSeason) {
    return empty("invalid_json_array_or_import_options");
  }
  const records: ImportedArchiveMatch[] = [];
  const sourceIdentities: ExternalMatchIdentity[] = [];
  const rejectedRows: OpenLigaDbImportResult["rejectedRows"] = [];
  const seen = new Set<string>();
  payload.forEach((raw, index) => {
    const match = raw as OpenLigaDbMatch;
    const row = index + 1;
    if (!match || typeof match !== "object" || !validId(match.matchID) ||
        !validId(match.team1?.teamId) || !validId(match.team2?.teamId) ||
        !Number.isSafeInteger(match.leagueSeason) || !match.leagueShortcut?.trim() ||
        match.matchIsFinished !== true) {
      rejectedRows.push({ row, reason: "invalid_identity_or_match_not_finished" });
      return;
    }
    const leagueShortcut = match.leagueShortcut.trim();
    const seasonScope = leagueShortcut + ":" + String(match.leagueSeason);
    const homeTeamId = options.teamIdBySourceTeamId[String(match.team1.teamId)];
    const awayTeamId = options.teamIdBySourceTeamId[String(match.team2.teamId)];
    const competitionKey = options.competitionKeyByLeagueShortcut[leagueShortcut];
    const seasonKey = options.seasonKeyByLeagueAndSeason[seasonScope];
    if (!homeTeamId || !awayTeamId || homeTeamId === awayTeamId || !competitionKey || !seasonKey) {
      rejectedRows.push({ row, reason: "unresolved_exact_source_mapping" });
      return;
    }
    const sourceKey = seasonScope + ":" + String(match.matchID);
    if (seen.has(sourceKey)) {
      rejectedRows.push({ row, reason: "duplicate_match_id_within_league_season" });
      return;
    }
    seen.add(sourceKey);
    const results = Array.isArray(match.matchResults) ? match.matchResults : [];
    const fullTime = results.find(result => result?.resultTypeID === 2);
    if (!fullTime || !validScore(fullTime.pointsTeam1) || !validScore(fullTime.pointsTeam2)) {
      rejectedRows.push({ row, reason: "finished_match_missing_explicit_full_time_result" });
      return;
    }
    const halfTime = results.find(result => result?.resultTypeID === 1);
    const hasHalfTime = halfTime && validScore(halfTime.pointsTeam1) && validScore(halfTime.pointsTeam2);
    if (halfTime && !hasHalfTime) {
      rejectedRows.push({ row, reason: "invalid_half_time_result" });
      return;
    }
    const kickoff = match.matchDateTimeUTC && Number.isFinite(Date.parse(match.matchDateTimeUTC))
      ? new Date(match.matchDateTimeUTC).toISOString() : undefined;
    if (!kickoff) {
      rejectedRows.push({ row, reason: "missing_valid_utc_kickoff_timestamp" });
      return;
    }
    records.push({
      sourceId: "openligadb@" + seasonScope,
      sourceEventId: String(match.matchID),
      sourceEventIdKind: "provider",
      matchId: String(match.matchID),
      playedAt: kickoff,
      homeTeamId, awayTeamId,
      fullTimeScore: { home: fullTime.pointsTeam1, away: fullTime.pointsTeam2 },
      ...(hasHalfTime ? { halfTimeScore: { home: halfTime.pointsTeam1 as number, away: halfTime.pointsTeam2 as number } } : {}),
    });
    sourceIdentities.push({
      provider: "openligadb", providerMatchId: String(match.matchID), providerMatchIdKind: "provider", providerScope: seasonScope,
      providerCompetitionId: String(match.leagueId ?? leagueShortcut),
      providerSeasonId: String(match.leagueSeason),
      providerHomeTeamId: String(match.team1.teamId), providerAwayTeamId: String(match.team2.teamId),
      competitionKey, seasonKey, homeTeamId, awayTeamId,
      kickoffAt: kickoff, kickoffPrecision: "exact",
    });
  });
  const mapped = mapImportedArchiveToObservations(records);
  return { records, sourceIdentities, observations: mapped.observations,
    acceptedRecords: mapped.acceptedRecords, rejectedRecords: mapped.rejectedRecords, rejectedRows };
}
