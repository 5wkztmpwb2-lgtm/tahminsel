import { describe, expect, it } from "vitest";
import {
  NESINE_APP_SCOPE_MARKETS,
  NESINE_APP_SCOPE_MARKET_IDS,
  NESINE_NOT_OFFERED_MARKET_IDS,
  isPlayerMarket,
} from "../src/domain/bets/nesine-market-scope.js";
import { CARD_MARKET_RULES, STAT_METRIC_BY_MARKET } from "../src/domain/engines/observation-specialist-bots.js";
import {
  GOALS_AND_RESULT_MARKET_IDS,
  MATCH_STATISTICS_MARKET_IDS,
  PLAYER_PERFORMANCE_MARKET_IDS,
} from "../src/domain/engines/market-ownership.js";

describe("Nesine specialist market ownership", () => {
  it("assigns every in-scope market to exactly one non-player specialist", () => {
    expect(NESINE_APP_SCOPE_MARKETS).toHaveLength(114);
    expect(GOALS_AND_RESULT_MARKET_IDS.size + MATCH_STATISTICS_MARKET_IDS.size)
      .toBe(NESINE_APP_SCOPE_MARKETS.length);
    expect(PLAYER_PERFORMANCE_MARKET_IDS.size).toBe(0);

    for (const market of NESINE_APP_SCOPE_MARKETS) {
      const goalOwner = GOALS_AND_RESULT_MARKET_IDS.has(market.id);
      const statsOwner = MATCH_STATISTICS_MARKET_IDS.has(market.id);
      expect(goalOwner !== statsOwner, market.id).toBe(true);
      expect(isPlayerMarket(market), market.id).toBe(false);
      expect(NESINE_APP_SCOPE_MARKET_IDS.has(market.id)).toBe(true);
    }
  });

  it("has an explicit observation metric contract for every statistics market", () => {
    for (const marketId of MATCH_STATISTICS_MARKET_IDS) {
      expect(Object.prototype.hasOwnProperty.call(CARD_MARKET_RULES, marketId) || Boolean(STAT_METRIC_BY_MARKET[marketId]), marketId).toBe(true);
    }
  });

  it("keeps result markets and statistical markets with their respective specialists", () => {
    expect(GOALS_AND_RESULT_MARKET_IDS.has("match-result")).toBe(true);
    expect(GOALS_AND_RESULT_MARKET_IDS.has("total-goals-over-under")).toBe(true);
    expect(GOALS_AND_RESULT_MARKET_IDS.has("first-goal-team-and-period")).toBe(true);
    expect(MATCH_STATISTICS_MARKET_IDS.has("total-corners-over-under")).toBe(true);
    expect(MATCH_STATISTICS_MARKET_IDS.has("total-card-points-over-under")).toBe(true);
    expect(MATCH_STATISTICS_MARKET_IDS.has("team-tackles")).toBe(true);
    expect(MATCH_STATISTICS_MARKET_IDS.has("team-most-card-points")).toBe(true);
    expect(MATCH_STATISTICS_MARKET_IDS.has("match-result")).toBe(false);
  });

  it("excludes non-provider and player markets from all specialist owners", () => {
    expect(NESINE_NOT_OFFERED_MARKET_IDS.has("total-corner-handicap")).toBe(true);
    expect(NESINE_APP_SCOPE_MARKET_IDS.has("total-corner-handicap")).toBe(false);
    expect(GOALS_AND_RESULT_MARKET_IDS.has("player-goals")).toBe(false);
    expect(MATCH_STATISTICS_MARKET_IDS.has("player-goals")).toBe(false);
  });
});
