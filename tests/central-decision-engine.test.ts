import { describe, expect, it } from "vitest";
import { runCentralDecisionEngine, runExpertPredictionPipeline } from "../src/domain/engines/central-decision-engine.js";
import type { ExpertBotOutput, SharedExpertBotInput } from "../src/domain/engines/bot-contracts.js";
import { issueTestSelections } from "./helpers/meaning-selection-fixtures.js";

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
  ],
  observations: [
    { observationId: "obs-goals", matchId: "past-goals", subjectId: "h",
      metricDefinitionId: "goals-v1", metric: "goals", value: 2, unit: "count",
      period: "full_time", authority: "official", completeness: "complete",
      sourceId: "source-goals-and-result", evidenceId: "evidence-goals-and-result",
      observedAt: "2026-12-04T10:00:00Z" },
    { observationId: "obs-stats", matchId: "past-stats", subjectId: "h",
      metricDefinitionId: "corners-v1", metric: "corners", value: 5, unit: "count",
      period: "full_time", authority: "official", completeness: "complete",
      sourceId: "source-match-statistics", evidenceId: "evidence-match-statistics",
      observedAt: "2026-12-04T10:00:00Z" },
  ],
  sources: ["goals-and-result", "match-statistics"].map((botId) => ({
    sourceId: `source-${botId}`, status: "available" as const,
    checkedAt: "2026-12-04T11:00:00Z",
  })),
};
issueTestSelections(input.selections);

type PricedTestForecast = {
  marketId: string;
  selectionId: string;
  status: "priced";
  probability: number;
  confidence: "medium";
  rationaleCodes: readonly string[];
  sourceIds: readonly string[];
  evidenceIds: readonly string[];
};

type CompleteTestBotOutput = {
  contractVersion: "1";
  botId: ExpertBotOutput["botId"];
  matchId: string;
  generatedAt: string;
  status: "complete";
  forecasts: PricedTestForecast[];
  warnings: readonly string[];
};

function output(botId: ExpertBotOutput["botId"], marketId: string, selectionId: string): CompleteTestBotOutput {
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
  it("runs the two specialist bots with eligible selections through the central gate", () => {
    const makeModel = (marketId: string) => ({
      modelId: `validated-${marketId}`, modelVersion: "1.0.0",
      calibrationStatus: "validated" as const, supportedMarketIds: [marketId],
      predict: (context: { observations: readonly { evidenceId: string }[] }) => ({
        probability: 0.6, confidence: "medium" as const,
        rationaleCodes: ["integration_test_signal"],
        evidenceIds: context.observations.map((item) => item.evidenceId),
      }),
    });
    const result = runExpertPredictionPipeline(input, {
      goalsAndResult: { generatedAt: "2026-12-04T12:00:00Z", model: makeModel("match-result") },
      matchStatistics: { generatedAt: "2026-12-04T12:00:00Z", model: makeModel("total-corners-over-under") },
    });
    expect(result.status).toBe("ready");
    expect(result.candidates.map((item) => item.marketId).sort()).toEqual(["match-result", "total-corners-over-under"]);
    expect(result.warnings).toEqual([]);
    expect(result.rejected).toEqual([]);
  });

  it("runs all three isolated specialist bots and admits a verified player forecast", () => {
    const playerSelection = {
      marketId: "player-to-score", selectionId: "player-17",
      marketLabelTr: "Oyuncu gol atar", selectionLabelTr: "Oyuncu 17 gol atar",
      semanticVersion: "test-v1", period: "match" as const,
    };
    issueTestSelections([playerSelection]);
    const playerEvidence = {
      observationId: "obs-player-goals", matchId: "past-player-match", subjectId: "player-17",
      metricDefinitionId: "player-goals-v1", metric: "player_goals", value: 1, unit: "goals",
      period: "full_time" as const, authority: "official" as const, completeness: "complete" as const,
      sourceId: "source-player-performance", evidenceId: "evidence-player-performance",
      observedAt: "2026-12-04T10:00:00Z",
    };
    const threeBotInput: SharedExpertBotInput = {
      ...input,
      selections: [...input.selections, playerSelection],
      observations: [...input.observations, playerEvidence],
      sources: [...input.sources, {
        sourceId: "source-player-performance", status: "available", checkedAt: "2026-12-04T11:00:00Z",
      }],
    };
    const model = (marketId: string, expectedEvidence: string) => ({
      modelId: `validated-${marketId}`, modelVersion: "1.0.0",
      calibrationStatus: "validated" as const, supportedMarketIds: [marketId],
      predict: (context: { observations: readonly { evidenceId: string }[] }) => {
        expect(context.observations.length).toBeGreaterThan(0);
        expect(context.observations.every(row => row.evidenceId === expectedEvidence)).toBe(true);
        return {
          probability: 0.6, confidence: "medium" as const,
          rationaleCodes: ["three_bot_integration_signal"], evidenceIds: [expectedEvidence],
        };
      },
    });
    const result = runExpertPredictionPipeline(threeBotInput, {
      goalsAndResult: {
        generatedAt: "2026-12-04T12:00:00Z",
        model: model("match-result", "evidence-goals-and-result"),
      },
      matchStatistics: {
        generatedAt: "2026-12-04T12:00:00Z",
        model: model("total-corners-over-under", "evidence-match-statistics"),
      },
      playerPerformance: {
        generatedAt: "2026-12-04T12:00:00Z",
        model: {
          modelId: "validated-player-to-score", modelVersion: "1.0.0",
          calibrationStatus: "validated", supportedMarketIds: ["player-to-score"],
          predict: ({ playerId, observations }) => {
            expect(playerId).toBe("player-17");
            expect(observations.map(row => row.evidenceId)).toEqual(["evidence-player-performance"]);
            return {
              probability: 0.31, confidence: "medium",
              rationaleCodes: ["verified_player_goal_history"],
              evidenceIds: ["evidence-player-performance"],
            };
          },
        },
      },
    });
    expect(result.status).toBe("ready");
    expect(result.candidates.map(item => item.marketId).sort()).toEqual([
      "match-result", "player-to-score", "total-corners-over-under",
    ]);
    expect(result.candidates.find(item => item.marketId === "player-to-score")).toMatchObject({
      selectionId: "player-17", probability: 0.31, contributingBots: ["player-performance"],
      sourceIds: ["source-player-performance"], evidenceIds: ["evidence-player-performance"],
    });
    expect(result.rejected).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result).not.toHaveProperty("coupon");
    expect(result).not.toHaveProperty("expectedValue");
  });

  it("keeps separate European goal lines as separate central decision candidates", () => {
    const selections = [
      { marketId: "total-goals-over-under", selectionId: "over", line: 1.5,
        marketLabelTr: "Toplam Gol Alt/Üst", selectionLabelTr: "Üst (1.5)",
        semanticVersion: "bsd-aggregate-keys-v1", period: "full_time" as const },
      { marketId: "total-goals-over-under", selectionId: "over", line: 2.5,
        marketLabelTr: "Toplam Gol Alt/Üst", selectionLabelTr: "Üst (2.5)",
        semanticVersion: "bsd-aggregate-keys-v1", period: "full_time" as const },
    ];
    issueTestSelections(selections);
    const dynamicInput = { ...input, selections };
    const base = output("goals-and-result", "total-goals-over-under", "over");
    const result = runCentralDecisionEngine(dynamicInput, [{
      ...base,
      forecasts: selections.map(selection => ({
        ...base.forecasts[0]!, line: selection.line,
      })),
    }]);
    expect(result.candidates).toHaveLength(2);
    expect(result.candidates.map(candidate => candidate.line)).toEqual([1.5, 2.5]);
    expect(result.rejected).toHaveLength(0);
  });

  it("preserves separate half-goal lines in central decision candidates", () => {
    const selection = {
      marketId: "both-halves-over", selectionId: "yes",
      firstHalfLine: 0.5, secondHalfLine: 1.5,
      marketLabelTr: "İki Yarı da Üst", selectionLabelTr: "İki yarı kendi çizgisinin üstünde",
      semanticVersion: "test-v1", period: "match" as const,
    };
    issueTestSelections([selection]);
    const dynamicInput = { ...input, selections: [selection] };
    const base = output("goals-and-result", "both-halves-over", "yes");
    const result = runCentralDecisionEngine(dynamicInput, [{
      ...base,
      forecasts: [{
        ...base.forecasts[0]!, firstHalfLine: 0.5, secondHalfLine: 1.5,
      }],
    }]);
    expect(result.candidates).toMatchObject([{
      marketId: "both-halves-over", selectionId: "yes",
      firstHalfLine: 0.5, secondHalfLine: 1.5,
    }]);
    expect(result.rejected).toEqual([]);
  });

  it("accepts only valid forecasts from their owning specialist bot", () => {
    const result = runCentralDecisionEngine(input, [
      output("goals-and-result", "match-result", "1"),
      output("match-statistics", "total-corners-over-under", "over:8.5"),
    ]);
    expect(result.status).toBe("ready");
    expect(result.candidates).toHaveLength(2);
    expect(result.rejected).toHaveLength(0);
  });

  it("accepts canonical statistic markets owned by the match-statistics bot", () => {
    const selections = [
      { marketId: "total-shots-on-target-over-under", selectionId: "over:4.5",
        marketLabelTr: "Toplam isabetli şut", selectionLabelTr: "Üst 4.5", semanticVersion: "1", period: "match" as const },
      { marketId: "first-half-shots-on-target-over-under", selectionId: "over:1.5",
        marketLabelTr: "İlk yarı isabetli şut", selectionLabelTr: "Üst 1.5", semanticVersion: "1", period: "first_half" as const },
    ];
    issueTestSelections(selections);
    const statsInput: SharedExpertBotInput = { ...input, selections, observations: [
      { observationId: "shot-evidence", matchId: "past-shots", subjectId: "h",
        metricDefinitionId: "shots-on-target-v1", metric: "shots_on_target", value: 5, unit: "count",
        period: "full_time", authority: "official", completeness: "complete",
        sourceId: "source-match-statistics", evidenceId: "evidence-match-statistics",
        observedAt: "2026-12-04T10:00:00Z" },
    ] };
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
    const multiSelectionInput: SharedExpertBotInput = { ...input, selections: [
      ...input.selections,
      { marketId: "match-result", selectionId: "X", marketLabelTr: "Maç Sonucu",
        selectionLabelTr: "Beraberlik", semanticVersion: "1", period: "match" },
    ] };
    issueTestSelections([multiSelectionInput.selections[2]!]);
    const result = runCentralDecisionEngine(multiSelectionInput, [output("goals-and-result", "match-result", "1")]);
    expect(result.candidates).toHaveLength(0);
    expect(result.rejected).toContainEqual({ botId: "goals-and-result", reason: "missing_owned_selection_forecasts" });
  });

  it("rejects unverified selections and mismatched match identities", () => {
    const invalid = { ...output("goals-and-result", "match-result", "1"),
      forecasts: [{ ...output("goals-and-result", "match-result", "1").forecasts[0]!, selectionId: "guessed" }] };
    const result = runCentralDecisionEngine(input, [invalid]);
    expect(result.candidates).toHaveLength(0);
    expect(result.rejected[0]?.reason).toContain("selection_not_meaning_verified");
  });

  it("rejects prototype-property bot IDs without throwing", () => {
    const malformed = { ...output("goals-and-result", "match-result", "1"),
      botId: "toString" as unknown as ExpertBotOutput["botId"] };
    expect(() => runCentralDecisionEngine(input, [malformed])).not.toThrow();
    expect(runCentralDecisionEngine(input, [malformed]).rejected).toContainEqual({
      botId: "toString", reason: "unknown_bot_identity",
    });
  });

  it("blocks duplicate bot outputs and conflicting duplicate forecasts", () => {
    const duplicateBot = output("goals-and-result", "match-result", "1");
    const result = runCentralDecisionEngine(input, [duplicateBot, duplicateBot]);
    expect(result.rejected).toContainEqual({ botId: "goals-and-result", reason: "duplicate_bot_output" });
    const conflict = runCentralDecisionEngine(input, [{
      ...duplicateBot, forecasts: [...duplicateBot.forecasts, ...duplicateBot.forecasts],
    }]);
    expect(conflict.candidates).toHaveLength(0);
    expect(conflict.rejected).toContainEqual({ botId: "goals-and-result", reason: "duplicate_forecast" });
  });

  it("does not claim a coupon or value bet because odds are not part of this contract", () => {
    const result = runCentralDecisionEngine(input, [output("goals-and-result", "match-result", "1")]);
    expect(result).not.toHaveProperty("coupon");
    expect(result).not.toHaveProperty("expectedValue");
  });

  it("accepts a player bot skipped outcome without treating its empty forecasts as missing selections", () => {
    const playerSelection = {
      marketId: "player-to-score", selectionId: "player-17",
      marketLabelTr: "Oyuncu gol atar", selectionLabelTr: "Oyuncu 17 gol atar",
      semanticVersion: "1", period: "match" as const,
    };
    issueTestSelections([playerSelection]);
    const playerInput: SharedExpertBotInput = { ...input, selections: [playerSelection], observations: [] };
    const skipped: ExpertBotOutput = {
      contractVersion: "1", botId: "player-performance", matchId: "m1",
      generatedAt: "2026-12-04T12:00:00Z", status: "skipped",
      reason: "verified_player_observations_unavailable", forecasts: [], warnings: [],
    };
    const result = runCentralDecisionEngine(playerInput, [skipped]);
    expect(result.rejected).not.toContainEqual({
      botId: "player-performance", reason: "missing_owned_selection_forecasts",
    });
    expect(result.warnings).toContain("player-performance:skipped:verified_player_observations_unavailable");
  });

  it("does not silently accept a no_supported skip when the specialist owns selected markets", () => {
    const playerSelection = {
      marketId: "player-to-score", selectionId: "player-17",
      marketLabelTr: "Oyuncu gol atar", selectionLabelTr: "Oyuncu 17 gol atar",
      semanticVersion: "1", period: "match" as const,
    };
    issueTestSelections([playerSelection]);
    const playerInput: SharedExpertBotInput = { ...input, selections: [playerSelection], observations: [] };
    const skipped: ExpertBotOutput = {
      contractVersion: "1", botId: "player-performance", matchId: "m1",
      generatedAt: "2026-12-04T12:00:00Z", status: "skipped",
      reason: "no_supported_player_markets", forecasts: [], warnings: [],
    };
    const result = runCentralDecisionEngine(playerInput, [skipped]);
    expect(result.status).toBe("blocked");
    expect(result.warnings).toContain("player-performance:skipped:no_supported_player_markets");
  });

  it("marks the two omitted specialist outputs explicitly", () => {
    const result = runCentralDecisionEngine(input, []);
    expect(result.warnings).toContain("goals-and-result:missing_bot_output");
    expect(result.warnings).toContain("match-statistics:missing_bot_output");
  });

  it("routes card markets across full-time and both halves through paired official evidence", () => {
    const selections = [
      { marketId: "total-cards-over-under", selectionId: "over:3.5",
        marketLabelTr: "Toplam kart", selectionLabelTr: "Üst 3.5", semanticVersion: "1", period: "match" as const },
      { marketId: "first-half-total-cards-over-under", selectionId: "over:1.5",
        marketLabelTr: "İlk yarı toplam kart", selectionLabelTr: "Üst 1.5", semanticVersion: "1", period: "first_half" as const },
      { marketId: "home-team-cards-over-under", selectionId: "over:1.5",
        marketLabelTr: "Ev sahibi kart", selectionLabelTr: "Üst 1.5", semanticVersion: "1", period: "match" as const },
      { marketId: "away-team-cards-over-under", selectionId: "over:1.5",
        marketLabelTr: "Deplasman kart", selectionLabelTr: "Üst 1.5", semanticVersion: "1", period: "match" as const },
      { marketId: "red-card-occurs", selectionId: "yes",
        marketLabelTr: "Kırmızı kart", selectionLabelTr: "Evet", semanticVersion: "1", period: "match" as const },
      { marketId: "direct-red-card", selectionId: "yes",
        marketLabelTr: "Direkt kırmızı kart", selectionLabelTr: "Evet", semanticVersion: "1", period: "match" as const },
      { marketId: "second-half-total-cards-over-under", selectionId: "over:1.5",
        marketLabelTr: "İkinci yarı toplam kart", selectionLabelTr: "Üst 1.5", semanticVersion: "1", period: "second_half" as const },
      { marketId: "most-cards-team", selectionId: "test-option",
        marketLabelTr: "En fazla kart gören takım", selectionLabelTr: "Test seçeneği", semanticVersion: "1", period: "match" as const },
      { marketId: "first-half-most-cards-team", selectionId: "test-option-h1",
        marketLabelTr: "İlk yarı en fazla kart", selectionLabelTr: "Test seçeneği", semanticVersion: "1", period: "first_half" as const },
      { marketId: "second-half-most-cards-team", selectionId: "test-option-h2",
        marketLabelTr: "İkinci yarı en fazla kart", selectionLabelTr: "Test seçeneği", semanticVersion: "1", period: "second_half" as const },
    ];
    issueTestSelections(selections);
    const cardRows = [
      { observationId: "card-ft-h", matchId: "past-ft-home", subjectId: "h", teamSide: "home" as const,
        metricDefinitionId: "iddaa_card_count_v1", metric: "iddaa_card_count", value: 2, unit: "iddaa_card_points",
        period: "full_time" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "card-ft-h-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "card-ft-h-opponent", matchId: "past-ft-home", subjectId: "a", teamSide: "away" as const,
        metricDefinitionId: "iddaa_card_count_v1", metric: "iddaa_card_count", value: 1, unit: "iddaa_card_points",
        period: "full_time" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "card-ft-h-opponent-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "card-ft-a", matchId: "past-ft-away", subjectId: "a", teamSide: "away" as const,
        metricDefinitionId: "iddaa_card_count_v1", metric: "iddaa_card_count", value: 1, unit: "iddaa_card_points",
        period: "full_time" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "card-ft-a-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "card-ft-a-opponent", matchId: "past-ft-away", subjectId: "h", teamSide: "home" as const,
        metricDefinitionId: "iddaa_card_count_v1", metric: "iddaa_card_count", value: 0, unit: "iddaa_card_points",
        period: "full_time" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "card-ft-a-opponent-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "card-h1-h", matchId: "past-h1-home", subjectId: "h", teamSide: "home" as const,
        metricDefinitionId: "iddaa_card_count_v1", metric: "iddaa_card_count", value: 1, unit: "iddaa_card_points",
        period: "first_half" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "card-h1-h-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "card-h1-h-opponent", matchId: "past-h1-home", subjectId: "a", teamSide: "away" as const,
        metricDefinitionId: "iddaa_card_count_v1", metric: "iddaa_card_count", value: 0, unit: "iddaa_card_points",
        period: "first_half" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "card-h1-h-opponent-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "card-h1-a", matchId: "past-h1-away", subjectId: "a", teamSide: "away" as const,
        metricDefinitionId: "iddaa_card_count_v1", metric: "iddaa_card_count", value: 0, unit: "iddaa_card_points",
        period: "first_half" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "card-h1-a-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "card-h1-a-opponent", matchId: "past-h1-away", subjectId: "h", teamSide: "home" as const,
        metricDefinitionId: "iddaa_card_count_v1", metric: "iddaa_card_count", value: 1, unit: "iddaa_card_points",
        period: "first_half" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "card-h1-a-opponent-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "card-h2-h", matchId: "past-h2", subjectId: "h", teamSide: "home" as const,
        metricDefinitionId: "iddaa_card_count_v1", metric: "iddaa_card_count", value: 2, unit: "iddaa_card_points",
        period: "second_half" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "card-h2-h-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "card-h2-a", matchId: "past-h2", subjectId: "a", teamSide: "away" as const,
        metricDefinitionId: "iddaa_card_count_v1", metric: "iddaa_card_count", value: 1, unit: "iddaa_card_points",
        period: "second_half" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "card-h2-a-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "direct-red-h", matchId: "past-red-home", subjectId: "h", teamSide: "home" as const,
        metricDefinitionId: "direct_red_card_events_v1", metric: "direct_red_card_events", value: 1, unit: "events",
        period: "full_time" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "direct-red-h-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "direct-red-a", matchId: "past-red-home", subjectId: "a", teamSide: "away" as const,
        metricDefinitionId: "direct_red_card_events_v1", metric: "direct_red_card_events", value: 0, unit: "events",
        period: "full_time" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "direct-red-a-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "red-h", matchId: "past-red-home", subjectId: "h", teamSide: "home" as const,
        metricDefinitionId: "red_card_events_v1", metric: "red_card_events", value: 1, unit: "events",
        period: "full_time" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "red-h-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "red-h-opponent", matchId: "past-red-home", subjectId: "a", teamSide: "away" as const,
        metricDefinitionId: "red_card_events_v1", metric: "red_card_events", value: 0, unit: "events",
        period: "full_time" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "red-h-opponent-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "red-a", matchId: "past-red-away", subjectId: "a", teamSide: "away" as const,
        metricDefinitionId: "red_card_events_v1", metric: "red_card_events", value: 0, unit: "events",
        period: "full_time" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "red-a-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { observationId: "red-a-opponent", matchId: "past-red-away", subjectId: "h", teamSide: "home" as const,
        metricDefinitionId: "red_card_events_v1", metric: "red_card_events", value: 1, unit: "events",
        period: "full_time" as const, authority: "official" as const, completeness: "complete" as const,
        sourceId: "source-match-statistics", evidenceId: "red-a-opponent-evidence", observedAt: "2026-12-04T10:00:00Z" },
    ];
    const cardInput: SharedExpertBotInput = {
      ...input, selections, observations: cardRows,
      sources: [{ sourceId: "source-match-statistics", status: "available", checkedAt: "2026-12-04T11:00:00Z" }],
    };
    const model = {
      modelId: "validated-card-model", modelVersion: "1",
      calibrationStatus: "validated" as const, supportedMarketIds: selections.map(item => item.marketId),
      predict: ({ observations }: { observations: readonly { evidenceId: string }[] }) => ({
        probability: 0.6, confidence: "medium" as const,
        rationaleCodes: ["verified_card_market"],
        evidenceIds: observations.map(item => item.evidenceId),
      }),
    };
    const result = runExpertPredictionPipeline(cardInput, {
      goalsAndResult: { generatedAt: "2026-12-04T12:00:00Z" },
      matchStatistics: { generatedAt: "2026-12-04T12:00:00Z", model },
    });
    expect(result.status).toBe("ready");
    expect(result.candidates.map(item => item.marketId).sort()).toEqual(selections.map(item => item.marketId).sort());
    expect(result.candidates.every(item => item.contributingBots[0] === "match-statistics")).toBe(true);
    expect(result.rejected).toEqual([]);
    expect(result.warnings).toEqual([]);
  });
});
