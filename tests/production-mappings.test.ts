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

  it("reports verified market definitions separately from missing raw source mappings", () => {
    const readiness = getProductionMarketMappingReadiness(["iddaa", "bilyoner"]);
    for (const bookmaker of ["iddaa", "bilyoner"] as const) {
      expect(readiness.find((row) =>
        row.bookmaker === bookmaker && row.marketId === "half-time-full-time",
      )).toMatchObject({ catalogVerified: true, status: "missing" });
    }
  });
});
