export type PlayerMarketTimeOperator = "iddaa" | "bilyoner" | "nesine" | "oley" | "misli";
export type PlayerMarketTimePhase = "pre_match" | "live";
export type PlayerMarketTimeScope = "regulation_90" | "regulation_plus_extra_time_120";

export type PlayerMarketTimeKey =
  | "player_goal"
  | "first_goal_scorer"
  | "last_goal_scorer"
  | "player_both_halves_goal"
  | "player_hat_trick"
  | "player_goal_and_team_win"
  | "player_header_goal"
  | "player_outside_box_goal"
  | "player_direct_free_kick_goal"
  | "player_goal_double_chance"
  | "player_card"
  | "player_red_card"
  | "player_goal_and_card"
  | "player_assist"
  | "player_goal_and_assist"
  | "player_goal_or_assist"
  | "player_passes"
  | "player_accurate_passes"
  | "player_tackle"
  | "player_foul_committed"
  | "player_foul_received"
  | "player_shot"
  | "player_shot_on_target"
  | "player_offside"
  | "player_goalkeeper_save"
  | "player_special";

export type PlayerMarketTimeDecision =
  | {
      status: "documented";
      scope: PlayerMarketTimeScope;
      includesStoppageTime: true;
      includesExtraTime: boolean;
      includesPenaltyShootout: false;
      sourceUrl: string;
      reason: string;
    }
  | {
      status: "unknown";
      reason: string;
    };

type Profile = Partial<Record<PlayerMarketTimeKey, PlayerMarketTimeScope>>;

const IDDAA_HELP = "https://www.iddaa.com/yardim/futbol/detay/oyuncu-bahisleri-17034";
const BILYONER_HELP = "https://yardim.bilyoner.com/hc/tr/articles/14820679057937-Futbol-Bahisleri-Nelerdir";

const IDDAA_PRE_MATCH: Profile = {
  player_goal: "regulation_90",
  first_goal_scorer: "regulation_90",
  last_goal_scorer: "regulation_90",
  player_both_halves_goal: "regulation_plus_extra_time_120",
  player_hat_trick: "regulation_plus_extra_time_120",
  player_goal_and_team_win: "regulation_plus_extra_time_120",
  player_header_goal: "regulation_plus_extra_time_120",
  player_outside_box_goal: "regulation_plus_extra_time_120",
  player_direct_free_kick_goal: "regulation_plus_extra_time_120",
  player_card: "regulation_plus_extra_time_120",
  player_red_card: "regulation_plus_extra_time_120",
  player_goal_and_card: "regulation_plus_extra_time_120",
  player_assist: "regulation_plus_extra_time_120",
  player_goal_or_assist: "regulation_plus_extra_time_120",
  player_shot: "regulation_plus_extra_time_120",
  player_shot_on_target: "regulation_plus_extra_time_120",
  player_foul_received: "regulation_plus_extra_time_120",
  player_foul_committed: "regulation_plus_extra_time_120",
  player_offside: "regulation_plus_extra_time_120",
  player_accurate_passes: "regulation_plus_extra_time_120",
  player_passes: "regulation_plus_extra_time_120",
  player_tackle: "regulation_plus_extra_time_120",
  player_special: "regulation_plus_extra_time_120"
};

const IDDAA_LIVE: Profile = {
  player_card: "regulation_90",
  player_assist: "regulation_90",
  player_goal_or_assist: "regulation_90",
  player_shot: "regulation_90",
  player_shot_on_target: "regulation_90",
  player_foul_received: "regulation_90",
  player_foul_committed: "regulation_90",
  player_goalkeeper_save: "regulation_90"
};

const BILYONER_PRE_MATCH: Profile = {
  player_goal: "regulation_90",
  first_goal_scorer: "regulation_90",
  last_goal_scorer: "regulation_90",
  player_both_halves_goal: "regulation_plus_extra_time_120",
  player_hat_trick: "regulation_plus_extra_time_120",
  player_goal_and_team_win: "regulation_plus_extra_time_120",
  player_header_goal: "regulation_plus_extra_time_120",
  player_outside_box_goal: "regulation_plus_extra_time_120",
  player_direct_free_kick_goal: "regulation_plus_extra_time_120",
  player_goal_double_chance: "regulation_plus_extra_time_120",
  player_card: "regulation_plus_extra_time_120",
  player_red_card: "regulation_plus_extra_time_120",
  player_goal_and_card: "regulation_plus_extra_time_120",
  player_assist: "regulation_plus_extra_time_120",
  player_goal_and_assist: "regulation_plus_extra_time_120",
  player_goal_or_assist: "regulation_plus_extra_time_120",
  player_passes: "regulation_plus_extra_time_120",
  player_tackle: "regulation_plus_extra_time_120",
  player_foul_committed: "regulation_plus_extra_time_120",
  player_foul_received: "regulation_plus_extra_time_120",
  player_shot: "regulation_plus_extra_time_120",
  player_shot_on_target: "regulation_plus_extra_time_120",
  player_offside: "regulation_plus_extra_time_120",
  player_goalkeeper_save: "regulation_plus_extra_time_120",
  player_special: "regulation_plus_extra_time_120"
};

const BILYONER_LIVE: Profile = {
  player_card: "regulation_90",
  player_red_card: "regulation_90",
  player_goal_and_card: "regulation_90",
  player_assist: "regulation_90",
  player_passes: "regulation_90",
  player_tackle: "regulation_90",
  player_foul_committed: "regulation_90",
  player_foul_received: "regulation_90",
  player_shot: "regulation_90",
  player_shot_on_target: "regulation_90",
  player_offside: "regulation_90",
  player_goalkeeper_save: "regulation_90",
  player_special: "regulation_90"
};

/**
 * Returns only an operator-, phase- and market-specific time window explicitly
 * documented by the operator. Unknown combinations stay unknown; no generic
 * 90/120-minute default is inferred. Shootouts are excluded in both scopes.
 */
export function decidePlayerMarketTimeWindow(input: {
  operator: PlayerMarketTimeOperator;
  phase: PlayerMarketTimePhase;
  market: PlayerMarketTimeKey | string;
}): PlayerMarketTimeDecision {
  const profile =
    input.operator === "iddaa"
      ? input.phase === "pre_match" ? IDDAA_PRE_MATCH : IDDAA_LIVE
      : input.operator === "bilyoner"
        ? input.phase === "pre_match" ? BILYONER_PRE_MATCH : BILYONER_LIVE
        : undefined;

  if (!profile) {
    return {
      status: "unknown",
      reason: "No verified operator- and phase-specific player-market time profile exists."
    };
  }

  const scope = profile[input.market as PlayerMarketTimeKey];
  if (!scope) {
    return {
      status: "unknown",
      reason: "This exact player-market and phase combination is not explicitly documented."
    };
  }

  const sourceUrl = input.operator === "iddaa" ? IDDAA_HELP : BILYONER_HELP;
  const includesExtraTime = scope === "regulation_plus_extra_time_120";

  return {
    status: "documented",
    scope,
    includesStoppageTime: true,
    includesExtraTime,
    includesPenaltyShootout: false,
    sourceUrl,
    reason: includesExtraTime
      ? "Published terms include regulation time, stoppage time and extra-time periods; penalty shootouts are excluded."
      : "Published terms include regulation time and stoppage time only; extra-time periods and penalty shootouts are excluded."
  };
}
