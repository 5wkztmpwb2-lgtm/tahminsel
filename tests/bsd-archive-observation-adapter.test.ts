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
      home_team_id: 101, away_team_id: 202, home_score: 2, away_score: 1, home_score_ht: 1, away_score_ht: 1
    },
    coverage,
    sections: {
      odds: {
        markets: {
          "1x2": [{ name: "Home", odds: 1.8 }],
          "btts": [{ name: "Yes", odds: 1.9 }]
        }
      },
      stats: {
        event_id: eventId,
        stats: {
          first_half: {
            home: { corner_kicks: 3, total_shots: 5, shots_on_target: 2, fouls: 4, offsides: 1, yellow_cards: 1, red_cards: 0, goal_kicks: 3, hit_woodwork: 1 },
            away: { corner_kicks: 2, total_shots: 4, shots_on_target: 1, fouls: 3, offsides: 0, yellow_cards: 2, red_cards: 0, goal_kicks: 2, hit_woodwork: 0 }
          },
          home: { corner_kicks: 6, total_shots: 10, shots_on_target: 4, fouls: 8, offsides: 2, yellow_cards: 2, red_cards: 0, goal_kicks: 6, hit_woodwork: 3 },
          away: { corner_kicks: 4, total_shots: 8, shots_on_target: 3, fouls: 7, offsides: 1, yellow_cards: 3, red_cards: 1, goal_kicks: 4, hit_woodwork: 2 }
        }
      }
    },
    sectionFetchStatus: { stats: { state: "fetched" } }
  });
}

describe("BSD archive observation adapter", () => {
  it("converts archived per-side counters into secondary, paired historical observations", () => {
    const observations = mapBsdArchiveRecordToObservations(makeRecord());
    expect(observations).toHaveLength(48);
    expect(observations.every(item => item.authority === "secondary")).toBe(true);
    expect(observations.every(item => item.completeness === "complete")).toBe(true);
    expect(observations.filter(item => item.metric === "corners" && item.period === "full_time")
      .map(item => [item.teamSide, item.subjectId, item.value]))
      .toEqual([["home", "101", 6], ["away", "202", 4]]);
    expect(observations.filter(item => item.metric === "goal_kicks" && item.period === "first_half").map(item => [item.teamSide, item.value]))
      .toEqual([["home", 3], ["away", 2]]);
    expect(observations.filter(item => item.metric === "goal_kicks" && item.period === "full_time").map(item => [item.teamSide, item.value]))
      .toEqual([["home", 6], ["away", 4]]);
    expect(observations.filter(item => item.metric === "woodwork" && item.period === "first_half").map(item => [item.teamSide, item.value]))
      .toEqual([["home", 1], ["away", 0]]);
    expect(observations.filter(item => item.metric === "woodwork" && item.period === "full_time").map(item => [item.teamSide, item.value]))
      .toEqual([["home", 3], ["away", 2]]);
    expect(observations.every(item => item.matchId === "bsd:event:9081")).toBe(true);
    expect(observations.filter(item => item.metric === "team_goals_scored" && item.period === "second_half").map(item => item.value)).toEqual([1, 0]);
    expect(observations.filter(item => item.metric === "team_goals_conceded" && item.period === "first_half").map(item => item.value)).toEqual([1, 1]);
  });

  it("never interprets the archived odds section as statistical observations", () => {
    const record = makeRecord();
    const before = mapBsdArchiveRecordToObservations(record);
    record.sections.odds = {
      odds: {
        "1x2": { home: 1.8, draw: 3.4, away: 4.2 },
        totals: { over: 1.9, under: 1.9 },
        stats: { corners: { home: 99, away: 88 }, shots: { home: 77, away: 66 } }
      }
    };
    record.presentSections = [...record.presentSections, "odds"];
    const after = mapBsdArchiveRecordToObservations(record);

    expect(after).toEqual(before);
    expect(after).toHaveLength(44);
    expect(after.every(item => item.metric !== "goals" && item.metric !== "odds")).toBe(true);
  });

  it("keeps archived odds separate from expert statistical observations", () => {
    const record = makeRecord();
    expect(record.presentSections).toContain("odds");
    expect(record.sections.odds).toEqual({
      markets: {
        "1x2": [{ name: "Home", odds: 1.8 }],
        "btts": [{ name: "Yes", odds: 1.9 }]
      }
    });
    const observations = mapBsdArchiveRecordToObservations(record);
    expect(observations).toHaveLength(44);
    expect(observations.every(item => !String(item.metric).includes("odds"))).toBe(true);
    expect(observations.every(item => item.sourceId === "bsd-archive")).toBe(true);
  });

  it("does not invent zero for null or missing counters", () => {
    const record = makeRecord();
    const stats = record.sections.stats as { stats: { home: { corner_kicks: number | null } } };
    stats.stats.home.corner_kicks = null;
    const observations = mapBsdArchiveRecordToObservations(record);
    expect(observations.some(item => item.metric === "corners" && item.period === "full_time")).toBe(false);
    expect(observations.some(item => item.metric === "shots" && item.period === "full_time")).toBe(true);
  });

  it("keeps extra-time and penalty-shootout goals out of regulation-time score observations", () => {
    const record = makeRecord();
    const event = record.sections.event as Record<string, unknown>;
    event.extra_time_score = { home: 1, away: 0 };
    event.penalty_shootout = { home: 5, away: 4 };
    const observations = mapBsdArchiveRecordToObservations(record);
    expect(observations.filter(item => item.metric === "team_goals_scored" && item.period === "full_time").map(item => item.value)).toEqual([2, 1]);
  });

  it("projects final and half-time scores even when the archive has no stats section", () => {
    const record = makeRecord();
    delete record.sections.stats;
    record.presentSections = ["event"];
    delete record.sectionFetchStatus.stats;
    const observations = mapBsdArchiveRecordToObservations(record);
    expect(observations).toHaveLength(12);
    expect(observations.every(item => item.metric.startsWith("team_goals_"))).toBe(true);
    expect(observations.every(item => item.authority === "secondary")).toBe(true);
  });

  it("projects fetched playerStats as secondary player-only observations", () => {
    const record = makeRecord();
    record.sections.playerStats = {
      event_id: 9081,
      player_stats: [
        { event_id: 9081, player_id: 3001, team_id: 101, minutes_played: 90,
          goals: 1, goal_assist: 0, total_shots: 4, shots_on_target: 2, saves: 0,
          total_pass: 30, accurate_pass: 27, total_tackle: 2, fouls: 1,
          was_fouled: 2, total_offside: 0 },
        { event_id: 9081, player_id: 3002, team_id: 202, minutes_played: 0,
          goals: 0, goal_assist: 0, total_shots: 0 },
      ],
    };
    record.presentSections.push("playerStats");
    record.sectionFetchStatus.playerStats = { state: "fetched" };
    const observations = mapBsdArchiveRecordToObservations(record);
    const playerRows = observations.filter(item => item.subjectId === "3001");
    expect(playerRows).toHaveLength(11);
    expect(playerRows.every(item => item.authority === "secondary" && item.teamSide === "home")).toBe(true);
    expect(playerRows.find(item => item.metric === "player_goals")).toMatchObject({ value: 1, unit: "goals" });
    expect(observations.some(item => item.subjectId === "3002")).toBe(false);
  });

  it("does not invent player zeros or accept duplicate player identities", () => {
    const record = makeRecord();
    const player = { event_id: 9081, player_id: 3001, team_id: 101, minutes_played: 90,
      goals: null, total_shots: 2 };
    record.sections.playerStats = { event_id: 9081, player_stats: [player, { ...player }] };
    record.presentSections.push("playerStats");
    record.sectionFetchStatus.playerStats = { state: "fetched" };
    const observations = mapBsdArchiveRecordToObservations(record);
    expect(observations.some(item => item.subjectId === "3001")).toBe(false);
  });

  it("rejects records without stable team identities or finished-match provenance", () => {
    const record = makeRecord();
    (record.sections.event as Record<string, unknown>).home_team_id = null;
    expect(mapBsdArchiveRecordToObservations(record)).toEqual([]);
    const unfinished = { ...makeRecord(), matchStatus: "live" };
    expect(mapBsdArchiveRecordToObservations(unfinished)).toEqual([]);
  });
});
