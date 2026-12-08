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

/** Player markets are deliberately absent from the Nesine app scope. */
export const PLAYER_PERFORMANCE_MARKET_IDS: ReadonlySet<string> = new Set();
