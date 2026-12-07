import { describe, expect, it } from "vitest";
import { INITIAL_MARKET_CATALOG } from "../src/domain/bets/catalog.js";
import type { CanonicalMarket } from "../src/domain/bets/types.js";
import {
  isBsdOddsKeyCatalogCompatible,
  resolveBsdCoverageMarketKey,
  resolveBsdOddsKey
} from "../src/domain/bets/bsd-odds-key-adapter.js";

describe("BSD odds key adapter", () => {
  it("maps exact aggregate 1X2 and BTTS keys without confusing draw X with UI 0", () => {
    expect(resolveBsdOddsKey("home_win")).toMatchObject({ status: "matched", marketId: "match-result", selectionId: "1" });
    expect(resolveBsdOddsKey("draw")).toMatchObject({ status: "matched", marketId: "match-result", selectionId: "X" });
    expect(resolveBsdOddsKey("away_win")).toMatchObject({ status: "matched", marketId: "match-result", selectionId: "2" });
    expect(resolveBsdOddsKey("btts_yes")).toMatchObject({ status: "matched", marketId: "both-teams-to-score", selectionId: "yes" });
    expect(resolveBsdOddsKey("btts_no")).toMatchObject({ status: "matched", marketId: "both-teams-to-score", selectionId: "no" });
  });

  it("maps only the observed European half goal lines", () => {
    for (const line of [1.5, 2.5, 3.5]) {
      expect(resolveBsdOddsKey(`over_${String(line).replace(".", "")}_goals`)).toMatchObject({
        status: "matched", marketId: "total-goals-over-under", selectionId: "over", line
      });
      expect(resolveBsdOddsKey(`under_${String(line).replace(".", "")}_goals`)).toMatchObject({
        status: "matched", marketId: "total-goals-over-under", selectionId: "under", line
      });
    }
    expect(isBsdOddsKeyCatalogCompatible(resolveBsdOddsKey("over_25_goals"), INITIAL_MARKET_CATALOG)).toBe(true);
    expect(isBsdOddsKeyCatalogCompatible(resolveBsdOddsKey("over_175_goals"), INITIAL_MARKET_CATALOG)).toBe(false);
  });

  it("rejects BSD odds compatibility for any unverified canonical market", () => {
    expect(isBsdOddsKeyCatalogCompatible({status:"matched",rawKey:"first_half_score",marketId:"first-half-score",selectionId:"1-0"},INITIAL_MARKET_CATALOG)).toBe(false);
    expect(isBsdOddsKeyCatalogCompatible({status:"matched",rawKey:"home_win",marketId:"match-result",selectionId:"1"},INITIAL_MARKET_CATALOG)).toBe(true);
  });

  it("rejects unknown selection identities even when the market itself is verified", () => {
    expect(isBsdOddsKeyCatalogCompatible({status:"matched",rawKey:"fabricated",marketId:"match-result",selectionId:"home_wins"},INITIAL_MARKET_CATALOG)).toBe(false);
    expect(isBsdOddsKeyCatalogCompatible({status:"matched",rawKey:"fabricated",marketId:"total-goals-over-under",selectionId:"over",line:2.5},INITIAL_MARKET_CATALOG)).toBe(true);
  });

  it("checks verified dynamic line templates rather than empty static selections", () => {
    const evidence = {bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol",checkedAt:"2026-12-04T00:00:00Z"};
    const dynamic:CanonicalMarket = {
      id:"dynamic-line",family:"shots",labelTr:"Şut Alt/Üst",verification:"verified",
      linePolicy:"european_half",selectionModel:"over_under_line",selections:[],evidence:[evidence],
      selectionTemplates:[
        {id:"under",labelTr:"Alt",verification:"verified",evidence:[evidence]},
        {id:"over",labelTr:"Üst",verification:"verified",evidence:[evidence]}
      ]
    };
    expect(isBsdOddsKeyCatalogCompatible({status:"matched",rawKey:"over_25",marketId:"dynamic-line",selectionId:"over",line:2.5},[dynamic])).toBe(true);
    expect(isBsdOddsKeyCatalogCompatible({status:"matched",rawKey:"over_25",marketId:"dynamic-line",selectionId:"over"},[dynamic])).toBe(false);
    expect(isBsdOddsKeyCatalogCompatible({status:"matched",rawKey:"over_20",marketId:"dynamic-line",selectionId:"over",line:2},[dynamic])).toBe(false);
    expect(isBsdOddsKeyCatalogCompatible({status:"matched",rawKey:"over_225",marketId:"dynamic-line",selectionId:"over",line:2.25},[dynamic])).toBe(false);
  });

  it("recognizes coverage keys as availability only, never as a quoted selection", () => {
    expect(resolveBsdCoverageMarketKey("1x2")).toMatchObject({
      status: "recognized", marketId: "match-result", requiresSelectionPayload: true
    });
    expect(resolveBsdCoverageMarketKey("over_under_05")).toMatchObject({
      status: "recognized", marketId: "total-goals-over-under", line: 0.5, requiresSelectionPayload: true
    });
  });

  it("quarantines ambiguous or unsupported BSD market keys", () => {
    expect(resolveBsdCoverageMarketKey("asian_handicap").status).toBe("quarantined");
    expect(resolveBsdCoverageMarketKey("total_red_cards").status).toBe("quarantined");
    expect(resolveBsdCoverageMarketKey("corners_1x2")).toMatchObject({status:"recognized",marketId:"most-corners-team"});
    expect(resolveBsdCoverageMarketKey("red_card")).toMatchObject({status:"recognized",marketId:"red-card-occurs"});
    expect(resolveBsdCoverageMarketKey("unseen_market").status).toBe("unknown");
    expect(resolveBsdOddsKey("home_wins")).toMatchObject({ status: "unknown" });
  });

  it("does not turn market availability into a production prediction mapping", () => {
    const availability = resolveBsdCoverageMarketKey("btts");
    expect(availability.status).toBe("recognized");
    if (availability.status === "recognized") expect(availability.requiresSelectionPayload).toBe(true);
  });
});
