import { describe, expect, it } from "vitest";
import {
  createProductionBettingMappingRegistry,
  getProductionMarketMappingReadiness,
  PRODUCTION_SOURCE_MARKET_MAPPINGS,
} from "../src/domain/bets/index.js";

describe("production bookmaker mapping registry", () => {
  it("does not promote test fixtures or guessed labels into production", () => {
    expect(PRODUCTION_SOURCE_MARKET_MAPPINGS.length).toBeGreaterThan(0);
    expect(createProductionBettingMappingRegistry()
      .resolve("nesine", "Maç Sonucu", "0")).toMatchObject({status:"matched",marketId:"match-result",selectionId:"X"});
    expect(createProductionBettingMappingRegistry()
      .resolve("iddaa", "İlk Yarı / Maç Sonucu", "1/0").status).toBe("unknown");
  });

  it("activates only exact Nesine mappings while keeping other bookmakers isolated",()=>{
    const readiness=getProductionMarketMappingReadiness(["nesine","iddaa"]);
    expect(readiness.find(row=>row.bookmaker==="nesine" && row.marketId==="match-result")).toMatchObject({catalogVerified:true,status:"ready",mappedSelectionIds:["1","2","X"]});
    expect(readiness.find(row=>row.bookmaker==="iddaa" && row.marketId==="match-result")).toMatchObject({catalogVerified:true,status:"missing",mappedSelectionIds:[]});
    expect(readiness.find(row=>row.bookmaker==="nesine" && row.marketId==="goal-method")).toMatchObject({catalogVerified:true,status:"ready"});
  });
  it("activates dynamic goal and corner lines only for their exact verified source labels",()=>{
    expect(getProductionMarketMappingReadiness(["nesine"]).find(row=>row.marketId==="total-goals-over-under")).toMatchObject({catalogVerified:true,status:"ready",requiredSelectionIds:["over","under"],mappedSelectionIds:["over","under"]});
  });
  it("reports verified market definitions separately from missing raw source mappings", () => {
    const readiness = getProductionMarketMappingReadiness(["nesine", "iddaa", "bilyoner"]);
    for (const bookmaker of ["nesine", "iddaa", "bilyoner"] as const) {
      expect(readiness.find((row) =>
        row.bookmaker === bookmaker && row.marketId === "half-time-full-time",
      )).toMatchObject({ catalogVerified: true, status: bookmaker==="nesine" ? "ready" : "missing" });
    }
  });

  it("resolves dynamic player identities only for the three verified Nesine scorer markets",()=>{
    const registry=createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine","Gol Atan Oyuncu","Arda Güler")).toMatchObject({status:"matched",marketId:"player-to-score",selectionId:"player"});
    expect(registry.resolve("nesine","İlk Golü Atan Oyuncu","Kylian Mbappé")).toMatchObject({status:"matched",marketId:"player-first-goalscorer",selectionId:"player"});
    expect(registry.resolve("nesine","Son Golü Atan Oyuncu","Erling Haaland")).toMatchObject({status:"matched",marketId:"player-last-goalscorer",selectionId:"player"});
    expect(registry.resolve("nesine","Sıradaki Golü Atan Oyuncu","Hakan Çalhanoğlu")).toMatchObject({status:"matched",marketId:"player-next-goalscorer",selectionId:"player"});
    expect(registry.resolve("nesine","Maç Sonucu","Arda Güler").status).toBe("unknown");
    expect(registry.resolve("iddaa","Gol Atan Oyuncu","Arda Güler").status).toBe("unknown");
  });

  it("keeps Iddaa first-half result + BTTS partial until its conflicting outcome is resolved", () => {
    const row = getProductionMarketMappingReadiness(["iddaa"]).find(
      item => item.marketId === "first-half-result-and-btts",
    );
    expect(row).toMatchObject({
      bookmaker: "iddaa",
      status: "missing",
      catalogVerified: true,
      requiredSelectionIds: ["1-no", "1-yes", "2-yes", "X-no", "X-yes"],
      missingSelectionIds: ["1-no", "1-yes", "2-yes", "X-no", "X-yes"],
      mappedSelectionIds: [],
    });
  });
});
