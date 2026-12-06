import { describe, expect, it } from "vitest";
import {
  classifyFirstHalfResultAndBttsScore,
  describeFirstHalfResultAndBttsSelection,
} from "../../../src/domain/bets/first-half-result-btts-semantics.js";
import { normalizeFirstHalfResultAndBttsSelection } from "../../../src/domain/bets/normalize.js";

describe("first-half result + BTTS meaning", () => {
  const cases = [
    { id: "1-yes", score: [2, 1], label: "1 ve Var" },
    { id: "1-no", score: [1, 0], label: "1 ve Yok" },
    { id: "X-yes", score: [1, 1], label: "0 ve Var" },
    { id: "X-no", score: [0, 0], label: "0 ve Yok" },
    { id: "2-yes", score: [1, 2], label: "2 ve Var" },
    { id: "2-no", score: [0, 1], label: "2 ve Yok" },
  ] as const;

  it("classifies every valid first-half score into exactly one of six outcomes", () => {
    for (const item of cases) {
      expect(classifyFirstHalfResultAndBttsScore(item.score[0], item.score[1])).toBe(item.id);
      expect(describeFirstHalfResultAndBttsSelection(item.id)?.displayLabel).toBe(item.label);
    }
  });

  it("treats 0 and X as the same draw selection and prints the canonical 0 label", () => {
    for (const raw of ["0 ve Var", "X ve Var", "0 + Var", "X & Var", "0 ile Var"]) {
      expect(normalizeFirstHalfResultAndBttsSelection("nesine", raw)).toEqual({
        status: "matched",
        marketId: "first-half-result-and-btts",
        selectionId: "X-yes",
      });
    }
    expect(describeFirstHalfResultAndBttsSelection("X-yes")?.displayLabel).toBe("0 ve Var");
  });

  it("normalizes Turkish yes/no aliases without changing the outcome", () => {
    expect(normalizeFirstHalfResultAndBttsSelection("iddaa", "1 ve Evet")).toEqual({
      status: "matched",
      marketId: "first-half-result-and-btts",
      selectionId: "1-yes",
    });
    expect(normalizeFirstHalfResultAndBttsSelection("iddaa", "2 ve Hayır")).toEqual({
      status: "matched",
      marketId: "first-half-result-and-btts",
      selectionId: "2-no",
    });
  });

  it("fails closed for unknown, incomplete, or malformed selections", () => {
    for (const raw of ["3 ve Var", "1 ve Belki", "0", "ve Var", ""]) {
      expect(normalizeFirstHalfResultAndBttsSelection("nesine", raw).status).toBe("unknown");
    }
    expect(classifyFirstHalfResultAndBttsScore(-1, 0)).toBeNull();
    expect(classifyFirstHalfResultAndBttsScore(0.5, 0)).toBeNull();
    expect(describeFirstHalfResultAndBttsSelection("1-maybe")).toBeNull();
  });
});
