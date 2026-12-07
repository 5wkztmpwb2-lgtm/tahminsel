import { describe, expect, it } from "vitest";
import {
  mapReconciledCardEventsToObservations,
  reconcileCardEventFeeds,
  type CardEventFeed,
} from "../src/domain/bets/index.js";

const feed: CardEventFeed = {
  sourceId: "official-cards",
  matchId: "historical-1",
  homeTeamId: "team-a",
  awayTeamId: "team-b",
  authority: "official",
  completeness: "complete",
  fetchedAt: "2026-12-06T20:00:00Z",
  definitionId: "card-events-v1",
  events: [
    { id: "y1", type: "yellow", period: "first_half", isPlayingParticipant: true,
      occurredDuringMarketPeriod: true, afterFinalWhistle: false, teamId: "team-a", teamSide: "home" },
    { id: "r1", type: "direct_red", period: "second_half", isPlayingParticipant: true,
      occurredDuringMarketPeriod: true, afterFinalWhistle: false, teamId: "team-b", teamSide: "away" },
    { id: "y2r1", type: "second_yellow_red", period: "second_half", isPlayingParticipant: true,
      occurredDuringMarketPeriod: true, afterFinalWhistle: false, teamId: "team-a", teamSide: "home" },
    { id: "late", type: "yellow", period: "second_half", isPlayingParticipant: true,
      occurredDuringMarketPeriod: true, afterFinalWhistle: true, teamId: "team-a", teamSide: "home" },
  ],
};
const accepted = reconcileCardEventFeeds("historical-1", "card-events-v1", [feed]);
if (accepted.status !== "accepted") throw new Error("Test fixture reconciliation must be accepted");
const context = {
  matchCompletedAt: "2026-12-06T19:45:00Z",
  evidencePrefix: "archive-record-1",
  cardPointPolicy: { yellow: 1, directRed: 2, secondYellowRed: 2 },
};

describe("reconciled card event observation adapter", () => {
  it("creates team-scoped count and red-event observations for all periods", () => {
    const rows = mapReconciledCardEventsToObservations(accepted, [feed], context);
    expect(rows).toHaveLength(17);
    expect(rows.find(row => row.metric === "iddaa_card_count" && row.period === "first_half" && row.teamSide === "home"))
      .toMatchObject({ subjectId: "team-a", value: 1, unit: "iddaa_card_points", authority: "official", completeness: "complete" });
    expect(rows.find(row => row.metric === "iddaa_card_count" && row.period === "full_time" && row.teamSide === "away"))
      .toMatchObject({ subjectId: "team-b", value: 2 });
    expect(rows.find(row => row.metric === "red_card_events" && row.period === "full_time" && row.teamSide === "away"))
      .toMatchObject({ subjectId: "a", value: 1 });
    expect(rows.find(row => row.metric === "iddaa_card_count" && row.period === "full_time" && row.teamSide === "home")).toBeUndefined();
    expect(rows.find(row => row.metric === "iddaa_card_count" && row.period === "second_half" && row.teamSide === "home")?.value).toBe(2);
    expect(rows.find(row => row.metric === "red_card_events" && row.period === "full_time" && row.teamSide === "home")?.value).toBe(1);
    expect(rows.find(row => row.metric === "direct_red_card_events" && row.period === "full_time" && row.teamSide === "away"))
      .toMatchObject({ subjectId: "a", value: 1 });
    expect(rows.find(row => row.metric === "direct_red_card_events" && row.period === "full_time" && row.teamSide === "home")?.value).toBe(0);
  });

  it("fails closed when team identities are missing or contradictory", () => {
    const { homeTeamId: _homeTeamId, awayTeamId: _awayTeamId, ...legacyFeed } = feed;
    const noTeamIdentity: CardEventFeed = {
      ...legacyFeed,
      events: feed.events.map(({ teamId: _teamId, teamSide: _teamSide, ...event }) => event),
    };
    const noIdentityResult = reconcileCardEventFeeds("historical-1", "card-events-v1", [noTeamIdentity]);
    expect(noIdentityResult.status).toBe("accepted");
    expect(mapReconciledCardEventsToObservations(noIdentityResult, [noTeamIdentity], context)).toEqual([]);

    const wrongSide = {
      ...feed,
      events: feed.events.map((event, index) => index === 0
        ? { ...event, teamId: "team-b", teamSide: "home" as const } : event),
    };
    expect(reconcileCardEventFeeds("historical-1", "card-events-v1", [wrongSide]).status).toBe("invalid");
  });

  it("reconciles provider-specific event IDs by verified event facts and uses one freshest official feed", () => {
    const olderOfficial = { ...feed, sourceId: "official-older", fetchedAt: "2026-12-06T19:55:00Z" };
    const newerOfficial = {
      ...feed,
      sourceId: "official-newer",
      fetchedAt: "2026-12-06T20:05:00Z",
      events: feed.events.map((event, index) => ({ ...event, id: `provider-event-${index}` })),
    };
    const result = reconcileCardEventFeeds("historical-1", "card-events-v1", [olderOfficial, newerOfficial]);
    expect(result.status).toBe("accepted");
    const rows = mapReconciledCardEventsToObservations(result, [olderOfficial, newerOfficial], context);
    expect(rows).toHaveLength(17);
    expect(rows.every(row => row.sourceId === "official-newer")).toBe(true);
    expect(new Set(rows.map(row => row.observationId)).size).toBe(17);
  });

  it("rejects stale or forged reconciliation objects before emitting observations", () => {
    const forged = {
      ...accepted,
      events: [...accepted.events, { ...accepted.events[0]!, id: "forged-duplicate" }],
    };
    expect(mapReconciledCardEventsToObservations(forged, [feed], context)).toEqual([]);
    expect(mapReconciledCardEventsToObservations(accepted, [feed], {
      ...context, matchCompletedAt: "2026-12-06T21:00:00Z",
    })).toEqual([]);
  });

  it("requires an explicit valid card-point policy", () => {
    expect(mapReconciledCardEventsToObservations(accepted, [feed], {
      ...context, cardPointPolicy: { yellow: -1, directRed: 2, secondYellowRed: 2 },
    })).toEqual([]);
  });
});
