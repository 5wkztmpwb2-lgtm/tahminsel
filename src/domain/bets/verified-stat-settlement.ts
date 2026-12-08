import type { StatCountReconciliation } from "./stat-count-reconciliation.js";
import { settleEuropeanOverUnder } from "./numeric-settlement.js";
import type { OverUnderSide } from "./numeric-settlement.js";

export type VerifiedStatPeriod = "first_half" | "second_half" | "full_time";

export type VerifiedStatSettlement =
  | {
      status: "settled";
      outcome: "win" | "loss";
      metric: "corners" | "shots" | "shots_on_target" | "fouls" | "yellow_cards" | "red_cards" | "offsides" | "goal_kicks" | "woodwork";
      period: VerifiedStatPeriod;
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

/** Statistical markets can settle only from an accepted, metric-scoped source reconciliation. */
export function settleVerifiedStatOverUnder(
  reconciliation: StatCountReconciliation,
  period: VerifiedStatPeriod,
  line: number,
  side: OverUnderSide
): VerifiedStatSettlement {
  if (reconciliation.status !== "accepted") {
    return {
      status: "blocked",
      cause: reconciliation.status,
      reason: reconciliation.reason,
      ...(reconciliation.status === "conflicted" ? { sourceIds: reconciliation.sourceIds } : {})
    };
  }

  if (period !== "first_half" && period !== "second_half" && period !== "full_time")
    return {
      status: "blocked",
      cause: "invalid",
      reason: "Unknown statistic settlement period",
      sourceIds: reconciliation.sourceIds
    };

  const actual = period === "first_half"
    ? reconciliation.firstHalf
    : period === "second_half"
      ? reconciliation.fullTime - reconciliation.firstHalf
      : reconciliation.fullTime;
  const result = settleEuropeanOverUnder(actual, line, side);

  if (result.status === "invalid")
    return {
      status: "blocked",
      cause: "invalid",
      reason: result.reason,
      sourceIds: reconciliation.sourceIds
    };

  return {
    status: "settled",
    outcome: result.outcome,
    metric: reconciliation.metric,
    period,
    sourceIds: reconciliation.sourceIds,
    confidence: reconciliation.confidence
  };
}
