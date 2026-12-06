import { runGoalsAndResultBot, type GoalsAndResultBotOptions } from "./goals-and-result-bot.js";
import { INITIAL_MARKET_CATALOG } from "../bets/catalog.js";
import {
  runMatchStatisticsBot,
  type ObservationBotOptions,
} from "./observation-specialist-bots.js";
import {
  validateExpertBotOutput,
  type ExpertBotOutput,
  type ExpertBotId,
  type SharedExpertBotInput,
} from "./bot-contracts.js";
import { meaningSelectionIdentityKey } from "./bot-contracts.js";
import { runPlayerPerformanceBot, PLAYER_MARKET_METRICS, type PlayerPerformanceBotOptions } from "./player-performance-bot.js";

export interface CentralDecisionCandidate {
  marketId: string;
  selectionId: string;
  line?: number;
  threshold?: number;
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
    "total-cards-over-under", "first-half-total-cards-over-under",
    "home-team-cards-over-under", "away-team-cards-over-under", "red-card-occurs",
  ]),
  "player-performance": new Set([
    ...Object.keys(PLAYER_MARKET_METRICS),
    ...INITIAL_MARKET_CATALOG.filter(market => market.family === "player_stats").map(market => market.id),
  ]),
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
    warnings.push(`market_without_specialist_owner:${marketId}`);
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
    if (output.status === "skipped") {
      if (!output.reason.startsWith("no_supported_")) warnings.push(`${output.botId}:skipped:${output.reason}`);
      continue;
    }
    const forecastKeys = new Set(
      output.forecasts.map(meaningSelectionIdentityKey),
    );
    const missingOwnedSelection = input.selections.some((selection) =>
      OWNED_MARKETS[output.botId].has(selection.marketId) &&
      !forecastKeys.has(meaningSelectionIdentityKey(selection)),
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
      const key = meaningSelectionIdentityKey(forecast);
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
        ...(forecast.line !== undefined ? { line: forecast.line } : {}),
        ...(forecast.threshold !== undefined ? { threshold: forecast.threshold } : {}),
        probability: forecast.probability!,
        confidence: forecast.confidence!,
        contributingBots: [output.botId],
        sourceIds: forecast.sourceIds,
        evidenceIds: forecast.evidenceIds,
      });
    }
  }

  for (const botId of expectedBots) {
    const hasOwnedSelection = input.selections.some(selection => OWNED_MARKETS[botId].has(selection.marketId));
    if (hasOwnedSelection && !seenBots.has(botId)) warnings.push(`${botId}:missing_bot_output`);
  }

  for (const key of conflicts) candidates.delete(key);
  for (const [key, candidate] of candidates) {
    if (candidate.contributingBots.some((botId) => duplicateBots.has(botId))) candidates.delete(key);
  }
  const candidateList = [...candidates.values()];
  const missingExpectedBot = expectedBots.some(botId =>
    input.selections.some(selection => OWNED_MARKETS[botId].has(selection.marketId)) && !seenBots.has(botId),
  );
  const status = candidateList.length === 0 ? "blocked"
    : rejected.length > 0 || warnings.length > 0 || missingExpectedBot ? "partial"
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
  playerPerformance?: PlayerPerformanceBotOptions;
}

/**
 * Runs three isolated specialist bots against the immutable shared input,
 * then sends their outputs through the central consistency gate.
 */
export function runExpertPredictionPipeline(
  input: SharedExpertBotInput,
  options: ExpertPredictionPipelineOptions,
): CentralDecisionResult {
  // Each specialist receives only its own verified selections and evidence
  // domain. Source-health metadata is shared, but observations are isolated.
  const teamSubjects = new Set([input.match.homeTeamId, input.match.awayTeamId]);
  const goalMetrics = new Set(["goals", "team_goals_scored", "team_goals_conceded"]);
  const statisticMetrics = new Set([
    "corners", "shots", "shots_on_target", "offsides", "fouls",
    "iddaa_card_count", "red_card_events",
  ]);
  const playerMetrics = new Set(Object.values(PLAYER_MARKET_METRICS));
  const cardMetrics = new Set(["iddaa_card_count", "red_card_events"]);
  const scoped = (
    botId: ExpertBotId,
    metrics: ReadonlySet<string>,
    playerOnly = false,
    includePairedCardSubjects = false,
  ): SharedExpertBotInput => ({
    ...input,
    selections: input.selections.filter(selection => OWNED_MARKETS[botId].has(selection.marketId)),
    observations: input.observations.filter(observation => playerOnly
      ? metrics.has(observation.metric) && !teamSubjects.has(observation.subjectId)
      : metrics.has(observation.metric) && (
        teamSubjects.has(observation.subjectId) ||
        (includePairedCardSubjects && cardMetrics.has(observation.metric))
      )),
  });
  const goalInput = scoped("goals-and-result", goalMetrics);
  const statisticsInput = scoped("match-statistics", statisticMetrics, false, true);
  const playerInput = scoped("player-performance", playerMetrics, true);
  const outputs: ExpertBotOutput[] = [
    runGoalsAndResultBot(goalInput, options.goalsAndResult),
    runMatchStatisticsBot(statisticsInput, options.matchStatistics),
    runPlayerPerformanceBot(playerInput, options.playerPerformance ?? { generatedAt: options.goalsAndResult.generatedAt }),
  ];
  return runCentralDecisionEngine(input, outputs);
}
