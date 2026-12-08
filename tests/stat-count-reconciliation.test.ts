import { describe, expect, it } from "vitest";
import {
  reconcileStatCountFeeds,
  settleVerifiedStatOverUnder
} from "../src/domain/bets/index.js";
import type { StatCountFeed } from "../src/domain/bets/index.js";

const official: StatCountFeed = {
  sourceId: "official-stats-a",
  matchId: "match-42",
  authority: "official",
  completeness: "complete",
  fetchedAt: "2026-12-04T12:00:00Z",
  metric: "corners",
  definitionId: "provider-corners-v1",
  unit: "count",
  firstHalf: 4,
  fullTime: 9
};

const reconcile = (feeds: readonly StatCountFeed[]) =>
  reconcileStatCountFeeds("match-42", "corners", "provider-corners-v1", feeds);

describe("metric-scoped statistic reconciliation", () => {
  it("accepts one complete official feed and preserves the exact count", () => {
    expect(reconcile([official])).toEqual({
      status: "accepted",
      metric: "corners",
      definitionId: "provider-corners-v1",
      firstHalf: 4,
      fullTime: 9,
      sourceIds: ["official-stats-a"],
      confidence: "single_official_source"
    });
  });

  it("accepts complete sources only when both period counts agree", () => {
    const secondary = { ...official, sourceId: "secondary-stats", authority: "secondary" as const };
    expect(reconcile([official, secondary])).toMatchObject({
      status: "accepted",
      firstHalf: 4,
      fullTime: 9,
      confidence: "multi_source_agreement",
      sourceIds: ["official-stats-a", "secondary-stats"]
    });
  });

  it("blocks complete-source disagreements in either half or full time", () => {
    const firstHalfConflict = { ...official, sourceId: "secondary-a", authority: "secondary" as const, firstHalf: 3 };
    const fullTimeConflict = { ...official, sourceId: "secondary-b", authority: "secondary" as const, fullTime: 10 };
    expect(reconcile([official, firstHalfConflict]).status).toBe("conflicted");
    expect(reconcile([official, fullTimeConflict]).status).toBe("conflicted");
  });

  it("requires a complete official feed and ignores incomplete feeds as settlement authority", () => {
    expect(reconcile([{ ...official, completeness: "incomplete" }]).status).toBe("unknown");
    expect(reconcile([{ ...official, authority: "secondary" }]).status).toBe("unknown");
    const incompleteSecondary = { ...official, sourceId: "partial", authority: "secondary" as const,
      completeness: "incomplete" as const, fullTime: 100 };
    expect(reconcile([official, incompleteSecondary]).status).toBe("accepted");
  });

  it("rejects wrong match IDs, duplicate source IDs and malformed counts", () => {
    expect(reconcile([{ ...official, matchId: "other-match" }]).status).toBe("invalid");
    expect(reconcile([official, official]).status).toBe("invalid");
    expect(reconcile([{ ...official, firstHalf: 10, fullTime: 9 }]).status).toBe("invalid");
    expect(reconcile([{ ...official, fullTime: -1 }]).status).toBe("invalid");
  });

  it("never mixes corners, shots, cards, fouls, offsides or incompatible provider definitions", () => {
    expect(reconcile([{ ...official, metric: "shots" }]).status).toBe("invalid");
    expect(reconcile([{ ...official, metric: "shots_on_target" }]).status).toBe("invalid");
    expect(reconcile([{ ...official, metric: "fouls" }]).status).toBe("invalid");
    expect(reconcile([{ ...official, metric: "yellow_cards" }]).status).toBe("invalid");
    expect(reconcile([{ ...official, metric: "red_cards" }]).status).toBe("invalid");
    expect(reconcile([{ ...official, metric: "offsides" }]).status).toBe("invalid");
    expect(reconcile([{ ...official, definitionId: "another-provider-definition" }]).status).toBe("invalid");
  });

  it("reconciles and settles each newly supported BSD count metric independently",()=>{
    for(const metric of ["fouls","yellow_cards","red_cards","offsides","goal_kicks","woodwork"] as const){
      const definitionId=metric === "goal_kicks" ? "bsd-goal-kicks-count-v2" : metric === "woodwork" ? "bsd-hit-woodwork-count-v2" : `bsd-${metric}-count-v2`;
      const feed:StatCountFeed={...official,metric,definitionId,firstHalf:2,fullTime:5};
      const result=reconcileStatCountFeeds("match-42",metric,definitionId,[feed]);
      expect(result).toMatchObject({status:"accepted",metric,definitionId,firstHalf:2,fullTime:5});
      expect(settleVerifiedStatOverUnder(result,"full_time",4.5,"over")).toMatchObject({status:"settled",metric,period:"full_time"});
    }
  });
  it("settles first-half, second-half and full-time markets only from accepted data", () => {
    const accepted = reconcile([official]);
    expect(settleVerifiedStatOverUnder(accepted, "first_half", 3.5, "over")).toMatchObject({
      status: "settled", outcome: "win", metric: "corners", period: "first_half"
    });
    expect(settleVerifiedStatOverUnder(accepted, "second_half", 4.5, "under").outcome).toBe("loss");
    expect(settleVerifiedStatOverUnder(accepted, "full_time", 8.5, "over").outcome).toBe("win");
  });

  it("blocks settlement for unknown, conflicted and invalid reconciliation results", () => {
    const unknown = reconcile([]);
    const conflicted = reconcile([official, {
      ...official, sourceId: "conflicting-source", authority: "secondary" as const, fullTime: 8
    }]);
    const invalid = reconcile([{ ...official, matchId: "wrong" }]);
    for (const result of [unknown, conflicted, invalid]) {
      expect(settleVerifiedStatOverUnder(result, "full_time", 8.5, "over").status).toBe("blocked");
    }
  });

  it("retains source identity and confidence after settlement", () => {
    const secondary = { ...official, sourceId: "secondary-stats", authority: "secondary" as const };
    expect(settleVerifiedStatOverUnder(reconcile([official, secondary]), "full_time", 8.5, "over"))
      .toMatchObject({
        status: "settled",
        sourceIds: ["official-stats-a", "secondary-stats"],
        confidence: "multi_source_agreement"
      });
  });
});
