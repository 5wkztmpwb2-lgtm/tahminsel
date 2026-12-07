import type { SharedExpertBotInput, ExpertDataObservation } from "../engines/bot-contracts.js";
import { INITIAL_MARKET_CATALOG } from "./catalog.js";
import { isRuntimeIssuedMeaningSelection } from "../engines/meaning-verified-selection.js";
import { readBsdArchiveObservationPage } from "./bsd-archive-observation-reader.js";
import type { BsdPostgresExecutor } from "./bsd-postgres-archive-persistence.js";

export interface BsdArchiveMatchLoadOptions {
  pageSize?: number; maxPages?: number; checkedAt?: string;
  /** Read older seasons from the same league while preserving team and pre-kickoff filters. */
  includePriorSeasons?: boolean;
}
export interface BsdArchiveMatchLoadResult {
  input: SharedExpertBotInput; scannedRecords: number; mappedRecords: number;
  rejectedRecords: number; attachedObservations: number; nextOffset: number | null;
}
/** Read-only history attachment. Never calls BSD API, writes archive rows or elevates source authority. */
export async function attachBsdArchiveObservations(
  executor: Pick<BsdPostgresExecutor, "query">,
  input: SharedExpertBotInput,
  options: BsdArchiveMatchLoadOptions = {},
): Promise<BsdArchiveMatchLoadResult> {
  const pageSize = options.pageSize ?? 200, maxPages = options.maxPages ?? 5;
  const checkedAt = options.checkedAt ?? new Date().toISOString();
  const kickoffMs = Date.parse(input.match.kickoffAt), checkedAtMs = Date.parse(checkedAt);
  const leagueId = input.match.competitionId;
  if (!Number.isFinite(kickoffMs)) throw new Error("Target match kickoffAt must be a valid date");
  if (!Number.isFinite(checkedAtMs)) throw new Error("BSD archive checkedAt must be a valid date");
  if (!/^\d+$/.test(leagueId) || !Number.isSafeInteger(Number(leagueId)) || Number(leagueId) <= 0)
    throw new Error("Target match competitionId must contain a safe positive BSD numeric league_id");
  const homeTeamId = input.match.homeTeamId, awayTeamId = input.match.awayTeamId;
  const playerMarketIds = new Set(INITIAL_MARKET_CATALOG.filter(market => market.family === "player_stats").map(market => market.id));
  const selectedPlayerIds = new Set(input.selections
    .filter(selection => isRuntimeIssuedMeaningSelection(selection) && playerMarketIds.has(selection.marketId))
    .map(selection => selection.selectionId));
  if (!/^\d+$/.test(homeTeamId) || !Number.isSafeInteger(Number(homeTeamId)) || Number(homeTeamId) <= 0 ||
      !/^\d+$/.test(awayTeamId) || !Number.isSafeInteger(Number(awayTeamId)) || Number(awayTeamId) <= 0 ||
      homeTeamId === awayTeamId)
    throw new Error("Target match homeTeamId and awayTeamId must be distinct positive BSD numeric team IDs");
  if (input.match.seasonId === undefined || !/^\d+$/.test(input.match.seasonId) ||
      !Number.isSafeInteger(Number(input.match.seasonId)) || Number(input.match.seasonId) <= 0)
    throw new Error("Target match seasonId must be a positive numeric BSD season ID; cross-season archive reads are disabled");
  if (!Number.isSafeInteger(maxPages) || maxPages < 1 || maxPages > 25) throw new Error("BSD archive maxPages must be between 1 and 25");
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 5000) throw new Error("BSD archive pageSize must be between 1 and 5000");

  const observations: ExpertDataObservation[] = [];
  let scannedRecords = 0, mappedRecords = 0, rejectedRecords = 0, nextOffset: number | null = 0;
  for (let page = 0; page < maxPages && nextOffset !== null; page++) {
    const result = await readBsdArchiveObservationPage(executor, {
      leagueId, seasonId: input.match.seasonId!,
      limit: pageSize, offset: nextOffset,
      includePriorSeasons: options.includePriorSeasons === true,
    });
    scannedRecords += result.scannedRecords; mappedRecords += result.mappedRecords;
    rejectedRecords += result.rejectedRecords; nextOffset = result.nextOffset;
    for (const observation of result.observations) {
      const at = Date.parse(observation.observedAt);
      const isSelectedPlayerObservation =
        (observation.metric.startsWith("player_") || observation.metric === "goalkeeper_saves") &&
        selectedPlayerIds.has(observation.subjectId);
      const belongsToTargetTeams = observation.subjectId === input.match.homeTeamId ||
        observation.subjectId === input.match.awayTeamId || isSelectedPlayerObservation;
      if (!belongsToTargetTeams || observation.matchId === input.match.matchId ||
          !Number.isFinite(at) || at >= kickoffMs || at > checkedAtMs) continue;
      observations.push(observation);
    }
  }
  const seenObservationIds = new Set(input.observations.map(item => item.observationId));
  const attached: ExpertDataObservation[] = [];
  for (const observation of observations) {
    if (seenObservationIds.has(observation.observationId)) continue;
    seenObservationIds.add(observation.observationId);
    attached.push(observation);
  }
  const hasBsdArchiveObservations = attached.length > 0 || input.observations.some(item => item.sourceId === "bsd-archive");
  const archiveSource = {
    sourceId: "bsd-archive" as const,
    status: hasBsdArchiveObservations ? "available" as const : "unavailable" as const,
    checkedAt: new Date(checkedAt).toISOString(),
  };
  const sources = [...input.sources.filter(source => source.sourceId !== "bsd-archive"), archiveSource];
  return {
    input: { ...input, observations: [...input.observations, ...attached], sources },
    scannedRecords, mappedRecords, rejectedRecords, attachedObservations: attached.length, nextOffset,
  };
}
