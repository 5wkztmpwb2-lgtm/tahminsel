import { describe, expect, it } from "vitest";
import { createBsdArchivedEventRecord } from "../src/domain/bets/bsd-archive-record.js";
import { createBsdEventCoverageSnapshot } from "../src/domain/bets/bsd-data-coverage.js";
import { mapBsdArchiveRecordToObservations } from "../src/domain/bets/bsd-archive-observation-adapter.js";

function makeRecord() {
  const eventId = 9081;
  const coverage = createBsdEventCoverageSnapshot({
    event_id: eventId, status: "finished", available: { stats: true }
  });
  return createBsdArchivedEventRecord({
    eventId,
    fetchedAt: "2026-12-05T01:00:00Z",
    event: {
      id: eventId, status: "finished", kickoff_at: "2026-11-30T18:00:00Z",
      home_team_id: 101, away_team_id: 202,
      home_score: 2, away_score: 1, home_score_ht: 1, away_score_ht: 0
    },
    coverage,
    sections: {
      stats: {
        event_id: eventId,
        stats: {
          first_half: {
            home: { corner_kicks: 3, total_shots: 5, shots_on_target: 2, fouls: 4, offsides: 1, yellow_cards: 1, red_cards: 0 },
            away: { corner_kicks: 2, total_shots: 4, shots_on_target: 1, fouls: 3, offsides: 0, yellow_cards: 2, red_cards: 0 }
          },
          home: { corner_kicks: 6, total_shots: 10, shots_on_target: 4, fouls: 8, offsides: 2, yellow_cards: 2, red_cards: 0 },
          away: { corner_kicks: 4, total_shots: 8, shots_on_target: 3, fouls: 7, offsides: 1, yellow_cards: 3, red_cards: 1 }
        }
      }
    },
    sectionFetchStatus: { stats: { state: "fetched" } }
  });
}

describe("BSD archive observation adapter", () => {
  it("converts archived per-side counters into primary-provider-authority, paired historical observations", () => {
    const observations = mapBsdArchiveRecordToObservations(makeRecord());
    expect(observations).toHaveLength(40);
    expect(observations.every(item => item.authority === "primary_provider")).toBe(true);
    expect(observations.every(item => item.completeness === "complete")).toBe(true);
    expect(observations.filter(item => item.metric === "corners" && item.period === "full_time")
      .map(item => [item.teamSide, item.subjectId, item.value]))
      .toEqual([["home", "101", 6], ["away", "202", 4]]);
    expect(observations.every(item => item.matchId === "bsd:event:9081")).toBe(true);
    expect(observations.filter(item => item.metric === "team_goals_scored" && item.period === "full_time")
      .map(item => [item.teamSide, item.subjectId, item.value]))
      .toEqual([["home", "101", 2], ["away", "202", 1]]);
    expect(observations.filter(item => item.metric === "team_goals_scored" && item.period === "first_half")
      .map(item => [item.teamSide, item.value]))
      .toEqual([["home", 1], ["away", 0]]);
    expect(observations.filter(item => item.metric === "team_goals_scored" && item.period === "second_half")
      .map(item => [item.teamSide, item.value]))
      .toEqual([["home", 1], ["away", 1]]);
  });

  it("maps finished event scores even when the stats section is unavailable", () => {
    const eventId = 9082;
    const record = createBsdArchivedEventRecord({
      eventId,
      fetchedAt: "2026-12-05T01:00:00Z",
      event: {
        id: eventId, status: "finished", kickoff_at: "2026-11-30T18:00:00Z",
        home_team_id: 101, away_team_id: 202,
        home_score: 3, away_score: 2, home_score_ht: 2, away_score_ht: 1
      },
      coverage: createBsdEventCoverageSnapshot({
        event_id: eventId, status: "finished", available: { stats: false }
      }),
      sectionFetchStatus: { stats: { state: "unavailable" } }
    });
    const observations = mapBsdArchiveRecordToObservations(record);
    expect(observations).toHaveLength(12);
    expect(observations.every(item => item.metric === "team_goals_scored" || item.metric === "team_goals_conceded")).toBe(true);
  });

  it("does not invent zero for null or missing counters", () => {
    const record = makeRecord();
    const stats = record.sections.stats as { stats: { home: { corner_kicks: number | null } } };
    stats.stats.home.corner_kicks = null;
    const observations = mapBsdArchiveRecordToObservations(record);
    expect(observations.some(item => item.metric === "corners" && item.period === "full_time")).toBe(false);
    expect(observations.some(item => item.metric === "shots" && item.period === "full_time")).toBe(true);
  });

  it("rejects records without stable team identities or finished-match provenance", () => {
    const record = makeRecord();
    (record.sections.event as Record<string, unknown>).home_team_id = null;
    expect(mapBsdArchiveRecordToObservations(record)).toEqual([]);
    const unfinished = { ...makeRecord(), matchStatus: "live" };
    expect(mapBsdArchiveRecordToObservations(unfinished)).toEqual([]);
  });
});
