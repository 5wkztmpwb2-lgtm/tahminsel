import { describe, expect, it } from "vitest";
import { createBsdArchivedEventRecord } from "../src/domain/bets/bsd-archive-record.js";
import { createBsdEventCoverageSnapshot } from "../src/domain/bets/bsd-data-coverage.js";
import { mapBsdArchiveRecordToObservations } from "../src/domain/bets/bsd-archive-observation-adapter.js";
import { createExperimentalPoissonGoalsModel } from "../src/domain/engines/experimental-poisson-goals-model.js";

function historicalRecord(eventId: number, day: number, homeScore: number, awayScore: number) {
  const kickoff = new Date(Date.UTC(2026, 10, day, 18)).toISOString();
  const coverage = createBsdEventCoverageSnapshot({
    event_id: eventId, status: "finished", available: { stats: false }
  });
  return createBsdArchivedEventRecord({
    eventId,
    fetchedAt: "2026-12-05T01:00:00Z",
    event: {
      id: eventId,
      status: "finished",
      event_date: kickoff,
      home_team_id: 101,
      away_team_id: 202,
      home_score: homeScore,
      away_score: awayScore,
      home_score_ht: Math.min(homeScore, 1),
      away_score_ht: Math.min(awayScore, 1)
    },
    coverage,
    sectionFetchStatus: { stats: { state: "unavailable" } }
  });
}

describe("BSD archive to goals model diagnostic integration", () => {
  it("maps archived scorelines into prior team goal observations for the experimental model", () => {
    const observations = [
      historicalRecord(5001, 1, 2, 0),
      historicalRecord(5002, 3, 1, 1),
      historicalRecord(5003, 5, 3, 1),
      historicalRecord(5004, 7, 0, 1),
      historicalRecord(5005, 9, 2, 1)
    ].flatMap(mapBsdArchiveRecordToObservations);

    expect(observations).toHaveLength(60);
    expect(observations.every(item => item.authority === "primary_provider")).toBe(true);

    const model = createExperimentalPoissonGoalsModel();
    const prediction = model.predict({
      match: {
        matchId: "upcoming-6001",
        competitionId: "league-1",
        competitionName: "League",
        homeTeamId: "101",
        homeTeamName: "Home",
        awayTeamId: "202",
        awayTeamName: "Away",
        kickoffAt: "2026-12-10T18:00:00.000Z",
        timezone: "Europe/Istanbul"
      },
      observations,
      marketId: "match-result",
      selectionId: "1"
    });

    expect(prediction).not.toBeNull();
    expect(prediction?.probability).toBeGreaterThan(0);
    expect(prediction?.probability).toBeLessThan(1);
    expect(prediction?.evidenceIds).toHaveLength(20);
  });
});
