import { NESINE_APP_SCOPE_MARKETS } from "../bets/nesine-market-scope.js";

const MATCH_STAT_FAMILIES = new Set([
  "corners",
  "cards",
  "shots",
  "offsides",
  "fouls",
  "throw_ins",
  "team_stats",
  "possession",
]);

const MATCH_STAT_EXCEPTION_IDS = new Set([
  "next-corner-team",
  "red-card-occurs",
  "woodwork-count-threshold",
  "team-woodwork-count-threshold",
]);

/** Every selectable Nesine statistics market has one statistics-bot owner. */
export const MATCH_STATISTICS_MARKET_IDS = new Set(
  NESINE_APP_SCOPE_MARKETS
    .filter(market => MATCH_STAT_FAMILIES.has(market.family) || MATCH_STAT_EXCEPTION_IDS.has(market.id))
    .map(market => market.id),
);

/** All remaining in-scope markets belong to the goals/result specialist. */
export const GOALS_AND_RESULT_MARKET_IDS = new Set(
  NESINE_APP_SCOPE_MARKETS
    .filter(market => !MATCH_STATISTICS_MARKET_IDS.has(market.id))
    .map(market => market.id),
);

/**
 * Bot-routing compatibility IDs are deliberately separate from active Nesine
 * scope. Runtime meaning issuance remains the authority for market availability.
 */
export const MATCH_STATISTICS_BOT_ROUTABLE_IDS = new Set([
  ...MATCH_STATISTICS_MARKET_IDS,
  "total-shots-on-target-over-under",
  "first-half-shots-on-target-over-under",
]);

export const GOALS_AND_RESULT_BOT_ROUTABLE_IDS = new Set([
  ...GOALS_AND_RESULT_MARKET_IDS,
  "both-halves-btts",
  "first-second-half-btts-combination",
  "match-score",
]);

/** Player markets are deliberately absent from the Nesine app scope. */
export const PLAYER_PERFORMANCE_MARKET_IDS: ReadonlySet<string> = new Set();
