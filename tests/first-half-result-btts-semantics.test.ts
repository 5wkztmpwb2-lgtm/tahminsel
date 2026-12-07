import { describe, expect, it } from "vitest";
import { classifyFirstHalfResultAndBttsScore, describeFirstHalfResultAndBttsSelection } from "../src/domain/bets/first-half-result-btts-semantics.js";

describe("first-half result + first-half BTTS exact meanings", () => {
  it.each([
    ["1-yes", "1 ve Var", "Ev sahibi ilk yarıyı önde bitirir ve iki takım da ilk yarıda gol atar", ["2-1", "3-1"]],
    ["1-no", "1 ve Yok", "Ev sahibi ilk yarıyı önde bitirir; deplasman takımı ilk yarıda gol atmaz", ["1-0", "2-0"]],
    ["X-yes", "0 ve Var", "İlk yarı berabere biter ve iki takım da ilk yarıda gol atar", ["1-1", "2-2"]],
    ["X-no", "0 ve Yok", "İlk yarı 0-0 berabere biter", ["0-0"]],
    ["2-yes", "2 ve Var", "Deplasman ilk yarıyı önde bitirir ve iki takım da ilk yarıda gol atar", ["1-2", "1-3"]],
    ["2-no", "2 ve Yok", "Deplasman ilk yarıyı önde bitirir; ev sahibi ilk yarıda gol atmaz", ["0-1", "0-2"]]
  ] as const)("describes %s without changing its exact meaning", (id, label, meaning, scores) => {
    expect(describeFirstHalfResultAndBttsSelection(id)).toMatchObject({
      selectionId: id, displayLabel: label, fullMeaning: meaning, exampleHalfTimeScores: scores
    });
  });

  it("uses 0 as the canonical Turkish display label for the draw", () => {
    expect(describeFirstHalfResultAndBttsSelection("X-yes")?.displayLabel).toBe("0 ve Var");
    expect(describeFirstHalfResultAndBttsSelection("X-no")?.displayLabel).toBe("0 ve Yok");
  });

  it("accepts both 0 and X as equivalent draw inputs", () => {
    expect(describeFirstHalfResultAndBttsSelection("0-yes")).toMatchObject({
      selectionId: "X-yes", displayLabel: "0 ve Var"
    });
    expect(describeFirstHalfResultAndBttsSelection("0-no")).toMatchObject({
      selectionId: "X-no", displayLabel: "0 ve Yok"
    });
    expect(describeFirstHalfResultAndBttsSelection("X-yes")).toMatchObject({
      selectionId: "X-yes", displayLabel: "0 ve Var"
    });
  });

  it("does not guess unknown or malformed canonical selections", () => {
    expect(describeFirstHalfResultAndBttsSelection("1-X")).toBeNull();
    expect(describeFirstHalfResultAndBttsSelection("")).toBeNull();
    expect(describeFirstHalfResultAndBttsSelection(null as unknown as string)).toBeNull();
    expect(describeFirstHalfResultAndBttsSelection(undefined as unknown as string)).toBeNull();
    expect(describeFirstHalfResultAndBttsSelection(42 as unknown as string)).toBeNull();
  });
  it.each([
    [2, 1, "1-yes"], [3, 1, "1-yes"], [1, 0, "1-no"], [2, 0, "1-no"],
    [1, 1, "X-yes"], [2, 2, "X-yes"], [0, 0, "X-no"],
    [1, 2, "2-yes"], [1, 3, "2-yes"], [0, 1, "2-no"], [0, 2, "2-no"]
  ] as const)("classifies half-time score %s-%s as %s", (home, away, expected) => {
    expect(classifyFirstHalfResultAndBttsScore(home, away)).toBe(expected);
  });

  it("rejects invalid scores instead of coercing or rounding them", () => {
    expect(classifyFirstHalfResultAndBttsScore(-1, 0)).toBeNull();
    expect(classifyFirstHalfResultAndBttsScore(1.5, 0)).toBeNull();
    expect(classifyFirstHalfResultAndBttsScore(Number.NaN, 0)).toBeNull();
    expect(classifyFirstHalfResultAndBttsScore(Number.POSITIVE_INFINITY, 1)).toBeNull();
  });

});
