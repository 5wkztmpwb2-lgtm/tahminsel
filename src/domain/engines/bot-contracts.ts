import type { ComboCondition } from "../bets/types.js";
import { isRuntimeIssuedMeaningSelection } from "./meaning-verified-selection.js";

/**
 * Stable boundary between the shared, meaning-verified match input and the
 * three isolated specialist prediction engines. This module contains contracts only;
 * it does not infer market meaning, source authority or probabilities.
 */

/** Each bot owns a disjoint market domain; IDs are stable routing identities. */
export type ExpertBotId =
  | "goals-and-result"
  | "match-statistics"
  | "player-performance";

export type ExpertBotStatus = "complete" | "partial" | "blocked" | "skipped";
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

export function meaningSelectionIdentityKey(item: {
  marketId: string; selectionId: string; line?: number; threshold?: number;
  halfLines?: { firstHalf: number; secondHalf: number };
  participantName?: string; teamName?: string; scoreline?: string; comboConditions?: readonly ComboCondition[];
}): string {
  const normalize = (value: string | undefined) => value?.trim().toLocaleLowerCase("tr-TR").replace(/\\s+/g, " ") ?? "";
  const comboKey = item.comboConditions?.map(condition => [condition.scope, normalize(condition.teamName), condition.metric, condition.operator, condition.threshold].join(":")).join("|") ?? "";
  const halfLinesKey = item.halfLines ? String(item.halfLines.firstHalf) + ":" + String(item.halfLines.secondHalf) : "";
  return [item.marketId, item.selectionId, item.line ?? "", item.threshold ?? "", halfLinesKey, normalize(item.participantName), normalize(item.teamName), normalize(item.scoreline), comboKey].join("::");
}

export interface ExpertMatchIdentity {
  matchId: string;
  /** BSD numeric league identifier used for strict archive isolation. */
  competitionId: string;
  /** BSD numeric season identifier; BSD archive reads are blocked when it is absent. */
  seasonId?: string;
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
  /** Exact European line or handicap value for dynamic line markets. */
  line?: number;
  /** Exact numeric threshold for threshold-based markets; not a goal line. */
  threshold?: number;
  /** Separate official first-half and second-half lines for both-halves markets. */
  halfLines?: { firstHalf: number; secondHalf: number };
  /** Dynamic player identity from an exact official source selection. */
  participantName?: string;
  /** Dynamic team identity from an exact official source selection. */
  teamName?: string;
  /** Exact score outcome from a verified dynamic score template. */
  scoreline?: string;
  comboConditions?: readonly ComboCondition[];
  marketLabelTr: string;
  selectionLabelTr: string;
  semanticVersion: string;
  period: ObservationPeriod;
}

export type MeaningSelectionIdentityFields = Pick<MeaningVerifiedSelection, "marketId" | "selectionId" | "line" | "threshold" | "halfLines" | "participantName" | "teamName" | "scoreline" | "comboConditions">;

/** Copies the complete canonical identity into a specialist forecast. */
export function meaningSelectionIdentityFields(item: MeaningSelectionIdentityFields): MeaningSelectionIdentityFields {
  return {
    marketId: item.marketId,
    selectionId: item.selectionId,
    ...(item.line !== undefined ? { line: item.line } : {}),
    ...(item.threshold !== undefined ? { threshold: item.threshold } : {}),
    ...(item.halfLines ? { halfLines: { firstHalf: item.halfLines.firstHalf, secondHalf: item.halfLines.secondHalf } } : {}),
    ...(item.participantName ? { participantName: item.participantName } : {}),
    ...(item.teamName ? { teamName: item.teamName } : {}),
    ...(item.scoreline ? { scoreline: item.scoreline } : {}),
    ...(item.comboConditions ? { comboConditions: item.comboConditions } : {}),
  };
}

export interface ExpertDataObservation {
  observationId: string;
  matchId: string;
  subjectId: string;
  /** Historical team role within this match; required by paired match-stat baselines. */
  teamSide?: "home" | "away";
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
  /** Must exactly match the line carried by the meaning-verified input selection. */
  line?: number;
  /** Must exactly match the threshold carried by the meaning-verified input selection. */
  threshold?: number;
  /** Must exactly match the separate half-lines carried by the meaning-verified input selection. */
  halfLines?: { firstHalf: number; secondHalf: number };
  participantName?: string;
  teamName?: string;
  scoreline?: string;
  status: ForecastStatus;
  /**
   * "priced" means a probability forecast has been produced with verified
   * evidence; it does NOT mean bookmaker odds are present or verified.
   * Odds validation and coupon/value-bet eligibility belong to a separate,
   * currently closed downstream gate.
   * Probability is present only when status is priced; range is 0..1.
   */
  probability?: number;
  confidence?: ForecastConfidence;
  rationaleCodes: readonly string[];
  sourceIds: readonly string[];
  evidenceIds: readonly string[];
  blockedReason?: string;
}

interface ExpertBotOutputBase {
  contractVersion: "1";
  botId: ExpertBotId;
  matchId: string;
  generatedAt: string;
  /** Stable machine-readable notes; no free-form claim is required for consumers. */
  warnings: readonly string[];
}

/**
 * A skipped bot is an explicit no-prediction outcome: it must carry a reason
 * and an empty forecast tuple. Blocked remains a separate safety/eligibility
 * outcome and cannot carry a skip reason.
 */
export type ExpertBotOutput =
  | (ExpertBotOutputBase & {
      status: "skipped";
      reason: string;
      forecasts: readonly [];
    })
  | (ExpertBotOutputBase & {
      status: "complete" | "partial" | "blocked";
      reason?: never;
      forecasts: readonly ExpertForecast[];
    });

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
  const selectionKeys = new Set<string>();
  const selectionKey = meaningSelectionIdentityKey;
  const validPeriods = new Set<ObservationPeriod>([
    "first_half", "second_half", "full_time", "match", "unknown",
  ]);

  for (const selection of input.selections) {
    if (!isRuntimeIssuedMeaningSelection(selection)) {
      errors.push("selection_not_runtime_issued");
      continue;
    }
    const key = selectionKey(selection);
    if (!selection.marketId.trim() || !selection.selectionId.trim() ||
        !selection.marketLabelTr.trim() || !selection.selectionLabelTr.trim() ||
        !selection.semanticVersion.trim() || !validPeriods.has(selection.period) ||
        (selection.line !== undefined && (!Number.isFinite(selection.line) || selection.line <= 0)) ||
        (selection.threshold !== undefined && (!Number.isSafeInteger(selection.threshold) || selection.threshold < 0)) ||
        (selection.participantName !== undefined && !selection.participantName.trim()) ||
        (selection.teamName !== undefined && !selection.teamName.trim()) ||
        (selection.scoreline !== undefined && !/^(?:\\d{1,2}:\\d{1,2}|diğer)$/i.test(selection.scoreline)) ||
        (selection.line !== undefined && selection.threshold !== undefined) ||
        (selection.halfLines !== undefined && (
          selection.line !== undefined ||
          ![0.5, 1.5, 2.5, 3.5].includes(selection.halfLines.firstHalf) ||
          ![0.5, 1.5, 2.5, 3.5].includes(selection.halfLines.secondHalf)
        ))) {
      errors.push("invalid_meaning_verified_selection");
    }
    if (selectionKeys.has(key)) errors.push("duplicate_meaning_verified_selection");
    selectionKeys.add(key);
  }

  if (input.contractVersion !== "1" || output.contractVersion !== "1") {
    errors.push("unsupported_contract_version");
  }
  if (!["goals-and-result", "match-statistics", "player-performance"].includes(output.botId)) {
    errors.push("invalid_bot_id");
  }
  if (output.matchId !== input.match.matchId) {
    errors.push("match_identity_mismatch");
  }
  if (!["complete", "partial", "blocked", "skipped"].includes(output.status)) {
    errors.push("invalid_bot_status");
  }
  if (output.status === "skipped") {
    if (typeof output.reason !== "string" || output.reason.trim().length === 0) {
      errors.push("skipped_output_missing_reason");
    }
    if (!Array.isArray(output.forecasts) || output.forecasts.length !== 0) {
      errors.push("skipped_output_has_forecasts");
    }
  } else if (output.reason !== undefined) {
    errors.push("non_skipped_output_has_skip_reason");
  }
  if (!Number.isFinite(Date.parse(output.generatedAt))) {
    errors.push("invalid_generated_at");
  }

  const allowedSelections = new Set(input.selections.map(selectionKey));
  const kickoffMs = Date.parse(input.match.kickoffAt);
  const generatedAtMs = Date.parse(output.generatedAt);
  const eligibleObservations = input.observations
      .filter((observation) => {
        const observedAtMs = Date.parse(observation.observedAt);
        return observation.matchId.trim().length > 0 &&
          observation.matchId !== input.match.matchId &&
          observation.authority === "official" &&
          observation.completeness === "complete" &&
          Number.isFinite(observation.value) &&
          observation.value >= 0 &&
          Number.isFinite(kickoffMs) &&
          Number.isFinite(generatedAtMs) &&
          Number.isFinite(observedAtMs) &&
          observedAtMs < kickoffMs &&
          observedAtMs <= generatedAtMs &&
          observation.sourceId.trim().length > 0 &&
          observation.evidenceId.trim().length > 0 &&
          observation.observationId.trim().length > 0 &&
          observation.unit.trim().length > 0 &&
          observation.metricDefinitionId.trim().length > 0;
      });
  const evidenceCounts = new Map<string, number>();
  const observationCounts = new Map<string, number>();
  for (const observation of eligibleObservations) {
    evidenceCounts.set(observation.evidenceId, (evidenceCounts.get(observation.evidenceId) ?? 0) + 1);
    observationCounts.set(observation.observationId, (observationCounts.get(observation.observationId) ?? 0) + 1);
  }
  const duplicateEvidenceIds = new Set(
    [...evidenceCounts].filter(([, count]) => count > 1).map(([id]) => id),
  );
  const duplicateObservationIds = new Set(
    [...observationCounts].filter(([, count]) => count > 1).map(([id]) => id),
  );
  if (duplicateEvidenceIds.size > 0) errors.push("ambiguous_evidence_id");
  if (duplicateObservationIds.size > 0) errors.push("ambiguous_observation_id");
  const validObservations = new Map(
    eligibleObservations
      .filter((observation) =>
        !duplicateEvidenceIds.has(observation.evidenceId) &&
        !duplicateObservationIds.has(observation.observationId),
      )
      .map((observation) => [observation.evidenceId, observation] as const),
  );
  const sourceCounts = new Map<string, number>();
  for (const source of input.sources) {
    if (!source || typeof source.sourceId !== "string" || !source.sourceId.trim()) {
      errors.push("invalid_source_health");
      continue;
    }
    sourceCounts.set(source.sourceId, (sourceCounts.get(source.sourceId) ?? 0) + 1);
    if (!["available", "degraded", "unavailable"].includes(source.status)) {
      errors.push("invalid_source_health");
    }
    const checkedAtMs = Date.parse(source.checkedAt);
    if (!Number.isFinite(checkedAtMs) || checkedAtMs > Date.parse(output.generatedAt)) {
      errors.push("invalid_source_health_timestamp");
    }
  }
  const duplicateSourceIds = new Set(
    [...sourceCounts].filter(([, count]) => count > 1).map(([id]) => id),
  );
  if (duplicateSourceIds.size > 0) errors.push("duplicate_source_health");
  // Ambiguous source-health rows are deliberately omitted: no duplicate may
  // overwrite an unavailable/degraded state with an available one.
  const sourceHealth = new Map(
    input.sources
      .filter((source) =>
        source && typeof source.sourceId === "string" &&
        !duplicateSourceIds.has(source.sourceId) &&
        ["available", "degraded", "unavailable"].includes(source.status),
      )
      .map((source) => [source.sourceId, source.status] as const),
  );
  const seen = new Set<string>();

  for (const forecast of output.forecasts) {
    if (!["priced", "insufficient_data", "blocked"].includes(forecast.status)) {
      errors.push("invalid_forecast_status");
    }
    if (forecast.confidence !== undefined &&
        !["low", "medium", "high"].includes(forecast.confidence)) {
      errors.push("invalid_confidence");
    }
    const key = selectionKey(forecast);
    if ((forecast.line !== undefined && (!Number.isFinite(forecast.line) || forecast.line <= 0)) ||
        (forecast.threshold !== undefined && (!Number.isSafeInteger(forecast.threshold) || forecast.threshold < 0)) ||
        (forecast.participantName !== undefined && !forecast.participantName.trim()) ||
        (forecast.teamName !== undefined && !forecast.teamName.trim()) ||
        (forecast.scoreline !== undefined && !/^(?:\\d{1,2}:\\d{1,2}|diğer)$/i.test(forecast.scoreline)) ||
        (forecast.line !== undefined && forecast.threshold !== undefined)) {
      errors.push("invalid_forecast_line_or_threshold");
    }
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
          if (citedSources.some((sourceId) => !sourceHealth.has(sourceId))) {
            errors.push("priced_forecast_source_health_missing");
          }
          if (citedSources.some((sourceId) => sourceHealth.get(sourceId) === "unavailable")) {
            errors.push("priced_forecast_source_unavailable");
          }
          if (citedSources.some((sourceId) => sourceHealth.get(sourceId) === "degraded")) {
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

  if (output.status === "complete" && output.forecasts.length === 0) {
    errors.push("complete_output_without_forecasts");
  }
  if (output.status === "complete" &&
      output.forecasts.some((forecast) => forecast.status !== "priced")) {
    errors.push("complete_output_contains_unpriced_forecast");
  }
  if (output.status === "blocked" &&
      output.forecasts.some((forecast) => forecast.status === "priced")) {
    errors.push("blocked_output_contains_priced_forecast");
  }
  if (output.status === "skipped" && output.forecasts.length !== 0) {
    errors.push("skipped_output_has_forecasts");
  }

  return errors.length === 0 ? { valid: true } : { valid: false, errors };
}
