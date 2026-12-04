import { describe, expect, it } from "vitest";
import { settleFirstHalfResultAndBtts, settleHalfTimeFullTime } from "../src/domain/bets/index.js";

describe("score-based settlement outcomes", () => {
  it.each([
    [{ halfTimeHome: 1, halfTimeAway: 0, fullTimeHome: 2, fullTimeAway: 1 }, "1-1"],
    [{ halfTimeHome: 0, halfTimeAway: 0, fullTimeHome: 1, fullTimeAway: 2 }, "X-2"],
    [{ halfTimeHome: 0, halfTimeAway: 1, fullTimeHome: 2, fullTimeAway: 1 }, "2-1"],
    [{ halfTimeHome: 1, halfTimeAway: 1, fullTimeHome: 1, fullTimeAway: 1 }, "X-X"]
  ])("settles HFT to %s", (score, expected) => {
    expect(settleHalfTimeFullTime(score)).toEqual({ status: "settled", winningSelectionId: expected });
  });

  it.each([
    [{ halfTimeHome: 1, halfTimeAway: 1, fullTimeHome: 2, fullTimeAway: 1 }, "1-yes"],
    [{ halfTimeHome: 2, halfTimeAway: 0, fullTimeHome: 2, fullTimeAway: 0 }, "1-no"],
    [{ halfTimeHome: 0, halfTimeAway: 0, fullTimeHome: 0, fullTimeAway: 1 }, "X-no"],
    [{ halfTimeHome: 1, halfTimeAway: 2, fullTimeHome: 2, fullTimeAway: 3 }, "2-yes"]
  ])("settles first-half result + BTTS to %s", (score, expected) => {
    expect(settleFirstHalfResultAndBtts(score)).toEqual({ status: "settled", winningSelectionId: expected });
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
