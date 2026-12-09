import { isRuntimeIssuedMeaningSelection } from "./meaning-verified-selection.js";
import { GOALS_AND_RESULT_BOT_ROUTABLE_IDS } from "./market-ownership.js";
import {
  meaningSelectionIdentityFields,
  validateExpertBotOutput,
  type MeaningSelectionIdentityFields,
  type ExpertBotOutput,
  type ExpertDataObservation,
  type ExpertForecast,
  type SharedExpertBotInput,
} from "./bot-contracts.js";

export interface GoalResultModelContext {
  match: SharedExpertBotInput["match"];
  observations: readonly ExpertDataObservation[];
  marketId: string;
  selectionId: string;
  line?: number;
  threshold?: number;
  scoreline?: string;
}

export interface GoalResultModelPrediction {
  probability: number;
  confidence: "low" | "medium" | "high";
  rationaleCodes: readonly string[];
  /** Must identify observations actually supplied to the model. */
  evidenceIds: readonly string[];
}

export interface GoalResultModel {
  modelId: string;
  modelVersion: string;
  calibrationStatus: "validated" | "experimental" | "unavailable";
  supportedMarketIds: readonly string[];
  predict(context: GoalResultModelContext): GoalResultModelPrediction | null;
}

export interface GoalsAndResultBotOptions {
  generatedAt: string;
  model?: GoalResultModel;
}

const SUPPORTED_MARKETS = GOALS_AND_RESULT_BOT_ROUTABLE_IDS;

function blockedForecast(
  selection: MeaningSelectionIdentityFields,
  reason: string,
): ExpertForecast {
  return {
    ...meaningSelectionIdentityFields(selection),
    status: "blocked",
    rationaleCodes: [],
    sourceIds: [],
    evidenceIds: [],
    blockedReason: reason,
  };
}

function insufficientForecast(
  selection: MeaningSelectionIdentityFields,
  reason: string,
): ExpertForecast {
  return {
    ...meaningSelectionIdentityFields(selection),
    status: "insufficient_data",
    rationaleCodes: [reason],
    sourceIds: [],
    evidenceIds: [],
  };
}

/**
 * First specialist engine boundary. It never manufactures probabilities:
 * only a validated, explicitly supported model may price a canonical selection.
 * Raw provider labels are not accepted by this API.
 */
export function runGoalsAndResultBot(
  input: SharedExpertBotInput,
  options: GoalsAndResultBotOptions,
): ExpertBotOutput {
  const forecasts: ExpertForecast[] = [];
  const model = options.model;

  if (input.selections.some((selection) => !isRuntimeIssuedMeaningSelection(selection))) {
    return {
      contractVersion: "1", botId: "goals-and-result", matchId: input.match.matchId,
      generatedAt: options.generatedAt, status: "blocked",
      forecasts: input.selections.map((selection) => blockedForecast(selection, "selection_not_runtime_issued",
      )),
      warnings: ["meaning_selection_provenance_failed"],
    };
  }

  if (!input.selections.some(selection => SUPPORTED_MARKETS.has(selection.marketId))) {
    return { contractVersion: "1", botId: "goals-and-result", matchId: input.match.matchId,
      generatedAt: options.generatedAt, status: "skipped", reason: "no_supported_goal_markets", forecasts: [], warnings: [] };
  }

  for (const selection of input.selections) {
    if (!SUPPORTED_MARKETS.has(selection.marketId)) continue;
    if (selection.period === "unknown") {
      forecasts.push(blockedForecast(selection, "unsupported_settlement_time_scope",
      ));
      continue;
    }

    if (!model || model.calibrationStatus === "unavailable") {
      forecasts.push(insufficientForecast(selection, "validated_model_unavailable",
      ));
      continue;
    }

    if (!model.supportedMarketIds.includes(selection.marketId)) {
      forecasts.push(insufficientForecast(selection, "model_market_not_implemented"));
      continue;
    }

    // Experimental models may publish explicitly low-confidence probabilities.
    // "priced" means a probability estimate exists, not that it is calibrated
    // or eligible for a value bet. Keep the calibration warning attached.
    if (model.calibrationStatus !== "validated" && model.calibrationStatus !== "experimental") {
      forecasts.push(blockedForecast(selection, "model_not_calibrated"));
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
    const eligibleObservations = input.observations.filter((observation) => {
      const observedAtMs = Date.parse(observation.observedAt);
      const goalMetric = observation.metric === "goals" ||
        observation.metric === "team_goals_scored" ||
        observation.metric === "team_goals_conceded";
      const teamSubject = observation.subjectId === input.match.homeTeamId ||
        observation.subjectId === input.match.awayTeamId;
      const requiresBothHalves = selection.marketId === "first-second-half-btts-combination" ||
        selection.marketId === "both-halves-btts";
      const periodMatches = requiresBothHalves
        ? observation.period === "first_half" || observation.period === "second_half"
        : selection.period === "first_half"
          ? observation.period === "first_half"
          : selection.period === "second_half"
            ? observation.period === "second_half"
            : observation.period === "full_time" || observation.period === "match";
      return observation.matchId !== input.match.matchId &&
        observation.matchId.trim().length > 0 &&
        teamSubject && goalMetric && periodMatches &&
        observation.authority === "official" &&
        observation.completeness === "complete" &&
        Number.isFinite(observation.value) &&
        observation.value >= 0 &&
        Number.isFinite(observedAtMs) &&
        Number.isFinite(kickoffMs) &&
        Number.isFinite(generatedAtMs) &&
        observedAtMs < kickoffMs &&
        observedAtMs <= generatedAtMs &&
        observation.sourceId.trim().length > 0 &&
        healthySources.has(observation.sourceId) &&
        observation.evidenceId.trim().length > 0 &&
        observation.observationId.trim().length > 0 &&
        observation.metricDefinitionId.trim().length > 0;
    });

    const evidenceCounts = new Map<string, number>();
    const observationCounts = new Map<string, number>();
    for (const observation of eligibleObservations) {
      evidenceCounts.set(observation.evidenceId, (evidenceCounts.get(observation.evidenceId) ?? 0) + 1);
      observationCounts.set(observation.observationId, (observationCounts.get(observation.observationId) ?? 0) + 1);
    }
    const acceptedObservations = eligibleObservations.filter((observation) =>
      evidenceCounts.get(observation.evidenceId) === 1 &&
      observationCounts.get(observation.observationId) === 1,
    );
    if (acceptedObservations.length === 0) {
      forecasts.push(insufficientForecast(selection, "no_complete_official_observations",
      ));
      continue;
    }

    const requiresBothHalves = selection.marketId === "first-second-half-btts-combination" ||
      selection.marketId === "both-halves-btts";
    if (requiresBothHalves) {
      const hasFirstHalf = acceptedObservations.some((item) => item.period === "first_half");
      const hasSecondHalf = acceptedObservations.some((item) => item.period === "second_half");
      if (!hasFirstHalf || !hasSecondHalf) {
        forecasts.push(insufficientForecast(selection, "both_halves_evidence_required",
        ));
        continue;
      }
    }

    let prediction: GoalResultModelPrediction | null;
    try {
      prediction = model.predict({
        match: input.match,
        observations: acceptedObservations,
        marketId: selection.marketId,
        selectionId: selection.selectionId,
        ...(selection.line !== undefined ? { line: selection.line } : {}),
        ...(selection.threshold !== undefined ? { threshold: selection.threshold } : {}),
        ...(selection.scoreline ? { scoreline: selection.scoreline } : {}),
      });
    } catch {
      forecasts.push(blockedForecast(selection, "model_execution_failed",
      ));
      continue;
    }

    if (prediction === null) {
      forecasts.push(insufficientForecast(selection, "model_declined_insufficient_features",
      ));
      continue;
    }

    const validEvidenceIds = new Set(acceptedObservations.map((item) => item.evidenceId));
    const evidenceIds = [...new Set(prediction.evidenceIds)];
    if (evidenceIds.length === 0 || evidenceIds.some((id) => !validEvidenceIds.has(id))) {
      forecasts.push(blockedForecast(selection, "model_evidence_not_in_input",
      ));
      continue;
    }

    const citedObservations = acceptedObservations.filter((item) =>
      evidenceIds.includes(item.evidenceId),
    );
    if (requiresBothHalves) {
      const citedFirstHalf = citedObservations.some((item) => item.period === "first_half");
      const citedSecondHalf = citedObservations.some((item) => item.period === "second_half");
      if (!citedFirstHalf || !citedSecondHalf) {
        forecasts.push(blockedForecast(selection, "both_halves_evidence_not_cited",
        ));
        continue;
      }
    }
    const sourceIds = [...new Set(citedObservations.map((item) => item.sourceId))];

    forecasts.push({
      ...meaningSelectionIdentityFields(selection),
      status: "priced",
      probability: prediction.probability,
      confidence: model.calibrationStatus === "experimental" ? "low" : prediction.confidence,
      rationaleCodes: model.calibrationStatus === "experimental"
        ? [...prediction.rationaleCodes, "experimental_not_calibrated_for_production"]
        : prediction.rationaleCodes,
      sourceIds,
      evidenceIds,
    });
  }

  const status = forecasts.length === 0
    ? "blocked"
    : forecasts.every((item) => item.status === "priced")
      ? "complete"
      : forecasts.every((item) => item.status === "blocked")
        ? "blocked"
        : "partial";

  const output: ExpertBotOutput = {
    contractVersion: "1",
    botId: "goals-and-result",
    matchId: input.match.matchId,
    generatedAt: options.generatedAt,
    status,
    forecasts,
    warnings: model
      ? [`model:${model.modelId}@${model.modelVersion}`]
      : ["validated_model_unavailable"],
  };

  const validation = validateExpertBotOutput(input, output);
  if (!validation.valid) {
    return {
      contractVersion: "1",
      botId: "goals-and-result",
      matchId: input.match.matchId,
      generatedAt: options.generatedAt,
      status: "blocked",
      forecasts: forecasts.map((forecast) =>
        blockedForecast(forecast, validation.errors.join(",")),
      ),
      warnings: ["engine_output_validation_failed"],
    };
  }

  const allInsufficientForUnavailableEvidence = forecasts.length > 0 &&
    forecasts.every(item => item.status === "insufficient_data" &&
      (item.rationaleCodes[0] === "no_complete_official_observations" ||
       item.rationaleCodes[0] === "both_halves_evidence_required"));
  if (forecasts.length === 0 || allInsufficientForUnavailableEvidence) {
    const reason = forecasts[0]?.rationaleCodes[0] ?? "no_eligible_verified_goal_markets";
    return {
      contractVersion: "1",
      botId: "goals-and-result",
      matchId: input.match.matchId,
      generatedAt: options.generatedAt,
      status: "skipped",
      reason,
      forecasts: [],
      warnings: ["goal_data_not_prediction_ready"],
    };
  }

  return output;
}
