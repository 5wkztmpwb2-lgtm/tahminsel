import { describe, expect, it } from "vitest";
import {
  createProductionBettingMappingRegistry,
  getProductionMarketMappingReadiness,
  PRODUCTION_SOURCE_MARKET_MAPPINGS,
} from "../src/domain/bets/index.js";

describe("production bookmaker mapping registry", () => {
  it("promotes only exact labels captured from the official live Nesine feed", () => {
    expect(PRODUCTION_SOURCE_MARKET_MAPPINGS).toHaveLength(41);
    expect(PRODUCTION_SOURCE_MARKET_MAPPINGS.every(row =>
      row.bookmaker === "nesine" &&
      row.verification === "verified" &&
      row.evidence.some(item => item.bookmaker === "nesine" && item.sourceUrl === "https://www.nesine.com/iddaa/futbol")
    )).toBe(true);
    expect(createProductionBettingMappingRegistry().getConflicts()).toEqual([]);
    expect(createProductionBettingMappingRegistry()
      .resolve("nesine", "Maç Sonucu", "MS X")).toMatchObject({
        status: "matched",
        marketId: "match-result",
        selectionId: "X",
      });
    expect(createProductionBettingMappingRegistry()
      .resolve("nesine", "Maç Sonucu", "Beraberlik").status).toBe("unknown");
    expect(createProductionBettingMappingRegistry()
      .resolve("iddaa", "İlk Yarı / Maç Sonucu", "1/0").status).toBe("unknown");
  });

  it("resolves exact first-half/full-time and combined market meanings", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "İlk Yarı/Maç Sonucu", "X/2")).toMatchObject({
      status: "matched",
      marketId: "half-time-full-time",
      selectionId: "X-2",
    });
    expect(registry.resolve("nesine", "Karşılıklı Gol", "KG Var")).toMatchObject({
      status: "matched",
      marketId: "both-teams-to-score",
      selectionId: "yes",
    });
    expect(registry.resolve("nesine", "Çifte Şans", "ÇŞ X-2")).toMatchObject({
      status: "matched",
      marketId: "double-chance",
      selectionId: "x2",
    });
  });

  it("requires the exact observed European total-goals line", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "2,5 Gol Alt/Üst", "2,5 Üst", 2.5)).toMatchObject({
      status: "matched",
      marketId: "total-goals-over-under",
      selectionId: "over",
      line: 2.5,
    });
    expect(registry.resolve("nesine", "2,5 Gol Alt/Üst", "2,5 Üst", 1.5).status).toBe("unknown");
    expect(registry.resolve("nesine", "2,5 Gol Alt/Üst", "2,5 Üst", 2.25).status).toBe("unknown");
  });

  it("reports only independently verified exact outcomes as ready", () => {
    const readiness = getProductionMarketMappingReadiness(["nesine", "iddaa"]);
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "match-result"))
      .toMatchObject({ catalogVerified: true, status: "ready", mappedSelectionIds: ["1", "2", "X"] });
    expect(readiness.find(row => row.bookmaker === "iddaa" && row.marketId === "match-result"))
      .toMatchObject({ catalogVerified: true, status: "missing", mappedSelectionIds: [] });
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "goal-method"))
      .toMatchObject({ catalogVerified: true, status: "missing" });
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "first-half-result-and-btts"))
      .toMatchObject({ catalogVerified: false, status: "catalog_unverified", mappedSelectionIds: [] });
  });

  it("keeps dynamic line markets closed for unobserved raw labels and lines", () => {
    const row = getProductionMarketMappingReadiness(["nesine"]).find(
      item => item.marketId === "total-goals-over-under",
    );
    expect(row).toMatchObject({
      catalogVerified: true,
      status: "ready",
      requiredSelectionIds: ["over", "under"],
      mappedSelectionIds: ["over", "under"],
      missingSelectionIds: [],
    });
  });
});
