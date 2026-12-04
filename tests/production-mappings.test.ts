import { describe, expect, it } from "vitest";
import {
  createProductionBettingMappingRegistry,
  getProductionMarketMappingReadiness,
  PRODUCTION_SOURCE_MARKET_MAPPINGS,
} from "../src/domain/bets/index.js";

describe("production bookmaker mapping registry", () => {
  it("does not promote test fixtures or guessed labels into production", () => {
    expect(PRODUCTION_SOURCE_MARKET_MAPPINGS).toEqual([]);
    expect(createProductionBettingMappingRegistry()
      .resolve("iddaa", "İlk Yarı / Maç Sonucu", "1/0").status).toBe("unknown");
  });

  it("keeps Nesine rulebook markets catalog-verified but unmapped until raw labels are captured",()=>{
    const readiness=getProductionMarketMappingReadiness(["nesine","iddaa"]);
    expect(readiness.find(row=>row.bookmaker==="nesine" && row.marketId==="match-result")).toMatchObject({catalogVerified:true,status:"missing",mappedSelectionIds:[]});
    expect(readiness.find(row=>row.bookmaker==="iddaa" && row.marketId==="match-result")).toMatchObject({catalogVerified:true,status:"missing",mappedSelectionIds:[]});
    expect(readiness.find(row=>row.bookmaker==="nesine" && row.marketId==="goal-method")).toMatchObject({catalogVerified:true,status:"missing"});
  });
  it("keeps verified dynamic line semantics unmapped until exact Nesine labels are promoted",()=>{
    expect(getProductionMarketMappingReadiness(["nesine"]).find(row=>row.marketId==="total-goals-over-under")).toMatchObject({catalogVerified:true,status:"missing",requiredSelectionIds:["over","under"],mappedSelectionIds:[]});
  });
  it("reports verified market definitions separately from missing raw source mappings", () => {
    const readiness = getProductionMarketMappingReadiness(["nesine", "iddaa", "bilyoner"]);
    for (const bookmaker of ["nesine", "iddaa", "bilyoner"] as const) {
      expect(readiness.find((row) =>
        row.bookmaker === bookmaker && row.marketId === "half-time-full-time",
      )).toMatchObject({ catalogVerified: true, status: "missing" });
    }
  });
});
