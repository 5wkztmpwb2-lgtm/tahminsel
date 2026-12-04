import type { PlayerStatReconciliation, PlayerStatPeriod } from "./player-stat-reconciliation.js";
import { getReconciledPlayerStatCount } from "./player-stat-reconciliation.js";
import { settleEuropeanOverUnder } from "./numeric-settlement.js";
import type { OverUnderSide } from "./numeric-settlement.js";

export type VerifiedPlayerStatSettlement =
  | {
      status: "settled";
      outcome: "win" | "loss";
      playerId: string;
      metric: string;
      period: PlayerStatPeriod;
      sourceIds: string[];
      confidence: "single_official_source" | "multi_source_agreement";
    }
  | {
      status: "blocked";
      reason: string;
      cause: "unknown" | "conflicted" | "invalid";
      sourceIds?: string[];
      outcome?: never;
    };

/**
 * Player prop settlement accepts only a reconciled complete official feed.
 * Secondary BSD observations are deliberately a different type and cannot be passed here.
 */
export function settleVerifiedPlayerStatOverUnder(
  reconciliation: PlayerStatReconciliation,
  period: PlayerStatPeriod,
  line: number,
  side: OverUnderSide
): VerifiedPlayerStatSettlement {
  if (reconciliation.status !== "accepted") {
    return {
      status: "blocked",
      cause: reconciliation.status,
      reason: reconciliation.reason,
      ...(reconciliation.status === "conflicted" ? { sourceIds: reconciliation.sourceIds } : {})
    };
  }

  if (period !== "first_half" && period !== "second_half" && period !== "full_time") {
    return {
      status: "blocked",
      cause: "invalid",
      reason: "Unknown player statistic settlement period",
      sourceIds: reconciliation.sourceIds
    };
  }

  const resolved = getReconciledPlayerStatCount(reconciliation, period);
  if (resolved.status !== "accepted") {
    return {
      status: "blocked",
      cause: "invalid",
      reason: resolved.reason,
      sourceIds: reconciliation.sourceIds
    };
  }

  const result = settleEuropeanOverUnder(resolved.count, line, side);
  if (result.status === "invalid") {
    return {
      status: "blocked",
      cause: "invalid",
      reason: result.reason,
      sourceIds: reconciliation.sourceIds
    };
  }

  return {
    status: "settled",
    outcome: result.outcome,
    playerId: reconciliation.playerId,
    metric: reconciliation.metric,
    period,
    sourceIds: reconciliation.sourceIds,
    confidence: reconciliation.confidence
  };
}
