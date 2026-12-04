import { describe, expect, it } from "vitest";
import { normalizeBinaryYesNo, normalizeHalfTimeFullTimeSelection } from "../src/domain/bets/index.js";

describe("half-time/full-time normalization", () => {
  it.each([
    ["1/1", "1-1"], ["1/0", "1-X"], ["1/X", "1-X"], ["1/2", "1-2"],
    ["0/1", "X-1"], ["X/1", "X-1"], ["0/0", "X-X"], ["X/X", "X-X"],
    ["0/2", "X-2"], ["X/2", "X-2"], ["2/1", "2-1"], ["2/0", "2-X"],
    ["2/X", "2-X"], ["2/2", "2-2"]
  ])("maps verified label %s to %s", (raw, expected) => {
    expect(normalizeHalfTimeFullTimeSelection(raw)).toEqual({
      status: "matched",
      marketId: "half-time-full-time",
      selectionId: expected
    });
  });

  it("does not guess unknown labels", () => {
    expect(normalizeHalfTimeFullTimeSelection("1/3").status).toBe("unknown");
    expect(normalizeHalfTimeFullTimeSelection("ev sahibi kazanır").status).toBe("unknown");
  });
});

describe("binary yes/no labels", () => {
  it.each([["Var", "yes"], ["Evet", "yes"], ["Yok", "no"], ["Hayır", "no"]])(
    "normalizes %s",
    (raw, expected) => expect(normalizeBinaryYesNo(raw)).toBe(expected)
  );
  it("returns null for ambiguous labels", () => {
    expect(normalizeBinaryYesNo("Olabilir")).toBeNull();
  });
});
