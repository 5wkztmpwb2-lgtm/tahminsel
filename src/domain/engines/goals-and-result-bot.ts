import { INITIAL_MARKET_CATALOG } from "../bets/catalog.js";
import { isRuntimeIssuedMeaningSelection } from "./meaning-verified-selection.js";
import {
  validateExpertBotOutput,
  type ExpertBotOutput,
  type ExpertDataObservation,
  type ExpertForecast,
  type SharedExpertBotInput,
  type MeaningVerifiedSelection,
} from "./bot-contracts.js";

export interface GoalResultModelContext {
  match: SharedExpertBotInput["match"];
  observations: readonly ExpertDataObservation[];
  marketId: string;
  selectionId: string;
  line?: number;
  threshold?: number;
  firstHalfLine?: number;
  secondHalfLine?: number;
  /** Parsed interval for goal-time selections; paired with interval events and first-half team-goal counts. */
  goalMinuteRange?: { startMinute: number; endMinute: number };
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

// first_last_goal remains excluded until ordered goal-event observations are part of the bot data contract.
const SUPPORTED_GOAL_RESULT_FAMILIES: ReadonlySet<string> = new Set([
  "match_result", "double_chance", "half_time_full_time", "half_result_and_btts",
  "both_teams_to_score", "goals", "half_goals", "other_score", "team_goals", "goal_time",
]);
const SUPPORTED_GOAL_RESULT_PERIODS: ReadonlySet<string> = new Set([
  "regulation_90_plus_stoppage", "first_half_plus_stoppage", "second_half_plus_stoppage",
]);
const SUPPORTED_MARKETS = new Set(
  INITIAL_MARKET_CATALOG
    .filter((market) => market.verification === "verified" &&
      SUPPORTED_GOAL_RESULT_FAMILIES.has(market.family) &&
      SUPPORTED_GOAL_RESULT_PERIODS.has(market.timeScope ?? ""))
    .map((market) => market.id),
);
const BOTH_HALVES_MARKETS: ReadonlySet<string> = new Set([
  "first-second-half-btts-combination", "both-halves-btts", "both-halves-over", "both-halves-under",
  "most-goals-half", "home-team-most-goals-half", "away-team-most-goals-half",
  "home-team-scores-both-halves", "away-team-scores-both-halves",
  "home-team-wins-both-halves", "away-team-wins-both-halves",
  "home-team-wins-a-half", "away-team-wins-a-half",
]);
function requiresBothHalvesEvidence(marketId: string): boolean {
  return BOTH_HALVES_MARKETS.has(marketId);
}

interface GoalMinuteRange { startMinute:number; endMinute:number }
function goalMinuteRangeForSelection(selectionId:string):GoalMinuteRange|null {
  const match=/^minute_(\d{2})_(\d{2})$/.exec(selectionId);
  if(!match)return null;
  const startMinute=Number(match[1]);
  const endMinute=Number(match[2]);
  if(!Number.isInteger(startMinute)||!Number.isInteger(endMinute)||startMinute<0||endMinute>90||startMinute>=endMinute)return null;
  return {startMinute,endMinute};
}
function goalMinutePeriodMatches(period:string,range:GoalMinuteRange):boolean {
  if(range.endMinute<=45)return period==="first_half";
  if(range.startMinute>=46)return period==="second_half";
  return period==="first_half"||period==="second_half";
}

function blockedForecast(
  selection: Pick<MeaningVerifiedSelection, "marketId" | "selectionId" | "line" | "threshold" | "firstHalfLine" | "secondHalfLine">,
  reason: string,
): ExpertForecast {
  return {
    marketId: selection.marketId,
    selectionId: selection.selectionId,
    ...(selection.line !== undefined ? { line: selection.line } : {}),
    ...(selection.threshold !== undefined ? { threshold: selection.threshold } : {}),
    ...(selection.firstHalfLine !== undefined ? { firstHalfLine: selection.firstHalfLine } : {}),
    ...(selection.secondHalfLine !== undefined ? { secondHalfLine: selection.secondHalfLine } : {}),
    status: "blocked",
    rationaleCodes: [],
    sourceIds: [],
    evidenceIds: [],
    blockedReason: reason,
  };
}

function insufficientForecast(
  selection: Pick<MeaningVerifiedSelection, "marketId" | "selectionId" | "line" | "threshold" | "firstHalfLine" | "secondHalfLine">,
  reason: string,
): ExpertForecast {
  return {
    marketId: selection.marketId,
    selectionId: selection.selectionId,
    ...(selection.line !== undefined ? { line: selection.line } : {}),
    ...(selection.threshold !== undefined ? { threshold: selection.threshold } : {}),
    ...(selection.firstHalfLine !== undefined ? { firstHalfLine: selection.firstHalfLine } : {}),
    ...(selection.secondHalfLine !== undefined ? { secondHalfLine: selection.secondHalfLine } : {}),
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
      forecasts: input.selections.map((selection) => blockedForecast(
        selection, "selection_not_runtime_issued",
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
      forecasts.push(blockedForecast(
        selection, "unsupported_settlement_time_scope",
      ));
      continue;
    }

    if (!model || model.calibrationStatus === "unavailable") {
      forecasts.push(insufficientForecast(
        selection,
        "validated_model_unavailable",
      ));
      continue;
    }

    if (!model.supportedMarketIds.includes(selection.marketId)) {
      forecasts.push(blockedForecast(
        selection,
        "market_not_supported_by_model",
      ));
      continue;
    }

    if (model.calibrationStatus !== "validated") {
      forecasts.push(blockedForecast(
        selection,
        "model_not_calibrated",
      ));
      continue;
    }

    const goalTimeRange = selection.marketId==="goal-time"
      ? goalMinuteRangeForSelection(selection.selectionId)
      : null;
    if(selection.marketId==="goal-time"&&!goalTimeRange){
      forecasts.push(blockedForecast(selection,"goal_time_interval_not_supported"));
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
      const goalMetric = selection.marketId === "goal-time"
        ? observation.metric === "goal_minute" ||
          observation.metric === "team_goals_scored" ||
          observation.metric === "team_goals_conceded"
        : observation.metric === "goals" ||
          observation.metric === "team_goals_scored" ||
          observation.metric === "team_goals_conceded";
      const validGoalMinute = observation.metric !== "goal_minute" ||
        (Number.isInteger(observation.value) && observation.value >= 1 && observation.value <= 90);
      const teamSubject = observation.subjectId === input.match.homeTeamId ||
        observation.subjectId === input.match.awayTeamId;
      const requiresBothHalves = requiresBothHalvesEvidence(selection.marketId);
      const periodMatches = selection.marketId === "goal-time"
        ? observation.metric === "goal_minute"
          ? goalTimeRange !== null &&
            observation.value >= goalTimeRange.startMinute &&
            observation.value <= goalTimeRange.endMinute &&
            goalMinutePeriodMatches(observation.period,goalTimeRange)
          : observation.period === "first_half"
        : requiresBothHalves
          ? observation.period === "first_half" || observation.period === "second_half"
          : selection.period === "first_half"
            ? observation.period === "first_half"
            : selection.period === "second_half"
              ? observation.period === "second_half"
              : observation.period === "full_time" || observation.period === "match";
      return observation.matchId !== input.match.matchId &&
        observation.matchId.trim().length > 0 &&
        teamSubject && goalMetric && validGoalMinute && periodMatches &&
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
      forecasts.push(insufficientForecast(
        selection,
        "no_complete_official_observations",
      ));
      continue;
    }

    const requiresBothHalves = requiresBothHalvesEvidence(selection.marketId);
    if (requiresBothHalves) {
      const hasFirstHalf = acceptedObservations.some((item) => item.period === "first_half");
      const hasSecondHalf = acceptedObservations.some((item) => item.period === "second_half");
      if (!hasFirstHalf || !hasSecondHalf) {
        forecasts.push(insufficientForecast(
          selection,
        "both_halves_evidence_required",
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
        ...(selection.firstHalfLine !== undefined ? { firstHalfLine: selection.firstHalfLine } : {}),
        ...(selection.secondHalfLine !== undefined ? { secondHalfLine: selection.secondHalfLine } : {}),
        ...(goalTimeRange !== null ? { goalMinuteRange: goalTimeRange } : {}),
      });
    } catch {
      forecasts.push(blockedForecast(
        selection,
        "model_execution_failed",
      ));
      continue;
    }

    if (prediction === null) {
      forecasts.push(insufficientForecast(
        selection,
        "model_declined_insufficient_features",
      ));
      continue;
    }

    const validEvidenceIds = new Set(acceptedObservations.map((item) => item.evidenceId));
    const evidenceIds = [...new Set(prediction.evidenceIds)];
    if (evidenceIds.length === 0 || evidenceIds.some((id) => !validEvidenceIds.has(id))) {
      forecasts.push(blockedForecast(
        selection,
        "model_evidence_not_in_input",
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
        forecasts.push(blockedForecast(
          selection,
        "both_halves_evidence_not_cited",
        ));
        continue;
      }
    }
    const sourceIds = [...new Set(citedObservations.map((item) => item.sourceId))];

    forecasts.push({
      marketId: selection.marketId,
      selectionId: selection.selectionId,
      ...(selection.line !== undefined ? { line: selection.line } : {}),
      ...(selection.threshold !== undefined ? { threshold: selection.threshold } : {}),
      ...(selection.firstHalfLine !== undefined ? { firstHalfLine: selection.firstHalfLine } : {}),
      ...(selection.secondHalfLine !== undefined ? { secondHalfLine: selection.secondHalfLine } : {}),
      status: "priced",
      probability: prediction.probability,
      confidence: prediction.confidence,
      rationaleCodes: prediction.rationaleCodes,
      sourceIds,
      evidenceIds,
    });
  }

  const safeSkipReasons = new Set([
    "no_complete_official_observations",
    "both_halves_evidence_required",
  ]);
  const allForecastsInsufficient = forecasts.length > 0 &&
    forecasts.every(item => item.status === "insufficient_data");
  const evidenceOnlySkip = allForecastsInsufficient &&
    forecasts.every(item => item.rationaleCodes.some(code => safeSkipReasons.has(code)));

  if (forecasts.length === 0 || evidenceOnlySkip) {
    const reason = forecasts[0]?.rationaleCodes[0] ?? "no_eligible_verified_goal_markets";
    const skipped: ExpertBotOutput = {
      contractVersion: "1", botId: "goals-and-result", matchId: input.match.matchId,
      generatedAt: options.generatedAt, status: "skipped", reason, forecasts: [], warnings: ["goal_data_not_prediction_ready"],
    };
    const skipValidation = validateExpertBotOutput(input, skipped);
    if (skipValidation.valid) return skipped;
    return {
      contractVersion: "1", botId: "goals-and-result", matchId: input.match.matchId,
      generatedAt: options.generatedAt, status: "blocked",
      forecasts: forecasts.map(forecast => blockedForecast(
        forecast, skipValidation.errors.join(","),
      )),
      warnings: ["engine_output_validation_failed"],
    };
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

  return output;
}
