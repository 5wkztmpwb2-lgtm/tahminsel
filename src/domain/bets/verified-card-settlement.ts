import type { CardEventReconciliation } from "./card-event-reconciliation.js";
import { IDDAA_CARD_COUNT_POLICY, NESINE_CARD_COUNT_POLICY, calculateCardCountForPeriod, calculateCardPointsForPeriod, isValidCardPointPolicy, settleEuropeanOverUnder } from "./numeric-settlement.js";
import type { CardMarketPeriod, CardPointPolicy, OverUnderSide } from "./numeric-settlement.js";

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
      outcome?: never;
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


/** Card points require an explicit operator policy; no universal scoring weights are assumed. */
export function settleVerifiedCardPointsOverUnder(
  reconciliation: CardEventReconciliation,
  period: CardMarketPeriod,
  policy: CardPointPolicy,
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
      reason: "Unknown card-points period",
      sourceIds: reconciliation.sourceIds
    };
  if (!isValidCardPointPolicy(policy))
    return {
      status: "blocked",
      cause: "invalid",
      reason: "An explicit valid operator card-points policy is required",
      sourceIds: reconciliation.sourceIds
    };

  const actual = calculateCardPointsForPeriod(reconciliation.events, policy, period);
  if (!Number.isInteger(actual) || actual < 0)
    return {
      status: "blocked",
      cause: "invalid",
      reason: "Card-points policy produced a non-integer or invalid total",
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


/** Settles iddaa total-card markets using the operator-published yellow/red scoring rule. */
export function settleVerifiedIddaaCardCountOverUnder(
 reconciliation:CardEventReconciliation,
 period:CardMarketPeriod,
 line:number,
 side:OverUnderSide
):VerifiedCardSettlement {
 return settleVerifiedCardPointsOverUnder(reconciliation,period,IDDAA_CARD_COUNT_POLICY,line,side);
}

/** Settles Nesine card markets using Nesine source-specific scoring rules. */
export function settleVerifiedNesineCardCountOverUnder(reconciliation:CardEventReconciliation,period:CardMarketPeriod,line:number,side:OverUnderSide):VerifiedCardSettlement {
 return settleVerifiedCardPointsOverUnder(reconciliation,period,NESINE_CARD_COUNT_POLICY,line,side);
}
