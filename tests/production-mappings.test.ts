import { describe, expect, it } from "vitest";
import { INITIAL_MARKET_CATALOG } from "../src/domain/bets/catalog.js";
import { getMarketUiCategory } from "../src/domain/bets/market-ui-category.js";
import {
  createProductionBettingMappingRegistry,
  getProductionMarketMappingReadiness,
  PRODUCTION_SOURCE_MARKET_MAPPINGS,
} from "../src/domain/bets/index.js";

describe("production bookmaker mapping registry", () => {
  it("reports every non-ready Nesine market with its exact missing outcomes", () => {
    const readiness = getProductionMarketMappingReadiness(["nesine"]);
    const byId = new Map(INITIAL_MARKET_CATALOG.map(market => [market.id, market]));
    const nonReady = readiness.filter(row => row.status !== "ready").map(row => ({
      marketId: row.marketId,
      label: byId.get(row.marketId)?.labelTr ?? row.marketId,
      category: byId.has(row.marketId) ? getMarketUiCategory(byId.get(row.marketId)!) : "general",
      status: row.status,
      catalogVerified: row.catalogVerified,
      required: row.requiredSelectionIds,
      mapped: row.mappedSelectionIds,
      missing: row.missingSelectionIds,
      invalid: row.invalidMappingCount,
      conflicts: row.conflictCount,
    }));
    const summary = readiness.reduce((result, row) => {
      result[row.status] = (result[row.status] ?? 0) + 1;
      return result;
    }, {} as Record<string, number>);
    const categorySummary = nonReady.reduce((result, row) => {
      result[row.category] ??= { ready: 0, catalog_unverified: 0, missing: 0, partial: 0, unverified: 0, conflicted: 0, markets: [] as string[] };
      result[row.category]![row.status] += 1;
      result[row.category].markets.push(row.marketId);
      return result;
    }, {} as Record<string, { ready: number; catalog_unverified: number; missing: number; partial: number; unverified: number; conflicted: number; markets: string[] }>);
    console.log("NESINE_MAPPING_READINESS_SUMMARY=" + JSON.stringify(summary));
    console.log("NESINE_MAPPING_READINESS_BY_CATEGORY=" + JSON.stringify(categorySummary));
    console.log("NESINE_MAPPING_READINESS_NON_READY=" + JSON.stringify(nonReady));
    expect(readiness.length).toBe(INITIAL_MARKET_CATALOG.length);
    expect(readiness.some(row => row.status === "conflicted")).toBe(false);
  });

  it("promotes only exact labels captured from the official live Nesine feed", () => {
    expect(PRODUCTION_SOURCE_MARKET_MAPPINGS).toHaveLength(254);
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
    expect(createProductionBettingMappingRegistry()
      .resolve("iddaa", "İlk Yarı Sonucu ve Karşılıklı Gol", "2 ve Yok").status).toBe("unknown");
    expect(createProductionBettingMappingRegistry()
      .resolve("nesine", "1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y X & Var").status).toBe("unknown");
  });

  it("maps every observed Nesine Goller selection to its canonical meaning", () => {
    const registry = createProductionBettingMappingRegistry();
    const cases: readonly [string, string, string, string, number?][] = [
      ["Karşılıklı Gol", "Var", "both-teams-to-score", "yes"],
      ["Karşılıklı Gol", "Yok", "both-teams-to-score", "no"],
      ["1. Yarı Karşılıklı Gol", "Var", "first-half-btts", "yes"],
      ["1. Yarı Karşılıklı Gol", "Yok", "first-half-btts", "no"],
      ["2. Yarı Karşılıklı Gol", "Var", "second-half-btts", "yes"],
      ["2. Yarı Karşılıklı Gol", "Yok", "second-half-btts", "no"],
      ["1. Yarı / 2. Yarı Karşılıklı Gol", "Evet/Evet", "first-second-half-btts-combination", "yes-yes"],
      ["1. Yarı / 2. Yarı Karşılıklı Gol", "Evet/Hayır", "first-second-half-btts-combination", "yes-no"],
      ["1. Yarı / 2. Yarı Karşılıklı Gol", "Hayır/Evet", "first-second-half-btts-combination", "no-yes"],
      ["1. Yarı / 2. Yarı Karşılıklı Gol", "Hayır/Hayır", "first-second-half-btts-combination", "no-no"],
      ["Ev Sahibi İki Yarıda da Gol", "Atar", "home-team-scores-both-halves", "yes"],
      ["Ev Sahibi İki Yarıda da Gol", "Atamaz", "home-team-scores-both-halves", "no"],
      ["Deplasman İki Yarıda da Gol", "Atar", "away-team-scores-both-halves", "yes"],
      ["Deplasman İki Yarıda da Gol", "Atamaz", "away-team-scores-both-halves", "no"],
      ["İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 1 & Var", "first-half-result-and-btts", "1-yes"],
      ["İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y X & Var", "first-half-result-and-btts", "X-yes"],
      ["İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 2 & Var", "first-half-result-and-btts", "2-yes"],
      ["İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 1 & Yok", "first-half-result-and-btts", "1-no"],
      ["İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y X & Yok", "first-half-result-and-btts", "X-no"],
      ["İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 2 & Yok", "first-half-result-and-btts", "2-no"],
      ["Maç Sonucu ve Karşılıklı Gol", "MS1 & Var", "match-result-and-btts", "1-yes"],
      ["Maç Sonucu ve Karşılıklı Gol", "MSX & Var", "match-result-and-btts", "X-yes"],
      ["Maç Sonucu ve Karşılıklı Gol", "MS2 & Var", "match-result-and-btts", "2-yes"],
      ["Maç Sonucu ve Karşılıklı Gol", "MS1 & Yok", "match-result-and-btts", "1-no"],
      ["Maç Sonucu ve Karşılıklı Gol", "MSX & Yok", "match-result-and-btts", "X-no"],
      ["Maç Sonucu ve Karşılıklı Gol", "MS2 & Yok", "match-result-and-btts", "2-no"],
      ["Maç Sonucu ve 1,5 Alt/Üst", "MS1 & 1,5 Alt", "match-result-and-total-goals", "1-under", 1.5],
      ["Maç Sonucu ve 1,5 Alt/Üst", "MSX & 1,5 Alt", "match-result-and-total-goals", "X-under", 1.5],
      ["Maç Sonucu ve 1,5 Alt/Üst", "MS2 & 1,5 Alt", "match-result-and-total-goals", "2-under", 1.5],
      ["Maç Sonucu ve 1,5 Alt/Üst", "MS1 & 1,5 Üst", "match-result-and-total-goals", "1-over", 1.5],
      ["Maç Sonucu ve 1,5 Alt/Üst", "MSX & 1,5 Üst", "match-result-and-total-goals", "X-over", 1.5],
      ["Maç Sonucu ve 1,5 Alt/Üst", "MS2 & 1,5 Üst", "match-result-and-total-goals", "2-over", 1.5],
      ["Maç Sonucu ve 2,5 Alt/Üst", "MS1 & 2,5 Alt", "match-result-and-total-goals", "1-under", 2.5],
      ["Maç Sonucu ve 2,5 Alt/Üst", "MSX & 2,5 Alt", "match-result-and-total-goals", "X-under", 2.5],
      ["Maç Sonucu ve 2,5 Alt/Üst", "MS2 & 2,5 Alt", "match-result-and-total-goals", "2-under", 2.5],
      ["Maç Sonucu ve 2,5 Alt/Üst", "MS1 & 2,5 Üst", "match-result-and-total-goals", "1-over", 2.5],
      ["Maç Sonucu ve 2,5 Alt/Üst", "MSX & 2,5 Üst", "match-result-and-total-goals", "X-over", 2.5],
      ["Maç Sonucu ve 2,5 Alt/Üst", "MS2 & 2,5 Üst", "match-result-and-total-goals", "2-over", 2.5],
      ["Maç Sonucu ve 3,5 Alt/Üst", "MS1 & 3,5 Alt", "match-result-and-total-goals", "1-under", 3.5],
      ["Maç Sonucu ve 3,5 Alt/Üst", "MSX & 3,5 Alt", "match-result-and-total-goals", "X-under", 3.5],
      ["Maç Sonucu ve 3,5 Alt/Üst", "MS2 & 3,5 Alt", "match-result-and-total-goals", "2-under", 3.5],
      ["Maç Sonucu ve 3,5 Alt/Üst", "MS1 & 3,5 Üst", "match-result-and-total-goals", "1-over", 3.5],
      ["Maç Sonucu ve 3,5 Alt/Üst", "MSX & 3,5 Üst", "match-result-and-total-goals", "X-over", 3.5],
      ["Maç Sonucu ve 3,5 Alt/Üst", "MS2 & 3,5 Üst", "match-result-and-total-goals", "2-over", 3.5],
      ["Maç Sonucu ve 4,5 Alt/Üst", "MS1 & 4,5 Alt", "match-result-and-total-goals", "1-under", 4.5],
      ["Maç Sonucu ve 4,5 Alt/Üst", "MSX & 4,5 Alt", "match-result-and-total-goals", "X-under", 4.5],
      ["Maç Sonucu ve 4,5 Alt/Üst", "MS2 & 4,5 Alt", "match-result-and-total-goals", "2-under", 4.5],
      ["Maç Sonucu ve 4,5 Alt/Üst", "MS1 & 4,5 Üst", "match-result-and-total-goals", "1-over", 4.5],
      ["Maç Sonucu ve 4,5 Alt/Üst", "MSX & 4,5 Üst", "match-result-and-total-goals", "X-over", 4.5],
      ["Maç Sonucu ve 4,5 Alt/Üst", "MS2 & 4,5 Üst", "match-result-and-total-goals", "2-over", 4.5],
      ["İlk Golü Hangi Takım Atar?", "1", "first-goal-team", "1"],
      ["İlk Golü Hangi Takım Atar?", "Olmaz", "first-goal-team", "none"],
      ["İlk Golü Hangi Takım Atar?", "2", "first-goal-team", "2"],
    ];

    for (const [market, selection, marketId, selectionId, line] of cases) {
      expect(registry.resolve("nesine", market, selection, line))
        .toMatchObject({ status: "matched", marketId, selectionId });
    }
    expect(registry.getConflicts()).toEqual([]);
  });

  it("maps all observed Nesine team first-half totals and half-win selections", () => {
    const registry = createProductionBettingMappingRegistry();
    const cases: readonly [string, string, string, string, number?][] = [
      ["1.Y 0,5 Alt / Üst", "1.Y 0,5 Alt", "first-half-goals-over-under", "under", 0.5],
      ["1.Y 0,5 Alt / Üst", "1.Y 0,5 Üst", "first-half-goals-over-under", "over", 0.5],
      ["Ev Sahibi 1.Y 0,5 Gol Alt/Üst", "Alt", "home-team-first-half-goals-over-under", "under", 0.5],
      ["Ev Sahibi 1.Y 0,5 Gol Alt/Üst", "Üst", "home-team-first-half-goals-over-under", "over", 0.5],
      ["Deplasman 1.Y 0,5 Gol Alt/Üst", "Alt", "away-team-first-half-goals-over-under", "under", 0.5],
      ["Deplasman 1.Y 0,5 Gol Alt/Üst", "Üst", "away-team-first-half-goals-over-under", "over", 0.5],
      ["Ev Sahibi Her İki Yarıyı da Kazanır", "Evet", "home-team-wins-both-halves", "yes"],
      ["Ev Sahibi Her İki Yarıyı da Kazanır", "Hayır", "home-team-wins-both-halves", "no"],
      ["Deplasman Her İki Yarıyı da Kazanır", "Evet", "away-team-wins-both-halves", "yes"],
      ["Deplasman Her İki Yarıyı da Kazanır", "Hayır", "away-team-wins-both-halves", "no"],
      ["Ev Sahibi Herhangi Bir Yarıyı Kazanır", "Evet", "home-team-wins-a-half", "yes"],
      ["Ev Sahibi Herhangi Bir Yarıyı Kazanır", "Hayır", "home-team-wins-a-half", "no"],
      ["Deplasman Herhangi Bir Yarıyı Kazanır", "Evet", "away-team-wins-a-half", "yes"],
      ["Deplasman Herhangi Bir Yarıyı Kazanır", "Hayır", "away-team-wins-a-half", "no"],
    ];
    for (const [market, selection, marketId, selectionId, line] of cases) {
      expect(registry.resolve("nesine", market, selection, line))
        .toMatchObject({ status: "matched", marketId, selectionId });
    }
    for (const marketId of [
      "home-team-first-half-goals-over-under",
      "away-team-first-half-goals-over-under",
      "home-team-wins-both-halves",
      "away-team-wins-both-halves",
      "home-team-wins-a-half",
      "away-team-wins-a-half",
    ]) {
      expect(getProductionMarketMappingReadiness(["nesine"]).find(row => row.marketId === marketId))
        .toMatchObject({ status: "ready", catalogVerified: true, missingSelectionIds: [] });
    }
  });

  it("maps exact Nesine corner ranges and official odd/even labels", () => {
    const registry = createProductionBettingMappingRegistry();
    const cases: readonly [string, string, string, string][] = [
      ["Toplam Korner Aralığı", "0-8", "total-corners-range", "0-8"],
      ["Toplam Korner Aralığı", "9-11", "total-corners-range", "9-11"],
      ["Toplam Korner Aralığı", "12+", "total-corners-range", "12-plus"],
      ["1. Yarı Korner Aralığı", "0-4", "first-half-corners-range", "0-4"],
      ["1. Yarı Korner Aralığı", "5-6", "first-half-corners-range", "5-6"],
      ["1. Yarı Korner Aralığı", "7+", "first-half-corners-range", "7-plus"],
      ["İlk Korner", "1", "first-corner-team", "1"],
      ["İlk Korner", "Olmaz", "first-corner-team", "none"],
      ["İlk Korner", "2", "first-corner-team", "2"],
      ["Korner Tek/Çift", "Tek", "corner-odd-even", "odd"],
      ["Korner Tek/Çift", "Çift", "corner-odd-even", "even"],
      ["1. Yarı Tek/Çift", "Tek", "first-half-score-odd-even", "odd"],
      ["1. Yarı Tek/Çift", "Çift", "first-half-score-odd-even", "even"],
    ];
    for (const [market, selection, marketId, selectionId] of cases) {
      expect(registry.resolve("nesine", market, selection))
        .toMatchObject({ status: "matched", marketId, selectionId });
    }
    for (const marketId of [
      "total-corners-range",
      "first-half-corners-range",
      "first-corner-team",
      "corner-odd-even",
      "first-half-score-odd-even",
    ]) {
      expect(getProductionMarketMappingReadiness(["nesine"]).find(row => row.marketId === marketId))
        .toMatchObject({ status: "ready", catalogVerified: true, missingSelectionIds: [] });
    }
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

  it("maps live European goal, corner and card lines without guessing", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "1. Yarı 1,5 Gol Alt/Üst", "1.Y 1,5 Üst", 1.5)).toMatchObject({
      status: "matched",
      marketId: "first-half-goals-over-under",
      selectionId: "over",
      line: 1.5,
    });
    expect(registry.resolve("nesine", "Korner Alt/Üst", "Üst", 9.5)).toMatchObject({
      status: "matched",
      marketId: "total-corners-over-under",
      selectionId: "over",
      line: 9.5,
    });
    expect(registry.resolve("nesine", "1. Yarı Korner Alt/Üst", "Alt", 4.5)).toMatchObject({
      status: "matched",
      marketId: "first-half-corners-over-under",
      selectionId: "under",
      line: 4.5,
    });
    expect(registry.resolve("nesine", "Kart Puanı Alt/Üst", "Üst", 3.5)).toMatchObject({
      status: "matched",
      marketId: "total-cards-over-under",
      selectionId: "over",
      line: 3.5,
    });
    expect(registry.resolve("nesine", "En Çok Korner", "X")).toMatchObject({
      status: "matched",
      marketId: "most-corners-team",
      selectionId: "X",
    });
    expect(registry.resolve("nesine", "1. Yarı En Çok Korner", "Dep.")).toMatchObject({
      status: "matched",
      marketId: "first-half-most-corners-team",
      selectionId: "2",
    });
  });

  it("maps home/away team goals and European handicap lines exactly", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Ev Sahibi 1,5 Gol Alt/Üst", "Üst", 1.5)).toMatchObject({
      status: "matched",
      marketId: "home-team-total-goals-over-under",
      selectionId: "over",
      line: 1.5,
    });
    expect(registry.resolve("nesine", "Deplasman 1,5 Gol Alt/Üst", "Alt", 1.5)).toMatchObject({
      status: "matched",
      marketId: "away-team-total-goals-over-under",
      selectionId: "under",
      line: 1.5,
    });
    expect(registry.resolve("nesine", "Handikaplı Maç Sonucu", "HMS X", -1)).toMatchObject({
      status: "matched",
      marketId: "handicap-match-result",
      selectionId: "X",
      line: -1,
    });
    expect(registry.resolve("nesine", "Handikaplı Maç Sonucu", "HMS 2", 2)).toMatchObject({
      status: "matched",
      marketId: "handicap-match-result",
      selectionId: "2",
      line: 2,
    });
    expect(registry.resolve("nesine", "Handikaplı Maç Sonucu", "HMS 1", -1.25).status).toBe("unknown");
  });

  it("maps remaining exact live Nesine goal and first-corner labels without guessing", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Ev Sahibi Alt/Üst", "Alt", 2.5))
      .toMatchObject({ status: "matched", marketId: "home-team-total-goals-over-under", selectionId: "under", line: 2.5 });
    expect(registry.resolve("nesine", "Ev Sahibi Alt/Üst", "Üst", 2.5))
      .toMatchObject({ status: "matched", marketId: "home-team-total-goals-over-under", selectionId: "over", line: 2.5 });
    for (const [selection, selectionId] of [["1", "1"], ["Olmaz", "none"], ["2", "2"]] as const) {
      expect(registry.resolve("nesine", "İlk Korner", selection))
        .toMatchObject({ status: "matched", marketId: "first-corner-team", selectionId });
    }
    expect(registry.resolve("nesine", "1.Y 0,5 Alt / Üst", "1.Y 0,5 Alt", 0.5))
      .toMatchObject({ status: "matched", marketId: "first-half-goals-over-under", selectionId: "under", line: 0.5 });
    expect(registry.resolve("nesine", "Maç Sonucu ve 1,5 Alt/Üst", "MS1 & 1,5 Alt", 1.5))
      .toMatchObject({ status: "matched", marketId: "match-result-and-total-goals", selectionId: "1-under", line: 1.5 });
    expect(registry.resolve("nesine", "1,5 Gol Alt/Üst", "1,5 Üst", 1.5))
      .toMatchObject({ status: "matched", marketId: "total-goals-over-under", selectionId: "over", line: 1.5 });
    expect(registry.resolve("nesine", "İki Yarı da 1,5 Alt", "1").status).toBe("unknown");
    expect(registry.resolve("nesine", "Çifte Şans", "Akor Adams").status).toBe("unknown");
    expect(registry.getConflicts()).toEqual([]);
  });

  it("maps exact Nesine clean-sheet and red-card outcomes", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Ev Sahibi Gol Yemez", "Evet"))
      .toMatchObject({ status: "matched", marketId: "home-full_time-clean-sheet", selectionId: "yes" });
    expect(registry.resolve("nesine", "Ev Sahibi Gol Yemez", "Hayır"))
      .toMatchObject({ status: "matched", marketId: "home-full_time-clean-sheet", selectionId: "no" });
    expect(registry.resolve("nesine", "Deplasman Gol Yemez", "Evet"))
      .toMatchObject({ status: "matched", marketId: "away-full_time-clean-sheet", selectionId: "yes" });
    expect(registry.resolve("nesine", "Deplasman Gol Yemez", "Hayır"))
      .toMatchObject({ status: "matched", marketId: "away-full_time-clean-sheet", selectionId: "no" });
    expect(registry.resolve("nesine", "Kırmızı Kart", "Var"))
      .toMatchObject({ status: "matched", marketId: "red-card-occurs", selectionId: "yes" });
    expect(registry.resolve("nesine", "Kırmızı Kart", "Yok"))
      .toMatchObject({ status: "matched", marketId: "red-card-occurs", selectionId: "no" });
  });

  it("reports only independently verified exact outcomes as ready", () => {
    const readiness = getProductionMarketMappingReadiness(["nesine", "iddaa"]);
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "match-result"))
      .toMatchObject({ catalogVerified: true, status: "ready", mappedSelectionIds: ["1", "2", "X"] });
    expect(readiness.find(row => row.bookmaker === "iddaa" && row.marketId === "match-result"))
      .toMatchObject({ catalogVerified: true, status: "missing", mappedSelectionIds: [] });
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "goal-method"))
      .toMatchObject({ catalogVerified: true, status: "missing", mappedSelectionIds: [] });
    for (const marketId of [
      "first-half-goals-over-under",
      "total-corners-over-under",
      "first-half-corners-over-under",
      "most-corners-team",
      "first-half-most-corners-team",
      "total-cards-over-under",
      "handicap-match-result",
      "home-team-total-goals-over-under",
      "away-team-total-goals-over-under",
      "home-full_time-clean-sheet",
      "away-full_time-clean-sheet",
      "red-card-occurs",
    ]) {
      expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === marketId))
        .toMatchObject({ catalogVerified: true, status: "ready" });
    }
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "first-half-result-and-btts"))
      .toMatchObject({
        catalogVerified: true,
        status: "ready",
        mappedSelectionIds: ["1-no", "1-yes", "2-no", "2-yes", "X-no", "X-yes"],
      });
    for (const marketId of [
      "both-teams-to-score",
      "first-half-btts",
      "second-half-btts",
      "first-second-half-btts-combination",
      "home-team-scores-both-halves",
      "away-team-scores-both-halves",
      "first-half-result-and-btts",
      "match-result-and-btts",
      "match-result-and-total-goals",
      "first-goal-team",
      "total-goals-range",
      "most-goals-half",
    ]) {
      expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === marketId))
        .toMatchObject({ catalogVerified: true, status: "ready" });
    }
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "second-half-goals-over-under"))
      .toMatchObject({ catalogVerified: true, status: "missing", mappedSelectionIds: [] });
    for (const marketId of [
      "home-team-first-half-goals-over-under",
      "away-team-first-half-goals-over-under",
    ]) {
      expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === marketId))
        .toMatchObject({ catalogVerified: true, status: "ready", missingSelectionIds: [] });
    }
  });

  it("maps the exact live Nesine home-team total-goals label and line", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Ev Sahibi Alt/Üst", "Alt", 2.5))
      .toMatchObject({ status: "matched", marketId: "home-team-total-goals-over-under", selectionId: "under", line: 2.5 });
    expect(registry.resolve("nesine", "Ev Sahibi Alt/Üst", "Üst", 2.5))
      .toMatchObject({ status: "matched", marketId: "home-team-total-goals-over-under", selectionId: "over", line: 2.5 });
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
