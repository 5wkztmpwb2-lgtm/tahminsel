import { describe, expect, it } from "vitest";
import { reconcileGoalKickCountFeeds, settleGoalKickThreshold } from "../src/domain/bets/index.js";
import type { GoalKickCountFeed } from "../src/domain/bets/index.js";

const official: GoalKickCountFeed = {
  sourceId: "official-goal-kick-feed",
  matchId: "match-goal-kicks-1",
  authority: "official",
  completeness: "complete",
  fetchedAt: "2026-12-08T20:00:00Z",
  homeFirstHalf: 4,
  awayFirstHalf: 3,
  homeFullTime: 9,
  awayFullTime: 7,
};

describe("goal-kick count reconciliation", () => {
  it("accepts a complete official feed and preserves team and period counts", () => {
    expect(reconcileGoalKickCountFeeds("match-goal-kicks-1", [official])).toMatchObject({
      status: "accepted",
      counts: { homeFirstHalf: 4, awayFirstHalf: 3, homeFullTime: 9, awayFullTime: 7 },
      sourceIds: ["official-goal-kick-feed"],
    });
  });

  it("blocks missing official coverage and conflicting complete feeds", () => {
    expect(reconcileGoalKickCountFeeds("match-goal-kicks-1", [
      { ...official, authority: "secondary" },
    ]).status).toBe("unknown");
    expect(reconcileGoalKickCountFeeds("match-goal-kicks-1", [
      official, { ...official, sourceId: "second-feed", homeFullTime: 8 },
    ])).toMatchObject({ status: "conflicted", sourceIds: ["official-goal-kick-feed", "second-feed"] });
  });

  it("rejects malformed counts, duplicate sources, and wrong-match feeds", () => {
    expect(reconcileGoalKickCountFeeds("match-goal-kicks-1", [
      { ...official, homeFullTime: 3 },
    ]).status).toBe("invalid");
    expect(reconcileGoalKickCountFeeds("match-goal-kicks-1", [
      official, official,
    ]).status).toBe("invalid");
    expect(reconcileGoalKickCountFeeds("match-goal-kicks-1", [
      { ...official, matchId: "other-match" },
    ]).status).toBe("invalid");
  });

  it("settles team, total, and first-half integer at-least thresholds", () => {
    const reconciled = reconcileGoalKickCountFeeds("match-goal-kicks-1", [official]);
    expect(reconciled.status).toBe("accepted");
    if (reconciled.status !== "accepted") return;
    expect(settleGoalKickThreshold(reconciled, "full_time", 9, "home"))
      .toMatchObject({ status: "settled", outcome: "win", observedValue: 9 });
    expect(settleGoalKickThreshold(reconciled, "full_time", 8, "away"))
      .toMatchObject({ status: "settled", outcome: "loss", observedValue: 7 });
    expect(settleGoalKickThreshold(reconciled, "full_time", 16))
      .toMatchObject({ status: "settled", outcome: "win", observedValue: 16 });
    expect(settleGoalKickThreshold(reconciled, "first_half", 8))
      .toMatchObject({ status: "settled", outcome: "loss", observedValue: 7 });
  });

  it("does not treat incomplete secondary archive data as official settlement proof", () => {
    expect(settleGoalKickThreshold({ status: "unknown", reason: "No complete official goal-kick feed is available" },
      "full_time", 8)).toMatchObject({ status: "blocked", cause: "unknown" });
  });
});
