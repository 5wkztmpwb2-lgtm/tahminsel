import { describe, expect, it } from "vitest";
import { reconcileCornerEventFeeds } from "../src/domain/bets/index.js";
import type { CornerEventFeed } from "../src/domain/bets/index.js";

const first = {
  id: "corner-1", team: "home" as const, period: "first_half" as const,
  matchMinute: 12, sequence: 1, occurredDuringMarketPeriod: true, afterFinalWhistle: false,
};
const second = {
  id: "corner-2", team: "away" as const, period: "first_half" as const,
  matchMinute: 44, sequence: 2, occurredDuringMarketPeriod: true, afterFinalWhistle: false,
};
const third = {
  id: "corner-3", team: "away" as const, period: "second_half" as const,
  matchMinute: 75, sequence: 3, occurredDuringMarketPeriod: true, afterFinalWhistle: false,
};
const official: CornerEventFeed = {
  sourceId: "official-corner-feed", matchId: "match-corners-1", authority: "official",
  completeness: "complete", fetchedAt: "2026-12-08T20:00:00Z", events: [first, second, third],
};

describe("official corner event reconciliation", () => {
  it("accepts one complete official event feed", () => {
    expect(reconcileCornerEventFeeds("match-corners-1", [official])).toMatchObject({
      status: "accepted", confidence: "single_official_source",
      events: [first, second, third], sourceIds: ["official-corner-feed"],
    });
  });

  it("accepts independent complete feeds only when all corner events agree", () => {
    const secondSource = { ...official, sourceId: "second-official-corner-feed", events: [third, first, second] };
    expect(reconcileCornerEventFeeds("match-corners-1", [official, secondSource])).toMatchObject({
      status: "accepted", confidence: "multi_source_agreement",
    });
  });

  it("blocks complete feeds that disagree about corner team or event count", () => {
    const disagreement = { ...official, sourceId: "secondary-corner-feed", authority: "secondary" as const,
      events: [{ ...first, team: "away" as const }, second, third] };
    expect(reconcileCornerEventFeeds("match-corners-1", [official, disagreement]).status).toBe("conflicted");
    expect(reconcileCornerEventFeeds("match-corners-1", [official, { ...disagreement, events: [first, second] }]).status).toBe("conflicted");
  });

  it("requires a complete official feed and rejects wrong-match or malformed feeds", () => {
    expect(reconcileCornerEventFeeds("match-corners-1", [{ ...official, completeness: "incomplete" }]).status).toBe("unknown");
    expect(reconcileCornerEventFeeds("match-corners-1", [{ ...official, authority: "secondary" }]).status).toBe("unknown");
    expect(reconcileCornerEventFeeds("match-corners-1", [{ ...official, matchId: "other-match" }]).status).toBe("invalid");
    expect(reconcileCornerEventFeeds("match-corners-1", [{ ...official, events: [{ ...first, period: "second_half" as const }] }]).status).toBe("invalid");
  });
});
