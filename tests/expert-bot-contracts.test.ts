import { describe, expect, it } from "vitest";
import {
  validateExpertBotOutput,
  type ExpertBotOutput,
  type SharedExpertBotInput,
} from "../src/domain/engines/bot-contracts.js";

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
  selections: [{
    marketId: "match-result",
    selectionId: "home",
    marketLabelTr: "Maç Sonucu",
    selectionLabelTr: "Ev sahibi",
    semanticVersion: "1",
    period: "match",
  }],
  observations: [],
  sources: [],
};

const output: ExpertBotOutput = {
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
  it("accepts a priced forecast for a meaning-verified selection", () => {
    expect(validateExpertBotOutput(input, output)).toEqual({ valid: true });
  });

  it("rejects selections that did not pass the meaning engine", () => {
    const result = validateExpertBotOutput(input, {
      ...output,
      forecasts: [{ ...output.forecasts[0]!, selectionId: "guessed-label" }],
    });
    expect(result).toEqual({
      valid: false,
      errors: ["selection_not_meaning_verified"],
    });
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
    expect(result).toEqual({
      valid: false,
      errors: ["unpriced_forecast_has_probability"],
    });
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
    expect(result).toEqual({
      valid: false,
      errors: ["blocked_forecast_missing_reason"],
    });
  });
});
