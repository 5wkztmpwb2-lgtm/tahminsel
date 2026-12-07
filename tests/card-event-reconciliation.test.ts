import { describe, expect, it } from "vitest";
import {
  reconcileCardEventFeeds,
  settleVerifiedCardCountOverUnder,
  settleVerifiedCardPointsOverUnder,
  settleVerifiedIddaaCardCountOverUnder
} from "../src/domain/bets/index.js";
import type { CardEventFeed } from "../src/domain/bets/index.js";

const events = [
  { id: "card-1", type: "yellow" as const, period: "first_half" as const,
    isPlayingParticipant: true, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
  { id: "card-2", type: "second_yellow_red" as const, period: "second_half" as const,
    isPlayingParticipant: true, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
  { id: "card-3", type: "yellow" as const, period: "second_half" as const,
    isPlayingParticipant: true, occurredDuringMarketPeriod: true, afterFinalWhistle: true }
];

const official: CardEventFeed = {
  sourceId: "official-card-feed",
  matchId: "match-77",
  authority: "official",
  completeness: "complete",
  fetchedAt: "2026-12-04T12:00:00Z",
  definitionId: "card-events-v1",
  events
};

const reconcile = (feeds: readonly CardEventFeed[]) =>
  reconcileCardEventFeeds("match-77", "card-events-v1", feeds);

describe("card event source reconciliation", () => {
  it("accepts a complete official event feed and preserves events", () => {
    expect(reconcile([official])).toMatchObject({
      status: "accepted",
      definitionId: "card-events-v1",
      events,
      sourceIds: ["official-card-feed"],
      confidence: "single_official_source"
    });
  });

  it("accepts independent feeds only when all card event facts agree", () => {
    const secondary = { ...official, sourceId: "secondary-card-feed", authority: "secondary" as const,
      events: [...events].reverse() };
    expect(reconcile([official, secondary])).toMatchObject({
      status: "accepted",
      confidence: "multi_source_agreement",
      sourceIds: ["official-card-feed", "secondary-card-feed"]
    });
  });

  it("blocks disagreements in card type, period or market eligibility", () => {
    const changedType = { ...official, sourceId: "secondary-type", authority: "secondary" as const,
      events: [{ ...events[0]!, type: "direct_red" as const }, ...events.slice(1)] };
    const changedPeriod = { ...official, sourceId: "secondary-period", authority: "secondary" as const,
      events: [{ ...events[0]!, period: "second_half" as const }, ...events.slice(1)] };
    const changedEligibility = { ...official, sourceId: "secondary-eligibility", authority: "secondary" as const,
      events: [{ ...events[0]!, isPlayingParticipant: false }, ...events.slice(1)] };
    expect(reconcile([official, changedType]).status).toBe("conflicted");
    expect(reconcile([official, changedPeriod]).status).toBe("conflicted");
    expect(reconcile([official, changedEligibility]).status).toBe("conflicted");
  });

  it("requires a complete official feed and blocks malformed or duplicate events", () => {
    expect(reconcile([{ ...official, completeness: "incomplete" }]).status).toBe("unknown");
    expect(reconcile([{ ...official, authority: "secondary" }]).status).toBe("unknown");
    expect(reconcile([{ ...official, events: [...events, events[0]!] }]).status).toBe("invalid");
    expect(reconcile([{ ...official, events: [{ ...events[0]!, type: "unknown" as never }] }]).status).toBe("invalid");
  });

  it("rejects wrong match IDs, duplicate source IDs and mismatched event definitions", () => {
    expect(reconcile([{ ...official, matchId: "other-match" }]).status).toBe("invalid");
    expect(reconcile([official, official]).status).toBe("invalid");
    expect(reconcile([{ ...official, definitionId: "different-card-rules" }]).status).toBe("invalid");
  });

  it("settles eligible card counts by period and excludes post-whistle events", () => {
    const accepted = reconcile([official]);
    expect(settleVerifiedCardCountOverUnder(accepted, "first_half", 0.5, "over"))
      .toMatchObject({ status: "settled", outcome: "win", period: "first_half" });
    expect(settleVerifiedCardCountOverUnder(accepted, "second_half", 1.5, "under").outcome).toBe("win");
    expect(settleVerifiedCardCountOverUnder(accepted, "full_time", 1.5, "over").outcome).toBe("win");
  });


  it("settles card points only with an explicit operator policy", () => {
    const accepted = reconcile([official]);
    const policy = { yellow: 1, directRed: 2, secondYellowRed: 2 };
    expect(settleVerifiedCardPointsOverUnder(accepted, "full_time", policy, 2.5, "over"))
      .toMatchObject({ status: "settled", outcome: "win", period: "full_time" });
    expect(settleVerifiedCardPointsOverUnder(accepted, "full_time", policy, 3.5, "under").outcome).toBe("win");
    expect(settleVerifiedCardPointsOverUnder(accepted, "full_time", {
      yellow: 1, directRed: 2, secondYellowRed: 2
    }, 2.5, "over").status).toBe("settled");
    expect(settleVerifiedCardPointsOverUnder(accepted, "full_time", {
      yellow: -1, directRed: 2, secondYellowRed: 2
    }, 2.5, "over").status).toBe("blocked");
  });

  it("blocks card settlement when reconciliation is unknown, conflicted or invalid", () => {
    const unknown = reconcile([]);
    const conflicted = reconcile([official, {
      ...official, sourceId: "conflicting-card-feed", authority: "secondary" as const,
      events: [{ ...events[0]!, type: "direct_red" as const }, ...events.slice(1)]
    }]);
    const invalid = reconcile([{ ...official, matchId: "wrong-match" }]);
    for (const result of [unknown, conflicted, invalid]) {
      expect(settleVerifiedCardCountOverUnder(result, "full_time", 1.5, "over").status).toBe("blocked");
    }
  });

  it("settles iddaa card-count markets with the official 1/2/2 yellow-red weighting",()=>{
    const accepted=reconcile([official]);
    expect(settleVerifiedIddaaCardCountOverUnder(accepted,"first_half",0.5,"over"))
      .toMatchObject({status:"settled",outcome:"win",period:"first_half"});
    expect(settleVerifiedIddaaCardCountOverUnder(accepted,"second_half",1.5,"over"))
      .toMatchObject({status:"settled",outcome:"win",period:"second_half"});
    expect(settleVerifiedIddaaCardCountOverUnder(accepted,"full_time",2.5,"over"))
      .toMatchObject({status:"settled",outcome:"win",period:"full_time"});
    expect(settleVerifiedIddaaCardCountOverUnder(accepted,"full_time",3.5,"under").outcome).toBe("win");
  });

});
