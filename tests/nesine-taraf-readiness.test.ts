import { describe, expect, it } from "vitest";
import { createProductionBettingMappingRegistry, getProductionMarketMappingReadiness } from "../src/domain/bets/production-mappings.js";

const tarafMarketIds = [
  "half-time-full-time",
  "first-half-result",
  "match-result",
  "double-chance",
  "which-team-advances",
  "handicap-match-result",
  "second-half-result",
  "first-half-double-chance",
  "second-half-double-chance",
  "draw-no-bet",
  "winning-margin",
  "match-result-method",
  "extra-time-result",
  "penalty-shootout-winner",
] as const;

describe("Nesine Taraf market readiness", () => {
  it("verifies all 14 Taraf markets with complete selection mappings", () => {
    const rows = getProductionMarketMappingReadiness(["nesine"]).filter(row => tarafMarketIds.includes(row.marketId as typeof tarafMarketIds[number]));
    expect(rows).toHaveLength(14);
    expect(rows.filter(row => row.status !== "ready").map(row => ({
      marketId: row.marketId,
      status: row.status,
      missing: row.missingSelectionIds,
      invalid: row.invalidMappingCount,
    }))).toEqual([]);
  });

  it("normalizes 0 and X draw aliases to the same canonical X outcome", () => {
    const registry = createProductionBettingMappingRegistry();
    for (const market of ["Maç Sonucu", "İlk Yarı Sonucu", "İkinci Yarı Sonucu", "Uzatma Devrelerinin Sonucu"]) {
      const zero = registry.resolve("nesine", market, market === "Maç Sonucu" ? "0" : market === "İlk Yarı Sonucu" ? "0" : market === "İkinci Yarı Sonucu" ? "2.Y 0" : "0");
      expect(zero).toMatchObject({ status: "matched", selectionId: "X" });
    }
  });

  it("maps every selection in the three previously missing Taraf markets", () => {
    const registry = createProductionBettingMappingRegistry();
    const cases: readonly [string, string, string, string][] = [
      ["1. Yarı Çifte Şans", "1.Y 1-X", "first-half-double-chance", "1x"],
      ["1. Yarı Çifte Şans", "1.Y 1-2", "first-half-double-chance", "12"],
      ["1. Yarı Çifte Şans", "1.Y X-2", "first-half-double-chance", "x2"],
      ["İkinci Yarı Çifte Şans", "1 veya 0", "second-half-double-chance", "1x"],
      ["İkinci Yarı Çifte Şans", "0 veya 2", "second-half-double-chance", "x2"],
      ["İkinci Yarı Çifte Şans", "1 veya 2", "second-half-double-chance", "12"],
      ["Beraberlikte İade", "Ev Sahibi", "draw-no-bet", "1"],
      ["Beraberlikte İade", "Deplasman", "draw-no-bet", "2"],
    ];
    for (const [market, selection, marketId, selectionId] of cases) {
      expect(registry.resolve("nesine", market, selection)).toMatchObject({ status: "matched", marketId, selectionId });
    }
  });
});
