import type { BsdPlayerStatObservation, BsdPlayerMetric } from "./bsd-player-stat-adapter.js";

export type PlayerObservationReconciliation =
  | {
      status: "accepted_for_analysis";
      matchId: string;
      playerId: string;
      metric: BsdPlayerMetric;
      definitionId: string;
      fullTimeCount: number;
      minutesPlayed: number;
      sourceIds: string[];
      confidence: "single_secondary_source" | "multi_source_agreement";
      settlementEligible: false;
    }
  | { status: "unknown" | "conflicted" | "invalid"; reason: string; sourceIds?: string[] };

/**
 * Reconciles BSD player observations for analytics/model features only.
 * These secondary, incomplete, full-time-only observations are never settlement evidence.
 */
export function reconcilePlayerObservationsForAnalysis(
  expected: { matchId: string; playerId: string; metric: BsdPlayerMetric; definitionId: string },
  observations: readonly BsdPlayerStatObservation[]
): PlayerObservationReconciliation {
  if (!expected.matchId?.trim() || !expected.playerId?.trim() || !expected.definitionId?.trim() ||
      !Array.isArray(observations)) {
    return { status: "invalid", reason: "Expected match, player, metric definition and observation array are required" };
  }

  const sources = new Set<string>();
  for (const item of observations) {
    if (!item || !item.sourceId?.trim() || !item.matchId?.trim() || !item.playerId?.trim() ||
        !Number.isSafeInteger(item.fullTimeCount) || item.fullTimeCount < 0 ||
        !Number.isSafeInteger(item.minutesPlayed) || item.minutesPlayed < 0 ||
        !Number.isFinite(Date.parse(item.fetchedAt)) ||
        item.periodScope !== "full_time_only" || item.authority !== "secondary" ||
        item.completeness !== "incomplete" || !item.definitionId?.trim()) {
      return { status: "invalid", reason: "Malformed or ineligible player observation" };
    }
    if (item.matchId !== expected.matchId || item.playerId !== expected.playerId ||
        item.metric !== expected.metric || item.definitionId !== expected.definitionId) {
      return { status: "invalid", reason: "Player observations differ by match, player, metric or definition" };
    }
    if (sources.has(item.sourceId)) {
      return { status: "invalid", reason: "Duplicate player observation source supplied" };
    }
    sources.add(item.sourceId);
  }

  if (observations.length === 0) {
    return { status: "unknown", reason: "No BSD player observations supplied" };
  }

  const baseline = observations[0]!;
  if (observations.some(item =>
      item.fullTimeCount !== baseline.fullTimeCount || item.minutesPlayed !== baseline.minutesPlayed)) {
    return {
      status: "conflicted",
      reason: "Secondary player observations disagree; analysis feature is withheld",
      sourceIds: observations.map(item => item.sourceId)
    };
  }

  return {
    status: "accepted_for_analysis",
    matchId: expected.matchId,
    playerId: expected.playerId,
    metric: expected.metric,
    definitionId: expected.definitionId,
    fullTimeCount: baseline.fullTimeCount,
    minutesPlayed: baseline.minutesPlayed,
    sourceIds: observations.map(item => item.sourceId),
    confidence: observations.length > 1 ? "multi_source_agreement" : "single_secondary_source",
    settlementEligible: false
  };
}
