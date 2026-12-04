import { describe, expect, it } from "vitest";
import { runCentralDecisionEngine } from "../src/domain/engines/central-decision-engine.js";
import type { ExpertBotOutput, SharedExpertBotInput } from "../src/domain/engines/bot-contracts.js";

const input: SharedExpertBotInput = {
  contractVersion: "1",
  match: {
    matchId: "m1", competitionId: "l1", competitionName: "League",
    homeTeamId: "h", homeTeamName: "Home", awayTeamId: "a", awayTeamName: "Away",
    kickoffAt: "2026-12-05T18:00:00+03:00", timezone: "Europe/Istanbul",
  },
  selections: [
    { marketId: "match-result", selectionId: "1", marketLabelTr: "Maç Sonucu",
      selectionLabelTr: "1", semanticVersion: "1", period: "match" },
    { marketId: "total-corners-over-under", selectionId: "over:8.5", marketLabelTr: "Korner",
      selectionLabelTr: "Üst 8.5", semanticVersion: "1", period: "match" },
    { marketId: "player-goals", selectionId: "p1", marketLabelTr: "Oyuncu Golü",
      selectionLabelTr: "Gol atar", semanticVersion: "1", period: "match" },
  ],
  observations: [
    {
      observationId: "obs-goals", matchId: "past-goals", subjectId: "home",
      metricDefinitionId: "goals-v1", metric: "goals", value: 2, unit: "count",
      period: "full_time", authority: "official", completeness: "complete",
      sourceId: "source-goals-and-result", evidenceId: "evidence-goals-and-result",
      observedAt: "2026-12-04T10:00:00Z",
    },
    {
      observationId: "obs-stats", matchId: "past-stats", subjectId: "home",
      metricDefinitionId: "corners-v1", metric: "corners", value: 5, unit: "count",
      period: "full_time", authority: "official", completeness: "complete",
      sourceId: "source-match-statistics", evidenceId: "evidence-match-statistics",
      observedAt: "2026-12-04T10:00:00Z",
    },
    {
      observationId: "obs-player", matchId: "past-player", subjectId: "p1",
      metricDefinitionId: "player-goals-v1", metric: "goals", value: 1, unit: "count",
      period: "full_time", authority: "official", completeness: "complete",
      sourceId: "source-player-performance", evidenceId: "evidence-player-performance",
      observedAt: "2026-12-04T10:00:00Z",
    },
  ],
  sources: [
    "goals-and-result", "match-statistics", "player-performance",
  ].map((botId) => ({
    sourceId: `source-${botId}` as const,
    status: "available" as const,
    checkedAt: "2026-12-04T11:00:00Z",
  })),
};

function output(
  botId: ExpertBotOutput["botId"],
  marketId: string,
  selectionId: string,
): ExpertBotOutput {
  return {
    contractVersion: "1", botId, matchId: "m1",
    generatedAt: "2026-12-04T12:00:00Z", status: "complete",
    forecasts: [{
      marketId, selectionId, status: "priced", probability: 0.6,
      confidence: "medium", rationaleCodes: ["validated_signal"],
      sourceIds: [`source-${botId}`], evidenceIds: [`evidence-${botId}`],
    }],
    warnings: [],
  };
}

describe("central decision engine", () => {
  it("accepts only valid forecasts from the owning specialist bot", () => {
    const result = runCentralDecisionEngine(input, [
      output("goals-and-result", "match-result", "1"),
      output("match-statistics", "total-corners-over-under", "over:8.5"),
      output("player-performance", "player-goals", "p1"),
    ]);
    expect(result.status).toBe("ready");
    expect(result.candidates).toHaveLength(3);
    expect(result.rejected).toHaveLength(0);
  });

  it("rejects a bot output that tries to price another bot's market", () => {
    const result = runCentralDecisionEngine(input, [
      output("goals-and-result", "player-goals", "p1"),
    ]);
    expect(result.candidates).toHaveLength(0);
    expect(result.rejected).toContainEqual({
      botId: "goals-and-result", reason: "market_outside_bot_ownership",
    });
    expect(result.status).toBe("blocked");
  });

  it("rejects unverified selections and mismatched match identities", () => {
    const invalid = {
      ...output("goals-and-result", "match-result", "1"),
      forecasts: [{
        ...output("goals-and-result", "match-result", "1").forecasts[0]!,
        selectionId: "guessed",
      }],
    };
    const result = runCentralDecisionEngine(input, [invalid]);
    expect(result.candidates).toHaveLength(0);
    expect(result.rejected[0]?.reason).toContain("selection_not_meaning_verified");
  });

  it("blocks duplicate bot outputs and conflicting duplicate forecasts", () => {
    const duplicateBot = output("goals-and-result", "match-result", "1");
    const result = runCentralDecisionEngine(input, [
      duplicateBot, duplicateBot,
    ]);
    expect(result.rejected).toContainEqual({
      botId: "goals-and-result", reason: "duplicate_bot_output",
    });

    const conflictingOutput = output("goals-and-result", "match-result", "1");
    const conflict = runCentralDecisionEngine(input, [{
      ...conflictingOutput,
      forecasts: [...conflictingOutput.forecasts, ...conflictingOutput.forecasts],
    }]);
    expect(conflict.candidates).toHaveLength(0);
    expect(conflict.rejected).toContainEqual({
      botId: "goals-and-result", reason: "duplicate_forecast",
    });
  });

  it("does not claim a coupon or value bet because odds are not part of this contract", () => {
    const result = runCentralDecisionEngine(input, [
      output("goals-and-result", "match-result", "1"),
    ]);
    expect(result).not.toHaveProperty("coupon");
    expect(result).not.toHaveProperty("expectedValue");
  });
});
