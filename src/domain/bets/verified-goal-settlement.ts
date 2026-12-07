import type { GoalEventReconciliation } from "./goal-event-reconciliation.js";
import {
  settleFirstOrLastGoalTeam,
  settleFirstOrLastGoalTeamAndPeriod,
  settleTeamGoalsOverUnder,
  settleTotalGoalsOverUnder,
  settleTeamToScore,
  settleTeamCleanSheet,
  settleTeamHalfGoalPattern,
  settleTeamGoalBand,
  settleGoalInAddedTime,
  settleGoalInMinuteRange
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
  TeamGoalBand,
  GoalAddedTimePeriod,
  GoalTimeSelection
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

/** Both-halves total goals require each half to clear its own official European line. */
export function settleVerifiedBothHalvesGoalsOverUnder(
  reconciliation: GoalEventReconciliation,
  firstHalfLine: number,
  secondHalfLine: number,
  side: OverUnderSide,
  selection: YesNoSelection
): VerifiedGoalSettlement {
  const checked = verifiedEvents(reconciliation);
  if (!checked.ok) return checked.result;
  if (selection !== "yes" && selection !== "no") {
    return { status: "blocked", cause: "invalid", reason: "Unknown yes/no selection", sourceIds: checked.events.sourceIds };
  }
  const first = settleTotalGoalsOverUnder(checked.events.events, "first_half", firstHalfLine, side);
  const second = settleTotalGoalsOverUnder(checked.events.events, "second_half", secondHalfLine, side);
  if (first.status === "invalid") return finish(first, checked.events);
  if (second.status === "invalid") return finish(second, checked.events);
  const bothHalvesWin = first.outcome === "win" && second.outcome === "win";
  const outcome = selection === "yes"
    ? (bothHalvesWin ? "win" : "loss")
    : (bothHalvesWin ? "loss" : "win");
  return finish({ status: "settled", outcome }, checked.events);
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


/** Yes means the selected team scores in both halves; no means at least one half is scoreless for that team. */
export function settleVerifiedTeamScoresBothHalves(
  reconciliation: GoalEventReconciliation, team: GoalScoringSide, selection: YesNoSelection
): VerifiedGoalSettlement {
  const checked = verifiedEvents(reconciliation);
  if (!checked.ok) return checked.result;
  if (selection !== "yes" && selection !== "no") {
    return { status: "blocked", cause: "invalid", reason: "Unknown yes/no selection", sourceIds: checked.events.sourceIds };
  }
  const bothHalves = settleTeamHalfGoalPattern(checked.events.events, team, "scored", "yes_yes");
  if (bothHalves.status === "invalid") return finish(bothHalves, checked.events);
  const result = selection === "yes"
    ? bothHalves
    : { status: "settled" as const, outcome: bothHalves.outcome === "win" ? "loss" as const : "win" as const };
  return finish(result, checked.events);
}


/** Added-time goals require an explicit 45+N or 90+N timestamp in accepted official events. */
export function settleVerifiedGoalInAddedTime(
  reconciliation: GoalEventReconciliation, period: GoalAddedTimePeriod, selection: YesNoSelection
): VerifiedGoalSettlement {
  const checked = verifiedEvents(reconciliation);
  if (!checked.ok) return checked.result;
  return finish(settleGoalInAddedTime(checked.events.events, period, selection), checked.events);
}


/** Settles a bulletin-provided inclusive minute interval against accepted official goal events. */
export function settleVerifiedGoalInMinuteRange(
  reconciliation: GoalEventReconciliation, startMinute: number, endMinute: number,
  selection: GoalTimeSelection
): VerifiedGoalSettlement {
  const checked = verifiedEvents(reconciliation);
  if (!checked.ok) return checked.result;
  return finish(settleGoalInMinuteRange(checked.events.events, startMinute, endMinute, selection), checked.events);
}
