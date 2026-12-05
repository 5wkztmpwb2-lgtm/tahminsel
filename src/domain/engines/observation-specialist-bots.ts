import {
  validateExpertBotOutput,
  type ExpertBotOutput,
  type ExpertBotId,
  type ExpertDataObservation,
  type ExpertForecast,
  type SharedExpertBotInput,
} from "./bot-contracts.js";

export interface ObservationBotPrediction {
  probability: number;
  confidence: "low" | "medium" | "high";
  rationaleCodes: readonly string[];
  evidenceIds: readonly string[];
}

export interface ObservationBotModel {
  modelId: string;
  modelVersion: string;
  calibrationStatus: "validated" | "experimental" | "unavailable";
  supportedMarketIds: readonly string[];
  predict(context: {
    match: SharedExpertBotInput["match"];
    selection: SharedExpertBotInput["selections"][number];
    observations: readonly ExpertDataObservation[];
  }): ObservationBotPrediction | null;
}

export interface ObservationBotOptions {
  generatedAt: string;
  model?: ObservationBotModel;
}

const MATCH_STAT_MARKETS = new Set([
  "total-corners-over-under", "first-half-corners-over-under",
  "first-half-shots-over-under", "total-shots-over-under",
  "total-shots-on-target-over-under", "first-half-shots-on-target-over-under",
  "team-shots", "team-shots-on-target",
  "total-offsides-over-under", "first-half-offsides-over-under",
  "total-fouls", "first-half-fouls-committed", "second-half-fouls-committed",
]);
const PLAYER_MARKETS = new Set([
  "player-goals", "player-assists", "player-shots",
  "player-shots-on-target", "player-passes", "player-tackles",
  "player-cards", "player-offsides", "player-saves",
  "first-goalscorer", "last-goalscorer",
]);

function blocked(marketId: string, selectionId: string, reason: string): ExpertForecast {
  return { marketId, selectionId, status: "blocked", rationaleCodes: [],
    sourceIds: [], evidenceIds: [], blockedReason: reason };
}
function insufficient(marketId: string, selectionId: string, reason: string): ExpertForecast {
  return { marketId, selectionId, status: "insufficient_data",
    rationaleCodes: [reason], sourceIds: [], evidenceIds: [] };
}

const STAT_METRIC_BY_MARKET: Readonly<Record<string, string>> = {
  "total-corners-over-under": "corners",
  "first-half-corners-over-under": "corners",
  "first-half-shots-over-under": "shots",
  "total-shots-over-under": "shots",
  "total-shots-on-target-over-under": "shots_on_target",
  "first-half-shots-on-target-over-under": "shots_on_target",
  "team-shots": "shots",
  "team-shots-on-target": "shots_on_target",
  "total-offsides-over-under": "offsides",
  "first-half-offsides-over-under": "offsides",
  "total-fouls": "fouls",
  "first-half-fouls-committed": "fouls",
  "second-half-fouls-committed": "fouls",
};
const PLAYER_METRIC_BY_MARKET: Readonly<Record<string, string>> = {
  "player-goals": "goals",
  "player-assists": "assists",
  "player-shots": "shots",
  "player-shots-on-target": "shots_on_target",
  "player-passes": "passes",
  "player-tackles": "tackles",
  "player-cards": "cards",
  "player-offsides": "offsides",
  "player-saves": "saves",
  "first-goalscorer": "goals",
  "last-goalscorer": "goals",
};

function periodMatches(selectionPeriod: string, observationPeriod: string): boolean {
  if (selectionPeriod === "first_half") return observationPeriod === "first_half";
  if (selectionPeriod === "second_half") return observationPeriod === "second_half";
  if (selectionPeriod === "full_time") return observationPeriod === "full_time" || observationPeriod === "match";
  return observationPeriod === "full_time" || observationPeriod === "match";
}

function runObservationBot(
  input: SharedExpertBotInput,
  options: ObservationBotOptions,
  botId: ExpertBotId,
  supportedMarkets: ReadonlySet<string>,
  requirePlayerSubject: boolean,
): ExpertBotOutput {
  const forecasts: ExpertForecast[] = [];
  const model = options.model;
  for (const selection of input.selections) {
    if (!supportedMarkets.has(selection.marketId)) continue;
    if (!model || model.calibrationStatus === "unavailable") {
      forecasts.push(insufficient(selection.marketId, selection.selectionId, "validated_model_unavailable"));
      continue;
    }
    if (model.calibrationStatus !== "validated") {
      forecasts.push(blocked(selection.marketId, selection.selectionId, "model_not_calibrated"));
      continue;
    }
    if (!model.supportedMarketIds.includes(selection.marketId)) {
      forecasts.push(blocked(selection.marketId, selection.selectionId, "market_not_supported_by_model"));
      continue;
    }
    const kickoffMs = Date.parse(input.match.kickoffAt);
    const generatedAtMs = Date.parse(options.generatedAt);
    const sourceCounts = new Map<string, number>();
    for (const source of input.sources) {
      sourceCounts.set(source.sourceId, (sourceCounts.get(source.sourceId) ?? 0) + 1);
    }
    const healthySources = new Set(input.sources.filter((source) => {
      const checkedAt = Date.parse(source.checkedAt);
      return source.status === "available" && sourceCounts.get(source.sourceId) === 1 &&
        Number.isFinite(checkedAt) && checkedAt <= generatedAtMs;
    }).map((source) => source.sourceId));
    if (requirePlayerSubject && (!selection.playerSubjectId || !selection.playerSubjectId.trim())) {
      forecasts.push(insufficient(selection.marketId, selection.selectionId, "player_identity_not_verified"));
      continue;
    }
    const expectedMetric = (requirePlayerSubject ? PLAYER_METRIC_BY_MARKET : STAT_METRIC_BY_MARKET)[selection.marketId];
    if (!expectedMetric) {
      forecasts.push(blocked(selection.marketId, selection.selectionId, "market_metric_mapping_missing"));
      continue;
    }
    const observations = input.observations.filter((item) => {
      const observedAt = Date.parse(item.observedAt);
      const validSubject = requirePlayerSubject
        ? item.subjectId.trim().length > 0 &&
          item.subjectId !== input.match.homeTeamId && item.subjectId !== input.match.awayTeamId &&
          item.subjectId === selection.playerSubjectId
        : item.subjectId === input.match.homeTeamId || item.subjectId === input.match.awayTeamId;
      return item.matchId !== input.match.matchId && item.matchId.trim().length > 0 &&
        validSubject && item.metric === expectedMetric && periodMatches(selection.period, item.period) &&
        item.authority === "official" && item.completeness === "complete" &&
        Number.isFinite(item.value) && item.value >= 0 &&
        Number.isFinite(observedAt) && Number.isFinite(kickoffMs) &&
        Number.isFinite(generatedAtMs) && observedAt < kickoffMs && observedAt <= generatedAtMs &&
        item.sourceId.trim().length > 0 && healthySources.has(item.sourceId) &&
        item.evidenceId.trim().length > 0 && item.observationId.trim().length > 0 &&
        item.metricDefinitionId.trim().length > 0 && item.unit.trim().length > 0;
    });
    const evidenceCounts = new Map<string, number>();
    const observationCounts = new Map<string, number>();
    for (const item of observations) {
      evidenceCounts.set(item.evidenceId, (evidenceCounts.get(item.evidenceId) ?? 0) + 1);
      observationCounts.set(item.observationId, (observationCounts.get(item.observationId) ?? 0) + 1);
    }
    const acceptedObservations = observations.filter((item) =>
      evidenceCounts.get(item.evidenceId) === 1 && observationCounts.get(item.observationId) === 1,
    );
    if (acceptedObservations.length === 0) {
      forecasts.push(insufficient(selection.marketId, selection.selectionId, "no_complete_official_observations"));
      continue;
    }
    let prediction: ObservationBotPrediction | null;
    try {
      prediction = model.predict({ match: input.match, selection, observations: acceptedObservations });
    } catch {
      forecasts.push(blocked(selection.marketId, selection.selectionId, "model_execution_failed"));
      continue;
    }
    if (prediction === null) {
      forecasts.push(insufficient(selection.marketId, selection.selectionId, "model_declined_insufficient_features"));
      continue;
    }
    const allowedEvidence = new Set(acceptedObservations.map((item) => item.evidenceId));
    const evidenceIds = [...new Set(prediction.evidenceIds)];
    if (evidenceIds.length === 0 || evidenceIds.some((id) => !allowedEvidence.has(id))) {
      forecasts.push(blocked(selection.marketId, selection.selectionId, "model_evidence_not_in_input"));
      continue;
    }
    const cited = acceptedObservations.filter((item) => evidenceIds.includes(item.evidenceId));
    forecasts.push({
      marketId: selection.marketId, selectionId: selection.selectionId, status: "priced",
      probability: prediction.probability, confidence: prediction.confidence,
      rationaleCodes: prediction.rationaleCodes,
      sourceIds: [...new Set(cited.map((item) => item.sourceId))], evidenceIds,
    });
  }
  const status = forecasts.length === 0 ? "blocked"
    : forecasts.every((item) => item.status === "priced") ? "complete"
    : forecasts.every((item) => item.status === "blocked") ? "blocked" : "partial";
  const output: ExpertBotOutput = {
    contractVersion: "1", botId, matchId: input.match.matchId,
    generatedAt: options.generatedAt, status, forecasts,
    warnings: model ? [`model:${model.modelId}@${model.modelVersion}`] : ["validated_model_unavailable"],
  };
  const validation = validateExpertBotOutput(input, output);
  if (validation.valid) return output;
  return {
    ...output, status: "blocked",
    forecasts: forecasts.map((item) => blocked(item.marketId, item.selectionId, validation.errors.join(","))),
    warnings: ["engine_output_validation_failed"],
  };
}

export function runMatchStatisticsBot(input: SharedExpertBotInput, options: ObservationBotOptions): ExpertBotOutput {
  return runObservationBot(input, options, "match-statistics", MATCH_STAT_MARKETS, false);
}
/**
 * Player betting is disabled by product policy. Player performance is handled
 * by runPlayerPerformanceAnalysis(), which returns evidence-backed summaries
 * without probabilities, selections, or coupon candidates.
 */
export function runPlayerPerformanceBot(input: SharedExpertBotInput, options: ObservationBotOptions): ExpertBotOutput {
  const forecasts = input.selections
    .filter((selection) => PLAYER_MARKETS.has(selection.marketId))
    .map((selection) => blocked(
      selection.marketId,
      selection.selectionId,
      "player_betting_disabled_analysis_only",
    ));
  return {
    contractVersion: "1",
    botId: "player-performance",
    matchId: input.match.matchId,
    generatedAt: options.generatedAt,
    status: "blocked",
    forecasts,
    warnings: ["player_performance_analysis_only"],
  };
}
