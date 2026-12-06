import { describe, expect, it } from "vitest";
import { runPlayerPerformanceBot } from "../src/domain/engines/player-performance-bot.js";
import type { SharedExpertBotInput } from "../src/domain/engines/bot-contracts.js";
import { issueTestSelections } from "./helpers/meaning-selection-fixtures.js";

const selection = {
  marketId: "player-to-score",
  selectionId: "player-17",
  marketLabelTr: "Oyuncu gol atar",
  selectionLabelTr: "Oyuncu 17 gol atar",
  semanticVersion: "test-v1",
  period: "match" as const,
};
issueTestSelections([selection]);

const input: SharedExpertBotInput = {
  contractVersion: "1",
  match: {
    matchId: "match-next", competitionId: "league-1", competitionName: "League",
    homeTeamId: "home", homeTeamName: "Home", awayTeamId: "away", awayTeamName: "Away",
    kickoffAt: "2026-12-05T18:00:00Z", timezone: "UTC",
  },
  selections: [selection],
  observations: [{
    observationId: "team-goal-history", matchId: "past-match", subjectId: "home",
    metricDefinitionId: "team-goals-v1", metric: "goals", value: 2, unit: "goals",
    period: "full_time", authority: "official", completeness: "complete",
    sourceId: "official-source", evidenceId: "team-goal-evidence",
    observedAt: "2026-12-04T10:00:00Z",
  }],
  sources: [{ sourceId: "official-source", status: "available", checkedAt: "2026-12-04T11:00:00Z" }],
};

describe("player performance bot", () => {
  it("skips with a mandatory reason and no forecasts when verified player data is absent", () => {
    const result = runPlayerPerformanceBot(input, { generatedAt: "2026-12-04T12:00:00Z" });
    expect(result).toMatchObject({
      botId: "player-performance",
      status: "skipped",
      reason: "verified_player_observations_unavailable",
      forecasts: [],
    });
  });

  it("does not substitute team observations for player observations", () => {
    const result = runPlayerPerformanceBot(input, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: {
        modelId: "player-test", modelVersion: "1", calibrationStatus: "validated",
        supportedMarketIds: ["player-to-score"],
        predict: () => { throw new Error("must not execute without player data"); },
      },
    });
    expect(result.status).toBe("skipped");
    expect(result.forecasts).toEqual([]);
  });
});
