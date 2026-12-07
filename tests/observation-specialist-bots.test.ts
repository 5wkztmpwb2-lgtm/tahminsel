import { describe, expect, it, vi } from "vitest";
import {
  runMatchStatisticsBot,
  type ObservationBotModel,
} from "../src/domain/engines/observation-specialist-bots.js";
import { createExperimentalStatisticsModel } from "../src/domain/engines/experimental-statistics-model.js";
import type { ExpertDataObservation, SharedExpertBotInput } from "../src/domain/engines/bot-contracts.js";
import { issueTestSelections } from "./helpers/meaning-selection-fixtures.js";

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
    { marketId: "match-result", selectionId: "1",
      marketLabelTr: "Maç sonucu", selectionLabelTr: "1", semanticVersion: "1", period: "match" },
  ],
  observations: [
    { observationId: "team-observation", matchId: "past-match", subjectId: "home",
      metricDefinitionId: "corners-v1", metric: "corners", value: 6, unit: "count",
      period: "full_time", authority: "official", completeness: "complete",
      sourceId: "official-stats", evidenceId: "team-evidence", observedAt: "2026-12-04T10:00:00Z" },
  ],
  sources: [
    { sourceId: "official-stats", status: "available", checkedAt: "2026-12-04T11:00:00Z" },
  ],
};
issueTestSelections(base.selections);

const model: ObservationBotModel = {
  modelId: "test-observation-model", modelVersion: "1",
  calibrationStatus: "validated",
  supportedMarketIds: ["total-corners-over-under"],
  predict: vi.fn(({ observations }) => ({
    probability: 0.58, confidence: "medium" as const,
    rationaleCodes: ["verified_history"], evidenceIds: [observations[0]!.evidenceId],
  })),
};

describe("match statistics bot", () => {
  it("does not call the model for a copied, unissued selection", () => {
    const predict = vi.fn(() => ({
      probability: 0.6, confidence: "medium" as const,
      rationaleCodes: ["should_not_run"], evidenceIds: ["team-evidence"],
    }));
    const copied = { ...base.selections[0]! };
    const result = runMatchStatisticsBot({ ...base, selections: [copied] }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, supportedMarketIds: [copied.marketId], predict },
    });
    expect(predict).not.toHaveBeenCalled();
    expect(result.status).toBe("blocked");
    expect(result.forecasts[0]?.blockedReason).toBe("selection_not_runtime_issued");
  });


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
    issueTestSelections(selections);
    const observations = [
      { ...base.observations[0]!, observationId: "shots-on-target-full-observation", metric: "shots_on_target", metricDefinitionId: "shots-on-target-v1", period: "full_time" as const, evidenceId: "shots-on-target-full" },
      { ...base.observations[0]!, observationId: "shots-on-target-half-observation", metric: "shots_on_target", metricDefinitionId: "shots-on-target-v1", period: "first_half" as const, evidenceId: "shots-on-target-half" },
    ];
    const result = runMatchStatisticsBot({ ...base, selections, observations }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, supportedMarketIds: selections.map(item => item.marketId), predict },
    });
    expect(result.forecasts.map(item => item.marketId)).toEqual(selections.map(item => item.marketId));
    expect(result.forecasts.every(item => item.status === "priced")).toBe(true);
    expect(predict).toHaveBeenCalledTimes(2);
  });


  it("routes canonical total/half-time offsides and fouls markets only to matching observations", () => {
    const selections = [
      { marketId: "total-offsides-over-under", selectionId: "over:2.5",
        marketLabelTr: "Toplam ofsayt", selectionLabelTr: "Üst 2.5", semanticVersion: "1", period: "match" as const },
      { marketId: "first-half-offsides-over-under", selectionId: "over:0.5",
        marketLabelTr: "İlk yarı ofsayt", selectionLabelTr: "Üst 0.5", semanticVersion: "1", period: "first_half" as const },
      { marketId: "total-fouls", selectionId: "over:20.5",
        marketLabelTr: "Toplam faul", selectionLabelTr: "Üst 20.5", semanticVersion: "1", period: "match" as const },
      { marketId: "first-half-fouls-committed", selectionId: "over:9.5",
        marketLabelTr: "İlk yarı faul", selectionLabelTr: "Üst 9.5", semanticVersion: "1", period: "first_half" as const },
      { marketId: "second-half-fouls-committed", selectionId: "over:9.5",
        marketLabelTr: "İkinci yarı faul", selectionLabelTr: "Üst 9.5", semanticVersion: "1", period: "second_half" as const },
    ];
    issueTestSelections(selections);
    const metricPeriods = [
      ["offsides", "full_time"], ["offsides", "first_half"],
      ["fouls", "full_time"], ["fouls", "first_half"], ["fouls", "second_half"],
    ] as const;
    const observations = metricPeriods.flatMap(([metric, period], index) =>
      ["home", "away"].map((subjectId, side) => ({
        ...base.observations[0]!,
        observationId: `stat-${index}-${side}`,
        matchId: `past-${index}-${side}`,
        subjectId,
        metric,
        metricDefinitionId: `${metric}-v1`,
        period,
        evidenceId: `evidence-${index}-${side}`,
      })),
    );
    const predict = vi.fn(({ observations: rows }: {
      selection: SharedExpertBotInput["selections"][number];
      observations: readonly ExpertDataObservation[];
    }) => ({
      probability: 0.57, confidence: "medium" as const,
      rationaleCodes: ["matching_stat_history"],
      evidenceIds: rows.map((item) => item.evidenceId),
    }));
    const result = runMatchStatisticsBot({ ...base, selections, observations }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, supportedMarketIds: selections.map(item => item.marketId), predict },
    });
    expect(result.forecasts).toHaveLength(5);
    expect(result.forecasts.every(item => item.status === "priced")).toBe(true);
    expect(result.forecasts.map(item => item.marketId)).toEqual(selections.map(item => item.marketId));
    expect(predict).toHaveBeenCalledTimes(5);
    for (const call of predict.mock.calls) {
      expect(call[0].observations).toHaveLength(2);
      expect(new Set(call[0].observations.map(item => item.metric)).size).toBe(1);
      expect(new Set(call[0].observations.map(item => item.period)).size).toBe(1);
    }
  });


  it("requires a unique healthy source and unambiguous observation evidence", () => {
    const predict = vi.fn(({ observations: rows }: { observations: readonly ExpertDataObservation[] }) => ({
      probability: 0.54, confidence: "low" as const,
      rationaleCodes: ["verified_stat_history"],
      evidenceIds: rows.map((item) => item.evidenceId),
    }));
    const selection = {
      marketId: "total-fouls", selectionId: "over:20.5",
      marketLabelTr: "Toplam faul", selectionLabelTr: "Üst 20.5",
      semanticVersion: "1", period: "match" as const,
    };
    issueTestSelections([selection]);
    const duplicateEvidence = {
      ...base.observations[0]!,
      observationId: "different-observation",
      evidenceId: "fouls-evidence",
      metric: "fouls",
      metricDefinitionId: "fouls-v1",
    };
    const validFouls = {
      ...base.observations[0]!,
      observationId: "fouls-observation",
      evidenceId: "fouls-evidence",
      metric: "fouls",
      metricDefinitionId: "fouls-v1",
    };
    const result = runMatchStatisticsBot({
      ...base, selections: [selection], observations: [validFouls, duplicateEvidence],
    }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, supportedMarketIds: [selection.marketId], predict },
    });
    expect(predict).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: "skipped", reason: "no_complete_official_observations", forecasts: [] });

    const unhealthy = runMatchStatisticsBot({
      ...base, selections: [selection],
      sources: [{ sourceId: "official-feed", status: "unavailable", checkedAt: "2026-12-04T11:00:00Z" }],
      observations: [validFouls],
    }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, supportedMarketIds: [selection.marketId], predict },
    });
    expect(unhealthy).toMatchObject({ status: "skipped", reason: "no_complete_official_observations", forecasts: [] });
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
        { ...base.observations[0]!, observationId: "wrong-metric-observation", metric: "shots", evidenceId: "wrong-metric" },
        { ...base.observations[0]!, observationId: "wrong-period-observation", period: "first_half", evidenceId: "wrong-period" },
      ],
    }, { generatedAt: "2026-12-04T12:00:00Z", model: { ...model, predict } });
    expect(predict).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: "skipped", reason: "no_complete_official_observations", forecasts: [] });
  });

  it("never invents a probability when no validated model is configured", () => {
    const stats = runMatchStatisticsBot(base, { generatedAt: "2026-12-04T12:00:00Z" });
    expect(stats).toMatchObject({ status: "skipped", reason: "validated_model_unavailable", forecasts: [] });
  });

  it("blocks experimental models and evidence not present in accepted observations", () => {
    const experimental = runMatchStatisticsBot(base, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, calibrationStatus: "experimental" },
    });
    expect(experimental.forecasts[0]).toMatchObject({ status: "blocked", blockedReason: "model_not_calibrated" });

    const predict = vi.fn(() => ({
      probability: 0.9, confidence: "high" as const,
      rationaleCodes: ["signal"], evidenceIds: ["not-in-input"],
    }));
  });


  it("blocks the conflicted first-half result + BTTS outcome before any specialist model can run", () => {
    const conflictedSelection = {
      marketId: "first-half-result-and-btts",
      selectionId: "2-no",
      marketLabelTr: "İlk Yarı Sonucu ve İlk Yarı Karşılıklı Gol",
      selectionLabelTr: "2 ve Yok",
      semanticVersion: "catalog-unverified",
      period: "first_half" as const,
    };
    const predict = vi.fn(() => ({
      probability: 0.7, confidence: "high" as const,
      rationaleCodes: ["must_not_run"], evidenceIds: ["team-evidence"],
    }));

    const result = runMatchStatisticsBot({
      ...base,
      selections: [conflictedSelection],
    }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, supportedMarketIds: [conflictedSelection.marketId], predict },
    });

    expect(predict).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: "blocked",
      warnings: ["meaning_selection_provenance_failed"],
      forecasts: [{
        marketId: "first-half-result-and-btts",
        selectionId: "2-no",
        status: "blocked",
        blockedReason: "selection_not_runtime_issued",
      }],
    });
  });



  it("blocks team-specific shot markets when the model only supports match totals", () => {
    const selections = [
      { marketId: "team-shots", selectionId: "over:4.5", marketLabelTr: "Takım şut",
        selectionLabelTr: "Ev sahibi 5+ şut", semanticVersion: "1", period: "match" as const },
      { marketId: "team-shots-on-target", selectionId: "over:1.5", marketLabelTr: "Takım isabetli şut",
        selectionLabelTr: "Ev sahibi 2+ isabetli şut", semanticVersion: "1", period: "match" as const },
    ];
    issueTestSelections(selections);
    const predict = vi.fn();
    const result = runMatchStatisticsBot({ ...base, selections }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...createExperimentalStatisticsModel(), predict },
    });
    expect(predict).not.toHaveBeenCalled();
    expect(result.forecasts).toHaveLength(2);
    expect(result.forecasts.every(item => item.status === "blocked" &&
      item.blockedReason === "market_not_supported_by_model")).toBe(true);
  });

  it("routes all five card markets only to exact card metric, team pair and period evidence", () => {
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
    ];
    issueTestSelections(selections);
    const cardObservation = (
      observationId: string, matchId: string, subjectId: string,
      teamSide: "home" | "away", metric: string, metricDefinitionId: string,
      unit: string, period: "full_time" | "first_half", evidenceId: string,
    ): ExpertDataObservation => ({
      observationId, matchId, subjectId, teamSide, metric, metricDefinitionId,
      value: 2, unit, period, authority: "official", completeness: "complete",
      sourceId: "official-stats", evidenceId, observedAt: "2026-12-04T10:00:00Z",
    });
    const observations = [
      cardObservation("cards-ft-home", "past-ft", "h", "home", "iddaa_card_count", "iddaa_card_count_v1", "iddaa_card_points", "full_time", "cards-ft-home-evidence"),
      cardObservation("cards-ft-away", "past-ft", "a", "away", "iddaa_card_count", "iddaa_card_count_v1", "iddaa_card_points", "full_time", "cards-ft-away-evidence"),
      cardObservation("cards-h1-home", "past-h1", "h", "home", "iddaa_card_count", "iddaa_card_count_v1", "iddaa_card_points", "first_half", "cards-h1-home-evidence"),
      cardObservation("cards-h1-away", "past-h1", "a", "away", "iddaa_card_count", "iddaa_card_count_v1", "iddaa_card_points", "first_half", "cards-h1-away-evidence"),
      cardObservation("red-ft-home", "past-red", "h", "home", "red_card_events", "red_card_events_v1", "events", "full_time", "red-ft-home-evidence"),
      cardObservation("red-ft-away", "past-red", "a", "away", "red_card_events", "red_card_events_v1", "events", "full_time", "red-ft-away-evidence"),
      cardObservation("home-team-cards-history", "past-home-team-cards", "home", "away", "iddaa_card_count", "iddaa_card_count_v1", "iddaa_card_points", "full_time", "home-team-cards-history-evidence"),
      cardObservation("away-team-cards-history", "past-away-team-cards", "away", "home", "iddaa_card_count", "iddaa_card_count_v1", "iddaa_card_points", "full_time", "away-team-cards-history-evidence"),
    ];
    const predict = vi.fn(({ observations: rows }: {
      selection: SharedExpertBotInput["selections"][number];
      observations: readonly ExpertDataObservation[];
    }) => ({
      probability: 0.57, confidence: "medium" as const,
      rationaleCodes: ["verified_card_history"],
      evidenceIds: rows.map(item => item.evidenceId),
    }));
    const result = runMatchStatisticsBot({ ...base, selections, observations }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, supportedMarketIds: selections.map(item => item.marketId), predict },
    });
    expect(result.forecasts).toHaveLength(5);
    expect(result.forecasts.every(item => item.status === "priced")).toBe(true);
    expect(predict).toHaveBeenCalledTimes(5);
    const byMarket = new Map(predict.mock.calls.map(call => [
      call[0].selection.marketId, call[0].observations,
    ]));
    expect(byMarket.get("total-cards-over-under")?.map(item => item.period)).toEqual(["full_time", "full_time"]);
    expect(byMarket.get("first-half-total-cards-over-under")?.map(item => item.period)).toEqual(["first_half", "first_half"]);
    expect(byMarket.get("home-team-cards-over-under")?.map(item => item.subjectId)).toEqual(["home"]);
    expect(byMarket.get("away-team-cards-over-under")?.map(item => item.subjectId)).toEqual(["away"]);
    expect(byMarket.get("red-card-occurs")?.every(item => item.metric === "red_card_events")).toBe(true);
    expect(byMarket.get("red-card-occurs")?.every(item => item.metric !== "iddaa_card_count")).toBe(true);
  });

  it("never derives red-card forecasts from total-card aggregates", () => {
    const selection = {
      marketId: "red-card-occurs", selectionId: "yes",
      marketLabelTr: "Kırmızı kart", selectionLabelTr: "Evet",
      semanticVersion: "1", period: "match" as const,
    };
    issueTestSelections([selection]);
    const observations = ["h", "a"].map((subjectId, index) => ({
      ...base.observations[0]!,
      observationId: `total-card-${index}`, matchId: "past-cards",
      subjectId, teamSide: (index === 0 ? "home" : "away") as "home" | "away",
      metric: "iddaa_card_count", metricDefinitionId: "iddaa_card_count_v1",
      unit: "iddaa_card_points", evidenceId: `total-card-evidence-${index}`,
    }));
    const predict = vi.fn();
    const result = runMatchStatisticsBot({ ...base, selections: [selection], observations }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, supportedMarketIds: [selection.marketId], predict },
    });
    expect(predict).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: "skipped", reason: "no_complete_official_observations", forecasts: [] });
  });

  it("rejects incomplete card team pairs and wrong card periods", () => {
    const selection = {
      marketId: "first-half-total-cards-over-under", selectionId: "over:1.5",
      marketLabelTr: "İlk yarı toplam kart", selectionLabelTr: "Üst 1.5",
      semanticVersion: "1", period: "first_half" as const,
    };
    issueTestSelections([selection]);
    const onlyHome = {
      ...base.observations[0]!, observationId: "only-home-card",
      matchId: "past-incomplete", subjectId: "h", teamSide: "home" as const,
      metric: "iddaa_card_count", metricDefinitionId: "iddaa_card_count_v1",
      unit: "iddaa_card_points", period: "first_half" as const,
    };
    const wrongPeriodAway = {
      ...onlyHome, observationId: "wrong-period-away", subjectId: "a",
      teamSide: "away" as const, period: "full_time" as const,
      evidenceId: "wrong-period-away-evidence",
    };
    const predict = vi.fn();
    const result = runMatchStatisticsBot({ ...base, selections: [selection], observations: [onlyHome, wrongPeriodAway] }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, supportedMarketIds: [selection.marketId], predict },
    });
    expect(predict).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: "skipped", reason: "no_complete_official_observations", forecasts: [] });
  });

  it("rejects card evidence when canonical subject identity conflicts with teamSide", () => {
    const selection = {
      marketId: "total-cards-over-under", selectionId: "over:3.5",
      marketLabelTr: "Toplam kart", selectionLabelTr: "Üst 3.5",
      semanticVersion: "1", period: "match" as const,
    };
    issueTestSelections([selection]);
    const rows = [
      { ...base.observations[0]!, observationId: "wrong-home-subject", matchId: "past-identity",
        subjectId: "a", teamSide: "home" as const, metric: "iddaa_card_count",
        metricDefinitionId: "iddaa_card_count_v1", unit: "iddaa_card_points",
        evidenceId: "wrong-home-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { ...base.observations[0]!, observationId: "valid-away-subject", matchId: "past-identity",
        subjectId: "a", teamSide: "away" as const, metric: "iddaa_card_count",
        metricDefinitionId: "iddaa_card_count_v1", unit: "iddaa_card_points",
        evidenceId: "valid-away-evidence", observedAt: "2026-12-04T10:00:00Z" },
    ];
    const predict = vi.fn();
    const result = runMatchStatisticsBot({ ...base, selections: [selection], observations: rows }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, supportedMarketIds: [selection.marketId], predict },
    });
    expect(predict).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: "skipped", reason: "no_complete_official_observations", forecasts: [] });
  });

  it("requires paired card observations to share one source snapshot timestamp", () => {
    const selection = {
      marketId: "total-cards-over-under", selectionId: "over:3.5",
      marketLabelTr: "Toplam kart", selectionLabelTr: "Üst 3.5",
      semanticVersion: "1", period: "match" as const,
    };
    issueTestSelections([selection]);
    const rows = [
      { ...base.observations[0]!, observationId: "snapshot-home", matchId: "past-snapshot",
        subjectId: "h", teamSide: "home" as const, metric: "iddaa_card_count",
        metricDefinitionId: "iddaa_card_count_v1", unit: "iddaa_card_points",
        evidenceId: "snapshot-home-evidence", observedAt: "2026-12-04T10:00:00Z" },
      { ...base.observations[0]!, observationId: "snapshot-away", matchId: "past-snapshot",
        subjectId: "a", teamSide: "away" as const, metric: "iddaa_card_count",
        metricDefinitionId: "iddaa_card_count_v1", unit: "iddaa_card_points",
        evidenceId: "snapshot-away-evidence", observedAt: "2026-12-04T10:01:00Z" },
    ];
    const predict = vi.fn();
    const result = runMatchStatisticsBot({ ...base, selections: [selection], observations: rows }, {
      generatedAt: "2026-12-04T12:00:00Z",
      model: { ...model, supportedMarketIds: [selection.marketId], predict },
    });
    expect(predict).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: "skipped", reason: "no_complete_official_observations", forecasts: [] });
  });

  it("routes full-time and half-specific most-corners plus second-half totals",()=>{
    const selections=[
      {marketId:"most-corners-team",selectionId:"1",marketLabelTr:"En Çok Korner Kullanan Takım",selectionLabelTr:"1 (Ev Sahibi)",semanticVersion:"1",period:"full_time" as const},
      {marketId:"first-half-most-corners-team",selectionId:"X",marketLabelTr:"İlk Yarıda Kim Daha Çok Korner Kullanır",selectionLabelTr:"0 (Beraberlik)",semanticVersion:"1",period:"first_half" as const},
      {marketId:"second-half-most-corners-team",selectionId:"2",marketLabelTr:"İkinci Yarıda Kim Daha Çok Korner Kullanır",selectionLabelTr:"2 (Deplasman)",semanticVersion:"1",period:"second_half" as const},
      {marketId:"second-half-corners-over-under",selectionId:"over",line:3.5,marketLabelTr:"İkinci Yarı Korner Alt/Üst",selectionLabelTr:"Üst (3.5)",semanticVersion:"1",period:"second_half" as const},
    ];
    const issuedSelections = issueTestSelections(selections);
    const observations=[
      {...base.observations[0]!,observationId:"corner-full-home",metric:"corners",period:"full_time" as const,evidenceId:"corner-full-home-e"},
      {...base.observations[0]!,observationId:"corner-first-home",metric:"corners",period:"first_half" as const,evidenceId:"corner-first-home-e"},
      {...base.observations[0]!,observationId:"corner-second-home",metric:"corners",period:"second_half" as const,evidenceId:"corner-second-home-e"},
      {...base.observations[0]!,observationId:"corner-second-away",subjectId:"away",teamSide:"away" as const,metric:"corners",period:"second_half" as const,evidenceId:"corner-second-away-e"},
    ];
    const predict=vi.fn(({observations:rows})=>({probability:0.57,confidence:"medium" as const,rationaleCodes:["verified_corner_history"],evidenceIds:[rows[0]!.evidenceId]}));
    const result=runMatchStatisticsBot({...base,selections:issuedSelections,observations},{generatedAt:"2026-12-04T12:00:00Z",model:{...model,supportedMarketIds:issuedSelections.map(x=>x.marketId),predict}});
    expect(result.forecasts.map(x=>x.marketId)).toEqual(selections.map(x=>x.marketId));
    expect(result.forecasts.find(x=>x.marketId==="second-half-corners-over-under")).toMatchObject({status:"priced",line:3.5});
    expect(result.forecasts.every(x=>x.status==="priced"),JSON.stringify(result.forecasts)).toBe(true);
    expect(predict).toHaveBeenCalledTimes(4);
  });

  it("routes verified Nesine match-total saves, throw-ins and completed passes with exact thresholds",()=>{
    const selections=[
      {marketId:"total-goalkeeper-saves",selectionId:"at-least",threshold:5,marketLabelTr:"Karşılaşma Toplam Kaleci Kurtarışı",selectionLabelTr:"En az 5",semanticVersion:"1",period:"full_time" as const},
      {marketId:"total-throw-ins",selectionId:"at-least",threshold:20,marketLabelTr:"Maç Geneli Toplam Taç Atışı",selectionLabelTr:"En az 20",semanticVersion:"1",period:"full_time" as const},
      {marketId:"total-passes-completed",selectionId:"at-least",threshold:500,marketLabelTr:"Karşılaşmada En Az İsabetli Pas",selectionLabelTr:"En az 500",semanticVersion:"1",period:"full_time" as const},
    ];
    issueTestSelections(selections);
    const metricByMarket=[["goalkeeper_saves","saves"],["throw_ins","throwins"],["passes_completed","passes"]] as const;
    const observations=metricByMarket.flatMap(([metric,prefix])=>["home","away"].map((subjectId,side)=>({
      ...base.observations[0]!,observationId:prefix+"-"+subjectId,subjectId,metric,
      metricDefinitionId:metric+"-v1",value:side===0?6:7,unit:"count",period:"full_time" as const,
      evidenceId:prefix+"-"+subjectId+"-e",
    })));
    const predict=vi.fn(({observations:rows})=>({probability:0.56,confidence:"medium" as const,rationaleCodes:["verified_match_stat_history"],evidenceIds:[rows[0]!.evidenceId]}));
    const result=runMatchStatisticsBot({...base,selections,observations},{generatedAt:"2026-12-04T12:00:00Z",model:{...model,supportedMarketIds:selections.map(x=>x.marketId),predict}});
    expect(result.forecasts.map(x=>[x.marketId,x.threshold])).toEqual(selections.map(x=>[x.marketId,x.threshold]));
    expect(result.forecasts.every(x=>x.status==="priced")).toBe(true);
    expect(predict).toHaveBeenCalledTimes(3);
  });

});
