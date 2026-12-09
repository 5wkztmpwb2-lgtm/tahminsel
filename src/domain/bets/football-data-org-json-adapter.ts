import {
  mapImportedArchiveToObservations,
  type ImportedArchiveMatch,
  type ImportedArchiveObservationResult,
} from "./imported-archive-observation-adapter.js";
import type { ExternalMatchIdentity } from "./match-identity-registry.js";

export interface FootballDataOrgImportOptions {
  /** Exact football-data.org competition ID -> Tahminsel competition key. */
  competitionKeyBySourceId: Readonly<Record<string, string>>;
  /** Exact competitionId:seasonId -> Tahminsel season key. */
  seasonKeyByCompetitionAndSeason: Readonly<Record<string, string>>;
  /** Exact football-data.org team ID -> Tahminsel team UUID. */
  teamIdBySourceTeamId: Readonly<Record<string, string>>;
}
export interface FootballDataOrgImportResult extends ImportedArchiveObservationResult {
  records: ImportedArchiveMatch[];
  sourceIdentities: ExternalMatchIdentity[];
  rejectedRows: Array<{ row: number; reason: string }>;
}
interface ScorePair { home?: number | null; away?: number | null; }
interface FootballDataMatch {
  id?: number; utcDate?: string; status?: string;
  competition?: { id?: number } | null; season?: { id?: number } | null;
  homeTeam?: { id?: number } | null; awayTeam?: { id?: number } | null;
  score?: { fullTime?: ScorePair | null; halfTime?: ScorePair | null } | null;
}
function empty(reason: string): FootballDataOrgImportResult {
  return { records: [], sourceIdentities: [], observations: [], acceptedRecords: 0,
    rejectedRecords: [], rejectedRows: [{ row: 0, reason }] };
}
function positiveId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
function goals(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function pair(value: ScorePair | null | undefined): value is { home: number; away: number } {
  return Boolean(value && goals(value.home) && goals(value.away));
}
/** Imports already-fetched football-data.org v4 JSON. No API call or credential use occurs here. */
export function importFootballDataOrgMatches(payload: unknown, options: FootballDataOrgImportOptions): FootballDataOrgImportResult {
  if (!payload || typeof payload !== "object" || !Array.isArray((payload as { matches?: unknown }).matches) ||
      !options?.competitionKeyBySourceId || !options.seasonKeyByCompetitionAndSeason || !options.teamIdBySourceTeamId) {
    return empty("invalid_football_data_org_payload_or_options");
  }
  const matches = (payload as { matches: unknown[] }).matches;
  const records: ImportedArchiveMatch[] = [], sourceIdentities: ExternalMatchIdentity[] = [];
  const rejectedRows: FootballDataOrgImportResult["rejectedRows"] = [], seen = new Set<string>();
  matches.forEach((raw, index) => {
    const match = raw as FootballDataMatch, row = index + 1;
    if (!match || typeof match !== "object" || !positiveId(match.id) ||
        !positiveId(match.competition?.id) || !positiveId(match.season?.id) ||
        !positiveId(match.homeTeam?.id) || !positiveId(match.awayTeam?.id) ||
        !match.utcDate || !Number.isFinite(Date.parse(match.utcDate)) ||
        !["FINISHED", "AET", "PEN"].includes(match.status ?? "") || !pair(match.score?.fullTime)) {
      rejectedRows.push({ row, reason: "missing_identity_utc_finished_status_or_full_time_score" }); return;
    }
    const competitionId = String(match.competition.id), seasonId = String(match.season.id);
    const scope = competitionId + ":" + seasonId;
    const homeSourceTeamId = String(match.homeTeam.id), awaySourceTeamId = String(match.awayTeam.id);
    const homeTeamId = options.teamIdBySourceTeamId[homeSourceTeamId], awayTeamId = options.teamIdBySourceTeamId[awaySourceTeamId];
    const competitionKey = options.competitionKeyBySourceId[competitionId];
    const seasonKey = options.seasonKeyByCompetitionAndSeason[scope];
    if (!homeTeamId || !awayTeamId || homeTeamId === awayTeamId || !competitionKey || !seasonKey) {
      rejectedRows.push({ row, reason: "unresolved_exact_team_competition_or_season_mapping" }); return;
    }
    const sourceKey = scope + ":" + String(match.id);
    if (seen.has(sourceKey)) { rejectedRows.push({ row, reason: "duplicate_match_id_within_competition_season" }); return; }
    seen.add(sourceKey);
    const kickoff = new Date(match.utcDate).toISOString();
    const fullTime = match.score!.fullTime!;
    const halfTimeRaw = match.score?.halfTime;
    const halfTime = pair(halfTimeRaw) ? halfTimeRaw : undefined;
    if (halfTime && (halfTime.home > fullTime.home! || halfTime.away > fullTime.away!)) {
      rejectedRows.push({ row, reason: "half_time_score_exceeds_full_time_score" }); return;
    }
    records.push({
      sourceId: "football-data.org@" + scope, sourceEventId: String(match.id), sourceEventIdKind: "provider",
      matchId: String(match.id), playedAt: kickoff, homeTeamId, awayTeamId,
      fullTimeScore: { home: fullTime.home!, away: fullTime.away! },
      ...(halfTime ? { halfTimeScore: { home: halfTime.home, away: halfTime.away } } : {}),
    });
    sourceIdentities.push({
      provider: "football-data.org", providerMatchId: String(match.id), providerMatchIdKind: "provider",
      providerScope: scope, providerCompetitionId: competitionId, providerSeasonId: seasonId,
      providerHomeTeamId: homeSourceTeamId, providerAwayTeamId: awaySourceTeamId,
      competitionKey, seasonKey, homeTeamId, awayTeamId, kickoffAt: kickoff, kickoffPrecision: "exact",
      evidence: { status: match.status ?? null },
    });
  });
  const mapped = mapImportedArchiveToObservations(records);
  return { records, sourceIdentities, observations: mapped.observations,
    acceptedRecords: mapped.acceptedRecords, rejectedRecords: mapped.rejectedRecords, rejectedRows };
}
