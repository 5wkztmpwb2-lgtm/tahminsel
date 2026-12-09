import {
  mapImportedArchiveToObservations,
  type ImportedArchiveMatch,
  type ImportedArchiveObservationResult,
} from "./imported-archive-observation-adapter.js";
import type { ExternalMatchIdentity } from "./match-identity-registry.js";

export interface StatsBombOpenDataImportOptions {
  datasetCommit: string;
  competitionKeyBySourceId: Readonly<Record<string, string>>;
  seasonKeyByCompetitionAndSeason: Readonly<Record<string, string>>;
  teamIdBySourceTeamId: Readonly<Record<string, string>>;
}
export interface StatsBombOpenDataImportResult extends ImportedArchiveObservationResult {
  records: ImportedArchiveMatch[];
  sourceIdentities: ExternalMatchIdentity[];
  rejectedRows: Array<{ row: number; reason: string }>;
}
interface StatsBombMatch {
  match_id?: number; match_date?: string; kick_off?: string | null;
  home_team?: { home_team_id?: number } | null;
  away_team?: { away_team_id?: number } | null;
  competition?: { competition_id?: number } | null;
  season?: { season_id?: number } | null;
  home_score?: number | null; away_score?: number | null;
}
function empty(reason: string): StatsBombOpenDataImportResult {
  return { records: [], sourceIdentities: [], observations: [], acceptedRecords: 0,
    rejectedRecords: [], rejectedRows: [{ row: 0, reason }] };
}
function id(value: unknown): value is number { return typeof value === "number" && Number.isSafeInteger(value) && value > 0; }
function score(value: unknown): value is number { return typeof value === "number" && Number.isSafeInteger(value) && value >= 0; }
function validDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value + "T00:00:00Z"));
}
/** Imports match metadata only. kick_off has no established timezone, so IDs stay date-only and never cross-link automatically. */
export function importStatsBombOpenDataMatches(payload: unknown, options: StatsBombOpenDataImportOptions): StatsBombOpenDataImportResult {
  if (!Array.isArray(payload) || !options?.datasetCommit?.trim() || !options.competitionKeyBySourceId ||
      !options.seasonKeyByCompetitionAndSeason || !options.teamIdBySourceTeamId) return empty("invalid_payload_or_import_options");
  const records: ImportedArchiveMatch[] = [], sourceIdentities: ExternalMatchIdentity[] = [];
  const rejectedRows: StatsBombOpenDataImportResult["rejectedRows"] = [], seen = new Set<string>();
  payload.forEach((raw, index) => {
    const match = raw as StatsBombMatch, row = index + 1;
    if (!match || typeof match !== "object" || !id(match.match_id) || !id(match.competition?.competition_id) ||
        !id(match.season?.season_id) || !id(match.home_team?.home_team_id) || !id(match.away_team?.away_team_id) ||
        !validDate(match.match_date) || !score(match.home_score) || !score(match.away_score)) {
      rejectedRows.push({ row, reason: "missing_stable_ids_date_or_completed_score" }); return;
    }
    const competitionId = String(match.competition.competition_id), seasonId = String(match.season.season_id);
    const scope = competitionId + ":" + seasonId;
    const homeSourceTeamId = String(match.home_team.home_team_id), awaySourceTeamId = String(match.away_team.away_team_id);
    const homeTeamId = options.teamIdBySourceTeamId[homeSourceTeamId], awayTeamId = options.teamIdBySourceTeamId[awaySourceTeamId];
    const competitionKey = options.competitionKeyBySourceId[competitionId];
    const seasonKey = options.seasonKeyByCompetitionAndSeason[scope];
    if (!homeTeamId || !awayTeamId || homeTeamId === awayTeamId || !competitionKey || !seasonKey) {
      rejectedRows.push({ row, reason: "unresolved_exact_team_competition_or_season_mapping" }); return;
    }
    const sourceKey = scope + ":" + String(match.match_id);
    if (seen.has(sourceKey)) { rejectedRows.push({ row, reason: "duplicate_match_id_within_competition_season" }); return; }
    seen.add(sourceKey);
    records.push({
      sourceId: "statsbomb@" + scope, sourceEventId: String(match.match_id), sourceEventIdKind: "provider",
      matchId: String(match.match_id), playedAt: match.match_date, homeTeamId, awayTeamId,
      fullTimeScore: { home: match.home_score, away: match.away_score },
    });
    sourceIdentities.push({
      provider: "statsbomb", providerMatchId: String(match.match_id), providerMatchIdKind: "provider",
      providerScope: scope, sourceVersion: options.datasetCommit.trim(),
      providerCompetitionId: competitionId, providerSeasonId: seasonId,
      providerHomeTeamId: homeSourceTeamId, providerAwayTeamId: awaySourceTeamId,
      competitionKey, seasonKey, homeTeamId, awayTeamId, kickoffPrecision: "date_only",
      evidence: { matchDate: match.match_date, kickOffLocal: match.kick_off ?? null },
    });
  });
  const mapped = mapImportedArchiveToObservations(records);
  return { records, sourceIdentities, observations: mapped.observations,
    acceptedRecords: mapped.acceptedRecords, rejectedRecords: mapped.rejectedRecords, rejectedRows };
}
