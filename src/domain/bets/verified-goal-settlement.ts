import type { GoalEventReconciliation } from "./goal-event-reconciliation.js";
import {
  settleFirstOrLastGoalTeam,
  settleFirstOrLastGoalTeamAndPeriod,
  settleTeamGoalsOverUnder,
  settleTeamToScore,
  settleTeamCleanSheet,
  settleTeamHalfGoalPattern,
  settleTeamGoalBand
} from "./numeric-settlement.js";
import type {
  FirstLastGoalKind,
  FirstLastGoalSelection,
  FirstLastGoalTeamPeriodSelection,
  GoalScoringSide,
  TeamGoalCountPeriod,
  OverUnderSide,
  YesNoSelection,
  TeamHalfGoalMetric,
  TeamHalfGoalPattern,
  TeamGoalBand
} from "./numeric-settlement.js";

export type VerifiedGoalSettlement =
  | { status: "settled"; outcome: "win" | "loss"; sourceIds: string[]; confidence: "single_official_source" | "multi_source_agreement" }
  | { status: "blocked"; reason: string; cause: "unknown" | "conflicted" | "invalid"; sourceIds?: string[]; outcome?: never };

function verifiedEvents(reconciliation: GoalEventReconciliation):
  | { ok: true; events: GoalEventReconciliation & { status: "accepted" } }
  | { ok: false; result: VerifiedGoalSettlement } {
  if (reconciliation.status !== "accepted") {
    return { ok: false, result: {
      status: "blocked",
      cause: reconciliation.status,
      reason: reconciliation.reason,
      ...(reconciliation.status === "conflicted" ? { sourceIds: reconciliation.sourceIds } : {})
    }};
  }
  return { ok: true, events: reconciliation };
}

function finish(
  result: { status: "settled"; outcome: "win" | "loss" } | { status: "invalid"; reason: string },
  source: Extract<GoalEventReconciliation, { status: "accepted" }>
): VerifiedGoalSettlement {
  if (result.status === "invalid")
    return { status: "blocked", cause: "invalid", reason: result.reason, sourceIds: source.sourceIds };
  return { status: "settled", outcome: result.outcome, sourceIds: source.sourceIds, confidence: source.confidence };
}

/** The settlement function cannot consume raw feeds: only an accepted reconciliation can reach it. */
export function settleVerifiedFirstOrLastGoalTeam(
  reconciliation: GoalEventReconciliation, kind: FirstLastGoalKind, selection: FirstLastGoalSelection
): VerifiedGoalSettlement {
  const checked = verifiedEvents(reconciliation);
  if (!checked.ok) return checked.result;
  return finish(settleFirstOrLastGoalTeam(checked.events.events, kind, selection), checked.events);
}

export function settleVerifiedFirstOrLastGoalTeamAndPeriod(
  reconciliation: GoalEventReconciliation, kind: FirstLastGoalKind, selection: FirstLastGoalTeamPeriodSelection
): VerifiedGoalSettlement {
  const checked = verifiedEvents(reconciliation);
  if (!checked.ok) return checked.result;
  return finish(settleFirstOrLastGoalTeamAndPeriod(checked.events.events, kind, selection), checked.events);
}

export function settleVerifiedTeamGoalsOverUnder(
  reconciliation: GoalEventReconciliation, team: GoalScoringSide, period: TeamGoalCountPeriod,
  line: number, side: OverUnderSide
): VerifiedGoalSettlement {
  const checked = verifiedEvents(reconciliation);
  if (!checked.ok) return checked.result;
  return finish(settleTeamGoalsOverUnder(checked.events.events, team, period, line, side), checked.events);
}

export function settleVerifiedTeamToScore(
  reconciliation: GoalEventReconciliation, team: GoalScoringSide, period: TeamGoalCountPeriod,
  selection: YesNoSelection
): VerifiedGoalSettlement {
  const checked = verifiedEvents(reconciliation);
  if (!checked.ok) return checked.result;
  return finish(settleTeamToScore(checked.events.events, team, period, selection), checked.events);
}

/** A clean-sheet result is accepted only from reconciled official goal events. */
export function settleVerifiedTeamCleanSheet(
  reconciliation: GoalEventReconciliation, team: GoalScoringSide, period: TeamGoalCountPeriod,
  selection: YesNoSelection
): VerifiedGoalSettlement {
  const checked = verifiedEvents(reconciliation);
  if (!checked.ok) return checked.result;
  return finish(settleTeamCleanSheet(checked.events.events, team, period, selection), checked.events);
}


/** First/second-half team goal patterns are settled in fixed chronological order. */
export function settleVerifiedTeamHalfGoalPattern(
  reconciliation: GoalEventReconciliation, team: GoalScoringSide, metric: TeamHalfGoalMetric,
  selection: TeamHalfGoalPattern
): VerifiedGoalSettlement {
  const checked = verifiedEvents(reconciliation);
  if (!checked.ok) return checked.result;
  return finish(settleTeamHalfGoalPattern(checked.events.events, team, metric, selection), checked.events);
}

/** Team goal bands use exact buckets; 4_plus means four or more goals. */
export function settleVerifiedTeamGoalBand(
  reconciliation: GoalEventReconciliation, team: GoalScoringSide, period: TeamGoalCountPeriod,
  selection: TeamGoalBand
): VerifiedGoalSettlement {
  const checked = verifiedEvents(reconciliation);
  if (!checked.ok) return checked.result;
  return finish(settleTeamGoalBand(checked.events.events, team, period, selection), checked.events);
}
