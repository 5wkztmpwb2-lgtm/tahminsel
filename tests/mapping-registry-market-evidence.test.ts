import { describe, expect, it } from "vitest";
import { BettingMappingRegistry } from "../src/domain/bets/mapping-registry.js";
import type { CanonicalMarket, SourceMarketLabel } from "../src/domain/bets/types.js";

const evidence = {
  bookmaker: "iddaa" as const,
  sourceUrl: "https://www.iddaa.com/yardim/futbol",
  checkedAt: "2026-12-05T00:00:00Z",
};

const mapping: SourceMarketLabel = {
  bookmaker: "iddaa",
  rawMarketName: "Maç Sonucu",
  rawSelectionName: "1",
  marketId: "match-result",
  selectionId: "1",
  verification: "verified",
  evidence: [evidence],
};

function market(overrides: Partial<CanonicalMarket> = {}): CanonicalMarket {
  return {
    id: "match-result",
    family: "match_result",
    labelTr: "Maç Sonucu",
    verification: "verified",
    evidence: [evidence],
    selections: [
      { id: "1", labelTr: "Ev Sahibi", verification: "verified", evidence: [evidence] },
      { id: "X", labelTr: "Beraberlik", verification: "verified", evidence: [evidence] },
      { id: "2", labelTr: "Deplasman", verification: "verified", evidence: [evidence] },
    ],
    ...overrides,
  };
}

describe("BettingMappingRegistry whole-market evidence gate", () => {
  it("blocks a verified selection when another selection in the same market is unverified", () => {
    const incomplete = market({
      selections: [
        { id: "1", labelTr: "Ev Sahibi", verification: "verified", evidence: [evidence] },
        { id: "X", labelTr: "Beraberlik", verification: "unverified", evidence: [] },
        { id: "2", labelTr: "Deplasman", verification: "verified", evidence: [evidence] },
      ],
    });

    const result = new BettingMappingRegistry([mapping], [incomplete])
      .resolve("iddaa", "Maç Sonucu", "1");

    expect(result).toMatchObject({
      status: "unknown",
      marketId: "match-result",
      reason: "The entire canonical market and every selection require verified bookmaker-specific evidence",
    });
  });

  it("blocks a market explicitly marked conflicted", () => {
    const conflicted = market({ verification: "conflicted" });

    const result = new BettingMappingRegistry([mapping], [conflicted])
      .resolve("iddaa", "Maç Sonucu", "1");

    expect(result).toMatchObject({
      status: "unknown",
      marketId: "match-result",
      reason: "The entire canonical market and every selection require verified bookmaker-specific evidence",
    });
  });

  it("allows an exact mapping only when the whole market has verified bookmaker evidence", () => {
    const result = new BettingMappingRegistry([mapping], [market()])
      .resolve("iddaa", "Maç Sonucu", "1");

    expect(result).toMatchObject({
      status: "matched",
      marketId: "match-result",
      selectionId: "1",
    });
  });
});
