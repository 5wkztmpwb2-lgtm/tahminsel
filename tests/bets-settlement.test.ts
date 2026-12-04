import { describe, expect, it } from "vitest";
import {
  settleBothTeamsScoreInBothHalves,
  settleFirstHalfExactOrOther,
  settleFirstHalfResultAndBtts,
  settleHalfTimeFullTime
} from "../src/domain/bets/index.js";

describe("score-based settlement outcomes", () => {
  it.each([
    [{ halfTimeHome: 1, halfTimeAway: 0, fullTimeHome: 2, fullTimeAway: 1 }, "1-1"],
    [{ halfTimeHome: 0, halfTimeAway: 0, fullTimeHome: 1, fullTimeAway: 2 }, "X-2"],
    [{ halfTimeHome: 0, halfTimeAway: 1, fullTimeHome: 2, fullTimeAway: 1 }, "2-1"],
    [{ halfTimeHome: 1, halfTimeAway: 1, fullTimeHome: 1, fullTimeAway: 1 }, "X-X"]
  ])("settles HFT", (score, expected) => {
    expect(settleHalfTimeFullTime(score)).toEqual({ status: "settled", winningSelectionId: expected });
  });

  it.each([
    [{ halfTimeHome: 1, halfTimeAway: 1, fullTimeHome: 2, fullTimeAway: 1 }, "1-yes"],
    [{ halfTimeHome: 2, halfTimeAway: 0, fullTimeHome: 2, fullTimeAway: 0 }, "1-no"],
    [{ halfTimeHome: 0, halfTimeAway: 0, fullTimeHome: 0, fullTimeAway: 1 }, "X-no"],
    [{ halfTimeHome: 1, halfTimeAway: 2, fullTimeHome: 2, fullTimeAway: 3 }, "2-yes"]
  ])("settles first-half result + BTTS", (score, expected) => {
    expect(settleFirstHalfResultAndBtts(score)).toEqual({ status: "settled", winningSelectionId: expected });
  });

  it("returns an exact first-half score when listed", () => {
    expect(settleFirstHalfExactOrOther(
      { halfTimeHome: 2, halfTimeAway: 1, fullTimeHome: 2, fullTimeAway: 1 },
      new Set(["2-1", "1-0"])
    )).toEqual({ status: "settled", winningSelectionId: "2-1" });
  });

  it("returns Other for an unlisted score or either team reaching three first-half goals", () => {
    const listed = new Set(["0-0", "1-0", "0-1", "1-1", "2-0", "0-2", "2-1", "1-2", "2-2"]);
    expect(settleFirstHalfExactOrOther(
      { halfTimeHome: 1, halfTimeAway: 3, fullTimeHome: 1, fullTimeAway: 3 }, listed
    )).toEqual({ status: "settled", winningSelectionId: "other" });
    expect(settleFirstHalfExactOrOther(
      { halfTimeHome: 2, halfTimeAway: 2, fullTimeHome: 2, fullTimeAway: 2 }, listed
    )).toEqual({ status: "settled", winningSelectionId: "2-2" });
  });

  it("requires each team to score in both halves", () => {
    expect(settleBothTeamsScoreInBothHalves({
      halfTimeHome: 1, halfTimeAway: 1, fullTimeHome: 2, fullTimeAway: 2
    })).toEqual({ status: "settled", winningSelectionId: "yes" });
    expect(settleBothTeamsScoreInBothHalves({
      halfTimeHome: 1, halfTimeAway: 0, fullTimeHome: 2, fullTimeAway: 1
    })).toEqual({ status: "settled", winningSelectionId: "no" });
  });

  it("rejects impossible score snapshots", () => {
    expect(settleHalfTimeFullTime({
      halfTimeHome: 2, halfTimeAway: 0, fullTimeHome: 1, fullTimeAway: 0
    }).status).toBe("invalid");
  });

  it("rejects fractional or negative score values", () => {
    expect(settleFirstHalfResultAndBtts({
      halfTimeHome: -1, halfTimeAway: 0, fullTimeHome: 0, fullTimeAway: 0
    }).status).toBe("invalid");
    expect(settleHalfTimeFullTime({
      halfTimeHome: 0.5, halfTimeAway: 0, fullTimeHome: 1, fullTimeAway: 0
    }).status).toBe("invalid");
  });
});
