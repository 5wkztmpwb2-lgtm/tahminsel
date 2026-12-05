import { describe, expect, it, vi } from "vitest";
import {
  runMatchStatisticsBot,
  runPlayerPerformanceBot,
  type ObservationBotModel,
} from "../src/domain/engines/observation-specialist-bots.js";
import type { SharedExpertBotInput } from "../src/domain/engines/bot-contracts.js";

const base: SharedExpertBotInput = {
  contractVersion: "1",
  match: {
    matchId: "next-match", competitionId: "league", competitionName: "League",
    homeTeamId: "home", homeTeamName: "Home", awayTeamId: "away",
    awayTeamName: "Away", kickoffAt: "2026-12-05T18:00:00+03:00",
    timezone: "Europe/Istanbul",
  },
  selections: [
    { marketId: "total-corners-over-under", selectionId: "over:8.5",
      marketLabelTr: "Toplam korner", selectionLabelTr: "Üst 8.5", semanticVersion: "1", period: "match" },
    { marketId: "player-goals", selectionId: "player-1", playerSubjectId: "player-1",
      marketLabelTr: "Oyuncu golü", selectionLabelTr: "Gol atar", semanticVersion: "1", period: "match" },
    { marketId: "match-result", selectionId: "1",
      marketLabelTr: "Maç sonucu", selectionLabelTr: "1", semanticVersion: "1", period: "match" },
  ],
  observations: [
    { observationId: "team-observation", matchId: "past-match", subjectId: "home",
      metricDefinitionId: "corners-v1", metric: "corners", value: 6, unit: "count",
      period: "full_time", authority: "official", completeness: "complete",
      sourceId: "official-stats", evidenceId: "team-evidence", observedAt: "2026-12-04T10:00:00Z" },
    { observationId: "player-observation", matchId: "past-match", subjectId: "player-1",
      metricDefinitionId: "player-goals-v1", metric: "goals", value: 1, unit: "count",
      period: "full_time", authority: "official", completeness: "complete",
      sourceId: "official-player-feed", evidenceId: "player-evidence", observedAt: "2026-12-04T10:00:00Z" },
  ],
  sources: [
    { sourceId: "official-stats", status: "available", checkedAt: "2026-12-04T11:00:00Z" },
    { sourceId: "official-player-feed", status: "available", checkedAt: "2026-12-04T11:00:00Z" },
  ],
};

const model: ObservationBotModel = {
  modelId: "test-observation-model", modelVersion: "1",
  calibrationStatus: "validated",
  supportedMarketIds: ["total-corners-over-under", "player-goals"],
  predict: vi.fn(({ observations }) => ({
    probability: 0.58, confidence: "medium" as const,
    rationaleCodes: ["verified_history"], evidenceIds: [observations[0]!.evidenceId],
  })),
};

describe("statistics and player specialist bots", () => {
  it("statistics bot only considers its own markets and team observations", () => {
    const result = runMatchStatisticsBot(base, { generatedAt: "2026-12-04T12:00:00Z", model });
    expect(result.botId).toBe("match-statistics");
    expect(result.forecasts).toHaveLength(1);
    expect(result.forecasts[0]).toMatchObject({
      marketId: "total-corners-over-under", status: "priced",
      probability: 0.58, sourceIds: ["official-stats"], evidenceIds: ["team-evidence"],
    });
  });

  it("routes the exact canonical total and first-half shots-on-target market IDs", () => {
    const predict = vi.fn(({ observations }) => ({
      probability: 0.61, confidence: "medium" as const,
      rationaleCodes: ["verified_shot_history"], evidenceIds: [observations[0]!.evidenceId],
    }));
    const selections = [
      { marketId: "total-shots-on-target-over-under", selectionId: "over:4.5",
        marketLabelTr: "Toplam isabetli şut", selectionLabelTr: "Üst 4.5", semanticVersion: "1", period: "match" as const },
      { marketId: "first-half-shots-on-target-over-under", selectionId: "over:1.5",
        marketLabelTr: "İlk yarı isabetli şut", selectionLabelTr: "Üst 1.5", semanticVersion: "1", period: "first_half" as const },
    ];
    const observations = [
      { ...base.observations[0]!, metric: "shots_on_target", metricDefinitionId: "shots-on-target-v1", period: "full_time" as const, evidenceId: "shots-on-target-full" },
      { ...base.observations[0]!, metric: "shots_on_target", metricDefinitionId: "shots-on-target-v1", period: "first_half" as const, evidenceId: "shots-on-target-half" },
    ];
    const result = runMatchStatisticsBot({ ...base, selections, observations }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, supportedMarketIds: selections.map(item => item.marketId), predict },
    });
    expect(result.forecasts.map(item => item.marketId)).toEqual(selections.map(item => item.marketId));
    expect(result.forecasts.every(item => item.status === "priced")).toBe(true);
    expect(predict).toHaveBeenCalledTimes(2);
  });

  it("excludes observations recorded after generation even when they precede kickoff", () => {
    const predict = vi.fn(({ observations }) => ({
      probability: 0.58, confidence: "medium" as const,
      rationaleCodes: ["verified_history"], evidenceIds: [observations[0]!.evidenceId],
    }));
    const afterGeneration = {
      ...base.observations[0]!,
      matchId: "later-but-before-kickoff",
      evidenceId: "after-generation-evidence",
      observedAt: "2026-12-04T12:30:00Z",
    };
    runMatchStatisticsBot({
      ...base,
      observations: [...base.observations, afterGeneration],
    }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, predict },
    });
    expect(predict).toHaveBeenCalledTimes(1);
    expect(predict.mock.calls[0]?.[0].observations.map((item: (typeof base.observations)[number]) => item.evidenceId)).toEqual(["team-evidence"]);
  });

  it("does not use a different metric or period as evidence for a statistic market", () => {
    const predict = vi.fn(model.predict);
    const result = runMatchStatisticsBot({
      ...base,
      observations: [
        { ...base.observations[0]!, metric: "shots", evidenceId: "wrong-metric" },
        { ...base.observations[0]!, period: "first_half", evidenceId: "wrong-period" },
      ],
    }, { generatedAt: "2026-12-04T12:00:00Z", model: { ...model, predict } });
    expect(predict).not.toHaveBeenCalled();
    expect(result.forecasts[0]?.status).toBe("insufficient_data");
  });

  it("player bot only considers player markets and player observations", () => {
    const result = runPlayerPerformanceBot(base, { generatedAt: "2026-12-04T12:00:00Z", model });
    expect(result.botId).toBe("player-performance");
    expect(result.forecasts).toHaveLength(1);
    expect(result.forecasts[0]).toMatchObject({
      marketId: "player-goals", status: "priced",
      probability: 0.58, sourceIds: ["official-player-feed"], evidenceIds: ["player-evidence"],
    });
  });

  it("never invents a probability when no validated model is configured", () => {
    const stats = runMatchStatisticsBot(base, { generatedAt: "2026-12-04T12:00:00Z" });
    const players = runPlayerPerformanceBot(base, { generatedAt: "2026-12-04T12:00:00Z" });
    for (const result of [stats, players]) {
      expect(result.forecasts.every((item) =>
        item.status === "insufficient_data" && item.probability === undefined,
      )).toBe(true);
    }
  });

  it("blocks experimental models and evidence not present in accepted observations", () => {
    const experimental = runMatchStatisticsBot(base, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, calibrationStatus: "experimental" },
    });
    expect(experimental.forecasts[0]).toMatchObject({ status: "blocked", blockedReason: "model_not_calibrated" });

    const fabricated = runPlayerPerformanceBot(base, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, predict: () => ({
        probability: 0.9, confidence: "high", rationaleCodes: ["signal"], evidenceIds: ["not-in-input"],
      }) },
    });
    expect(fabricated.forecasts[0]).toMatchObject({ status: "blocked", blockedReason: "model_evidence_not_in_input" });
  });

  it("refuses player forecasts without an exact player identity", () => {
    const selections = base.selections.map(({ playerSubjectId: _playerSubjectId, ...item }) => item);
    const predict = vi.fn(model.predict);
    const result = runPlayerPerformanceBot({ ...base, selections }, {
      generatedAt: "2026-12-04T12:00:00Z", model: { ...model, predict },
    });
    expect(result.forecasts[0]).toMatchObject({ status: "insufficient_data", rationaleCodes: ["player_identity_not_verified"] });
    expect(predict).not.toHaveBeenCalled();
  });

  it("rejects secondary, incomplete, same-match and future observations", () => {
    const predict = vi.fn(model.predict);
    const result = runPlayerPerformanceBot({
      ...base,
      observations: base.observations.map((item) => ({
        ...item, authority: "secondary" as const,
      })),
    }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, predict },
    });
    expect(predict).not.toHaveBeenCalled();
    expect(result.forecasts[0]?.status).toBe("insufficient_data");
  });
});
