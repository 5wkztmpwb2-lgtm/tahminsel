import { INITIAL_MARKET_CATALOG } from "./catalog.js";

/** Canonical rows intentionally excluded from the Nesine football app scope. */
export const NESINE_REPLACED_MARKET_IDS = new Set([
  "total-corner-handicap",
  "first-half-corner-handicap",
]);

/**
 * These canonical rows have no equivalent in the captured official Nesine
 * football OutcomeGroups dictionary (CCAll.min.js build 10982625400).
 * Similar-looking provider markets are represented separately where their
 * settlement differs (for example card points vs card count).
 */
export const NESINE_NOT_OFFERED_MARKET_IDS = new Set([
  "second-half-corners-over-under",
  "extra-time-corners-over-under",
  "second-half-most-corners-team",
  "extra-time-most-corners-team",
  "second-half-corner-handicap",
  "extra-time-corner-handicap",
  "total-cards-over-under",
  "first-half-total-cards-over-under",
  "home-team-fouls",
  "away-team-fouls",
  "first-half-offsides-over-under",
  "total-offsides-over-under",
  "first-half-shots-over-under",
  "total-shots-over-under",
  "total-shots-on-target-over-under",
  "first-half-shots-on-target-over-under",
  "first-half-throw-ins",
  "second-half-throw-ins",
  "first-half-fouls-committed",
  "second-half-fouls-committed",
  "total-fouls",
  "fouls-won",
  "first-half-fouls-won",
  "second-half-fouls-won",
  "team-passes-completed",
  "first-half-passes-attempted",
  "second-half-passes-attempted",
  "total-passes",
  "first-half-passes-completed",
  "second-half-passes-completed",
  "total-passes-completed",
  "first-half-passes-failed",
  "second-half-passes-failed",
  "total-passes-failed",
  "first-half-team-possession",
  "second-half-team-possession",
  "var-check",
  "var-review",
  "var-decision-changed",
  "home-first_half-goal-band",
  "home-second_half-goal-band",
  "home-full_time-goal-band",
  "away-first_half-goal-band",
  "away-second_half-goal-band",
  "away-full_time-goal-band",
  "home-first_half-to-score",
  "home-first_half-clean-sheet",
  "home-second_half-to-score",
  "home-second_half-clean-sheet",
  "home-full_time-to-score",
  "away-first_half-to-score",
  "away-first_half-clean-sheet",
  "away-second_half-to-score",
  "away-second_half-clean-sheet",
  "away-full_time-to-score",
  "home-team-concede-half-pattern",
  "away-team-concede-half-pattern",
  "home-half-goals-and-full-time-result",
  "home-half-conceded-and-full-time-result",
  "away-half-goals-and-full-time-result",
  "away-half-conceded-and-full-time-result",
  "home-team-goals-and-match-result",
  "home-team-win-to-nil",
  "away-team-goals-and-match-result",
  "away-team-win-to-nil",
  "home-team-cards-over-under",
  "away-team-cards-over-under",
  "corner-time",
  "card-time",
  "kickoff-team",
  "added-time-minutes",
  "woodwork-count",
  "first-half-penalties-over-under",
  "second-half-penalties-over-under",
  "total-penalties-over-under",
  "second-half-total-cards-over-under",
  "first-half-most-cards-team",
  "second-half-most-cards-team",
  "most-cards-team",
  "home-team-goals-odd-even",
  "away-team-goals-odd-even",
  "second-half-corners-odd-even",
  "total-corner-handicap",
  "first-half-corner-handicap",
  "home-team-corners-odd-even",
  "away-team-corners-odd-even",
  "first-half-added-time-goal",
  "second-half-added-time-goal",
  "direct-red-card",
  "team-running-distance",
  "total-running-distance",
]);

export const isPlayerMarket = (
  market: (typeof INITIAL_MARKET_CATALOG)[number],
): boolean =>
  market.id.startsWith("player-") ||
  market.family === "player_stats" ||
  market.selectionModel === "player_selection" ||
  market.selectionModel === "player_threshold";

export const NESINE_PLAYER_MARKETS = INITIAL_MARKET_CATALOG.filter(isPlayerMarket);
export const NESINE_NOT_OFFERED_MARKETS = INITIAL_MARKET_CATALOG.filter(
  market => !isPlayerMarket(market) && NESINE_NOT_OFFERED_MARKET_IDS.has(market.id),
);
export const NESINE_APP_SCOPE_MARKETS = INITIAL_MARKET_CATALOG.filter(
  market => !isPlayerMarket(market) && !NESINE_NOT_OFFERED_MARKET_IDS.has(market.id),
);
export const NESINE_APP_SCOPE_MARKET_IDS = new Set(
  NESINE_APP_SCOPE_MARKETS.map(market => market.id),
);
