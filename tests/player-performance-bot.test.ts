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
  it("resolves a dynamic Nesine player name only through the exact verified match squad", () => {
    const dynamicSelection = {
      marketId: "player-to-score",
      selectionId: "player",
      participantName: "Karim Adeyemi",
      marketLabelTr: "Oyuncu gol atar",
      selectionLabelTr: "Karim Adeyemi",
      semanticVersion: "test-v1",
      period: "match" as const,
    };
    issueTestSelections([dynamicSelection]);
    const playerObservation = {
      observationId: "dynamic-player-goal-history", matchId: "past-match-player",
      subjectId: "player-17", metricDefinitionId: "player-goals-v1",
      metric: "player_goals", value: 1, unit: "goals", period: "full_time" as const,
      authority: "official" as const, completeness: "complete" as const,
      sourceId: "official-source", evidenceId: "dynamic-player-goal-evidence",
      observedAt: "2026-12-04T10:00:00Z",
    };
    const result = runPlayerPerformanceBot({
      ...input, selections: [dynamicSelection], observations: [...input.observations, playerObservation],
    }, {
      generatedAt: "2026-12-04T12:00:00Z",
      squads: [{
        matchId: "match-next", teamId: "home", playerIds: ["player-17"],
        players: [{ playerId: "player-17", name: "Adeyemi, Karim" }],
        sourceId: "official-source", checkedAt: "2026-12-04T11:30:00Z",
        status: "confirmed", authority: "official",
      }],
      model: {
        modelId: "dynamic-player-model", modelVersion: "1", calibrationStatus: "validated",
        supportedMarketIds: ["player-to-score"],
        predict: ({ playerId, selection, observations }) => {
          expect(playerId).toBe("player-17");
          expect(selection.participantName).toBe("Karim Adeyemi");
          expect(observations.map(row => row.evidenceId)).toEqual(["dynamic-player-goal-evidence"]);
          return { probability: 0.29, confidence: "medium", rationaleCodes: ["verified_player_goal_history"],
            evidenceIds: ["dynamic-player-goal-evidence"] };
        },
      },
    });
    expect(result).toMatchObject({ status: "complete", botId: "player-performance" });
    expect(result.forecasts[0]).toMatchObject({
      marketId: "player-to-score", selectionId: "player", participantName: "Karim Adeyemi",
      status: "priced", probability: 0.29, evidenceIds: ["dynamic-player-goal-evidence"],
    });
  });

  it("skips with a mandatory reason and no forecasts when verified player data is absent", () => {
    const result = runPlayerPerformanceBot(input, { generatedAt: "2026-12-04T12:00:00Z" });
    expect(result).toMatchObject({
      botId: "player-performance",
      status: "skipped",
      reason: "selected_player_not_in_verified_match_squad",
      forecasts: [],
    });
  });

  it("rejects a verified squad belonging to a different fixture", () => {
    const result = runPlayerPerformanceBot(input, {
      generatedAt: "2026-12-04T12:00:00Z",
      squads: [{ matchId: "another-match", teamId: "home", playerIds: ["player-17"],
        sourceId: "official-source", checkedAt: "2026-12-04T11:30:00Z",
        status: "confirmed", authority: "official" }],
    });
    expect(result).toMatchObject({
      status: "skipped",
      reason: "selected_player_not_in_verified_match_squad",
      forecasts: [],
    });
  });

  it("uses only the selected player's matching metric and cited evidence", () => {
    const playerObservation = {
      observationId: "player-goal-history", matchId: "past-match-player",
      subjectId: "player-17", metricDefinitionId: "player-goals-v1",
      metric: "player_goals", value: 1, unit: "goals", period: "full_time" as const,
      authority: "official" as const, completeness: "complete" as const,
      sourceId: "official-source", evidenceId: "player-goal-evidence",
      observedAt: "2026-12-04T10:00:00Z",
    };
    const result = runPlayerPerformanceBot({ ...input, observations: [...input.observations, playerObservation] }, {
      generatedAt: "2026-12-04T12:00:00Z",
      squads: [{ matchId: "match-next", teamId: "home", playerIds: ["player-17"], sourceId: "official-source", checkedAt: "2026-12-04T11:30:00Z", status: "confirmed", authority: "official" }],
      model: {
        modelId: "validated-player-model", modelVersion: "1", calibrationStatus: "validated",
        supportedMarketIds: ["player-to-score"],
        predict: ({ playerId, observations }) => {
          expect(playerId).toBe("player-17");
          expect(observations.map(row => row.evidenceId)).toEqual(["player-goal-evidence"]);
          return { probability: 0.31, confidence: "medium", rationaleCodes: ["verified_player_goal_history"],
            evidenceIds: ["player-goal-evidence"] };
        },
      },
    });
    expect(result).toMatchObject({ status: "complete", botId: "player-performance" });
    expect(result.forecasts[0]).toMatchObject({
      marketId: "player-to-score", selectionId: "player-17", status: "priced",
      probability: 0.31, evidenceIds: ["player-goal-evidence"],
    });
  });

  it("skips with a reason when selected-player evidence exists but the model supports none of the selected markets", () => {
    const selectedPlayerObservation = {
      observationId: "player-goal-history-unsupported-market",
      matchId: "past-match-player-unsupported-market",
      subjectId: "player-17", metricDefinitionId: "player-goals-v1",
      metric: "player_goals", value: 1, unit: "goals", period: "full_time" as const,
      authority: "official" as const, completeness: "complete" as const,
      sourceId: "official-source", evidenceId: "player-goal-evidence-unsupported-market",
      observedAt: "2026-12-04T10:00:00Z",
    };
    const result = runPlayerPerformanceBot({
      ...input,
      observations: [...input.observations, selectedPlayerObservation],
    }, {
      generatedAt: "2026-12-04T12:00:00Z",
      squads: [{ matchId: "match-next", teamId: "home", playerIds: ["player-17"], sourceId: "official-source", checkedAt: "2026-12-04T11:30:00Z", status: "confirmed", authority: "official" }],
      model: {
        modelId: "validated-player-model", modelVersion: "1", calibrationStatus: "validated",
        supportedMarketIds: [],
        predict: () => { throw new Error("must not execute for an unsupported market"); },
      },
    });

    expect(result).toMatchObject({
      botId: "player-performance",
      status: "skipped",
      reason: "player_market_not_supported_by_model",
      forecasts: [],
    });
  });

  it("skips when only another player's matching metric is available", () => {
    const otherPlayerObservation = {
      observationId: "other-player-goal-history", matchId: "past-match-other-player",
      subjectId: "player-99", metricDefinitionId: "player-goals-v1",
      metric: "player_goals", value: 2, unit: "goals", period: "full_time" as const,
      authority: "official" as const, completeness: "complete" as const,
      sourceId: "official-source", evidenceId: "other-player-goal-evidence",
      observedAt: "2026-12-04T10:00:00Z",
    };
    const result = runPlayerPerformanceBot({
      ...input,
      observations: [...input.observations, otherPlayerObservation],
    }, {
      generatedAt: "2026-12-04T12:00:00Z",
      squads: [{ matchId: "match-next", teamId: "home", playerIds: ["player-17"], sourceId: "official-source", checkedAt: "2026-12-04T11:30:00Z", status: "confirmed", authority: "official" }],
      model: {
        modelId: "player-test", modelVersion: "1", calibrationStatus: "validated",
        supportedMarketIds: ["player-to-score"],
        predict: () => { throw new Error("must not execute for another player's evidence"); },
      },
    });
    expect(result).toMatchObject({
      status: "skipped",
      reason: "verified_selected_player_metric_unavailable",
      forecasts: [],
    });
  });

  it("does not substitute team observations for player observations", () => {
    const result = runPlayerPerformanceBot(input, {
      generatedAt: "2026-12-04T12:00:00Z",
      squads: [{ matchId: "match-next", teamId: "home", playerIds: ["player-17"], sourceId: "official-source", checkedAt: "2026-12-04T11:30:00Z", status: "confirmed", authority: "official" }],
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
