import { runGoalsAndResultBot, type GoalsAndResultBotOptions } from "./goals-and-result-bot.js";
import { INITIAL_MARKET_CATALOG } from "../bets/catalog.js";
import {
  runMatchStatisticsBot,
  runPlayerPerformanceBot,
  type ObservationBotOptions,
} from "./observation-specialist-bots.js";
import {
  validateExpertBotOutput,
  type ExpertBotOutput,
  type ExpertBotId,
  type ExpertForecast,
  type SharedExpertBotInput,
} from "./bot-contracts.js";

export interface CentralDecisionCandidate {
  marketId: string;
  selectionId: string;
  probability: number;
  confidence: "low" | "medium" | "high";
  contributingBots: readonly ExpertBotId[];
  sourceIds: readonly string[];
  evidenceIds: readonly string[];
}

export interface CentralDecisionResult {
  contractVersion: "1";
  matchId: string;
  status: "ready" | "partial" | "blocked";
  candidates: readonly CentralDecisionCandidate[];
  rejected: readonly { botId: ExpertBotId; reason: string }[];
  warnings: readonly string[];
}

const DISABLED_PLAYER_MARKET_IDS = new Set([
  "player-goals", "player-assists", "player-shots", "player-shots-on-target",
  "player-passes", "player-tackles", "player-cards", "player-offsides",
  "player-saves", "first-goalscorer", "last-goalscorer",
]);

const OWNED_MARKETS: Record<ExpertBotId, ReadonlySet<string>> = {
  "goals-and-result": new Set([
    "match-result", "double-chance", "half-time-full-time",
    "first-half-result-and-btts", "both-teams-to-score", "first-half-btts",
    "second-half-btts", "first-second-half-btts-combination", "both-halves-btts",
    "first-half-score", "total-goals-over-under", "total-goals-range",
    "first-half-goals-over-under", "second-half-goals-over-under",
  ]),
  "match-statistics": new Set([
    "total-corners-over-under", "first-half-corners-over-under",
    "first-half-shots-over-under", "total-shots-over-under",
    "total-shots-on-target-over-under", "first-half-shots-on-target-over-under",
    "team-shots", "team-shots-on-target",
    "total-offsides-over-under", "first-half-offsides-over-under",
    "total-fouls", "first-half-fouls-committed", "second-half-fouls-committed",
  ]),
  // Player performance is analysis-only. Player betting markets are disabled.
  "player-performance": new Set([]),
};

/**
 * The central engine is a consistency gate, not a probability model.
 * It accepts only valid, provenance-backed forecasts from their owning bot.
 * Odds are intentionally absent: this layer cannot construct a value bet or
 * coupon until a separately verified price is supplied.
 */
export function runCentralDecisionEngine(
  input: SharedExpertBotInput,
  outputs: readonly ExpertBotOutput[],
): CentralDecisionResult {
  const rejected: { botId: ExpertBotId; reason: string }[] = [];
  const warnings: string[] = [];
  const catalogById = new Map(INITIAL_MARKET_CATALOG.map((market) => [market.id, market]));
  const unownedMarketIds = new Set(
    input.selections
      .filter((selection) => !Object.values(OWNED_MARKETS).some((owned) => owned.has(selection.marketId)))
      .map((selection) => selection.marketId),
  );
  for (const marketId of unownedMarketIds) {
    const market = catalogById.get(marketId);
    warnings.push(market?.family === "player" || DISABLED_PLAYER_MARKET_IDS.has(marketId)
      ? `player_betting_market_disabled:${marketId}`
      : `market_without_specialist_owner:${marketId}`);
  }
  const seenBots = new Set<ExpertBotId>();
  const duplicateBots = new Set<ExpertBotId>();
  const candidates = new Map<string, CentralDecisionCandidate>();
  const conflicts = new Set<string>();

  const expectedBots: readonly ExpertBotId[] = [
    "goals-and-result", "match-statistics", "player-performance",
  ];

  for (const output of outputs) {
    if (!Object.prototype.hasOwnProperty.call(OWNED_MARKETS, output.botId)) {
      rejected.push({ botId: output.botId, reason: "unknown_bot_identity" });
      continue;
    }
    if (seenBots.has(output.botId)) {
      duplicateBots.add(output.botId);
      rejected.push({ botId: output.botId, reason: "duplicate_bot_output" });
      continue;
    }
    seenBots.add(output.botId);

    const validation = validateExpertBotOutput(input, output);
    if (!validation.valid) {
      rejected.push({ botId: output.botId, reason: validation.errors.join(",") });
      continue;
    }
    const forecastKeys = new Set(
      output.forecasts.map((forecast) => `${forecast.marketId}::${forecast.selectionId}`),
    );
    const missingOwnedSelection = input.selections.some((selection) =>
      OWNED_MARKETS[output.botId].has(selection.marketId) &&
      !forecastKeys.has(`${selection.marketId}::${selection.selectionId}`),
    );
    if (missingOwnedSelection) {
      rejected.push({ botId: output.botId, reason: "missing_owned_selection_forecasts" });
      continue;
    }
    if (output.status === "blocked") {
      warnings.push(`${output.botId}:no_usable_forecasts`);
      continue;
    }
    if (output.status === "partial") {
      warnings.push(`${output.botId}:partial_output`);
    }
    if (output.forecasts.length === 0) {
      warnings.push(`${output.botId}:empty_forecast_set`);
      continue;
    }

    for (const forecast of output.forecasts) {
      if (forecast.status !== "priced") continue;
      if (!OWNED_MARKETS[output.botId].has(forecast.marketId)) {
        rejected.push({ botId: output.botId, reason: "market_outside_bot_ownership" });
        continue;
      }
      const key = `${forecast.marketId}::${forecast.selectionId}`;
      const existing = candidates.get(key);
      if (existing) {
        conflicts.add(key);
        candidates.delete(key);
        warnings.push(`duplicate_forecast_conflict:${key}`);
        continue;
      }
      candidates.set(key, {
        marketId: forecast.marketId,
        selectionId: forecast.selectionId,
        probability: forecast.probability!,
        confidence: forecast.confidence!,
        contributingBots: [output.botId],
        sourceIds: forecast.sourceIds,
        evidenceIds: forecast.evidenceIds,
      });
    }
  }

  for (const botId of expectedBots) {
    if (!seenBots.has(botId)) warnings.push(`${botId}:missing_bot_output`);
  }

  for (const key of conflicts) candidates.delete(key);
  for (const [key, candidate] of candidates) {
    if (candidate.contributingBots.some((botId) => duplicateBots.has(botId))) candidates.delete(key);
  }
  const candidateList = [...candidates.values()];
  const status = candidateList.length === 0 ? "blocked"
    : rejected.length > 0 || warnings.length > 0 || outputs.length < 3 ? "partial"
    : "ready";

  return {
    contractVersion: "1",
    matchId: input.match.matchId,
    status,
    candidates: candidateList,
    rejected,
    warnings,
  };
}


export interface ExpertPredictionPipelineOptions {
  goalsAndResult: GoalsAndResultBotOptions;
  matchStatistics: ObservationBotOptions;
  playerPerformance: ObservationBotOptions;
}

/**
 * Runs all three specialist bots against the same meaning-verified input,
 * then sends their outputs through the central provenance/ownership gate.
 * Missing or uncalibrated specialist models remain visible as blocked or
 * insufficient forecasts; the pipeline never substitutes another bot.
 */
export function runExpertPredictionPipeline(
  input: SharedExpertBotInput,
  options: ExpertPredictionPipelineOptions,
): CentralDecisionResult {
  const outputs: ExpertBotOutput[] = [
    runGoalsAndResultBot(input, options.goalsAndResult),
    runMatchStatisticsBot(input, options.matchStatistics),
    runPlayerPerformanceBot(input, options.playerPerformance),
  ];
  return runCentralDecisionEngine(input, outputs);
}
