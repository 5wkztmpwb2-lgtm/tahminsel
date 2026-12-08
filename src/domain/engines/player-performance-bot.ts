import { isRuntimeIssuedMeaningSelection } from "./meaning-verified-selection.js";
import { INITIAL_MARKET_CATALOG } from "../bets/catalog.js";
import { meaningSelectionIdentityFields, meaningSelectionIdentityKey, validateExpertBotOutput, type ExpertBotOutput, type ExpertForecast, type SharedExpertBotInput, type ExpertDataObservation, type MeaningSelectionIdentityFields } from "./bot-contracts.js";

/** Canonical player-market to player-observation metric contract. */
export const PLAYER_MARKET_METRICS: Readonly<Record<string, string>> = {
  "player-to-score": "player_goals",
  "player-first-goalscorer": "player_goals",
  "player-last-goalscorer": "player_goals",
  "player-shots": "player_shots",
  "player-shots-on-target": "player_shots_on_target",
  "player-goalkeeper-saves": "goalkeeper_saves",
  "player-passes": "player_passes",
  "player-passes-completed": "player_passes_completed",
  "player-tackles": "player_tackles",
  "player-fouls-committed": "player_fouls_committed",
  "player-fouls-won": "player_fouls_won",
  "player-offside": "player_offsides",
  "player-to-assist": "player_assists",
};

export interface PlayerPerformancePrediction {
  probability: number;
  confidence: "low" | "medium" | "high";
  rationaleCodes: readonly string[];
  evidenceIds: readonly string[];
}
export interface PlayerPerformanceModel {
  modelId: string;
  modelVersion: string;
  calibrationStatus: "validated" | "experimental" | "unavailable";
  supportedMarketIds: readonly string[];
  predict(context: {
    match: SharedExpertBotInput["match"];
    selection: SharedExpertBotInput["selections"][number];
    playerId: string;
    observations: readonly ExpertDataObservation[];
  }): PlayerPerformancePrediction | null;
}
export interface VerifiedMatchSquad {
  /** Must identify this exact fixture; a club's squad from another match is not reusable. */
  matchId: string;
  teamId: string;
  playerIds: readonly string[];
  /** Exact official match-squad names paired with stable player IDs. */
  players?: readonly { playerId: string; name: string }[];
  sourceId: string;
  checkedAt: string;
  status: "confirmed";
  authority: "official";
}
export interface PlayerPerformanceBotOptions {
  generatedAt: string;
  /** Official, match-specific squads; player IDs are never inferred from team IDs. */
  squads?: readonly VerifiedMatchSquad[];
  model?: PlayerPerformanceModel;
}
function skipped(input: SharedExpertBotInput, generatedAt: string, reason: string): ExpertBotOutput {
  return { contractVersion: "1", botId: "player-performance", matchId: input.match.matchId,
    generatedAt, status: "skipped", reason, forecasts: [], warnings: ["player_data_not_prediction_ready"] };
}
function blocked(selection: MeaningSelectionIdentityFields, reason: string): ExpertForecast {
  return { ...meaningSelectionIdentityFields(selection), status: "blocked", rationaleCodes: [], sourceIds: [], evidenceIds: [], blockedReason: reason };
}
function insufficient(selection: MeaningSelectionIdentityFields, reason: string): ExpertForecast {
  return { ...meaningSelectionIdentityFields(selection), status: "insufficient_data", rationaleCodes: [reason], sourceIds: [], evidenceIds: [] };
}
function normalizePlayerName(value: string): string {
  return value.toLocaleLowerCase("tr-TR").normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
function playerNameKeys(value: string): Set<string> {
  const variants = [value];
  const comma = value.split(",");
  if (comma.length === 2) variants.push(comma[1] + " " + comma[0]);
  return new Set(variants.map(normalizePlayerName).filter(Boolean));
}
function resolvePlayerId(selection: MeaningSelectionIdentityFields, squads: readonly VerifiedMatchSquad[]): string | undefined {
  if (!selection.participantName) return squads.some(squad => squad.playerIds.includes(selection.selectionId)) ? selection.selectionId : undefined;
  const wanted = playerNameKeys(selection.participantName);
  const matches = squads.flatMap(squad => (squad.players ?? [])
    .filter(player => squad.playerIds.includes(player.playerId) && [...playerNameKeys(player.name)].some(name => wanted.has(name)))
    .map(player => player.playerId));
  const unique = [...new Set(matches)];
  return unique.length === 1 ? unique[0] : undefined;
}

function verifiedPlayerRows(input: SharedExpertBotInput, generatedAt: string): ExpertDataObservation[] {
  const kickoff = Date.parse(input.match.kickoffAt), generated = Date.parse(generatedAt);
  const sourceCounts = new Map<string, number>();
  for (const source of input.sources) sourceCounts.set(source.sourceId, (sourceCounts.get(source.sourceId) ?? 0) + 1);
  const healthy = new Set(input.sources.filter(source =>
    source.status === "available" && sourceCounts.get(source.sourceId) === 1 &&
    Number.isFinite(Date.parse(source.checkedAt)) && Date.parse(source.checkedAt) <= generated
  ).map(source => source.sourceId));
  const rows = input.observations.filter(row => {
    const observed = Date.parse(row.observedAt);
    const playerMetric = row.metric.startsWith("player_") || row.metric === "goalkeeper_saves";
    return playerMetric && row.matchId.trim() !== "" && row.matchId !== input.match.matchId &&
      row.subjectId.trim() !== "" && row.subjectId !== input.match.homeTeamId && row.subjectId !== input.match.awayTeamId &&
      row.authority === "official" && row.completeness === "complete" &&
      Number.isFinite(row.value) && row.value >= 0 && Number.isFinite(kickoff) &&
      Number.isFinite(generated) && Number.isFinite(observed) && observed < kickoff && observed <= generated &&
      row.sourceId.trim() !== "" && healthy.has(row.sourceId) && row.evidenceId.trim() !== "" &&
      row.observationId.trim() !== "" && row.metricDefinitionId.trim() !== "" && row.unit.trim() !== "";
  });
  const evidenceCounts = new Map<string, number>(), observationCounts = new Map<string, number>();
  for (const row of rows) {
    evidenceCounts.set(row.evidenceId, (evidenceCounts.get(row.evidenceId) ?? 0) + 1);
    observationCounts.set(row.observationId, (observationCounts.get(row.observationId) ?? 0) + 1);
  }
  return rows.filter(row => evidenceCounts.get(row.evidenceId) === 1 && observationCounts.get(row.observationId) === 1);
}

/** Player-only evidence boundary; team observations are never borrowed. */
export function runPlayerPerformanceBot(input: SharedExpertBotInput, options: PlayerPerformanceBotOptions): ExpertBotOutput {
  const playerMarketIds = new Set(INITIAL_MARKET_CATALOG.filter(market => market.family === "player_stats").map(market => market.id));
  const selections = input.selections.filter(selection => playerMarketIds.has(selection.marketId));
  if (selections.some(selection => !isRuntimeIssuedMeaningSelection(selection))) {
    return { contractVersion: "1", botId: "player-performance", matchId: input.match.matchId,
      generatedAt: options.generatedAt, status: "blocked",
      forecasts: selections.map(selection => blocked(selection, "selection_not_runtime_issued")),
      warnings: ["meaning_selection_provenance_failed"] };
  }
  if (selections.length === 0) return skipped(input, options.generatedAt, "no_supported_player_markets");
  const mappedSelections = selections.filter(selection => Object.prototype.hasOwnProperty.call(PLAYER_MARKET_METRICS, selection.marketId));
  if (mappedSelections.length === 0) return skipped(input, options.generatedAt, "player_market_metric_mapping_missing");
  const generatedMs = Date.parse(options.generatedAt);
  const sourceCounts = new Map<string, number>();
  for (const source of input.sources) sourceCounts.set(source.sourceId, (sourceCounts.get(source.sourceId) ?? 0) + 1);
  const validSquads = (options.squads ?? []).filter(squad => {
    const checked = Date.parse(squad.checkedAt);
    const source = input.sources.find(item => item.sourceId === squad.sourceId);
    return squad.matchId === input.match.matchId &&
      squad.status === "confirmed" && squad.authority === "official" &&
      [input.match.homeTeamId, input.match.awayTeamId].includes(squad.teamId) &&
      squad.playerIds.length > 0 && new Set(squad.playerIds).size === squad.playerIds.length &&
      squad.playerIds.every(id => typeof id === "string" && id.trim().length > 0) &&
      (squad.players === undefined || (Array.isArray(squad.players) &&
        squad.players.every(player => player && typeof player.playerId === "string" && player.playerId.trim().length > 0 &&
          typeof player.name === "string" && player.name.trim().length > 0 && squad.playerIds.includes(player.playerId)) &&
        new Set(squad.players.map(player => player.playerId)).size === squad.players.length)) &&
      Number.isFinite(checked) && checked <= generatedMs &&
      sourceCounts.get(squad.sourceId) === 1 && source?.status === "available" &&
      Number.isFinite(Date.parse(source.checkedAt)) && Date.parse(source.checkedAt) <= generatedMs;
  });
  const squadTeamCounts = new Map<string, number>();
  const squadPlayerCounts = new Map<string, number>();
  for (const squad of validSquads) {
    squadTeamCounts.set(squad.teamId, (squadTeamCounts.get(squad.teamId) ?? 0) + 1);
    for (const playerId of squad.playerIds) {
      squadPlayerCounts.set(playerId, (squadPlayerCounts.get(playerId) ?? 0) + 1);
    }
  }
  const duplicateTeamSquads = [...squadTeamCounts.values()].some(count => count !== 1);
  if (validSquads.length === 0 || duplicateTeamSquads) return skipped(input, options.generatedAt, "selected_player_not_in_verified_match_squad");
  const playerIdBySelection = new Map(mappedSelections.map(selection => [meaningSelectionIdentityKey(selection), resolvePlayerId(selection, validSquads)] as const));
  const selectedPlayerIds = [...new Set([...playerIdBySelection.values()].filter((id): id is string => Boolean(id)))];
  if (selectedPlayerIds.length === 0 || selectedPlayerIds.some(id => squadPlayerCounts.get(id) !== 1)) {
    return skipped(input, options.generatedAt, "selected_player_not_in_verified_match_squad");
  }
  const rows = verifiedPlayerRows(input, options.generatedAt);
  const hasSelectedPlayerMetricEvidence = mappedSelections.some(selection => {
    const metric = PLAYER_MARKET_METRICS[selection.marketId];
    const playerId = playerIdBySelection.get(meaningSelectionIdentityKey(selection));
    return Boolean(metric && playerId && rows.some(row => row.metric === metric && row.subjectId === playerId));
  });
  if (!hasSelectedPlayerMetricEvidence) {
    return skipped(input, options.generatedAt, "verified_selected_player_metric_unavailable");
  }
  const model = options.model;
  if (!model || model.calibrationStatus !== "validated") {
    return skipped(input, options.generatedAt, model ? "player_model_not_validated" : "validated_player_model_unavailable");
  }
  const forecasts: ExpertForecast[] = [];
  for (const selection of selections) {
    const metric = PLAYER_MARKET_METRICS[selection.marketId];
    if (!metric) {
      forecasts.push(insufficient(selection, "player_market_metric_mapping_missing"));
      continue;
    }
    const playerId = playerIdBySelection.get(meaningSelectionIdentityKey(selection));
    if (!playerId) {
      forecasts.push(insufficient(selection, "selected_player_not_in_verified_match_squad"));
      continue;
    }
    // Resolve the source player name only through the official match roster.
    const marketRows = rows.filter(row => row.metric === metric && row.subjectId === playerId);
    if (!marketRows.length) {
      forecasts.push(insufficient(selection, "verified_selected_player_metric_unavailable"));
      continue;
    }
    if (!model.supportedMarketIds.includes(selection.marketId)) {
      forecasts.push(insufficient(selection, "player_market_not_supported_by_model"));
      continue;
    }
    const playerRows = marketRows;
    let prediction: PlayerPerformancePrediction | null;
    try { prediction = model.predict({ match: input.match, selection, playerId, observations: playerRows }); }
    catch { forecasts.push(blocked(selection, "player_model_execution_failed")); continue; }
    if (!prediction) {
      forecasts.push(insufficient(selection, "player_model_declined_insufficient_features"));
      continue;
    }
    const allowed = new Set(playerRows.map(row => row.evidenceId));
    const evidenceIds = [...new Set(prediction.evidenceIds)];
    if (!evidenceIds.length || evidenceIds.some(id => !allowed.has(id))) {
      forecasts.push(blocked(selection, "player_model_evidence_not_in_input"));
      continue;
    }
    const cited = playerRows.filter(row => evidenceIds.includes(row.evidenceId));
    forecasts.push({ ...meaningSelectionIdentityFields(selection), status: "priced",
      probability: prediction.probability, confidence: prediction.confidence, rationaleCodes: prediction.rationaleCodes,
      sourceIds: [...new Set(cited.map(row => row.sourceId))], evidenceIds });
  }
  // No player selection is prediction-ready when every market is unsupported,
  // missing usable features, or otherwise has insufficient data. Preserve
  // blocked results: they represent security/provenance failures, not skips.
  if (forecasts.length > 0 && forecasts.every(row => row.status === "insufficient_data")) {
    const reason = forecasts[0]?.rationaleCodes[0] ?? "no_eligible_verified_player_markets";
    return skipped(input, options.generatedAt, reason);
  }
  const status = forecasts.every(row => row.status === "priced") ? "complete"
    : forecasts.every(row => row.status === "blocked") ? "blocked" : "partial";
  const output: ExpertBotOutput = { contractVersion: "1", botId: "player-performance", matchId: input.match.matchId,
    generatedAt: options.generatedAt, status, forecasts, warnings: [`model:${model.modelId}@${model.modelVersion}`] };
  const validation = validateExpertBotOutput(input, output);
  if (validation.valid) return output;
  return { contractVersion: "1", botId: "player-performance", matchId: input.match.matchId, generatedAt: options.generatedAt,
    status: "blocked", forecasts: forecasts.map(row => blocked(row, validation.errors.join(","))),
    warnings: ["engine_output_validation_failed"] };
}
