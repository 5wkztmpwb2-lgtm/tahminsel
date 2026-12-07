import { describe, expect, it } from "vitest";
import { reconcileKnockoutResultFeeds } from "../src/domain/bets/index.js";
import type { KnockoutResultFeed } from "../src/domain/bets/index.js";

const official: KnockoutResultFeed = {
  sourceId: "official-knockout-feed", matchId: "cup-match-1", authority: "official",
  completeness: "complete", fetchedAt: "2026-12-08T20:00:00Z",
  extraTimePlayed: true, extraTimeHomeGoals: 1, extraTimeAwayGoals: 0,
  penaltyShootoutPlayed: false, advancingTeam: "home",
};

describe("official knockout result reconciliation", () => {
  it("accepts a complete official extra-time result", () => {
    expect(reconcileKnockoutResultFeeds("cup-match-1", [official])).toMatchObject({
      status: "accepted", confidence: "single_official_source",
      result: { extraTimePlayed: true, extraTimeHomeGoals: 1, extraTimeAwayGoals: 0, advancingTeam: "home" },
      sourceIds: ["official-knockout-feed"],
    });
  });

  it("accepts matching feeds and blocks conflicting progression facts", () => {
    const second = { ...official, sourceId: "official-knockout-feed-2" };
    expect(reconcileKnockoutResultFeeds("cup-match-1", [official, second]).status).toBe("accepted");
    const conflict = { ...second, advancingTeam: "away" as const };
    expect(reconcileKnockoutResultFeeds("cup-match-1", [official, conflict]).status).toBe("conflicted");
  });

  it("validates shootout only after a tied extra-time score", () => {
    const shootout = {
      ...official, extraTimeHomeGoals: 0, extraTimeAwayGoals: 0, penaltyShootoutPlayed: true,
      penaltyShootoutHomeGoals: 5, penaltyShootoutAwayGoals: 4, advancingTeam: "home" as const,
    };
    expect(reconcileKnockoutResultFeeds("cup-match-1", [shootout]).status).toBe("accepted");
    expect(reconcileKnockoutResultFeeds("cup-match-1", [{ ...shootout, extraTimePlayed: false }]).status).toBe("invalid");
    expect(reconcileKnockoutResultFeeds("cup-match-1", [{ ...shootout, penaltyShootoutHomeGoals: 4, penaltyShootoutAwayGoals: 4 }]).status).toBe("invalid");
  });

  it("requires complete official evidence and the exact match identity", () => {
    expect(reconcileKnockoutResultFeeds("cup-match-1", [{ ...official, completeness: "incomplete" }]).status).toBe("unknown");
    expect(reconcileKnockoutResultFeeds("cup-match-1", [{ ...official, authority: "secondary" }]).status).toBe("unknown");
    expect(reconcileKnockoutResultFeeds("cup-match-1", [{ ...official, matchId: "other-match" }]).status).toBe("invalid");
  });
});
