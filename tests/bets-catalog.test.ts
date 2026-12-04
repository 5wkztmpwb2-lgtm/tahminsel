import { describe, expect, it } from "vitest";
import { HALF_TIME_FULL_TIME_MARKET, INITIAL_MARKET_CATALOG } from "../src/domain/bets/index.js";

describe("canonical betting vocabulary", () => {
  it("contains all nine half-time/full-time combinations exactly once", () => {
    const ids = HALF_TIME_FULL_TIME_MARKET.selections.map((selection) => selection.id);
    expect(ids).toEqual(["1-1", "1-X", "1-2", "X-1", "X-X", "X-2", "2-1", "2-X", "2-2"]);
    expect(new Set(ids).size).toBe(9);
  });

  it("does not claim unverified market meanings are settled rules", () => {
    for (const market of INITIAL_MARKET_CATALOG) {
      expect(market.verification).toBe("unverified");
      for (const selection of market.selections) {
        expect(selection.verification).toBe("unverified");
        expect(selection.evidence).toEqual([]);
      }
    }
  });

  it("does not expose a fabricated settlement predicate", () => {
    for (const market of INITIAL_MARKET_CATALOG) {
      for (const selection of market.selections) {
        expect("settlementPredicate" in selection).toBe(false);
      }
    }
  });
});
