import type { CardEventReconciliation } from "./card-event-reconciliation.js";
import { calculateCardCountForPeriod, settleEuropeanOverUnder } from "./numeric-settlement.js";
import type { CardMarketPeriod, OverUnderSide } from "./numeric-settlement.js";

export type VerifiedCardSettlement =
  | {
      status: "settled";
      outcome: "win" | "loss";
      period: CardMarketPeriod;
      sourceIds: string[];
      confidence: "single_official_source" | "multi_source_agreement";
    }
  | {
      status: "blocked";
      reason: string;
      cause: "unknown" | "conflicted" | "invalid";
      sourceIds?: string[];
    };

/** Card-count markets settle from reconciled card events; card points remain a separate policy-based market. */
export function settleVerifiedCardCountOverUnder(
  reconciliation: CardEventReconciliation,
  period: CardMarketPeriod,
  line: number,
  side: OverUnderSide
): VerifiedCardSettlement {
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
      reason: "Unknown card-count period",
      sourceIds: reconciliation.sourceIds
    };

  const actual = calculateCardCountForPeriod(reconciliation.events, period);
  if (!Number.isInteger(actual) || actual < 0)
    return {
      status: "blocked",
      cause: "invalid",
      reason: "Reconciled card events produced an invalid card count",
      sourceIds: reconciliation.sourceIds
    };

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
    period,
    sourceIds: reconciliation.sourceIds,
    confidence: reconciliation.confidence
  };
}
