import { INITIAL_MARKET_CATALOG } from "./catalog.js";
import {
  settleAwayTeamScoresBothHalves, settleAwayTeamWinsAtLeastOneHalf, settleAwayTeamWinsBothHalves,
  settleDrawNoBet, settleDoubleChance, settleFirstAndSecondHalfBtts, settleFirstHalfBtts, settleFirstHalfDoubleChance,
  settleFirstHalfGoalsOverUnder, settleFirstHalfMatchScore, settleFirstHalfResult, settleFirstHalfResultAndBtts,
  settleFullTimeBtts, settleFullTimeGoalsOverUnder, settleHalfTimeFullTime, settleHomeTeamScoresBothHalves,
  settleHomeTeamWinsAtLeastOneHalf, settleHomeTeamWinsBothHalves, settleMatchResult,
  settleMatchResultAndBtts, settleMatchResultAndTotalGoals, settleMostGoalsHalf, settleSecondHalfBtts,
  settleSecondHalfDoubleChance, settleSecondHalfGoalsOverUnder, settleSecondHalfResult,
  settleTeamGoalsAndMatchResult, settleTeamMostGoalsHalf, settleTeamWinToNil, settleTotalGoalsOverUnderAndBtts,
  settleWinningMargin, type FootballScoreSnapshot
} from "./settlement.js";
import {
  calculateCardPointsForPeriod, IDDAA_CARD_COUNT_POLICY, NESINE_CARD_POINTS_POLICY, settleEuropeanHandicapResult,
  settleFirstCornerTeam, settleMostCornersTeam, settleRedCardOccurs, settleTotalGoalsRange
} from "./numeric-settlement.js";
import type { TeamGoalCountPeriod } from "./numeric-settlement.js";
import { settleVerifiedStatOverUnder } from "./verified-stat-settlement.js";
import type { StatCountReconciliation, ReconciledStatMetric } from "./stat-count-reconciliation.js";
import type { CardEventReconciliation } from "./card-event-reconciliation.js";
import type { GoalEventReconciliation } from "./goal-event-reconciliation.js";
import type { CornerEventReconciliation } from "./corner-event-reconciliation.js";
import type { KnockoutResultReconciliation } from "./knockout-result-reconciliation.js";
import { settleGoalKickThreshold } from "./goal-kick-reconciliation.js";
import type { GoalKickReconciliation } from "./goal-kick-reconciliation.js";
import { settleNesineComboConditions } from "./nesine-combo-settlement.js";
import type { ComboCondition } from "./types.js";
import type { ComboConditionEvidence } from "./nesine-combo-settlement.js";
import { MATCH_LEVEL_PLAYER_MARKETS, settlePlayerMarket, type PlayerMarketSettlementInput } from "./player-market-settlement.js";
import { settleVerifiedFirstOrLastGoalTeam, settleVerifiedTeamGoalsOverUnder, settleVerifiedTeamToScore } from "./verified-goal-settlement.js";
import { settleEuropeanOverUnder } from "./numeric-settlement.js";
import type { OverUnderSide, CardMarketPeriod } from "./numeric-settlement.js";

export type MarketSettlementStatus = "won" | "lost" | "void" | "pending" | "unsupported";
export interface MarketSettlementRequest {
  marketId: string;
  matchId?: string;
  scoreEvidence?: { matchId: string; sourceId: string; evidenceId: string; authority: "official"; checkedAt: string };
  selectionId: string;
  line?: number;
  handicap?: number;
  threshold?: number;
  timeWindow?: { startMinute: number; endMinute: number };
  team?: "home" | "away";
  score?: FootballScoreSnapshot;
  statistics?: StatCountReconciliation;
  statisticPeriod?: "first_half" | "second_half" | "full_time";
  cards?: CardEventReconciliation;
  cardPeriod?: CardMarketPeriod;
  goals?: GoalEventReconciliation;
  cornerEvents?: CornerEventReconciliation;
  knockout?: KnockoutResultReconciliation;
  goalKicks?: GoalKickReconciliation;
  comboConditions?: readonly ComboCondition[];
  comboEvidence?: readonly ComboConditionEvidence[];
  homeTeamName?: string;
  awayTeamName?: string;
  player?: PlayerMarketSettlementInput;
}
export interface MarketSettlementResult {
  status: MarketSettlementStatus;
  marketId: string;
  selectionId: string;
  reason: string;
  sourceIds?: string[];
  observedValue?: number | string;
}

type CanonicalResult =
  | { status: "settled"; winningSelectionId: string }
  | { status: "settled"; winningSelectionIds: string[] }
  | { status: "settled"; outcome: "win" | "loss" }
  | { status: "void"; reason: string }
  | { status: "invalid"; reason: string };

function finish(request: MarketSettlementRequest, value: CanonicalResult, sourceIds?: string[]): MarketSettlementResult {
  if (value.status === "void") return { status: "void", marketId: request.marketId, selectionId: request.selectionId, reason: value.reason, ...(sourceIds ? { sourceIds } : {}) };
  if (value.status === "invalid") return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: value.reason, ...(sourceIds ? { sourceIds } : {}) };
  const won = "outcome" in value ? value.outcome === "win"
    : "winningSelectionIds" in value ? value.winningSelectionIds.includes(request.selectionId)
    : value.winningSelectionId === request.selectionId;
  return { status: won ? "won" : "lost", marketId: request.marketId, selectionId: request.selectionId,
    reason: "official_settlement_rule_evaluated", ...(sourceIds ? { sourceIds } : {}) };
}

function knownCanonicalSelection(request: MarketSettlementRequest): boolean {
  const market = INITIAL_MARKET_CATALOG.find(item => item.id === request.marketId);
  if (!market) return true;
  const options = market.selectionModel !== undefined ? (market.selectionTemplates ?? []) : market.selections;
  return options.length === 0 || options.some(option => option.id === request.selectionId);
}

function needScore(request: MarketSettlementRequest): FootballScoreSnapshot | null {
  return request.score ?? null;
}

function statMetricForMarket(marketId: string): ReconciledStatMetric | null {
  const supported: Readonly<Record<string, ReconciledStatMetric>> = {
    "total-corners-over-under": "corners",
    "first-half-corners-over-under": "corners",
    "second-half-corners-over-under": "corners",
    "total-shots-over-under": "shots",
    "first-half-shots-over-under": "shots",
    "total-shots-on-target-over-under": "shots_on_target",
    "first-half-shots-on-target-over-under": "shots_on_target",
    "total-offsides-over-under": "offsides",
    "total-fouls": "fouls",
  };
  return supported[marketId] ?? null;
}

/**
 * Single public dispatcher for match, statistical, card, goal-event and player markets.
 * It accepts only already-reconciled official facts. Missing or disputed facts stay pending;
 * unsupported market contracts are never guessed.
 */
export function settleCanonicalMarketSelection(request: MarketSettlementRequest): MarketSettlementResult {
  if (!request || !request.marketId?.trim() || !request.selectionId?.trim()) {
    return { status: "unsupported", marketId: request?.marketId ?? "", selectionId: request?.selectionId ?? "", reason: "market_and_selection_identity_required" };
  }
  if (request.player) {
    const matchLevel = MATCH_LEVEL_PLAYER_MARKETS.has(request.marketId);
    const identityValid = matchLevel
      ? request.player.playerId === "__match__" && (request.selectionId === "yes" || request.selectionId === "no")
      : request.player.playerId === request.selectionId;
    if (request.player.marketId !== request.marketId || !identityValid) {
      return { status: "unsupported", marketId: request.marketId, selectionId: request.selectionId, reason: "player_selection_identity_mismatch" };
    }
    const playerResult = settlePlayerMarket(request.player);
    const status = matchLevel && (playerResult.status === "won" || playerResult.status === "lost")
      ? ((playerResult.status === "won") === (request.selectionId === "yes") ? "won" : "lost")
      : playerResult.status;
    return { status, marketId: request.marketId, selectionId: request.selectionId,
      reason: playerResult.reason, ...(playerResult.evidence ? { sourceIds: [playerResult.evidence.sourceId] } : {}),
      ...(playerResult.observedValue === undefined ? {} : { observedValue: playerResult.observedValue }) };
  }

  if (!knownCanonicalSelection(request)) {
    return { status: "unsupported", marketId: request.marketId, selectionId: request.selectionId, reason: "selection_id_not_in_canonical_market_contract" };
  }

  const score = needScore(request);
  if (score) {
    const scoreValues = [score.halfTimeHome, score.halfTimeAway, score.fullTimeHome, score.fullTimeAway];
    if (!scoreValues.every(value => Number.isInteger(value) && value >= 0) ||
      score.fullTimeHome < score.halfTimeHome || score.fullTimeAway < score.halfTimeAway) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: "invalid_or_inconsistent_official_score" };
    }
    const evidence = request.scoreEvidence;
    if (!request.matchId?.trim() || !evidence || evidence.matchId !== request.matchId ||
      evidence.authority !== "official" || !evidence.sourceId?.trim() ||
      !evidence.evidenceId?.trim() || !Number.isFinite(Date.parse(evidence.checkedAt))) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: "official_match_score_evidence_missing_or_wrong_match" };
    }
  }
  let value: CanonicalResult | undefined;

  if (request.marketId === "goal-in-time-window" || request.marketId === "corner-in-time-window") {
    const window = request.timeWindow;
    if (!window || !Number.isSafeInteger(window.startMinute) || !Number.isSafeInteger(window.endMinute) ||
        window.startMinute < 0 || window.endMinute <= window.startMinute || window.endMinute > 90) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: "published_time_window_missing_or_invalid" };
    }
    const threshold = request.threshold ?? 1;
    if (!Number.isSafeInteger(threshold) || threshold < 1) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: "published_event_threshold_missing_or_invalid" };
    }
    if (request.marketId === "goal-in-time-window") {
      if (request.goals?.status !== "accepted") {
        return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
          reason: request.goals?.reason ?? "official_goal_event_reconciliation_missing",
          ...(request.goals?.status === "conflicted" ? { sourceIds: request.goals.sourceIds } : {}) };
      }
      const observedValue = request.goals.events.filter(event =>
        event.matchMinute > window.startMinute && event.matchMinute <= window.endMinute).length;
      return { status: observedValue >= threshold ? "won" : "lost", marketId: request.marketId,
        selectionId: request.selectionId, reason: "official_goal_time_window_evaluated",
        sourceIds: request.goals.sourceIds, observedValue };
    }
    if (request.cornerEvents?.status !== "accepted") {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: request.cornerEvents?.reason ?? "official_corner_event_reconciliation_missing",
        ...(request.cornerEvents?.status === "conflicted" ? { sourceIds: request.cornerEvents.sourceIds } : {}) };
    }
    const observedValue = request.cornerEvents.events.filter(event =>
      event.occurredDuringMarketPeriod && !event.afterFinalWhistle &&
      event.matchMinute > window.startMinute && event.matchMinute <= window.endMinute).length;
    return { status: observedValue >= threshold ? "won" : "lost", marketId: request.marketId,
      selectionId: request.selectionId, reason: "official_corner_time_window_evaluated",
      sourceIds: request.cornerEvents.sourceIds, observedValue };
  }

  if (request.marketId === "woodwork-count-threshold") {
    if (request.statistics?.status !== "accepted" || request.statistics.metric !== "woodwork") {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: request.statistics?.status === "conflicted" ? request.statistics.reason
          : request.statistics?.status === "invalid" ? request.statistics.reason
          : "complete_official_woodwork_count_evidence_missing",
        ...(request.statistics?.status === "conflicted" ? { sourceIds: request.statistics.sourceIds } : {}) };
    }
    if (!Number.isSafeInteger(request.threshold) || request.threshold! < 1) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: "published_woodwork_threshold_missing_or_invalid" };
    }
    const observedValue = request.statistics.fullTime;
    return { status: observedValue >= request.threshold! ? "won" : "lost",
      marketId: request.marketId, selectionId: request.selectionId,
      reason: "official_woodwork_count_threshold_evaluated",
      sourceIds: request.statistics.sourceIds, observedValue };
  }

  if (request.marketId === "team-woodwork-count-threshold") {
    return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
      reason: "team_scoped_official_woodwork_count_reconciliation_missing" };
  }

  if (request.marketId === "bench-red-card-occurs" || request.marketId === "bench-yellow-card-occurs") {
    if (request.cards?.status !== "accepted") {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: request.cards?.reason ?? "official_card_event_reconciliation_missing",
        ...(request.cards?.status === "conflicted" ? { sourceIds: request.cards.sourceIds } : {}) };
    }
    const occurs = request.cards.events.some(event =>
      !event.isPlayingParticipant && event.occurredDuringMarketPeriod && !event.afterFinalWhistle &&
      (request.marketId === "bench-red-card-occurs"
        ? event.type === "direct_red" || event.type === "second_yellow_red"
        : event.type === "yellow"));
    return { status: occurs ? "won" : "lost", marketId: request.marketId, selectionId: request.selectionId,
      reason: "official_bench_card_event_evaluated", sourceIds: request.cards.sourceIds };
  }

  if (request.marketId === "comeback-win" || request.marketId === "any-half-draw" ||
      request.marketId === "both-teams-goals-threshold" || request.marketId === "any-team-goals-threshold") {
    if (!score) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: "official_match_score_evidence_missing" };
    }
    if (request.marketId === "comeback-win") {
      const homeComeback = score.halfTimeHome < score.halfTimeAway && score.fullTimeHome > score.fullTimeAway;
      const awayComeback = score.halfTimeAway < score.halfTimeHome && score.fullTimeAway > score.fullTimeHome;
      const outcome = homeComeback || awayComeback;
      return { status: outcome ? "won" : "lost", marketId: request.marketId, selectionId: request.selectionId,
        reason: "official_score_comeback_evaluated", sourceIds: [request.scoreEvidence!.sourceId] };
    }
    if (request.marketId === "any-half-draw") {
      const firstHalfDraw = score.halfTimeHome === score.halfTimeAway;
      const secondHalfDraw = score.fullTimeHome - score.halfTimeHome === score.fullTimeAway - score.halfTimeAway;
      const outcome = firstHalfDraw || secondHalfDraw;
      return { status: outcome ? "won" : "lost", marketId: request.marketId, selectionId: request.selectionId,
        reason: "official_score_any_half_draw_evaluated", sourceIds: [request.scoreEvidence!.sourceId] };
    }
    if (request.marketId === "any-team-goals-threshold") {
      const threshold = request.threshold;
      if (!Number.isSafeInteger(threshold) || threshold! < 1) {
        return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
          reason: "published_goal_threshold_missing_or_invalid" };
      }
      const observedValue = Math.max(score.fullTimeHome, score.fullTimeAway);
      return { status: observedValue >= threshold! ? "won" : "lost", marketId: request.marketId,
        selectionId: request.selectionId, reason: "official_any_team_goal_threshold_evaluated",
        sourceIds: [request.scoreEvidence!.sourceId], observedValue };
    }
    const threshold = request.threshold;
    if (!Number.isSafeInteger(threshold) || threshold! < 1) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: "published_goal_threshold_missing_or_invalid" };
    }
    const outcome = score.fullTimeHome >= threshold! && score.fullTimeAway >= threshold!;
    return { status: outcome ? "won" : "lost", marketId: request.marketId, selectionId: request.selectionId,
      reason: "official_both_teams_goal_threshold_evaluated", sourceIds: [request.scoreEvidence!.sourceId],
      observedValue: `home=${score.fullTimeHome},away=${score.fullTimeAway}` };
  }

  if (request.marketId === "both-teams-corners-threshold" ||
      request.marketId === "both-teams-corners-each-half-threshold") {
    const threshold = request.threshold;
    if (!Number.isSafeInteger(threshold) || threshold! < 1) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: "published_corner_threshold_missing_or_invalid" };
    }
    if (request.cornerEvents?.status !== "accepted") {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: request.cornerEvents?.reason ?? "official_corner_event_reconciliation_missing",
        ...(request.cornerEvents?.status === "conflicted" ? { sourceIds: request.cornerEvents.sourceIds } : {}) };
    }
    const events = request.cornerEvents.events.filter(event =>
      event.occurredDuringMarketPeriod && !event.afterFinalWhistle);
    const count = (team: "home" | "away", period?: "first_half" | "second_half") =>
      events.filter(event => event.team === team && (period === undefined || event.period === period)).length;
    const home = count("home"), away = count("away");
    const firstHalfHome = count("home", "first_half"), firstHalfAway = count("away", "first_half");
    const secondHalfHome = count("home", "second_half"), secondHalfAway = count("away", "second_half");
    const outcome = request.marketId === "both-teams-corners-threshold"
      ? home >= threshold! && away >= threshold!
      : firstHalfHome >= threshold! && firstHalfAway >= threshold! &&
        secondHalfHome >= threshold! && secondHalfAway >= threshold!;
    const observedValue = request.marketId === "both-teams-corners-threshold"
      ? `home=${home},away=${away}`
      : `1H home=${firstHalfHome},away=${firstHalfAway};2H home=${secondHalfHome},away=${secondHalfAway}`;
    return { status: outcome ? "won" : "lost", marketId: request.marketId, selectionId: request.selectionId,
      reason: "official_both_teams_corner_threshold_evaluated",
      sourceIds: request.cornerEvents.sourceIds, observedValue };
  }

  if (request.marketId === "match-combo") {
    if (!request.matchId?.trim() || !request.homeTeamName?.trim() || !request.awayTeamName?.trim() ||
        !request.comboConditions || !request.comboEvidence) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: "combo_conditions_match_identity_or_official_metric_evidence_missing" };
    }
    const result = settleNesineComboConditions(request.matchId, request.homeTeamName, request.awayTeamName,
      request.comboConditions, request.comboEvidence);
    if (result.status === "blocked") {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: result.reason, ...(result.sourceIds ? { sourceIds: result.sourceIds } : {}) };
    }
    return { status: result.outcome === "win" ? "won" : "lost", marketId: request.marketId,
      selectionId: request.selectionId, reason: "official_combo_conditions_evaluated",
      sourceIds: result.sourceIds };
  }

  if (score) {
    switch (request.marketId) {
      case "match-result": value = settleMatchResult(score); break;
      case "first-half-result": value = settleFirstHalfResult(score); break;
      case "second-half-result": value = settleSecondHalfResult(score); break;
      case "double-chance": value = settleDoubleChance(score); break;
      case "first-half-double-chance": value = settleFirstHalfDoubleChance(score); break;
      case "second-half-double-chance": value = settleSecondHalfDoubleChance(score); break;
      case "draw-no-bet": value = settleDrawNoBet(score); break;
      case "winning-margin": value = settleWinningMargin(score); break;
      case "half-time-full-time": value = settleHalfTimeFullTime(score); break;
      case "first-half-match-score": value = settleFirstHalfMatchScore(score); break;
      case "match-result-and-total-goals":
        if (request.line !== undefined) value = settleMatchResultAndTotalGoals(score, request.line);
        break;
      case "first-half-result-and-total-goals": {
        if (request.line === undefined) break;
        const selection = /^(1|X|2)-(over|under)$/.exec(request.selectionId);
        if (!selection) break;
        const firstHalfResult = score.halfTimeHome > score.halfTimeAway ? "1"
          : score.halfTimeHome < score.halfTimeAway ? "2" : "X";
        const firstHalfGoals = score.halfTimeHome + score.halfTimeAway;
        const total = settleEuropeanOverUnder(firstHalfGoals, request.line, "over");
        if (total.status === "invalid") value = total;
        else value = { status: "settled", winningSelectionId: firstHalfResult + "-" + (total.outcome === "win" ? "over" : "under") };
        break;
      }
      case "home-team-goals-and-match-result":
        value = settleTeamGoalsAndMatchResult(score, "home");
        break;
      case "away-team-goals-and-match-result":
        value = settleTeamGoalsAndMatchResult(score, "away");
        break;
      case "match-result-and-btts": value = settleMatchResultAndBtts(score); break;
      case "total-goals-over-under":
        if (request.line !== undefined) value = settleFullTimeGoalsOverUnder(score, request.line, request.selectionId as OverUnderSide);
        break;
      case "first-half-goals-over-under":
        if (request.line !== undefined) value = settleFirstHalfGoalsOverUnder(score, request.line, request.selectionId as OverUnderSide);
        break;
      case "second-half-goals-over-under":
        if (request.line !== undefined) value = settleSecondHalfGoalsOverUnder(score, request.line, request.selectionId as OverUnderSide);
        break;
      case "total-goals-range": value = settleTotalGoalsRange(score.fullTimeHome, score.fullTimeAway); break;
      case "both-teams-to-score": value = settleFullTimeBtts(score); break;
      case "first-half-btts": value = settleFirstHalfBtts(score); break;
      case "second-half-btts": value = settleSecondHalfBtts(score); break;
      case "first-half-result-and-btts": value = settleFirstHalfResultAndBtts(score); break;
      case "total-goals-over-under-and-btts":
        if (request.line !== undefined) value = settleTotalGoalsOverUnderAndBtts(score, request.line);
        break;
      case "home-full_time-clean-sheet":
        value = settleTeamCleanSheetFromScore(score, "home", request.selectionId);
        break;
      case "away-full_time-clean-sheet":
        value = settleTeamCleanSheetFromScore(score, "away", request.selectionId);
        break;
      case "home-team-scores-both-halves": value = settleHomeTeamScoresBothHalves(score); break;
      case "away-team-scores-both-halves": value = settleAwayTeamScoresBothHalves(score); break;
      case "home-team-wins-both-halves": value = settleHomeTeamWinsBothHalves(score); break;
      case "away-team-wins-both-halves": value = settleAwayTeamWinsBothHalves(score); break;
      case "home-team-wins-a-half": value = settleHomeTeamWinsAtLeastOneHalf(score); break;
      case "away-team-wins-a-half": value = settleAwayTeamWinsAtLeastOneHalf(score); break;
      case "home-team-win-to-nil": value = settleTeamWinToNil(score, "home"); break;
      case "away-team-win-to-nil": value = settleTeamWinToNil(score, "away"); break;
      case "most-goals-half": value = settleMostGoalsHalf(score); break;
      case "home-team-most-goals-half": value = settleTeamMostGoalsHalf(score, "home"); break;
      case "away-team-most-goals-half": value = settleTeamMostGoalsHalf(score, "away"); break;
      case "first-second-half-btts-combination":
      case "both-halves-btts": value = settleFirstAndSecondHalfBtts(score); break;
      case "total-goals-odd-even":
        value = { status: "settled", winningSelectionId: (score.fullTimeHome + score.fullTimeAway) % 2 === 0 ? "even" : "odd" };
        break;
      case "second-half-goals-odd-even":
        value = { status: "settled", winningSelectionId: ((score.fullTimeHome - score.halfTimeHome) +
          (score.fullTimeAway - score.halfTimeAway)) % 2 === 0 ? "even" : "odd" };
        break;
      case "home-team-goals-odd-even":
        value = { status: "settled", winningSelectionId: score.fullTimeHome % 2 === 0 ? "even" : "odd" };
        break;
      case "away-team-goals-odd-even":
        value = { status: "settled", winningSelectionId: score.fullTimeAway % 2 === 0 ? "even" : "odd" };
        break;
      case "first-half-score-odd-even":
        value = { status: "settled", winningSelectionId: (score.halfTimeHome + score.halfTimeAway) % 2 === 0 ? "even" : "odd" };
        break;
      case "handicap-match-result":
        if (request.handicap !== undefined) value = settleEuropeanHandicapResult(score.fullTimeHome, score.fullTimeAway, request.handicap);
        break;
    }
  }

  if (request.marketId === "which-team-advances") {
    if (request.knockout?.status !== "accepted" || !request.knockout.result.advancingTeam) {
      const unavailable = request.knockout;
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: unavailable?.status === "accepted" ? "official_tournament_advancement_result_missing"
          : unavailable?.reason ?? "official_knockout_result_reconciliation_missing",
        ...(unavailable?.status === "conflicted" ? { sourceIds: unavailable.sourceIds } : {}) };
    }
    return finish(request, { status: "settled", winningSelectionId: request.knockout.result.advancingTeam }, request.knockout.sourceIds);
  }

  if (request.marketId === "match-result-method") {
    if (!score) return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
      reason: "official_regulation_score_missing" };
    const regulationWinner = score.fullTimeHome > score.fullTimeAway ? "home"
      : score.fullTimeAway > score.fullTimeHome ? "away" : undefined;
    if (regulationWinner) {
      return finish(request, { status: "settled", winningSelectionId: regulationWinner + "-regular" },
        request.scoreEvidence ? [request.scoreEvidence.sourceId] : undefined);
    }
    if (request.knockout?.status !== "accepted") {
      const unavailable = request.knockout;
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: unavailable?.reason ?? "official_extra_time_and_shootout_result_missing",
        ...(unavailable?.status === "conflicted" ? { sourceIds: unavailable.sourceIds } : {}) };
    }
    const facts = request.knockout.result;
    if (!facts.extraTimePlayed) return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
      reason: "extra_time_not_confirmed_for_drawn_regulation_result", sourceIds: request.knockout.sourceIds };
    const extraTimeWinner = facts.extraTimeHomeGoals > facts.extraTimeAwayGoals ? "home"
      : facts.extraTimeAwayGoals > facts.extraTimeHomeGoals ? "away" : undefined;
    if (extraTimeWinner) {
      return finish(request, { status: "settled", winningSelectionId: extraTimeWinner + "-extra-time" }, request.knockout.sourceIds);
    }
    if (!facts.penaltyShootoutPlayed || facts.penaltyShootoutHomeGoals === undefined || facts.penaltyShootoutAwayGoals === undefined) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: "official_penalty_shootout_result_missing", sourceIds: request.knockout.sourceIds };
    }
    const penaltyWinner = facts.penaltyShootoutHomeGoals > facts.penaltyShootoutAwayGoals ? "home" : "away";
    return finish(request, { status: "settled", winningSelectionId: penaltyWinner + "-penalties" }, request.knockout.sourceIds);
  }

  if (request.marketId === "extra-time-result") {
    if (request.knockout?.status !== "accepted") {
      const unavailable = request.knockout;
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: unavailable?.reason ?? "official_extra_time_result_missing",
        ...(unavailable?.status === "conflicted" ? { sourceIds: unavailable.sourceIds } : {}) };
    }
    const facts = request.knockout.result;
    if (!facts.extraTimePlayed) return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
      reason: "extra_time_not_played_market_void_rule_requires_provider_confirmation", sourceIds: request.knockout.sourceIds };
    const winner = facts.extraTimeHomeGoals > facts.extraTimeAwayGoals ? "1"
      : facts.extraTimeHomeGoals < facts.extraTimeAwayGoals ? "2" : "X";
    return finish(request, { status: "settled", winningSelectionId: winner }, request.knockout.sourceIds);
  }

  if (request.marketId === "penalty-shootout-winner") {
    if (request.knockout?.status !== "accepted") {
      const unavailable = request.knockout;
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: unavailable?.reason ?? "official_penalty_shootout_result_missing",
        ...(unavailable?.status === "conflicted" ? { sourceIds: unavailable.sourceIds } : {}) };
    }
    const facts = request.knockout.result;
    if (!facts.penaltyShootoutPlayed || facts.penaltyShootoutHomeGoals === undefined || facts.penaltyShootoutAwayGoals === undefined) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: "penalty_shootout_not_played_market_void_rule_requires_provider_confirmation", sourceIds: request.knockout.sourceIds };
    }
    const winner = facts.penaltyShootoutHomeGoals > facts.penaltyShootoutAwayGoals ? "home" : "away";
    return finish(request, { status: "settled", winningSelectionId: winner }, request.knockout.sourceIds);
  }

  if (value) return finish(request, value, request.scoreEvidence ? [request.scoreEvidence.sourceId] : undefined);
  if (request.marketId === "red-card-occurs" && request.cards?.status === "accepted") {
    const result = settleRedCardOccurs(request.cards.events);
    return finish(request, result, request.cards.sourceIds);
  }
  if (["nesine-two-way-corner-handicap", "nesine-first-half-two-way-corner-handicap"].includes(request.marketId)) {
    if (request.line === undefined || ![0.5, 1.5, 2.5, 3.5].includes(Math.abs(request.line))) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: "two_way_corner_handicap_requires_published_signed_european_half_line" };
    }
    if (request.cornerEvents?.status !== "accepted") {
      const unavailable = request.cornerEvents;
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: unavailable?.reason ?? "official_corner_event_reconciliation_missing",
        ...(unavailable?.status === "conflicted" ? { sourceIds: unavailable.sourceIds } : {}) };
    }
    const firstHalf = request.marketId === "nesine-first-half-two-way-corner-handicap";
    const events = request.cornerEvents.events.filter(event =>
      event.occurredDuringMarketPeriod && !event.afterFinalWhistle &&
      (!firstHalf || event.period === "first_half"));
    const home = events.filter(event => event.team === "home").length;
    const away = events.filter(event => event.team === "away").length;
    const result = settleEuropeanHandicapResult(home, away, request.line);
    return finish(request, result, request.cornerEvents.sourceIds);
  }

  if (["most-corners-team", "first-half-most-corners-team"].includes(request.marketId)) {
    if (request.cornerEvents?.status !== "accepted") {
      const unavailable = request.cornerEvents;
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: unavailable?.reason ?? "official_corner_event_reconciliation_missing",
        ...(unavailable?.status === "conflicted" ? { sourceIds: unavailable.sourceIds } : {}) };
    }
    const events = request.cornerEvents.events.filter(event =>
      event.occurredDuringMarketPeriod && !event.afterFinalWhistle &&
      (request.marketId !== "first-half-most-corners-team" || event.period === "first_half"));
    const result = settleMostCornersTeam({
      metric: "corners",
      home: events.filter(event => event.team === "home").length,
      away: events.filter(event => event.team === "away").length,
    });
    return finish(request, result, request.cornerEvents.sourceIds);
  }

  if (request.marketId === "first-corner-team") {
    if (request.cornerEvents?.status !== "accepted") {
      const unavailable = request.cornerEvents;
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: unavailable?.reason ?? "official_corner_event_reconciliation_missing",
        ...(unavailable?.status === "conflicted" ? { sourceIds: unavailable.sourceIds } : {}) };
    }
    const result = settleFirstCornerTeam(request.cornerEvents.events);
    return finish(request, result, request.cornerEvents.sourceIds);
  }

  if (request.marketId === "first-goal-team" || request.marketId === "last-goal-team") {
    if (!request.goals) return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: "official_goal_event_reconciliation_missing" };
    if (!["1", "2", "none"].includes(request.selectionId)) {
      return { status: "unsupported", marketId: request.marketId, selectionId: request.selectionId, reason: "unknown_first_or_last_goal_selection" };
    }
    const result = settleVerifiedFirstOrLastGoalTeam(request.goals, request.marketId === "first-goal-team" ? "first" : "last",
      request.selectionId === "1" ? "home" : request.selectionId === "2" ? "away" : "no_goal");
    if (result.status === "blocked") return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: result.reason, ...(result.sourceIds ? { sourceIds: result.sourceIds } : {}) };
    return finish(request, { status: "settled", outcome: result.outcome }, result.sourceIds);
  }
  if (["home-team-total-goals-over-under", "away-team-total-goals-over-under",
    "home-team-first-half-goals-over-under", "away-team-first-half-goals-over-under"].includes(request.marketId)) {
    if (!request.goals || request.line === undefined) return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: "official_goal_events_or_published_line_missing" };
    const team = request.marketId.startsWith("home-") ? "home" : "away";
    const period: TeamGoalCountPeriod = request.marketId.includes("first-half") ? "first_half" : "full_time";
    const result = settleVerifiedTeamGoalsOverUnder(request.goals, team, period, request.line, request.selectionId as OverUnderSide);
    if (result.status === "blocked") return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: result.reason, ...(result.sourceIds ? { sourceIds: result.sourceIds } : {}) };
    return finish(request, { status: "settled", outcome: result.outcome }, result.sourceIds);
  }
  if (["home-full_time-clean-sheet", "away-full_time-clean-sheet"].includes(request.marketId)) {
    if (!request.goals) return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: "official_goal_events_missing" };
    const team = request.marketId.startsWith("home-") ? "home" : "away";
    const opponent = team === "home" ? "away" : "home";
    const result = settleVerifiedTeamToScore(request.goals, opponent, "full_time", request.selectionId === "yes" ? "no" : "yes");
    if (result.status === "blocked") return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: result.reason, ...(result.sourceIds ? { sourceIds: result.sourceIds } : {}) };
    return finish(request, { status: "settled", outcome: result.outcome }, result.sourceIds);
  }

  if (["total-corners-range", "first-half-corners-range", "corner-odd-even", "first-half-corners-odd-even"].includes(request.marketId) &&
    request.statistics?.status === "accepted" && request.statistics.metric === "corners") {
    const firstHalf = request.marketId.startsWith("first-half");
    const value = firstHalf ? request.statistics.firstHalf : request.statistics.fullTime;
    if (request.marketId.includes("range")) {
      const winner = firstHalf ? value <= 4 ? "0-4" : value <= 6 ? "5-6" : "7-plus"
        : value <= 8 ? "0-8" : value <= 11 ? "9-11" : "12-plus";
      return { status: winner === request.selectionId ? "won" : "lost", marketId: request.marketId,
        selectionId: request.selectionId, reason: "official_corner_range_evaluated", sourceIds: request.statistics.sourceIds,
        observedValue: value };
    }
    if (request.selectionId !== "odd" && request.selectionId !== "even") {
      return { status: "unsupported", marketId: request.marketId, selectionId: request.selectionId, reason: "unknown_odd_even_selection" };
    }
    const winner = value % 2 === 0 ? "even" : "odd";
    return { status: winner === request.selectionId ? "won" : "lost", marketId: request.marketId,
      selectionId: request.selectionId, reason: "official_corner_parity_evaluated", sourceIds: request.statistics.sourceIds,
      observedValue: value };
  }

  const goalKickMarketPeriods: Readonly<Record<string, "first_half" | "full_time">> = {
    "team-goal-kicks": "full_time",
    "total-goal-kicks": "full_time",
    "first-half-team-goal-kicks": "first_half",
    "first-half-total-goal-kicks": "first_half",
  };
  const goalKickPeriod = goalKickMarketPeriods[request.marketId];
  if (goalKickPeriod) {
    if (!request.goalKicks) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: "official_goal_kick_count_reconciliation_missing" };
    }
    if (request.threshold === undefined ||
      (request.goalKicks.status === "accepted" &&
        ((request.marketId.includes("team-goal-kicks") && request.team === undefined) ||
         (request.marketId.includes("total-goal-kicks") && request.team !== undefined)))) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: "goal_kick_market_threshold_or_scope_mismatch" };
    }
    const result = settleGoalKickThreshold(request.goalKicks, goalKickPeriod, request.threshold, request.team);
    if (result.status === "blocked") {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: result.reason, ...(result.sourceIds ? { sourceIds: result.sourceIds } : {}) };
    }
    return { status: result.outcome === "win" ? "won" : "lost", marketId: request.marketId,
      selectionId: request.selectionId, reason: "official_goal_kick_threshold_evaluated",
      sourceIds: result.sourceIds, observedValue: result.observedValue };
  }

  const expectedMetric = statMetricForMarket(request.marketId);
  if (expectedMetric && request.statistics) {
    if (request.statistics.status !== "accepted") {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId,
        reason: request.statistics.reason, ...(request.statistics.status === "conflicted" ? { sourceIds: request.statistics.sourceIds } : {}) };
    }
    const expectedPeriod = request.marketId.includes("first-half") ? "first_half"
      : request.marketId.includes("second-half") ? "second_half" : "full_time";
    if (request.statistics.metric !== expectedMetric || request.line === undefined ||
      request.statisticPeriod !== expectedPeriod) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: "statistic_definition_period_or_line_mismatch" };
    }
    const result = settleVerifiedStatOverUnder(request.statistics, request.statisticPeriod, request.line, request.selectionId as OverUnderSide);
    if (result.status === "blocked") return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: result.reason, ...(result.sourceIds ? { sourceIds: result.sourceIds } : {}) };
    return finish(request, { status: "settled", outcome: result.outcome }, result.sourceIds);
  }

  if (request.marketId === "team-most-card-points" && request.cards?.status === "accepted") {
    if (request.cardPeriod !== "full_time") {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: "card_period_does_not_match_market_definition", sourceIds: request.cards.sourceIds };
    }
    if (request.cards.events.some(event => event.teamSide === undefined)) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: "team_scoped_card_events_missing_team_identity", sourceIds: request.cards.sourceIds };
    }
    const homePoints = calculateCardPointsForPeriod(request.cards.events.filter(event => event.teamSide === "home"), NESINE_CARD_POINTS_POLICY, "full_time");
    const awayPoints = calculateCardPointsForPeriod(request.cards.events.filter(event => event.teamSide === "away"), NESINE_CARD_POINTS_POLICY, "full_time");
    const winningSelectionId = homePoints > awayPoints ? "1" : homePoints === awayPoints ? "X" : "2";
    return finish(request, { status: "settled", winningSelectionId }, request.cards.sourceIds);
  }

  const supportedCardPointMarkets = ["total-card-points-over-under", "first-half-card-points-over-under"];
  const supportedCardMarkets = ["total-cards-over-under", "first-half-total-cards-over-under",
    "second-half-total-cards-over-under", "home-team-cards-over-under", "away-team-cards-over-under"];
  if ((supportedCardMarkets.includes(request.marketId) || supportedCardPointMarkets.includes(request.marketId)) && request.cards?.status === "accepted" &&
    request.line !== undefined && request.cardPeriod) {
    const expectedPeriod: CardMarketPeriod = request.marketId.includes("first-half") ? "first_half"
      : request.marketId.includes("second-half") ? "second_half" : "full_time";
    if (request.cardPeriod !== expectedPeriod) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: "card_period_does_not_match_market_definition", sourceIds: request.cards.sourceIds };
    }
    const side = request.selectionId as OverUnderSide;
    const teamSide = request.marketId.startsWith("home-team-") ? "home"
      : request.marketId.startsWith("away-team-") ? "away" : undefined;
    if (teamSide && request.cards.events.some(event => event.teamSide === undefined)) {
      return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: "team_scoped_card_events_missing_team_identity", sourceIds: request.cards.sourceIds };
    }
    const events = teamSide ? request.cards.events.filter(event => event.teamSide === teamSide) : request.cards.events;
    const policy = supportedCardPointMarkets.includes(request.marketId) ? NESINE_CARD_POINTS_POLICY : IDDAA_CARD_COUNT_POLICY;
    const count = calculateCardPointsForPeriod(events, policy, request.cardPeriod);
    if (!Number.isInteger(count) || count < 0) return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: supportedCardPointMarkets.includes(request.marketId) ? "invalid_reconciled_card_points" : "invalid_reconciled_card_count", sourceIds: request.cards.sourceIds };
    const settled = settleEuropeanOverUnder(count, request.line, side);
    if (settled.status === "invalid") return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: settled.reason, sourceIds: request.cards.sourceIds };
    return finish(request, { status: "settled", outcome: settled.outcome }, request.cards.sourceIds);
  }

  if (request.statistics?.status === "unknown" || request.cards?.status === "unknown" || request.goals?.status === "unknown" || request.cornerEvents?.status === "unknown" || request.knockout?.status === "unknown" || request.goalKicks?.status === "unknown") {
    return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: "official_settlement_data_not_available" };
  }
  if (request.statistics?.status === "conflicted" || request.cards?.status === "conflicted" || request.goals?.status === "conflicted" || request.cornerEvents?.status === "conflicted" || request.knockout?.status === "conflicted" || request.goalKicks?.status === "conflicted") {
    return { status: "pending", marketId: request.marketId, selectionId: request.selectionId, reason: "official_sources_conflict" };
  }
  return { status: "unsupported", marketId: request.marketId, selectionId: request.selectionId, reason: "no_verified_settlement_contract_for_market" };
}

function settleTeamCleanSheetFromScore(score: FootballScoreSnapshot, team: "home" | "away", selectionId: string): CanonicalResult {
  if (selectionId !== "yes" && selectionId !== "no") return { status: "invalid", reason: "Unknown yes/no selection" };
  const conceded = team === "home" ? score.fullTimeAway : score.fullTimeHome;
  const clean = conceded === 0;
  return { status: "settled", outcome: (clean === (selectionId === "yes")) ? "win" : "loss" };
}
