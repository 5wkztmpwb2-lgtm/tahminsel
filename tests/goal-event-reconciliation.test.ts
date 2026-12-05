import { describe, expect, it } from "vitest";
import { reconcileGoalEventFeeds } from "../src/domain/bets/index.js";
import type { GoalEventFeed } from "../src/domain/bets/index.js";

const goal = { goalId: "g1", scoringSide: "home" as const, matchMinute: 45, addedTime: 2, period: "first_half" as const, sequence: 1 };
const official: GoalEventFeed = {
  sourceId: "official-feed-a", matchId: "match-123", authority: "official",
  completeness: "complete", fetchedAt: "2026-12-04T00:00:00Z", events: [goal]
};

describe("goal event source reconciliation", () => {
  it("accepts one complete official feed and preserves its event", () => {
    expect(reconcileGoalEventFeeds("match-123", [official])).toEqual({
      status: "accepted", confidence: "single_official_source", events: [goal], sourceIds: ["official-feed-a"]
    });
  });

  it("accepts independent complete feeds only when their goal events agree", () => {
    const second = { ...official, sourceId: "official-feed-b", events: [{ ...goal }] };
    expect(reconcileGoalEventFeeds("match-123", [official, second]).status).toBe("accepted");
    expect(reconcileGoalEventFeeds("match-123", [official, second])).toMatchObject({ confidence: "multi_source_agreement" });
  });

  it("blocks settlement when complete feeds disagree on scorer, minute, or event set", () => {
    const disagree = { ...official, sourceId: "secondary-feed", authority: "secondary" as const,
      events: [{ ...goal, scoringSide: "away" as const }] };
    expect(reconcileGoalEventFeeds("match-123", [official, disagree]).status).toBe("conflicted");
    expect(reconcileGoalEventFeeds("match-123", [official, { ...disagree, events: [] }]).status).toBe("conflicted");
  });

  it("does not use incomplete or secondary-only feeds as settlement authority", () => {
    expect(reconcileGoalEventFeeds("match-123", [{ ...official, completeness: "incomplete" }]).status).toBe("unknown");
    expect(reconcileGoalEventFeeds("match-123", [{ ...official, authority: "secondary" }]).status).toBe("unknown");
  });

  it("rejects feeds for another match, duplicate source IDs, and malformed event timing", () => {
    expect(reconcileGoalEventFeeds("match-123", [{ ...official, matchId: "other-match" }]).status).toBe("invalid");
    expect(reconcileGoalEventFeeds("match-123", [official, official]).status).toBe("invalid");
    expect(reconcileGoalEventFeeds("match-123", [{ ...official, events: [{ ...goal, period: "second_half" as const }] }]).status).toBe("invalid");
  });

  it("ignores feed array ordering when comparing event sets", () => {
    const secondGoal = { goalId: "g2", scoringSide: "away" as const, matchMinute: 70, period: "second_half" as const, sequence: 2 };
    const a = { ...official, events: [goal, secondGoal] };
    const b = { ...official, sourceId: "official-feed-b", events: [secondGoal, goal] };
    expect(reconcileGoalEventFeeds("match-123", [a, b]).status).toBe("accepted");
  });
});
