import { isRuntimeIssuedMeaningSelection } from "./meaning-verified-selection.js";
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

const CARD_MARKET_RULES = {
  "total-cards-over-under": {
    metric: "iddaa_card_count", metricDefinitionId: "iddaa_card_count_v1",
    unit: "iddaa_card_points", scope: "paired",
  },
  "first-half-total-cards-over-under": {
    metric: "iddaa_card_count", metricDefinitionId: "iddaa_card_count_v1",
    unit: "iddaa_card_points", scope: "paired",
  },
  "second-half-total-cards-over-under": {
    metric: "iddaa_card_count", metricDefinitionId: "iddaa_card_count_v1",
    unit: "iddaa_card_points", scope: "paired",
  },
  "most-cards-team": {
    metric: "iddaa_card_count", metricDefinitionId: "iddaa_card_count_v1",
    unit: "iddaa_card_points", scope: "paired",
  },
  "first-half-most-cards-team": {
    metric: "iddaa_card_count", metricDefinitionId: "iddaa_card_count_v1",
    unit: "iddaa_card_points", scope: "paired",
  },
  "second-half-most-cards-team": {
    metric: "iddaa_card_count", metricDefinitionId: "iddaa_card_count_v1",
    unit: "iddaa_card_points", scope: "paired",
  },
  "home-team-cards-over-under": {
    metric: "iddaa_card_count", metricDefinitionId: "iddaa_card_count_v1",
    unit: "iddaa_card_points", scope: "team", teamId: "home",
  },
  "away-team-cards-over-under": {
    metric: "iddaa_card_count", metricDefinitionId: "iddaa_card_count_v1",
    unit: "iddaa_card_points", scope: "team", teamId: "away",
  },
  "red-card-occurs": {
    metric: "red_card_events", metricDefinitionId: "red_card_events_v1",
    unit: "events", scope: "paired",
  },
  "direct-red-card": {
    metric: "direct_red_card_events", metricDefinitionId: "direct_red_card_events_v1",
    unit: "events", scope: "paired",
  },
} as const;

const CARD_MARKET_IDS = Object.keys(CARD_MARKET_RULES);
const MATCH_STAT_MARKETS = new Set([
  "total-corners-over-under", "first-half-corners-over-under", "second-half-corners-over-under",
  "most-corners-team", "first-half-most-corners-team", "second-half-most-corners-team",
  "first-half-shots-over-under", "total-shots-over-under",
  "total-shots-on-target-over-under", "first-half-shots-on-target-over-under",
  "team-shots", "team-shots-on-target",
  "total-offsides-over-under", "first-half-offsides-over-under",
  "total-fouls", "first-half-fouls-committed", "second-half-fouls-committed",
  "total-goalkeeper-saves", "total-throw-ins", "total-passes-completed",
  ...CARD_MARKET_IDS,
]);

function blocked(marketId: string, selectionId: string, reason: string, line?: number, threshold?: number): ExpertForecast {
  return { marketId, selectionId, ...(line !== undefined ? { line } : {}), ...(threshold !== undefined ? { threshold } : {}), status: "blocked", rationaleCodes: [],
    sourceIds: [], evidenceIds: [], blockedReason: reason };
}
function insufficient(marketId: string, selectionId: string, reason: string, line?: number, threshold?: number): ExpertForecast {
  return { marketId, selectionId, ...(line !== undefined ? { line } : {}), ...(threshold !== undefined ? { threshold } : {}), status: "insufficient_data",
    rationaleCodes: [reason], sourceIds: [], evidenceIds: [] };
}

const STAT_METRIC_BY_MARKET: Readonly<Record<string, string>> = {
  "total-corners-over-under": "corners",
  "first-half-corners-over-under": "corners",
  "second-half-corners-over-under": "corners",
  "most-corners-team": "corners",
  "first-half-most-corners-team": "corners",
  "second-half-most-corners-team": "corners",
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
  "total-goalkeeper-saves": "goalkeeper_saves",
  "total-throw-ins": "throw_ins",
  "total-passes-completed": "passes_completed",
};
function periodMatches(selectionPeriod: string, observationPeriod: string): boolean {
  if (selectionPeriod === "first_half") return observationPeriod === "first_half";
  if (selectionPeriod === "second_half") return observationPeriod === "second_half";
  if (selectionPeriod === "full_time") return observationPeriod === "full_time" || observationPeriod === "match";
  return observationPeriod === "full_time" || observationPeriod === "match";
}

function cardSubjectMatches(
  item: ExpertDataObservation,
  side: "home" | "away",
): boolean {
  if (item.teamSide !== side || !item.subjectId.trim()) return false;
  if (item.subjectId === "h") return side === "home";
  if (item.subjectId === "a") return side === "away";
  return true;
}

function runObservationBot(
  input: SharedExpertBotInput,
  options: ObservationBotOptions,
  botId: ExpertBotId,
  supportedMarkets: ReadonlySet<string>,
): ExpertBotOutput {
  const forecasts: ExpertForecast[] = [];
  const model = options.model;
  if (input.selections.some((selection) => !isRuntimeIssuedMeaningSelection(selection))) {
    return {
      contractVersion: "1", botId, matchId: input.match.matchId,
      generatedAt: options.generatedAt, status: "blocked",
      forecasts: input.selections.map((selection) => blocked(
        selection.marketId, selection.selectionId, "selection_not_runtime_issued", selection.line, selection.threshold,
      )),
      warnings: ["meaning_selection_provenance_failed"],
    };
  }
  if (!input.selections.some(selection => supportedMarkets.has(selection.marketId))) {
    return { contractVersion: "1", botId, matchId: input.match.matchId,
      generatedAt: options.generatedAt, status: "skipped", reason: "no_supported_statistics_markets", forecasts: [], warnings: [] };
  }
  for (const selection of input.selections) {
    if (!supportedMarkets.has(selection.marketId)) continue;
    const identity = { marketId: selection.marketId, selectionId: selection.selectionId,
      ...(selection.line !== undefined ? { line: selection.line } : {}),
      ...(selection.threshold !== undefined ? { threshold: selection.threshold } : {}) };
    const blockedSelection = (reason: string): ExpertForecast => ({ ...identity, status: "blocked", rationaleCodes: [], sourceIds: [], evidenceIds: [], blockedReason: reason });
    const insufficientSelection = (reason: string): ExpertForecast => ({ ...identity, status: "insufficient_data", rationaleCodes: [reason], sourceIds: [], evidenceIds: [] });
    if (selection.period === "unknown") {
      forecasts.push(blockedSelection("unsupported_settlement_time_scope"));
      continue;
    }
    if (model && !model.supportedMarketIds.includes(selection.marketId)) {
      forecasts.push(blockedSelection("market_not_supported_by_model"));
      continue;
    }
    if (!model || model.calibrationStatus === "unavailable") {
      forecasts.push(insufficientSelection("validated_model_unavailable"));
      continue;
    }
    if (model.calibrationStatus !== "validated") {
      forecasts.push(blockedSelection("model_not_calibrated"));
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
    const cardRule = CARD_MARKET_RULES[selection.marketId as keyof typeof CARD_MARKET_RULES];
    const expectedMetric = cardRule?.metric ?? STAT_METRIC_BY_MARKET[selection.marketId];
    if (!expectedMetric) {
      forecasts.push(blockedSelection("market_metric_mapping_missing"));
      continue;
    }
    const observations = input.observations.filter((item) => {
      const observedAt = Date.parse(item.observedAt);
      const expectedTeamId = cardRule?.scope === "team"
        ? cardRule.teamId === "home" ? input.match.homeTeamId : input.match.awayTeamId
        : undefined;
      const cardScopeMatches = !cardRule
        ? item.subjectId === input.match.homeTeamId || item.subjectId === input.match.awayTeamId
        : cardRule.scope === "paired"
          ? cardSubjectMatches(item, "home") || cardSubjectMatches(item, "away")
          : item.subjectId === expectedTeamId &&
            (item.teamSide === "home" || item.teamSide === "away");
      return item.matchId !== input.match.matchId && item.matchId.trim().length > 0 &&
        cardScopeMatches && item.metric === expectedMetric && periodMatches(selection.period, item.period) &&
        (!cardRule || (item.metricDefinitionId === cardRule.metricDefinitionId && item.unit === cardRule.unit)) &&
        item.authority === "official" && item.completeness === "complete" &&
        Number.isFinite(item.value) && item.value >= 0 &&
        (!cardRule || Number.isInteger(item.value)) &&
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
    let acceptedObservations = observations.filter((item) =>
      evidenceCounts.get(item.evidenceId) === 1 && observationCounts.get(item.observationId) === 1,
    );
    if (cardRule?.scope === "paired" || cardRule?.scope === "team") {
      const byHistoricalMatch = new Map<string, ExpertDataObservation[]>();
      for (const item of acceptedObservations) {
        const rows = byHistoricalMatch.get(item.matchId) ?? [];
        rows.push(item);
        byHistoricalMatch.set(item.matchId, rows);
      }
      acceptedObservations = [...byHistoricalMatch.values()].flatMap((rows) => {
        if (cardRule.scope === "team") {
          const expectedTeamId = cardRule.teamId === "home"
            ? input.match.homeTeamId : input.match.awayTeamId;
          return rows.length === 1 && rows[0]!.subjectId === expectedTeamId &&
            (rows[0]!.teamSide === "home" || rows[0]!.teamSide === "away") ? rows : [];
        }
        const homeRows = rows.filter((item) => cardSubjectMatches(item, "home"));
        const awayRows = rows.filter((item) => cardSubjectMatches(item, "away"));
        if (rows.length !== 2 || homeRows.length !== 1 || awayRows.length !== 1 ||
            homeRows[0]!.sourceId !== awayRows[0]!.sourceId ||
            homeRows[0]!.observedAt !== awayRows[0]!.observedAt) return [];
        return rows;
      });
    }
    if (acceptedObservations.length === 0) {
      forecasts.push(insufficientSelection("no_complete_official_observations"));
      continue;
    }
    let prediction: ObservationBotPrediction | null;
    try {
      prediction = model.predict({ match: input.match, selection, observations: acceptedObservations });
    } catch {
      forecasts.push(blockedSelection("model_execution_failed"));
      continue;
    }
    if (prediction === null) {
      forecasts.push(insufficientSelection("model_declined_insufficient_features"));
      continue;
    }
    const allowedEvidence = new Set(acceptedObservations.map((item) => item.evidenceId));
    const evidenceIds = [...new Set(prediction.evidenceIds)];
    if (evidenceIds.length === 0 || evidenceIds.some((id) => !allowedEvidence.has(id))) {
      forecasts.push(blockedSelection("model_evidence_not_in_input"));
      continue;
    }
    const cited = acceptedObservations.filter((item) => evidenceIds.includes(item.evidenceId));
    forecasts.push({
      ...identity, status: "priced",
      probability: prediction.probability, confidence: prediction.confidence,
      rationaleCodes: prediction.rationaleCodes,
      sourceIds: [...new Set(cited.map((item) => item.sourceId))], evidenceIds,
    });
  }
  if (forecasts.length === 0 || forecasts.every(item => item.status === "insufficient_data")) {
    const reason = forecasts[0]?.rationaleCodes[0] ?? "no_eligible_verified_statistics_markets";
    return { contractVersion: "1", botId, matchId: input.match.matchId,
      generatedAt: options.generatedAt, status: "skipped", reason, forecasts: [], warnings: ["statistics_data_not_prediction_ready"] };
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
    forecasts: forecasts.map((item) => blocked(item.marketId, item.selectionId, validation.errors.join(","), item.line, item.threshold)),
    warnings: ["engine_output_validation_failed"],
  };
}

export function runMatchStatisticsBot(input: SharedExpertBotInput, options: ObservationBotOptions): ExpertBotOutput {
  return runObservationBot(input, options, "match-statistics", MATCH_STAT_MARKETS);
}
