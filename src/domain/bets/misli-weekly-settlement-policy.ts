export type MisliWeeklyStatus =
  | "all_fixtures_completed"
  | "at_least_one_postponed"
  | "at_least_one_cancelled"
  | "at_least_one_not_completed_in_scheduled_period";

export type MisliWeeklySettlementDecision =
  | {status:"wait"; reason:string}
  | {status:"void_at_1_00"; reason:string}
  | {status:"settle_determined_selection"; reason:string; period:"scheduled_normal_time"}
  | {status:"normal_completion_settlement"; reason:string; period:"scheduled_normal_time"}
  | {status:"blocked"; reason:string};

export interface MisliWeeklySettlementInput {
  /** Only use after the market is confirmed as a Misli weekly special market. */
  productScope:"confirmed_weekly_special"|"single_match"|"unknown";
  weeklyStatus:MisliWeeklyStatus;
  /** True only when this exact selection's outcome is already final and cannot change. */
  selectionOutcomeDetermined?:boolean|null;
}

/**
 * Misli's published weekly special-market rule: if any covered fixture is
 * postponed, cancelled or not completed in its scheduled period, unresolved
 * selections are void at 1.00. This rule must never be applied to single-match
 * markets. These weekly markets exclude extra time and penalty shoot-outs.
 */
export function decideMisliWeeklySettlement(input:MisliWeeklySettlementInput):MisliWeeklySettlementDecision {
  if(input.productScope!=="confirmed_weekly_special") {
    return {status:"blocked",reason:"This rule applies only to a confirmed Misli weekly special market"};
  }
  if(input.weeklyStatus==="all_fixtures_completed") {
    return {
      status:"normal_completion_settlement",
      reason:"All covered fixtures completed; settle using the published weekly-market result definition",
      period:"scheduled_normal_time"
    };
  }
  if(input.weeklyStatus==="at_least_one_postponed"||input.weeklyStatus==="at_least_one_cancelled"||input.weeklyStatus==="at_least_one_not_completed_in_scheduled_period") {
    if(input.selectionOutcomeDetermined===true) {
      return {
        status:"settle_determined_selection",
        reason:"The selection outcome was already determined; only unresolved weekly selections are voided",
        period:"scheduled_normal_time"
      };
    }
    if(input.selectionOutcomeDetermined===false) {
      return {status:"void_at_1_00",reason:"A covered fixture was postponed, cancelled or not completed in its scheduled period"};
    }
    return {status:"blocked",reason:"Selection finality is unknown; do not infer whether it is unresolved"};
  }
  return {status:"blocked",reason:"Unsupported weekly-market event state"};
}
