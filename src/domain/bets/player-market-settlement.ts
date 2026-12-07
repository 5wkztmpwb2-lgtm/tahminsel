export type PlayerSettlementStatus = "won" | "lost" | "void" | "pending" | "unsupported";
export type PlayerMarketEventPeriod = "first_half" | "second_half" | "extra_time";

export interface PlayerSettlementEvidence {
  matchId: string;
  authority: "official";
  sourceId: string;
  evidenceId: string;
  checkedAt: string;
}

export interface PlayerParticipation {
  playerId: string;
  appeared: boolean;
  started: boolean;
  minutesPlayed: number;
  /** Match minute at which the player entered, when used as a substitute. */
  substitutedOnMinute?: number;
  substitutedOnSequence?: number;
  /** Match minute at which the player left the pitch, when substituted. */
  substitutedOffMinute?: number;
  substitutedOffSequence?: number;
}

export interface PlayerSubstitutionEvent {
  id: string;
  teamId: string;
  minute: number;
  sequence: number;
  phase: "during_play" | "half_time";
  playerOffIds: readonly string[];
  playerOnIds: readonly string[];
}

export interface PlayerGoalEvent {
  id: string;
  playerId: string;
  ownGoal: boolean;
  minute: number;
  period: PlayerMarketEventPeriod;
  sequence: number;
  method?: "header" | "right_foot" | "left_foot" | "other";
  outsidePenaltyArea?: boolean;
  directFreeKick?: boolean;
  assistedByPlayerId?: string;
}

export interface PlayerShotEvent {
  id: string;
  playerId: string;
  minute: number;
  period: PlayerMarketEventPeriod;
  onTarget: boolean;
  bodyPart: "right_foot" | "left_foot" | "head" | "other";
  outsidePenaltyArea: boolean;
}
export interface PlayerTouchEvent {
  id: string;
  playerId: string;
  minute: number;
  period: PlayerMarketEventPeriod;
  fieldZone: "own_half" | "opponent_half";
}
export interface PlayerPenaltyEvent {
  id: string;
  awardedToPlayerId: string;
  goalkeeperId: string;
  takenByPlayerId?: string;
  minute: number;
  sequence: number;
  period: PlayerMarketEventPeriod | "penalty_shootout";
  converted: boolean;
}
export interface PlayerCardEvent {
  id: string;
  playerId: string;
  kind: "yellow" | "direct_red" | "second_yellow_red";
  minute: number;
  period: PlayerMarketEventPeriod;
  afterFinalWhistle: boolean;
}

export interface PlayerMatchStatistics {
  shots?: number;
  shots_on_target?: number;
  goalkeeper_saves?: number;
  passes?: number;
  passes_completed?: number;
  tackles?: number;
  fouls_committed?: number;
  fouls_won?: number;
  offsides?: number;
  assists?: number;
  right_foot_shots_on_target?: number;
  left_foot_shots_on_target?: number;
  header_shots_on_target?: number;
  outside_box_shots_on_target?: number;
}

export interface PlayerComboCondition {
  metric: keyof PlayerMatchStatistics;
  minimum: number;
}
export interface PlayerSpecialActionObservation {
  matchId: string;
  playerId: string;
  actionCode: string;
  count: number;
  sourceId: string;
  evidenceId: string;
}

export interface PlayerMarketSettlementInput {
  matchId: string;
  marketId: string;
  /** Canonical player ID from the exact match-specific player selection. */
  playerId: string;
  homeTeamId: string;
  awayTeamId: string;
  playerTeamId: string;
  matchStatus: "scheduled" | "live" | "finished" | "postponed" | "abandoned" | "cancelled";
  marketPhase?: "pre_match" | "live";
  participation?: PlayerParticipation;
  goals?: readonly PlayerGoalEvent[];
  goalsComplete?: boolean;
  cards?: readonly PlayerCardEvent[];
  cardsComplete?: boolean;
  statistics?: PlayerMatchStatistics;
  statisticsComplete?: boolean;
  shots?: readonly PlayerShotEvent[];
  shotsComplete?: boolean;
  penalties?: readonly PlayerPenaltyEvent[];
  penaltiesComplete?: boolean;
  touches?: readonly PlayerTouchEvent[];
  touchesComplete?: boolean;
  substitutions?: readonly PlayerSubstitutionEvent[];
  substitutionsComplete?: boolean;
  comboConditions?: readonly PlayerComboCondition[];
  specialAction?: PlayerSpecialActionObservation;
  expectedSpecialActionCode?: string;
  playerRole?: "goalkeeper" | "outfield";
  homeGoalkeeperId?: string;
  awayGoalkeeperId?: string;
  secondaryPlayerId?: string;
  playerOfMatchId?: string;
  expectedHomeGoals?: number;
  expectedAwayGoals?: number;
  /** Required for player-and-team-win combo markets. */
  homeGoals?: number;
  awayGoals?: number;
  tertiaryThreshold?: number;
  matchGoalsLine?: number;
  /** Dynamic threshold shown in the actual bulletin; never guessed. */
  threshold?: number;
  /** Required for player score/assist/shot combo markets when the market specifies a line. */
  secondaryThreshold?: number;
  evidence?: PlayerSettlementEvidence;
}

export interface PlayerMarketSettlement {
  status: PlayerSettlementStatus;
  marketId: string;
  playerId: string;
  reason: string;
  observedValue?: number | string;
  evidence?: PlayerSettlementEvidence;
}

export const MATCH_LEVEL_PLAYER_MARKETS: ReadonlySet<string> = new Set([
  "three-substitutions-same-time", "halftime-substitution", "any-player-two-plus-assists", "goalkeepers-face-penalty", "direct-red-card", "penalty-occurs",
]);

const FIRST_XI_ALWAYS_REQUIRED = new Set(["player-combo", "player-special-action"]);
const FIRST_XI_REQUIRED = new Set([
  "player-scores-both-halves", "player-hat-trick", "player-to-score-and-team-win",
  "player-header-goal", "player-outside-box-goal", "player-free-kick-goal",
  "player-to-be-carded", "player-to-score-and-carded", "player-to-assist",
  "player-to-score-or-assist", "player-shots", "player-shots-on-target",
  "player-goalkeeper-saves", "player-passes", "player-passes-completed",
  "player-tackles", "player-fouls-committed", "player-fouls-won", "player-offside",
  "player-two-plus-goals", "player-right-foot-goal", "player-left-foot-goal",
  "player-right-foot-shot-on-target", "player-left-foot-shot-on-target",
  "player-header-shot-on-target", "player-outside-box-shot-on-target",
  "player-shot-on-target-both-halves", "player-perfect-hat-trick-shots",
  "player-perfect-hat-trick-shots-on-target", "player-assist-to-player-goal",
  "either-player-assists", "player-commits-and-wins-foul", "player-man-of-the-match",
  "player-wins-penalty", "player-scores-after-missing-penalty", "player-substituted-off", "player-score-and-correct-match-score",
  "player-shots-and-goals-combo", "player-shots-shots-on-target-goals-combo",
  "player-shots-on-target-and-goals-combo", "player-shots-on-target-and-team-win-combo",
  "player-goals-and-team-win-combo", "player-goals-team-win-and-match-over-combo",
  "goalkeeper-opponent-half-touch", "player-combo", "player-special-action",
]);

const METRIC_BY_MARKET: Readonly<Record<string, keyof PlayerMatchStatistics>> = {
  "player-shots": "shots",
  "player-shots-on-target": "shots_on_target",
  "player-goalkeeper-saves": "goalkeeper_saves",
  "player-passes": "passes",
  "player-passes-completed": "passes_completed",
  "player-tackles": "tackles",
  "player-fouls-committed": "fouls_committed",
  "player-fouls-won": "fouls_won",
  "player-offside": "offsides",
};

function output(input: PlayerMarketSettlementInput, status: PlayerSettlementStatus, reason: string, observedValue?: number | string): PlayerMarketSettlement {
  return {
    status, marketId: input.marketId, playerId: input.playerId, reason,
    ...(observedValue === undefined ? {} : { observedValue }),
    ...(status === "won" || status === "lost" || status === "void" ? (input.evidence ? { evidence: input.evidence } : {}) : {}),
  };
}

function validEvidence(input: PlayerMarketSettlementInput): boolean {
  const e = input.evidence;
  return e?.authority === "official" && Boolean(input.matchId?.trim()) && e.matchId === input.matchId && Boolean(e.sourceId?.trim()) &&
    Boolean(e.evidenceId?.trim()) && Number.isFinite(Date.parse(e.checkedAt ?? ""));
}

function validGoals(goals: readonly PlayerGoalEvent[]): boolean {
  const ids = new Set<string>(), sequences = new Set<number>();
  return Array.isArray(goals) && goals.every(goal => {
    if (!goal || !goal.id?.trim() || ids.has(goal.id) || !goal.playerId?.trim() ||
      !Number.isInteger(goal.minute) || goal.minute < 1 ||
      !["first_half", "second_half", "extra_time"].includes(goal.period) ||
      !Number.isInteger(goal.sequence) || goal.sequence < 0 || sequences.has(goal.sequence) ||
      typeof goal.ownGoal !== "boolean") return false;
    ids.add(goal.id); sequences.add(goal.sequence);
    return true;
  });
}

function validCards(cards: readonly PlayerCardEvent[]): boolean {
  const ids = new Set<string>();
  return Array.isArray(cards) && cards.every(card => {
    if (!card || !card.id?.trim() || ids.has(card.id) || !card.playerId?.trim() ||
      !["yellow", "direct_red", "second_yellow_red"].includes(card.kind) ||
      !Number.isInteger(card.minute) || card.minute < 1 ||
      !["first_half", "second_half", "extra_time"].includes(card.period) ||
      typeof card.afterFinalWhistle !== "boolean") return false;
    ids.add(card.id);
    return true;
  });
}

function eligibleSubstitutions(input: PlayerMarketSettlementInput): PlayerSubstitutionEvent[] | null {
  if (!input.substitutions || input.substitutionsComplete !== true || !Array.isArray(input.substitutions)) return null;
  const ids = new Set<string>();
  const valid = input.substitutions.every(event => {
    if (!event || !event.id?.trim() || ids.has(event.id) ||
      ![input.homeTeamId, input.awayTeamId].includes(event.teamId) ||
      !Number.isInteger(event.minute) || event.minute < 0 ||
      !Number.isInteger(event.sequence) || event.sequence < 0 ||
      !["during_play", "half_time"].includes(event.phase) ||
      !Array.isArray(event.playerOffIds) || !Array.isArray(event.playerOnIds) ||
      event.playerOffIds.length < 1 || event.playerOffIds.length !== event.playerOnIds.length ||
      event.playerOffIds.some((id: string) => !id?.trim()) || event.playerOnIds.some((id: string) => !id?.trim()) ||
      new Set(event.playerOffIds).size !== event.playerOffIds.length ||
      new Set(event.playerOnIds).size !== event.playerOnIds.length) return false;
    ids.add(event.id);
    return true;
  });
  return valid ? [...input.substitutions] : null;
}

function eligibleGoals(input: PlayerMarketSettlementInput, includeExtraTime: boolean): PlayerGoalEvent[] | null {
  if (!input.goals || input.goalsComplete !== true || !validGoals(input.goals)) return null;
  return input.goals.filter(goal => !goal.ownGoal && (includeExtraTime || goal.period !== "extra_time"));
}

function eligibleShots(input: PlayerMarketSettlementInput): PlayerShotEvent[] | null {
  if (!input.shots || input.shotsComplete !== true || !Array.isArray(input.shots)) return null;
  const ids = new Set<string>();
  const valid = input.shots.every(shot => {
    if (!shot || !shot.id?.trim() || ids.has(shot.id) || !shot.playerId?.trim() ||
      !Number.isInteger(shot.minute) || shot.minute < 1 ||
      !["first_half", "second_half", "extra_time"].includes(shot.period) ||
      typeof shot.onTarget !== "boolean" || typeof shot.outsidePenaltyArea !== "boolean" ||
      !["right_foot", "left_foot", "head", "other"].includes(shot.bodyPart)) return false;
    ids.add(shot.id);
    return true;
  });
  return valid ? [...input.shots] : null;
}
function eligiblePenalties(input: PlayerMarketSettlementInput): PlayerPenaltyEvent[] | null {
  if (!input.penalties || input.penaltiesComplete !== true || !Array.isArray(input.penalties)) return null;
  const ids = new Set<string>();
  const valid = input.penalties.every(event => {
    if (!event || !event.id?.trim() || ids.has(event.id) || !event.awardedToPlayerId?.trim() ||
      !event.goalkeeperId?.trim() || !Number.isInteger(event.minute) || event.minute < 1 ||
      !Number.isInteger(event.sequence) || event.sequence < 0 ||
      !["first_half", "second_half", "extra_time", "penalty_shootout"].includes(event.period) ||
      typeof event.converted !== "boolean") return false;
    ids.add(event.id);
    return true;
  });
  return valid ? [...input.penalties] : null;
}
function eligibleCards(input: PlayerMarketSettlementInput): PlayerCardEvent[] | null {
  if (!input.cards || input.cardsComplete !== true || !validCards(input.cards)) return null;
  return input.cards.filter(card => !card.afterFinalWhistle);
}

/**
 * Applies official player-market settlement to one named player in one match.
 * A non-participant is void (1.00); a participant with no qualifying event loses.
 * This is settlement logic only: it does not verify or promote the bookmaker mapping.
 */
export function settlePlayerMarket(input: PlayerMarketSettlementInput): PlayerMarketSettlement {
  if (!input || !input.marketId?.trim() || !input.playerId?.trim() ||
    !input.homeTeamId?.trim() || !input.awayTeamId?.trim() ||
    input.homeTeamId === input.awayTeamId ||
    ![input.homeTeamId, input.awayTeamId].includes(input.playerTeamId)) {
    return output(input, "unsupported", "invalid_match_or_player_identity");
  }
  if (input.matchStatus === "cancelled" || input.matchStatus === "postponed" || input.matchStatus === "abandoned") {
    return output(input, "void", "match_status_voids_player_selection");
  }
  if (input.matchStatus !== "finished") return output(input, "pending", "match_not_final");
  if (!validEvidence(input)) return output(input, "pending", "official_player_settlement_evidence_missing");
  if (!MATCH_LEVEL_PLAYER_MARKETS.has(input.marketId)) {
    if (!input.participation || input.participation.playerId !== input.playerId ||
      typeof input.participation.appeared !== "boolean" || typeof input.participation.started !== "boolean" ||
      !Number.isInteger(input.participation.minutesPlayed) || input.participation.minutesPlayed < 0) {
      return output(input, "pending", "official_player_participation_missing_or_invalid");
    }
    if (!input.participation.appeared || input.participation.minutesPlayed === 0) {
      return output(input, "void", "selected_player_did_not_participate");
    }
  }
  if ((FIRST_XI_ALWAYS_REQUIRED.has(input.marketId) || (input.marketPhase !== "live" && FIRST_XI_REQUIRED.has(input.marketId))) && !input.participation?.started) {
    return output(input, "void", "market_requires_starting_xi_player");
  }

  const settle = (won: boolean, reason: string, value?: number | string) =>
    output(input, won ? "won" : "lost", reason, value);

  if (["player-to-score", "player-first-goalscorer", "player-last-goalscorer",
    "player-scores-both-halves", "player-hat-trick", "player-to-score-and-team-win",
    "player-header-goal", "player-outside-box-goal", "player-free-kick-goal",
    "player-to-score-and-carded", "player-to-score-or-assist", "player-two-plus-goals",
    "player-right-foot-goal", "player-left-foot-goal"].includes(input.marketId)) {
    const includeExtra = ["player-scores-both-halves", "player-hat-trick", "player-to-score-and-team-win",
      "player-header-goal", "player-outside-box-goal", "player-free-kick-goal", "player-to-score-and-carded",
      "player-two-plus-goals", "player-right-foot-goal", "player-left-foot-goal"].includes(input.marketId);
    const goals = eligibleGoals(input, includeExtra);
    if (!goals) return output(input, "pending", "complete_official_player_goal_events_missing");
    const playerGoals = goals.filter(goal => goal.playerId === input.playerId);
    switch (input.marketId) {
      case "player-to-score":
        return settle(playerGoals.length > 0, "player_goal_event_checked", playerGoals.length);
      case "player-first-goalscorer":
      case "player-last-goalscorer": {
        const ordered = [...goals].sort((a, b) => a.minute - b.minute || a.sequence - b.sequence);
        const selected = input.marketId === "player-first-goalscorer" ? ordered[0] : ordered[ordered.length - 1];
        if (!selected) return settle(false, "no_qualifying_goal_in_market_period");
        const participation = input.participation;
        if (participation?.substitutedOnMinute !== undefined) {
          if (selected.minute < participation.substitutedOnMinute) {
            return output(input, "void", "selected_player_entered_after_scoring_event");
          }
          if (selected.minute === participation.substitutedOnMinute &&
            participation.substitutedOnSequence === undefined) {
            return output(input, "pending", "same_minute_substitution_order_unverified");
          }
          if (selected.minute === participation.substitutedOnMinute &&
            participation.substitutedOnSequence! > selected.sequence) {
            return output(input, "void", "selected_player_entered_after_scoring_event");
          }
        }
        if (input.marketId === "player-last-goalscorer" &&
          participation?.substitutedOffMinute !== undefined) {
          if (selected.minute > participation.substitutedOffMinute) {
            return output(input, "void", "selected_player_substituted_before_last_goal");
          }
          if (selected.minute === participation.substitutedOffMinute &&
            participation.substitutedOffSequence === undefined) {
            return output(input, "pending", "same_minute_substitution_order_unverified");
          }
          if (selected.minute === participation.substitutedOffMinute &&
            participation.substitutedOffSequence! < selected.sequence) {
            return output(input, "void", "selected_player_substituted_before_last_goal");
          }
        }
        return settle(selected.playerId === input.playerId, "first_or_last_player_goal_checked", selected.playerId);
      }
      case "player-scores-both-halves": {
        const first = playerGoals.some(goal => goal.period === "first_half");
        const second = playerGoals.some(goal => goal.period === "second_half");
        return settle(first && second, "player_scored_in_each_half_checked", first && second ? "yes" : "no");
      }
      case "player-hat-trick":
      case "player-two-plus-goals": {
        const required = input.marketId === "player-hat-trick" ? 3 : (input.threshold ?? 2);
        if (!Number.isInteger(required) || required < 1) return output(input, "pending", "valid_player_goal_threshold_missing");
        return settle(playerGoals.length >= required, "player_goal_threshold_checked", playerGoals.length);
      }
      case "player-to-score-and-team-win": {
        if (!Number.isInteger(input.homeGoals) || !Number.isInteger(input.awayGoals)) return output(input, "pending", "official_final_score_missing");
        const won = input.playerTeamId === input.homeTeamId ? input.homeGoals! > input.awayGoals! : input.awayGoals! > input.homeGoals!;
        return settle(playerGoals.length > 0 && won, "player_goal_and_team_result_checked");
      }
      case "player-header-goal":
        return settle(playerGoals.some(goal => goal.method === "header"), "player_header_goal_checked");
      case "player-outside-box-goal":
        return settle(playerGoals.some(goal => goal.outsidePenaltyArea === true), "player_outside_box_goal_checked");
      case "player-free-kick-goal":
        return settle(playerGoals.some(goal => goal.directFreeKick === true), "player_direct_free_kick_goal_checked");
      case "player-to-score-and-carded": {
        const cards = eligibleCards(input);
        if (!cards) return output(input, "pending", "complete_official_player_card_events_missing");
        return settle(playerGoals.length > 0 && cards.some(card => card.playerId === input.playerId), "player_goal_and_card_checked");
      }
      case "player-to-score-or-assist": {
        const stats = input.statistics;
        if (stats?.assists === undefined || !input.statisticsComplete) return output(input, "pending", "complete_official_player_assist_stat_missing");
        return settle(playerGoals.length > 0 || stats.assists > 0, "player_goal_or_assist_checked");
      }
      case "player-right-foot-goal":
        return settle(playerGoals.some(goal => goal.method === "right_foot"), "player_right_foot_goal_checked");
      case "player-left-foot-goal":
        return settle(playerGoals.some(goal => goal.method === "left_foot"), "player_left_foot_goal_checked");
    }
  }

  if (input.marketId === "player-to-be-carded") {
    const cards = eligibleCards(input);
    if (!cards) return output(input, "pending", "complete_official_player_card_events_missing");
    return settle(cards.some(card => card.playerId === input.playerId), "player_card_event_checked");
  }

  if (input.marketId === "player-right-foot-shot-on-target" ||
    input.marketId === "player-left-foot-shot-on-target" ||
    input.marketId === "player-header-shot-on-target" ||
    input.marketId === "player-outside-box-shot-on-target" ||
    input.marketId === "player-shot-on-target-both-halves" ||
    input.marketId === "player-perfect-hat-trick-shots" ||
    input.marketId === "player-perfect-hat-trick-shots-on-target") {
    const shots = eligibleShots(input);
    if (!shots) return output(input, "pending", "complete_official_player_shot_events_missing");
    const playerShots = shots.filter(shot => shot.playerId === input.playerId);
    const onTarget = playerShots.filter(shot => shot.onTarget);
    if (input.marketId === "player-right-foot-shot-on-target") return settle(onTarget.some(shot => shot.bodyPart === "right_foot"), "right_foot_shot_on_target_checked");
    if (input.marketId === "player-left-foot-shot-on-target") return settle(onTarget.some(shot => shot.bodyPart === "left_foot"), "left_foot_shot_on_target_checked");
    if (input.marketId === "player-header-shot-on-target") return settle(onTarget.some(shot => shot.bodyPart === "head"), "header_shot_on_target_checked");
    if (input.marketId === "player-outside-box-shot-on-target") return settle(onTarget.some(shot => shot.outsidePenaltyArea), "outside_box_shot_on_target_checked");
    if (input.marketId === "player-shot-on-target-both-halves") {
      const first = onTarget.some(shot => shot.period === "first_half");
      const second = onTarget.some(shot => shot.period === "second_half");
      return settle(first && second, "player_shot_on_target_each_half_checked");
    }
    const bodyParts = new Set(playerShots.map(shot => shot.bodyPart));
    const required = input.marketId === "player-perfect-hat-trick-shots-on-target" ? new Set(onTarget.map(shot => shot.bodyPart)) : bodyParts;
    return settle(required.has("right_foot") && required.has("left_foot") && required.has("head"), "player_three_body_part_shots_checked");
  }
  if (input.marketId === "player-assist-to-player-goal") {
    if (!input.secondaryPlayerId) return output(input, "pending", "second_player_identity_missing");
    const goals = eligibleGoals(input, true);
    if (!goals) return output(input, "pending", "complete_official_goal_assist_events_missing");
    return settle(goals.some(goal => goal.playerId === input.secondaryPlayerId && goal.assistedByPlayerId === input.playerId),
      "specified_player_assist_to_specified_scorer_checked");
  }
  if (input.marketId === "either-player-assists") {
    if (!input.secondaryPlayerId) return output(input, "pending", "second_player_identity_missing");
    const goals = eligibleGoals(input, true);
    if (!goals) return output(input, "pending", "complete_official_goal_assist_events_missing");
    return settle(goals.some(goal => goal.assistedByPlayerId === input.playerId || goal.assistedByPlayerId === input.secondaryPlayerId),
      "either_selected_player_assist_checked");
  }
  if (input.marketId === "player-commits-and-wins-foul") {
    if (!input.statisticsComplete || input.statistics?.fouls_committed === undefined || input.statistics?.fouls_won === undefined) {
      return output(input, "pending", "complete_official_player_foul_statistics_missing");
    }
    return settle(input.statistics.fouls_committed > 0 && input.statistics.fouls_won > 0, "player_committed_and_won_foul_checked");
  }
  if (input.marketId === "player-man-of-the-match") {
    if (!input.playerOfMatchId) return output(input, "pending", "official_player_of_match_award_missing");
    return settle(input.playerOfMatchId === input.playerId, "official_player_of_match_award_checked", input.playerOfMatchId);
  }
  if (input.marketId === "three-substitutions-same-time" || input.marketId === "halftime-substitution") {
    const events = eligibleSubstitutions(input);
    if (!events) return output(input, "pending", "complete_official_substitution_events_missing");
    const winningEvent = input.marketId === "halftime-substitution"
      ? events.find(event => event.phase === "half_time" && event.playerOnIds.length > 0)
      : events.find(event => event.playerOnIds.length >= 3);
    return settle(Boolean(winningEvent), input.marketId === "halftime-substitution"
      ? "official_half_time_substitution_checked" : "official_three_simultaneous_substitutions_checked",
      winningEvent?.playerOnIds.length ?? 0);
  }

  if (input.marketId === "any-player-two-plus-assists") {
    const goals = eligibleGoals(input, true);
    if (!goals) return output(input, "pending", "complete_official_goal_assist_events_missing");
    const assistsByPlayer = new Map<string, number>();
    for (const goal of goals) {
      if (goal.assistedByPlayerId) assistsByPlayer.set(goal.assistedByPlayerId,
        (assistsByPlayer.get(goal.assistedByPlayerId) ?? 0) + 1);
    }
    const maximum = Math.max(0, ...assistsByPlayer.values());
    return settle(maximum >= 2, "official_any_player_two_assists_checked", maximum);
  }

  if (input.marketId === "player-combo") {
    const conditions = input.comboConditions;
    if (!conditions || conditions.length < 2 || conditions.length > 5 ||
      !input.statisticsComplete || !input.statistics) {
      return output(input, "pending", "complete_published_player_combo_conditions_and_stats_missing");
    }
    const seen = new Set<keyof PlayerMatchStatistics>();
    const valid = conditions.every(condition => {
      if (!condition || !Object.prototype.hasOwnProperty.call(input.statistics!, condition.metric) ||
        seen.has(condition.metric) || !Number.isInteger(condition.minimum) || condition.minimum < 0) return false;
      seen.add(condition.metric);
      const value = input.statistics![condition.metric];
      return value !== undefined && Number.isFinite(value) && value >= 0;
    });
    if (!valid) return output(input, "pending", "invalid_or_incomplete_published_player_combo_conditions");
    const passed = conditions.every(condition => input.statistics![condition.metric]! >= condition.minimum);
    return settle(passed, "all_published_player_combo_conditions_checked",
      conditions.filter(condition => input.statistics![condition.metric]! >= condition.minimum).length);
  }

  if (input.marketId === "player-special-action") {
    const action = input.specialAction;
    if (!input.expectedSpecialActionCode?.trim() || !action ||
      action.matchId !== input.matchId || action.playerId !== input.playerId ||
      action.actionCode !== input.expectedSpecialActionCode || !action.sourceId?.trim() ||
      !action.evidenceId?.trim() || action.sourceId !== input.evidence?.sourceId || !Number.isInteger(action.count) || action.count < 0) {
      return output(input, "pending", "official_player_special_action_code_or_observation_missing");
    }
    if (!Number.isInteger(input.threshold) || input.threshold! < 0) {
      return output(input, "pending", "published_player_special_action_threshold_missing");
    }
    return settle(action.count >= input.threshold!, "official_player_special_action_threshold_checked", action.count);
  }

  if (input.marketId === "direct-red-card") {
    const cards = eligibleCards(input);
    if (!cards) return output(input, "pending", "complete_official_player_card_events_missing");
    const directReds = cards.filter(card => card.kind === "direct_red" && (card.period === "first_half" || card.period === "second_half"));
    return settle(directReds.length > 0, "official_direct_red_card_without_prior_yellow_checked", directReds.length);
  }

  if (input.marketId === "goalkeeper-opponent-half-touch") {
    if (input.playerRole === "outfield") return output(input, "void", "selected_player_is_not_a_goalkeeper");
    if (input.playerRole !== "goalkeeper") return output(input, "pending", "official_goalkeeper_role_missing_or_mismatched");
    if (!input.touches || input.touchesComplete !== true) return output(input, "pending", "complete_official_player_touch_events_missing");
    const ids = new Set<string>();
    const valid = input.touches.every(touch => {
      if (!touch || !touch.id?.trim() || ids.has(touch.id) || !touch.playerId?.trim() ||
        !Number.isInteger(touch.minute) || touch.minute < 1 ||
        !["first_half", "second_half", "extra_time"].includes(touch.period) ||
        !["own_half", "opponent_half"].includes(touch.fieldZone)) return false;
      ids.add(touch.id);
      return true;
    });
    if (!valid) return output(input, "pending", "invalid_official_player_touch_events");
    return settle(input.touches.some(touch => touch.playerId === input.playerId && touch.fieldZone === "opponent_half"),
      "goalkeeper_opponent_half_touch_checked");
  }

  if (input.marketId === "player-scores-after-missing-penalty") {
    const penalties = eligiblePenalties(input)?.filter(event => event.period !== "penalty_shootout") ?? null;
    const goals = eligibleGoals(input, true);
    if (!penalties || !goals) return output(input, "pending", "complete_official_player_penalty_and_goal_events_missing");
    const missedBeforeGoal = penalties.some(penalty => penalty.takenByPlayerId === input.playerId && !penalty.converted &&
      goals.some(goal => goal.playerId === input.playerId &&
        (goal.minute > penalty.minute || (goal.minute === penalty.minute && goal.sequence > penalty.sequence))));
    return settle(missedBeforeGoal, "player_scored_after_missing_penalty_checked");
  }

  if (input.marketId === "penalty-occurs") {
    const penalties = eligiblePenalties(input);
    if (!penalties) return output(input, "pending", "complete_official_penalty_events_missing");
    const regulationPenalties = penalties.filter(event => event.period === "first_half" || event.period === "second_half");
    return settle(regulationPenalties.length > 0, "official_90_minute_penalty_events_checked", regulationPenalties.length);
  }

  if (input.marketId === "goalkeepers-face-penalty") {
    if (!input.homeGoalkeeperId?.trim() || !input.awayGoalkeeperId?.trim() ||
      input.homeGoalkeeperId === input.awayGoalkeeperId) {
      return output(input, "pending", "both_official_goalkeeper_identities_missing");
    }
    const penalties = eligiblePenalties(input);
    if (!penalties) return output(input, "pending", "complete_official_penalty_and_shootout_events_missing");
    const shootoutPenalties = penalties.filter(event => event.period === "penalty_shootout");
    const faced = new Set(shootoutPenalties.map(event => event.goalkeeperId));
    const bothFaced = faced.has(input.homeGoalkeeperId) && faced.has(input.awayGoalkeeperId);
    return settle(bothFaced, "both_opposing_goalkeepers_faced_a_penalty_checked",
      Number(faced.has(input.homeGoalkeeperId)) + Number(faced.has(input.awayGoalkeeperId)));
  }

  if (input.marketId === "player-wins-penalty") {
    const penalties = eligiblePenalties(input)?.filter(event => event.period !== "penalty_shootout") ?? null;
    if (!penalties) return output(input, "pending", "complete_official_penalty_events_missing");
    return settle(penalties.some(event => event.awardedToPlayerId === input.playerId), "player_won_penalty_event_checked");
  }
  if (input.marketId === "player-substituted-off") {
    if (input.participation?.substitutedOffMinute === undefined) return output(input, "pending", "official_substitution_event_missing");
    return settle(true, "player_substituted_off_event_checked", input.participation.substitutedOffMinute);
  }
  if (input.marketId === "player-score-and-correct-match-score") {
    const goals = eligibleGoals(input, true);
    if (!goals) return output(input, "pending", "complete_official_player_goal_events_missing");
    if (!Number.isInteger(input.homeGoals) || !Number.isInteger(input.awayGoals) ||
      !Number.isInteger(input.expectedHomeGoals) || !Number.isInteger(input.expectedAwayGoals)) {
      return output(input, "pending", "official_and_selected_exact_score_missing");
    }
    const exactScore = input.homeGoals === input.expectedHomeGoals && input.awayGoals === input.expectedAwayGoals;
    return settle(goals.some(goal => goal.playerId === input.playerId) && exactScore, "player_goal_and_exact_match_score_checked");
  }
  if (["player-shots-and-goals-combo", "player-shots-shots-on-target-goals-combo",
    "player-shots-on-target-and-goals-combo", "player-shots-on-target-and-team-win-combo"].includes(input.marketId)) {
    const goals = eligibleGoals(input, true);
    const shots = eligibleShots(input);
    if (!goals || !shots) return output(input, "pending", "complete_official_player_goal_and_shot_events_missing");
    const playerGoals = goals.filter(goal => goal.playerId === input.playerId).length;
    const playerShots = shots.filter(shot => shot.playerId === input.playerId);
    const onTarget = playerShots.filter(shot => shot.onTarget).length;
    const primary = input.threshold;
    if (!Number.isInteger(primary) || primary! < 1) return output(input, "pending", "published_player_threshold_missing");
    if (input.marketId === "player-shots-and-goals-combo" ||
      input.marketId === "player-shots-on-target-and-goals-combo") {
      if (!Number.isInteger(input.secondaryThreshold) || input.secondaryThreshold! < 1) {
        return output(input, "pending", "published_goal_threshold_missing");
      }
      const shotValue = input.marketId === "player-shots-and-goals-combo" ? playerShots.length : onTarget;
      return settle(shotValue >= primary! && playerGoals >= input.secondaryThreshold!, "player_shot_and_goal_thresholds_checked");
    }
    if (input.marketId === "player-shots-shots-on-target-goals-combo") {
      if (!Number.isInteger(input.secondaryThreshold) || input.secondaryThreshold! < 1 ||
        !Number.isInteger(input.tertiaryThreshold) || input.tertiaryThreshold! < 1) {
        return output(input, "pending", "all_three_published_player_thresholds_required");
      }
      return settle(playerShots.length >= primary! && onTarget >= input.secondaryThreshold! &&
        playerGoals >= input.tertiaryThreshold!, "player_shot_on_target_goal_thresholds_checked");
    }
    if (!Number.isInteger(input.homeGoals) || !Number.isInteger(input.awayGoals)) {
      return output(input, "pending", "official_final_score_missing");
    }
    const teamWon = input.playerTeamId === input.homeTeamId
      ? input.homeGoals! > input.awayGoals! : input.awayGoals! > input.homeGoals!;
    return settle(onTarget >= primary! && teamWon, "player_shots_on_target_and_team_win_checked");
  }

  if (input.marketId === "player-goals-and-team-win-combo" ||
    input.marketId === "player-goals-team-win-and-match-over-combo") {
    const goals = eligibleGoals(input, true);
    if (!goals) return output(input, "pending", "complete_official_player_goal_events_missing");
    const playerGoals = goals.filter(goal => goal.playerId === input.playerId).length;
    if (!Number.isInteger(input.threshold) || input.threshold! < 1) {
      return output(input, "pending", "published_goal_threshold_missing");
    }
    if (!Number.isInteger(input.homeGoals) || !Number.isInteger(input.awayGoals)) {
      return output(input, "pending", "official_final_score_missing");
    }
    const teamWon = input.playerTeamId === input.homeTeamId
      ? input.homeGoals! > input.awayGoals! : input.awayGoals! > input.homeGoals!;
    if (input.marketId === "player-goals-and-team-win-combo") {
      return settle(playerGoals >= input.threshold! && teamWon, "player_goals_and_team_win_checked");
    }
    if (!Number.isFinite(input.matchGoalsLine) || input.matchGoalsLine! < 0) {
      return output(input, "pending", "published_match_goals_line_missing");
    }
    const matchOver = input.homeGoals! + input.awayGoals! > input.matchGoalsLine!;
    return settle(playerGoals >= input.threshold! && teamWon && matchOver, "player_goals_team_win_and_match_over_checked");
  }

  if (input.marketId === "player-to-assist") {
    const goals = eligibleGoals(input, true);
    if (!goals) return output(input, "pending", "complete_official_goal_assist_events_missing");
    return settle(goals.some(goal => goal.assistedByPlayerId === input.playerId), "official_goal_assist_event_checked");
  }

  if (input.marketId === "player-goalkeeper-saves") {
    if (input.playerRole === "outfield") return output(input, "void", "selected_player_is_not_a_goalkeeper");
    if (input.playerRole !== "goalkeeper") return output(input, "pending", "official_goalkeeper_role_missing_or_mismatched");
  }

  const metric = METRIC_BY_MARKET[input.marketId];
  if (metric) {
    if (!input.statisticsComplete || input.statistics?.[metric] === undefined) {
      return output(input, "pending", "complete_official_selected_player_stat_missing");
    }
    const value = input.statistics[metric]!;
    if (!Number.isFinite(value) || value < 0) return output(input, "pending", "invalid_official_player_statistic");
    const threshold = input.threshold;
    if (!Number.isInteger(threshold) || threshold! < 1) return output(input, "pending", "published_integer_player_threshold_missing");
    return settle(value >= threshold!, "player_statistic_at_least_published_threshold", value);
  }

  return output(input, "unsupported", "market_requires_a_distinct_official_event_contract");
}

/** Helper for UI/runtime: only these player market IDs have a settlement rule in this module. */
export const PLAYER_MARKETS_WITH_SETTLEMENT = [
  "player-to-score", "player-first-goalscorer", "player-last-goalscorer",
  "player-scores-both-halves", "player-hat-trick", "player-to-score-and-team-win",
  "player-header-goal", "player-outside-box-goal", "player-free-kick-goal",
  "player-to-be-carded", "player-to-score-and-carded", "player-to-assist",
  "player-to-score-or-assist", "player-shots", "player-shots-on-target",
  "player-goalkeeper-saves", "player-passes", "player-passes-completed",
  "player-tackles", "player-fouls-committed", "player-fouls-won", "player-offside",
  "player-two-plus-goals", "player-right-foot-goal", "player-left-foot-goal",
  "player-right-foot-shot-on-target", "player-left-foot-shot-on-target",
  "player-header-shot-on-target", "player-outside-box-shot-on-target",
  "player-shot-on-target-both-halves", "player-perfect-hat-trick-shots",
  "player-perfect-hat-trick-shots-on-target", "player-assist-to-player-goal",
  "either-player-assists", "player-commits-and-wins-foul", "player-man-of-the-match",
  "player-wins-penalty", "player-scores-after-missing-penalty", "player-substituted-off", "player-score-and-correct-match-score",
  "player-shots-and-goals-combo", "player-shots-shots-on-target-goals-combo",
  "player-shots-on-target-and-goals-combo", "player-shots-on-target-and-team-win-combo",
  "player-goals-and-team-win-combo", "player-goals-team-win-and-match-over-combo",
  "goalkeeper-opponent-half-touch", "three-substitutions-same-time", "halftime-substitution",
  "any-player-two-plus-assists", "player-combo", "player-special-action", "goalkeepers-face-penalty", "direct-red-card", "penalty-occurs",
] as const;
