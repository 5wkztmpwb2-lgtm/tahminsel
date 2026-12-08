import { describe, expect, it } from "vitest";
import {
  meaningSelectionIdentityKey,
  validateExpertBotOutput,
  type ExpertBotOutput,
  type SharedExpertBotInput,
} from "../src/domain/engines/bot-contracts.js";
import { issueMeaningSelectionForTests } from "../src/domain/engines/meaning-verified-selection.js";

const input: SharedExpertBotInput = {
  contractVersion: "1",
  match: {
    matchId: "match-1",
    competitionId: "league-1",
    competitionName: "Test League",
    homeTeamId: "home",
    homeTeamName: "Home",
    awayTeamId: "away",
    awayTeamName: "Away",
    kickoffAt: "2026-12-05T18:00:00+03:00",
    timezone: "Europe/Istanbul",
  },
  selections: [issueMeaningSelectionForTests({
    marketId: "match-result",
    selectionId: "home",
    marketLabelTr: "Maç Sonucu",
    selectionLabelTr: "Ev sahibi",
    semanticVersion: "1",
    period: "match",
  })],
  observations: [{
    observationId: "observation-1",
    matchId: "past-match",
    subjectId: "home",
    metricDefinitionId: "team-goals-v1",
    metric: "goals",
    value: 2,
    unit: "goals",
    period: "full_time",
    authority: "official",
    completeness: "complete",
    sourceId: "official-feed",
    evidenceId: "evidence-1",
    observedAt: "2026-12-04T10:00:00.000Z",
  }],
  sources: [{ sourceId: "official-feed", status: "available", checkedAt: "2026-12-04T11:00:00.000Z" }],
};

const output: {
  contractVersion: "1";
  botId: "goals-and-result";
  matchId: string;
  generatedAt: string;
  status: "complete";
  forecasts: Array<{
    marketId: string;
    selectionId: string;
    status: "priced";
    probability: number;
    confidence: "medium";
    rationaleCodes: readonly string[];
    sourceIds: readonly string[];
    evidenceIds: readonly string[];
  }>;
  warnings: readonly string[];
} = {
  contractVersion: "1",
  botId: "goals-and-result",
  matchId: "match-1",
  generatedAt: "2026-12-04T12:00:00.000Z",
  status: "complete",
  forecasts: [{
    marketId: "match-result",
    selectionId: "home",
    status: "priced",
    probability: 0.42,
    confidence: "medium",
    rationaleCodes: ["home_form"],
    sourceIds: ["official-feed"],
    evidenceIds: ["evidence-1"],
  }],
  warnings: [],
};

describe("expert bot contracts", () => {
  it("keeps distinct combo condition sets as distinct specialist forecast identities", () => {
    const first = issueMeaningSelectionForTests({
      marketId: "match-combo", selectionId: "combo",
      comboConditions: [{ metric: "goals", scope: "team", teamName: "AEK Athens", threshold: 1, operator: "at_least", sourceLabel: "AEK Athens 1+Gol" }],
      marketLabelTr: "Karşılaşma Kombo Bahisleri", selectionLabelTr: "AEK Athens 1+Gol, 5+Korner",
      semanticVersion: "1", period: "full_time",
    });
    const second = issueMeaningSelectionForTests({
      marketId: "match-combo", selectionId: "combo",
      comboConditions: [{ metric: "goals", scope: "team", teamName: "Bayern München", threshold: 1, operator: "at_least", sourceLabel: "Bayern München 1+Gol" }],
      marketLabelTr: "Karşılaşma Kombo Bahisleri", selectionLabelTr: "Bayern München 1+Gol, 5+Korner",
      semanticVersion: "1", period: "full_time",
    });
    expect(meaningSelectionIdentityKey(first)).not.toBe(meaningSelectionIdentityKey(second));
  });

  it("keeps dynamic player identities distinct across specialist forecasts", () => {
    const first = issueMeaningSelectionForTests({
      marketId: "player-to-score", selectionId: "player", participantName: "Karim Adeyemi",
      marketLabelTr: "Oyuncu gol atar", selectionLabelTr: "Karim Adeyemi",
      semanticVersion: "1", period: "match",
    });
    const second = issueMeaningSelectionForTests({
      marketId: "player-to-score", selectionId: "player", participantName: "Serhou Guirassy",
      marketLabelTr: "Oyuncu gol atar", selectionLabelTr: "Serhou Guirassy",
      semanticVersion: "1", period: "match",
    });
    expect(meaningSelectionIdentityKey(first)).not.toBe(meaningSelectionIdentityKey(second));
    const dynamicInput = { ...input, selections: [first, second] };
    const valid: ExpertBotOutput = {
      ...output, botId: "player-performance", status: "partial",
      forecasts: [first, second].map(selection => ({
        marketId: selection.marketId, selectionId: selection.selectionId,
        participantName: selection.participantName, status: "insufficient_data" as const,
        rationaleCodes: ["verified_match_squad_missing"], sourceIds: [], evidenceIds: [],
      })),
    };
    expect(validateExpertBotOutput(dynamicInput, valid).valid).toBe(true);
    const collapsed: ExpertBotOutput = {
      ...valid,
      forecasts: valid.forecasts.map(({ participantName: _participantName, ...forecast }) => forecast),
    };
    expect(validateExpertBotOutput(dynamicInput, collapsed).valid).toBe(false);
  });

  it("recognizes the three isolated specialist bot identities", () => {
    const botIds = ["goals-and-result", "match-statistics", "player-performance"] as const;
    for (const botId of botIds) {
      expect(validateExpertBotOutput(input, { ...output, botId }).valid).toBe(true);
    }
    expect(new Set(botIds).size).toBe(3);
    const unknownBot = validateExpertBotOutput(input, {
      ...output, botId: "unknown-bot" as unknown as ExpertBotOutput["botId"],
    });
    expect(unknownBot.valid).toBe(false);
    if (!unknownBot.valid) expect(unknownBot.errors).toContain("invalid_bot_id");
  });

  it("accepts skipped only with a non-blank reason and an empty forecast list", () => {
    const skipped: ExpertBotOutput = {
      ...output, status: "skipped", reason: " No eligible verified markets remain ", forecasts: [],
    };
    expect(validateExpertBotOutput(input, skipped)).toEqual({ valid: true });
  });

  it("rejects skipped outputs with a missing or blank reason", () => {
    const missingReason = {
      ...output, status: "skipped", forecasts: [],
    } as unknown as ExpertBotOutput;
    const blankReason: ExpertBotOutput = {
      ...output, status: "skipped", reason: "   ", forecasts: [],
    };
    for (const candidate of [missingReason, blankReason]) {
      const result = validateExpertBotOutput(input, candidate);
      expect(result.valid).toBe(false);
      if (!result.valid) expect(result.errors).toContain("skipped_output_missing_reason");
    }
  });

  it("rejects skipped outputs containing forecasts so they cannot cross the contract boundary", () => {
    const invalidSkipped = {
      ...output, status: "skipped", reason: "Required input unavailable",
      forecasts: output.forecasts,
    } as unknown as ExpertBotOutput;
    const result = validateExpertBotOutput(input, invalidSkipped);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors).toContain("skipped_output_has_forecasts");
  });

  it("keeps blocked safety/eligibility outcomes distinct from skipped data outcomes", () => {
    const blocked: ExpertBotOutput = {
      ...output, status: "blocked", forecasts: [{
        marketId: "match-result", selectionId: "home", status: "blocked",
        rationaleCodes: [], sourceIds: [], evidenceIds: [], blockedReason: "eligibility_denied",
      }],
    };
    const skipped: ExpertBotOutput = {
      ...output, status: "skipped", reason: "required_source_unavailable", forecasts: [],
    };
    expect(validateExpertBotOutput(input, blocked).valid).toBe(true);
    expect(validateExpertBotOutput(input, skipped).valid).toBe(true);
  });

  it("allows valid markets to continue when another market has insufficient data", () => {
    const secondSelection = issueMeaningSelectionForTests({
      marketId: "total-goals-over-under", selectionId: "over", line: 2.5,
      marketLabelTr: "Toplam Gol Alt/Üst", selectionLabelTr: "Üst (2.5)",
      semanticVersion: "test", period: "full_time",
    });
    const mixedInput = { ...input, selections: [...input.selections, secondSelection] };
    const partial: ExpertBotOutput = {
      ...output, status: "partial", forecasts: [
        output.forecasts[0]!,
        {
          marketId: secondSelection.marketId, selectionId: secondSelection.selectionId, line: 2.5,
          status: "insufficient_data", rationaleCodes: ["market_data_insufficient"],
          sourceIds: [], evidenceIds: [],
        },
      ],
    };
    expect(validateExpertBotOutput(mixedInput, partial).valid).toBe(true);
  });

  it("allows a whole bot to be skipped when no eligible verified market remains", () => {
    const skipped: ExpertBotOutput = {
      ...output, status: "skipped", reason: "no_eligible_verified_markets", forecasts: [],
    };
    expect(validateExpertBotOutput(input, skipped).valid).toBe(true);
  });

  it("keeps missing odds separate from insufficient analysis data", () => {
    const analysisReady: ExpertBotOutput = {
      ...output, status: "complete",
      forecasts: [{ ...output.forecasts[0]!, rationaleCodes: ["analysis_evidence_verified"] }],
    };
    expect(validateExpertBotOutput(input, analysisReady).valid).toBe(true);
    expect("odds" in analysisReady.forecasts[0]!).toBe(false);
    const insufficient: ExpertBotOutput = {
      ...output, status: "partial",
      forecasts: [{
        marketId: "match-result", selectionId: "home", status: "insufficient_data",
        rationaleCodes: ["analysis_data_insufficient"], sourceIds: [], evidenceIds: [],
      }],
    };
    expect(validateExpertBotOutput(input, insufficient).valid).toBe(true);
  });

  it("keeps different European goal lines distinct through bot input and forecast validation", () => {
    const over15 = issueMeaningSelectionForTests({
      marketId: "total-goals-over-under", selectionId: "over", line: 1.5,
      marketLabelTr: "Toplam Gol Alt/Üst", selectionLabelTr: "Üst (1.5)",
      semanticVersion: "test", period: "full_time"
    });
    const over25 = issueMeaningSelectionForTests({
      marketId: "total-goals-over-under", selectionId: "over", line: 2.5,
      marketLabelTr: "Toplam Gol Alt/Üst", selectionLabelTr: "Üst (2.5)",
      semanticVersion: "test", period: "full_time"
    });
    const dynamicInput = { ...input, selections: [over15, over25] };
    const unpriced = {
      ...output, status: "partial" as const,
      forecasts: [
        { marketId: over15.marketId, selectionId: over15.selectionId, line: 1.5, status: "insufficient_data" as const, rationaleCodes: [], sourceIds: [], evidenceIds: [] },
        { marketId: over25.marketId, selectionId: over25.selectionId, line: 2.5, status: "insufficient_data" as const, rationaleCodes: [], sourceIds: [], evidenceIds: [] },
      ]
    };
    expect(validateExpertBotOutput(dynamicInput, unpriced).valid).toBe(true);
    const { line: omittedLine, ...forecastWithoutLine } = unpriced.forecasts[0]!;
    expect(omittedLine).toBe(1.5);
    expect(validateExpertBotOutput(dynamicInput, {
      ...unpriced,
      forecasts: [forecastWithoutLine, unpriced.forecasts[1]!]
    })).toMatchObject({ valid: false, errors: expect.arrayContaining(["selection_not_meaning_verified"]) });
    expect(validateExpertBotOutput(dynamicInput, {
      ...unpriced,
      forecasts: [{ ...unpriced.forecasts[0]!, line: 3.5 }, unpriced.forecasts[1]!]
    })).toMatchObject({ valid: false, errors: expect.arrayContaining(["selection_not_meaning_verified"]) });
    expect(validateExpertBotOutput(dynamicInput, {
      ...unpriced,
      forecasts: [unpriced.forecasts[0]!, { ...unpriced.forecasts[1]!, line: 1.5 }]
    })).toMatchObject({ valid: false, errors: expect.arrayContaining(["duplicate_forecast"]) });
  });

  it("rejects a hand-built selection that was not issued by the meaning engine", () => {
    const handBuiltInput: SharedExpertBotInput = {
      ...input,
      selections: [{ ...input.selections[0]! }],
    };
    const result = validateExpertBotOutput(handBuiltInput, output);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors).toContain("selection_not_runtime_issued");
  });

  it("rejects observations recorded after forecast generation even when they precede kickoff", () => {
    const futureObservation = {
      ...input.observations[0]!,
      evidenceId: "future-relative-to-generation",
      observedAt: "2026-12-04T12:30:00.000Z",
    };
    const result = validateExpertBotOutput({
      ...input,
      observations: [...input.observations, futureObservation],
    }, {
      ...output,
      generatedAt: "2026-12-04T12:00:00.000Z",
      forecasts: [{ ...output.forecasts[0]!, evidenceIds: ["future-relative-to-generation"] }],
    });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors).toContain("priced_forecast_evidence_not_in_input");
  });

  it("rejects evidence that is not backed by eligible observations in the shared input", () => {
    const result = validateExpertBotOutput(input, {
      ...output,
      forecasts: [{ ...output.forecasts[0]!, evidenceIds: ["fabricated-evidence"] }],
    });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors).toContain("priced_forecast_evidence_not_in_input");
  });

  it("rejects source IDs that do not match the cited evidence and unavailable sources", () => {
    const wrongSource = validateExpertBotOutput(input, {
      ...output,
      forecasts: [{ ...output.forecasts[0]!, sourceIds: ["another-feed"] }],
    });
    expect(wrongSource.valid).toBe(false);
    if (!wrongSource.valid) expect(wrongSource.errors).toContain("priced_forecast_source_mismatch");

    const unavailable = validateExpertBotOutput({
      ...input,
      sources: [{ sourceId: "official-feed", status: "unavailable", checkedAt: "2026-12-04T11:00:00.000Z" }],
    }, output);
    expect(unavailable.valid).toBe(false);
    if (!unavailable.valid) expect(unavailable.errors).toContain("priced_forecast_source_unavailable");
  });

  it("does not price forecasts that cite a degraded source", () => {
    const result = validateExpertBotOutput({
      ...input,
      sources: [{ sourceId: "official-feed", status: "degraded", checkedAt: "2026-12-04T11:00:00.000Z" }],
    }, output);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors).toContain("priced_forecast_source_degraded");
  });

  it("rejects selections that did not pass the meaning engine", () => {
    const result = validateExpertBotOutput(input, {
      ...output,
      forecasts: [{ ...output.forecasts[0]!, selectionId: "guessed-label" }],
    });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors).toContain("selection_not_meaning_verified");
  });

  it("rejects probabilities outside the 0..1 range and missing provenance", () => {
    const result = validateExpertBotOutput(input, {
      ...output,
      forecasts: [{
        ...output.forecasts[0]!,
        probability: 1.2,
        sourceIds: [],
        evidenceIds: [],
      }],
    });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors).toContain("invalid_or_missing_probability");
      expect(result.errors).toContain("priced_forecast_missing_provenance");
    }
  });

  it("rejects match identity mismatch and duplicate forecasts", () => {
    const forecast = output.forecasts[0]!;
    const result = validateExpertBotOutput(input, {
      ...output,
      matchId: "another-match",
      forecasts: [forecast, forecast],
    });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors).toContain("match_identity_mismatch");
      expect(result.errors).toContain("duplicate_forecast");
    }
  });

  it("does not allow an unpriced forecast to carry a probability", () => {
    const result = validateExpertBotOutput(input, {
      ...output,
      status: "partial",
      forecasts: [{
        marketId: "match-result",
        selectionId: "home",
        status: "insufficient_data",
        probability: 0.5,
        rationaleCodes: [],
        sourceIds: [],
        evidenceIds: [],
      }],
    });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors).toContain("unpriced_forecast_has_probability");
  });

  it("requires a reason when a forecast is blocked", () => {
    const result = validateExpertBotOutput(input, {
      ...output,
      status: "blocked",
      forecasts: [{
        marketId: "match-result",
        selectionId: "home",
        status: "blocked",
        rationaleCodes: [],
        sourceIds: [],
        evidenceIds: [],
      }],
    });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors).toContain("blocked_forecast_missing_reason");
  });

  it("rejects duplicate source-health rows instead of allowing an available row to override an unavailable one", () => {
    const result = validateExpertBotOutput({
      ...input,
      sources: [
        { sourceId: "official-feed", status: "unavailable", checkedAt: "2026-12-04T11:00:00.000Z" },
        { sourceId: "official-feed", status: "available", checkedAt: "2026-12-04T11:01:00.000Z" },
      ],
    }, output);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors).toContain("duplicate_source_health");
      expect(result.errors).toContain("priced_forecast_source_health_missing");
    }
  });

  it("rejects source-health timestamps later than the forecast generation time", () => {
    const result = validateExpertBotOutput({
      ...input,
      sources: [{ sourceId: "official-feed", status: "available", checkedAt: "2026-12-04T13:00:00.000Z" }],
    }, output);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors).toContain("invalid_source_health_timestamp");
  });


  it("rejects unknown runtime bot and forecast statuses and confidence values", () => {
    const invalidBot = validateExpertBotOutput(input, {
      ...output, status: "ready" as unknown as "complete",
    });
    expect(invalidBot.valid).toBe(false);
    if (!invalidBot.valid) expect(invalidBot.errors).toContain("invalid_bot_status");

    const invalidForecast = validateExpertBotOutput(input, {
      ...output,
      forecasts: [{
        ...output.forecasts[0]!,
        status: "guessed" as unknown as ExpertBotOutput["forecasts"][number]["status"],
        confidence: "certain" as unknown as NonNullable<ExpertBotOutput["forecasts"][number]["confidence"]>,
      }],
    });
    expect(invalidForecast.valid).toBe(false);
    if (!invalidForecast.valid) {
      expect(invalidForecast.errors).toContain("invalid_forecast_status");
      expect(invalidForecast.errors).toContain("invalid_confidence");
    }
  });

  it("does not allow an empty forecast set to claim complete status", () => {
    const result = validateExpertBotOutput(input, { ...output, forecasts: [] });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors).toContain("complete_output_without_forecasts");
  });

  it("rejects duplicate observation IDs even when evidence IDs differ", () => {
    const duplicate = {
      ...input.observations[0]!,
      evidenceId: "evidence-duplicate-row",
    };
    const result = validateExpertBotOutput({
      ...input,
      observations: [...input.observations, duplicate],
    }, output);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors).toContain("ambiguous_observation_id");
      expect(result.errors).toContain("priced_forecast_evidence_not_in_input");
    }
  });

  it("requires every cited observation to have a non-empty unit", () => {
    const missingUnit = { ...input.observations[0]!, unit: " " };
    const result = validateExpertBotOutput({
      ...input,
      observations: [missingUnit],
    }, output);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors).toContain("priced_forecast_evidence_not_in_input");
  });

});