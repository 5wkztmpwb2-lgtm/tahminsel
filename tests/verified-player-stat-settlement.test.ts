import { describe, expect, it } from "vitest";
import { reconcilePlayerStatFeeds, type PlayerStatFeed } from "../src/domain/bets/player-stat-reconciliation.js";
import { settleVerifiedPlayerStatOverUnder } from "../src/domain/bets/verified-player-stat-settlement.js";

const expected = { matchId: "match-1", playerId: "player-7", metric: "shots" as const, definitionId: "provider-shots-v1" };
const official: PlayerStatFeed = {
  sourceId: "official-player-stats",
  matchId: "match-1",
  playerId: "player-7",
  authority: "official",
  completeness: "complete",
  fetchedAt: "2026-12-04T18:00:00Z",
  metric: "shots",
  definitionId: "provider-shots-v1",
  unit: "count",
  firstHalf: 2,
  fullTime: 5
};

describe("verified player statistic settlement", () => {
  it("settles first-half, second-half and full-time counts from an accepted official feed", () => {
    const accepted = reconcilePlayerStatFeeds(expected, [official]);
    expect(settleVerifiedPlayerStatOverUnder(accepted, "first_half", 1.5, "over"))
      .toMatchObject({ status: "settled", outcome: "win", period: "first_half", playerId: "player-7" });
    expect(settleVerifiedPlayerStatOverUnder(accepted, "second_half", 2.5, "over"))
      .toMatchObject({ status: "settled", outcome: "win", period: "second_half" });
    expect(settleVerifiedPlayerStatOverUnder(accepted, "full_time", 5.5, "under"))
      .toMatchObject({ status: "settled", outcome: "win", period: "full_time" });
  });

  it("blocks secondary-only, incomplete, unknown and conflicted data", () => {
    const secondary = reconcilePlayerStatFeeds(expected, [{ ...official, authority: "secondary" }]);
    expect(settleVerifiedPlayerStatOverUnder(secondary, "full_time", 2.5, "over"))
      .toMatchObject({ status: "blocked", cause: "unknown" });

    const incomplete = reconcilePlayerStatFeeds(expected, [{ ...official, completeness: "incomplete" }]);
    expect(settleVerifiedPlayerStatOverUnder(incomplete, "full_time", 2.5, "over").status).toBe("blocked");

    const conflicted = reconcilePlayerStatFeeds(expected, [
      official,
      { ...official, sourceId: "other-complete-feed", fullTime: 6, authority: "secondary" }
    ]);
    expect(settleVerifiedPlayerStatOverUnder(conflicted, "full_time", 2.5, "over"))
      .toMatchObject({ status: "blocked", cause: "conflicted" });
  });

  it("rejects invalid European lines instead of inventing a result", () => {
    const accepted = reconcilePlayerStatFeeds(expected, [official]);
    expect(settleVerifiedPlayerStatOverUnder(accepted, "full_time", 2, "over"))
      .toMatchObject({ status: "blocked", cause: "invalid" });
  });
});
