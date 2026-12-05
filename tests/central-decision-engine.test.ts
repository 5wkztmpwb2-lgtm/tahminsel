import { describe, expect, it } from "vitest";
import { runCentralDecisionEngine, runExpertPredictionPipeline } from "../src/domain/engines/central-decision-engine.js";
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
  it("runs all three specialist bots through the central gate", () => {
    const pipelineInput: SharedExpertBotInput = {
      ...input,
      selections: input.selections.map((selection) =>
        selection.marketId === "player-goals"
          ? { ...selection, playerSubjectId: "p1" }
          : selection,
      ),
      observations: input.observations.map((observation) =>
        observation.subjectId !== "p1" &&
        (observation.metric === "goals" || observation.metric === "corners")
          ? { ...observation, subjectId: "h" }
          : observation,
      ),
    };
    const makeModel = (marketId: string) => ({
      modelId: `validated-${marketId}`,
      modelVersion: "1.0.0",
      calibrationStatus: "validated" as const,
      supportedMarketIds: [marketId],
      predict: (context: { observations: readonly { evidenceId: string }[] }) => ({
        probability: 0.6,
        confidence: "medium" as const,
        rationaleCodes: ["integration_test_signal"],
        evidenceIds: context.observations.map((item) => item.evidenceId),
      }),
    });
    const result = runExpertPredictionPipeline(pipelineInput, {
      goalsAndResult: {
        generatedAt: "2026-12-04T12:00:00Z",
        model: makeModel("match-result"),
      },
      matchStatistics: {
        generatedAt: "2026-12-04T12:00:00Z",
        model: makeModel("total-corners-over-under"),
      },
      playerPerformance: {
        generatedAt: "2026-12-04T12:00:00Z",
        model: makeModel("player-goals"),
      },
    });

    expect(result.status).toBe("partial");
    expect(result.candidates.map((item) => item.marketId).sort()).toEqual([
      "match-result", "total-corners-over-under",
    ]);
    expect(result.rejected.some((item) => item.botId === "player-performance")).toBe(false);
    expect(result.warnings).toContain("player-performance:no_usable_forecasts");
  });

  it("accepts only valid forecasts from the owning specialist bot", () => {
    const result = runCentralDecisionEngine(input, [
      output("goals-and-result", "match-result", "1"),
      output("match-statistics", "total-corners-over-under", "over:8.5"),
      output("player-performance", "player-goals", "p1"),
    ]);
    expect(result.status).toBe("partial");
    expect(result.candidates).toHaveLength(2);
    expect(result.candidates.some((item) => item.marketId.startsWith("player-"))).toBe(false);
    expect(result.rejected).toContainEqual({
      botId: "player-performance", reason: "player_betting_disabled_analysis_only",
    });
  });

  it("accepts canonical specialist statistic market IDs owned by the statistics bot", () => {
    const selections = [
      { marketId: "total-shots-on-target-over-under", selectionId: "over:4.5",
        marketLabelTr: "Toplam isabetli şut", selectionLabelTr: "Üst 4.5",
        semanticVersion: "1", period: "match" as const },
      { marketId: "first-half-shots-on-target-over-under", selectionId: "over:1.5",
        marketLabelTr: "İlk yarı isabetli şut", selectionLabelTr: "Üst 1.5",
        semanticVersion: "1", period: "first_half" as const },
    ];
    const statsInput: SharedExpertBotInput = {
      ...input,
      selections,
      observations: [{
        observationId: "shot-evidence", matchId: "past-shots", subjectId: "h",
        metricDefinitionId: "shots-on-target-v1", metric: "shots_on_target",
        value: 5, unit: "count", period: "full_time", authority: "official",
        completeness: "complete", sourceId: "source-match-statistics",
        evidenceId: "evidence-match-statistics", observedAt: "2026-12-04T10:00:00Z",
      }],
    };
    const result = runCentralDecisionEngine(statsInput, [{
      ...output("match-statistics", selections[0]!.marketId, selections[0]!.selectionId),
      forecasts: selections.map((selection) => ({
        marketId: selection.marketId, selectionId: selection.selectionId,
        status: "priced" as const, probability: 0.6, confidence: "medium" as const,
        rationaleCodes: ["validated_signal"], sourceIds: ["source-match-statistics"],
        evidenceIds: ["evidence-match-statistics"],
      })),
    }]);
    expect(result.candidates).toHaveLength(2);
    expect(result.rejected).toHaveLength(0);
  });

  it("rejects a specialist output that omits one of its own meaning-verified selections", () => {
    const multiSelectionInput: SharedExpertBotInput = {
      ...input,
      selections: [
        ...input.selections,
        { marketId: "match-result", selectionId: "X", marketLabelTr: "Maç Sonucu",
          selectionLabelTr: "Beraberlik", semanticVersion: "1", period: "match" },
      ],
    };
    const result = runCentralDecisionEngine(multiSelectionInput, [
      output("goals-and-result", "match-result", "1"),
    ]);
    expect(result.candidates).toHaveLength(0);
    expect(result.rejected).toContainEqual({
      botId: "goals-and-result", reason: "missing_owned_selection_forecasts",
    });
  });

  it("rejects a bot output that tries to price another bot's market", () => {
    const playerOnlyInput: SharedExpertBotInput = {
      ...input,
      selections: input.selections.filter((selection) => selection.marketId === "player-goals"),
    };
    const result = runCentralDecisionEngine(playerOnlyInput, [
      output("goals-and-result", "player-goals", "p1"),
    ]);
    expect(result.candidates).toHaveLength(0);
    expect(result.rejected).toContainEqual({
      botId: "goals-and-result", reason: "player_betting_disabled_analysis_only",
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

  it("rejects prototype-property bot IDs without throwing", () => {
    const malformed = {
      ...output("goals-and-result", "match-result", "1"),
      botId: "toString" as unknown as ExpertBotOutput["botId"],
    };
    expect(() => runCentralDecisionEngine(input, [malformed])).not.toThrow();
    const result = runCentralDecisionEngine(input, [malformed]);
    expect(result.rejected).toContainEqual({
      botId: "toString", reason: "unknown_bot_identity",
    });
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

  it("marks each omitted specialist output explicitly and keeps the result partial", () => {
    const result = runCentralDecisionEngine(input, [
      output("goals-and-result", "match-result", "1"),
      output("match-statistics", "total-corners-over-under", "over:8.5"),
    ]);
    expect(result.status).toBe("partial");
    expect(result.candidates).toHaveLength(2);
    expect(result.warnings).toContain("player-performance:missing_bot_output");
  });

  it("does not retain candidates from a bot duplicated later in the batch", () => {
    const goalOutput = output("goals-and-result", "match-result", "1");
    const result = runCentralDecisionEngine(input, [
      goalOutput,
      output("match-statistics", "total-corners-over-under", "over:8.5"),
      goalOutput,
    ]);
    expect(result.candidates.some((candidate) => candidate.marketId === "match-result")).toBe(false);
    expect(result.status).toBe("partial");
  });

  it("keeps partial and empty specialist responses from producing a ready result", () => {
    const partial = {
      ...output("goals-and-result", "match-result", "1"),
      status: "partial" as const,
    };
    const empty = {
      ...output("match-statistics", "total-corners-over-under", "over:8.5"),
      forecasts: [],
    };
    const result = runCentralDecisionEngine(input, [
      partial,
      empty,
      output("player-performance", "player-goals", "p1"),
    ]);
    expect(result.status).toBe("partial");
    expect(result.warnings).toContain("goals-and-result:partial_output");
    expect(result.rejected).toContainEqual({
      botId: "match-statistics", reason: "complete_output_without_forecasts",
    });
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0]?.marketId).toBe("match-result");
    expect(result.candidates.some((candidate) => candidate.marketId.startsWith("player-"))).toBe(false);
    expect(result.rejected).toContainEqual({
      botId: "player-performance", reason: "player_betting_disabled_analysis_only",
    });
  });


  it("reports catalog markets with no active specialist owner instead of silently dropping them", () => {
    const unownedInput: SharedExpertBotInput = {
      ...input,
      selections: [
        ...input.selections.filter(item => item.marketId === "match-result"),
        { marketId: "woodwork-count", selectionId: "over:0.5",
          marketLabelTr: "Direkten dönen top", selectionLabelTr: "Üst 0.5",
          semanticVersion: "1", period: "match" },
      ],
    };
    const result = runCentralDecisionEngine(unownedInput, [
      output("goals-and-result", "match-result", "1"),
    ]);
    expect(result.warnings).toContain("market_without_specialist_owner:woodwork-count");
    expect(result.status).toBe("partial");
  });

  it("marks player betting markets as intentionally disabled", () => {
    const result = runCentralDecisionEngine(input, []);
    expect(result.warnings).toContain("player_betting_market_disabled:player-goals");
  });

});