import { describe, expect, it } from "vitest";
import { runPlayerPerformanceAnalysis } from "../src/domain/engines/player-performance-analysis.js";
import type { SharedExpertBotInput } from "../src/domain/engines/bot-contracts.js";

const input: SharedExpertBotInput = {
  contractVersion: "1",
  match: {
    matchId: "upcoming", competitionId: "league", competitionName: "League",
    homeTeamId: "home", homeTeamName: "Home", awayTeamId: "away",
    awayTeamName: "Away", kickoffAt: "2026-12-05T18:00:00Z", timezone: "UTC",
  },
  selections: [{
    marketId: "player-goals", selectionId: "over:0.5", playerSubjectId: "p1",
    marketLabelTr: "Oyuncu golü", selectionLabelTr: "0.5 üst",
    semanticVersion: "1", period: "match",
  }],
  observations: [
    {
      observationId: "o1", matchId: "past-1", subjectId: "p1",
      metricDefinitionId: "goals-v1", metric: "goals", value: 1, unit: "count",
      period: "full_time", authority: "official", completeness: "complete",
      sourceId: "official-player", evidenceId: "e1", observedAt: "2026-12-01T12:00:00Z",
    },
    {
      observationId: "o2", matchId: "past-2", subjectId: "p1",
      metricDefinitionId: "goals-v1", metric: "goals", value: 2, unit: "count",
      period: "full_time", authority: "official", completeness: "complete",
      sourceId: "official-player", evidenceId: "e2", observedAt: "2026-12-03T12:00:00Z",
    },
    {
      observationId: "o3", matchId: "past-3", subjectId: "p1",
      metricDefinitionId: "goals-v1", metric: "goals", value: 5, unit: "count",
      period: "full_time", authority: "secondary", completeness: "complete",
      sourceId: "official-player", evidenceId: "secondary", observedAt: "2026-12-04T12:00:00Z",
    },
    {
      observationId: "o4", matchId: "past-4", subjectId: "p1",
      metricDefinitionId: "goals-v1", metric: "goals", value: 9, unit: "count",
      period: "full_time", authority: "official", completeness: "complete",
      sourceId: "official-player", evidenceId: "future", observedAt: "2026-12-06T12:00:00Z",
    },
    {
      observationId: "o5", matchId: "past-5", subjectId: "p1",
      metricDefinitionId: "goals-v1", metric: "goals", value: 3, unit: "count",
      period: "first_half", authority: "official", completeness: "complete",
      sourceId: "official-player", evidenceId: "e5", observedAt: "2026-12-02T12:00:00Z",
    },
  ],
  sources: [{ sourceId: "official-player", status: "available", checkedAt: "2026-12-04T12:00:00Z" }],
};

describe("analysis-only player performance", () => {
  it("summarizes official player history by exact metric and period without producing bets", () => {
    const result = runPlayerPerformanceAnalysis(input, "2026-12-04T13:00:00Z");
    expect(result.status).toBe("available");
    expect(result.players).toHaveLength(1);
    expect(result.players[0]?.metrics).toHaveLength(2);
    const fullTime = result.players[0]?.metrics.find((item) => item.period === "full_time");
    expect(fullTime).toMatchObject({
      metric: "goals", observationCount: 2, matchCount: 2,
      average: 1.5, maximum: 2, latestValue: 2,
      sourceIds: ["official-player"], evidenceIds: ["e2", "e1"],
    });
    expect(result).not.toHaveProperty("forecasts");
    expect(result).not.toHaveProperty("recommendations");
    expect(result).not.toHaveProperty("probability");
    expect(result.excludedObservationCount).toBe(2);
  });

  it("excludes ambiguous evidence, unhealthy sources and duplicate observations", () => {
    const duplicated = {
      ...input.observations[0]!,
      observationId: "duplicate-id",
      evidenceId: "e1",
    };
    const result = runPlayerPerformanceAnalysis({
      ...input,
      observations: [...input.observations, duplicated],
      sources: [
        { sourceId: "official-player", status: "available", checkedAt: "2026-12-04T12:00:00Z" },
        { sourceId: "official-player", status: "unavailable", checkedAt: "2026-12-04T12:00:00Z" },
      ],
    }, "2026-12-04T13:00:00Z");
    expect(result.status).toBe("insufficient_data");
    expect(result.players).toHaveLength(0);
  });

  it("does not let a betting selection create player analysis without verified history", () => {
    const result = runPlayerPerformanceAnalysis({
      ...input,
      observations: [],
    }, "2026-12-04T13:00:00Z");
    expect(result.status).toBe("insufficient_data");
    expect(result.players).toEqual([]);
    expect(result.warnings).toContain("no_verified_player_history");
  });
});
