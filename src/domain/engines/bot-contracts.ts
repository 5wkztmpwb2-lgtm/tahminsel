/**
 * Stable boundary between the shared, meaning-verified match input and the
 * three specialist prediction engines. This module contains contracts only;
 * it does not infer market meaning, source authority or probabilities.
 */

export type ExpertBotId =
  | "goals-and-result"
  | "match-statistics"
  | "player-performance";

export type ExpertBotStatus = "complete" | "partial" | "blocked";
export type ForecastStatus = "priced" | "insufficient_data" | "blocked";
export type ForecastConfidence = "low" | "medium" | "high";
export type ObservationAuthority = "official" | "secondary";
export type ObservationCompleteness = "complete" | "partial" | "unknown";
export type ObservationPeriod =
  | "first_half"
  | "second_half"
  | "full_time"
  | "match"
  | "unknown";

export interface ExpertMatchIdentity {
  matchId: string;
  competitionId: string;
  competitionName: string;
  homeTeamId: string;
  homeTeamName: string;
  awayTeamId: string;
  awayTeamName: string;
  kickoffAt: string;
  timezone: string;
}

export interface MeaningVerifiedSelection {
  /** Canonical IDs are issued by the Bahis Anlamlandırma Motoru. */
  marketId: string;
  selectionId: string;
  marketLabelTr: string;
  selectionLabelTr: string;
  semanticVersion: string;
  period: ObservationPeriod;
  /** Required for player markets; identifies the exact player whose line is being priced. */
  playerSubjectId?: string;
}

export interface ExpertDataObservation {
  observationId: string;
  matchId: string;
  subjectId: string;
  metricDefinitionId: string;
  metric: string;
  value: number;
  unit: string;
  period: ObservationPeriod;
  authority: ObservationAuthority;
  completeness: ObservationCompleteness;
  sourceId: string;
  evidenceId: string;
  observedAt: string;
}

export interface ExpertSourceHealth {
  sourceId: string;
  status: "available" | "degraded" | "unavailable";
  checkedAt: string;
}

export interface SharedExpertBotInput {
  contractVersion: "1";
  match: ExpertMatchIdentity;
  /** Only selections whose exact meaning has already been verified. */
  selections: readonly MeaningVerifiedSelection[];
  /** Raw provider labels and unverified observations must not cross this boundary. */
  observations: readonly ExpertDataObservation[];
  sources: readonly ExpertSourceHealth[];
}

export interface ExpertForecast {
  marketId: string;
  selectionId: string;
  status: ForecastStatus;
  /** Probability is present only when status is priced; range is 0..1. */
  probability?: number;
  confidence?: ForecastConfidence;
  rationaleCodes: readonly string[];
  sourceIds: readonly string[];
  evidenceIds: readonly string[];
  blockedReason?: string;
}

export interface ExpertBotOutput {
  contractVersion: "1";
  botId: ExpertBotId;
  matchId: string;
  generatedAt: string;
  status: ExpertBotStatus;
  forecasts: readonly ExpertForecast[];
  /** Stable machine-readable notes; no free-form claim is required for consumers. */
  warnings: readonly string[];
}

export type ExpertBotOutputValidation =
  | { valid: true }
  | { valid: false; errors: readonly string[] };

/**
 * Validates the common bot-output envelope before it reaches the central
 * decision engine. It deliberately rejects guessed probabilities and
 * forecasts for markets outside the meaning-verified input.
 */
export function validateExpertBotOutput(
  input: SharedExpertBotInput,
  output: ExpertBotOutput,
): ExpertBotOutputValidation {
  const errors: string[] = [];

  if (input.contractVersion !== "1" || output.contractVersion !== "1") {
    errors.push("unsupported_contract_version");
  }
  if (output.matchId !== input.match.matchId) {
    errors.push("match_identity_mismatch");
  }
  if (!Number.isFinite(Date.parse(output.generatedAt))) {
    errors.push("invalid_generated_at");
  }

  const allowedSelections = new Set(
    input.selections.map(({ marketId, selectionId }) => `${marketId}::${selectionId}`),
  );
  const kickoffMs = Date.parse(input.match.kickoffAt);
  const validObservations = new Map(
    input.observations
      .filter((observation) => {
        const observedAtMs = Date.parse(observation.observedAt);
        return observation.matchId.trim().length > 0 &&
          observation.matchId !== input.match.matchId &&
          observation.authority === "official" &&
          observation.completeness === "complete" &&
          Number.isFinite(observation.value) &&
          observation.value >= 0 &&
          Number.isFinite(kickoffMs) &&
          Number.isFinite(observedAtMs) &&
          observedAtMs < kickoffMs &&
          observation.sourceId.trim().length > 0 &&
          observation.evidenceId.trim().length > 0 &&
          observation.metricDefinitionId.trim().length > 0;
      })
      .map((observation) => [observation.evidenceId, observation] as const),
  );
  const seen = new Set<string>();

  for (const forecast of output.forecasts) {
    const key = `${forecast.marketId}::${forecast.selectionId}`;
    if (!allowedSelections.has(key)) errors.push("selection_not_meaning_verified");
    if (seen.has(key)) errors.push("duplicate_forecast");
    seen.add(key);

    if (forecast.status === "priced") {
      if (forecast.probability === undefined ||
          !Number.isFinite(forecast.probability) ||
          forecast.probability < 0 ||
          forecast.probability > 1) {
        errors.push("invalid_or_missing_probability");
      }
      if (forecast.confidence === undefined) errors.push("missing_confidence");
      if (forecast.sourceIds.length === 0 || forecast.evidenceIds.length === 0) {
        errors.push("priced_forecast_missing_provenance");
      } else {
        const cited = forecast.evidenceIds.map((id) => validObservations.get(id));
        if (cited.some((observation) => observation === undefined)) {
          errors.push("priced_forecast_evidence_not_in_input");
        } else {
          const citedSources = [...new Set(cited.map((observation) => observation!.sourceId))].sort();
          const declaredSources = [...new Set(forecast.sourceIds)].sort();
          if (citedSources.length !== declaredSources.length ||
              citedSources.some((sourceId, index) => sourceId !== declaredSources[index])) {
            errors.push("priced_forecast_source_mismatch");
          }
          const unavailableSources = new Set(
            input.sources.filter((source) => source.status === "unavailable").map((source) => source.sourceId),
          );
          if (citedSources.some((sourceId) => unavailableSources.has(sourceId))) {
            errors.push("priced_forecast_source_unavailable");
          }
          const degradedSources = new Set(
            input.sources.filter((source) => source.status === "degraded").map((source) => source.sourceId),
          );
          if (citedSources.some((sourceId) => degradedSources.has(sourceId))) {
            errors.push("priced_forecast_source_degraded");
          }
        }
      }
      if (forecast.blockedReason !== undefined) errors.push("priced_forecast_has_blocked_reason");
    } else {
      if (forecast.probability !== undefined) errors.push("unpriced_forecast_has_probability");
      if (forecast.status === "blocked" && !forecast.blockedReason) {
        errors.push("blocked_forecast_missing_reason");
      }
    }
  }

  if (output.status === "complete" &&
      output.forecasts.some((forecast) => forecast.status !== "priced")) {
    errors.push("complete_output_contains_unpriced_forecast");
  }
  if (output.status === "blocked" &&
      output.forecasts.some((forecast) => forecast.status === "priced")) {
    errors.push("blocked_output_contains_priced_forecast");
  }

  return errors.length === 0 ? { valid: true } : { valid: false, errors };
}
