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
    const aliases: readonly [string, string, string][] = [
      ["Maç Sonucu", "0", "X"], ["Maç Sonucu", "X", "X"],
      ["İlk Yarı Sonucu", "0", "X"], ["İlk Yarı Sonucu", "X", "X"],
      ["1. Yarı Sonucu", "1.Y 0", "X"], ["1. Yarı Sonucu", "1.Y X", "X"],
      ["2. Yarı Sonucu", "2.Y 0", "X"], ["2. Yarı Sonucu", "2.Y X", "X"],
      ["Uzatma Devrelerinin Sonucu", "0", "X"], ["Uzatma Devrelerinin Sonucu", "X", "X"],
      ["Hangi Takım Kaç Farkla Kazanır?", "0", "X"],
      ["Hangi Takım Kaç Farkla Kazanır", "0", "X"],
      ["İlk Yarı/Maç Sonucu", "1/0", "1-X"], ["İlk Yarı/Maç Sonucu", "0/1", "X-1"],
      ["İlk Yarı/Maç Sonucu", "0/0", "X-X"], ["İlk Yarı/Maç Sonucu", "0/2", "X-2"],
      ["İlk Yarı/Maç Sonucu", "2/0", "2-X"],
      ["Çifte Şans", "1-0", "1x"], ["Çifte Şans", "0-2", "x2"],
    ];
    for (const [market, selection, canonicalSelectionId] of aliases) {
      expect(registry.resolve("nesine", market, selection))
        .toMatchObject({ status: "matched", selectionId: canonicalSelectionId });
    }
    for (const line of [-3, -2, -1, 1, 2]) {
      expect(registry.resolve("nesine", "Handikaplı Maç Sonucu", "HMS 0", line))
        .toMatchObject({ status: "matched", marketId: "handicap-match-result", selectionId: "X", line });
    }
    expect(registry.resolve("nesine", "Handikaplı Maç Sonucu ({{handicap}})", "X", -2))
      .toMatchObject({ status: "matched", marketId: "handicap-match-result", selectionId: "X", line: -2 });
  });


  it("maps every source selection for the five meaning-verified Taraf markets", () => {
    const registry = createProductionBettingMappingRegistry();
    const cases: readonly [string, string, string, string][] = [
      ["Hangi Takım Tur Atlar", "Ev Sahibi Takım", "which-team-advances", "home"],
      ["Hangi Takım Tur Atlar", "Deplasman Takım", "which-team-advances", "away"],
      ["Hangi Takım Tur Atlar?", "Ev Sahibi Takım", "which-team-advances", "home"],
      ["Hangi Takım Tur Atlar?", "Deplasman Takım", "which-team-advances", "away"],
      ["Hangi Takım Kaç Farkla Kazanır?", "Ev. 3+", "winning-margin", "home-3-plus"],
      ["Hangi Takım Kaç Farkla Kazanır?", "Ev. 2", "winning-margin", "home-2"],
      ["Hangi Takım Kaç Farkla Kazanır?", "Ev. 1", "winning-margin", "home-1"],
      ["Hangi Takım Kaç Farkla Kazanır?", "0", "winning-margin", "X"],
      ["Hangi Takım Kaç Farkla Kazanır?", "Dep. 1", "winning-margin", "away-1"],
      ["Hangi Takım Kaç Farkla Kazanır?", "Dep. 2", "winning-margin", "away-2"],
      ["Hangi Takım Kaç Farkla Kazanır?", "Dep. 3+", "winning-margin", "away-3-plus"],
      ["Hangi Takım Kaç Farkla Kazanır", "Ev. 3+", "winning-margin", "home-3-plus"],
      ["Hangi Takım Kaç Farkla Kazanır", "Ev. 2", "winning-margin", "home-2"],
      ["Hangi Takım Kaç Farkla Kazanır", "Ev. 1", "winning-margin", "home-1"],
      ["Hangi Takım Kaç Farkla Kazanır", "0", "winning-margin", "X"],
      ["Hangi Takım Kaç Farkla Kazanır", "Dep. 1", "winning-margin", "away-1"],
      ["Hangi Takım Kaç Farkla Kazanır", "Dep. 2", "winning-margin", "away-2"],
      ["Hangi Takım Kaç Farkla Kazanır", "Dep. 3+", "winning-margin", "away-3-plus"],
      ["Maç Sonucuna Nasıl Ulaşılır", "Ev Sahibi Normal Sürede", "match-result-method", "home-regular"],
      ["Maç Sonucuna Nasıl Ulaşılır", "Ev Sahibi Uzatmalarda", "match-result-method", "home-extra-time"],
      ["Maç Sonucuna Nasıl Ulaşılır", "Ev Sahibi Penaltılarla", "match-result-method", "home-penalties"],
      ["Maç Sonucuna Nasıl Ulaşılır", "Deplasman Normal Sürede", "match-result-method", "away-regular"],
      ["Maç Sonucuna Nasıl Ulaşılır", "Deplasman Uzatmalarda", "match-result-method", "away-extra-time"],
      ["Maç Sonucuna Nasıl Ulaşılır", "Deplasman Penaltılarla", "match-result-method", "away-penalties"],
      ["Uzatma Devrelerinin Sonucu", "1", "extra-time-result", "1"],
      ["Uzatma Devrelerinin Sonucu", "0", "extra-time-result", "X"],
      ["Uzatma Devrelerinin Sonucu", "X", "extra-time-result", "X"],
      ["Uzatma Devrelerinin Sonucu", "2", "extra-time-result", "2"],
      ["Seri Penaltı Atışlarını Hangi Takım Kazanır", "Ev Sahibi", "penalty-shootout-winner", "home"],
      ["Seri Penaltı Atışlarını Hangi Takım Kazanır", "Deplasman", "penalty-shootout-winner", "away"],
    ];
    for (const [market, selection, marketId, selectionId] of cases) {
      expect(registry.resolve("nesine", market, selection)).toMatchObject({ status: "matched", marketId, selectionId });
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
