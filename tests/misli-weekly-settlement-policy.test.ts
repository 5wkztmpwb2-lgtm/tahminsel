import {describe,expect,it} from "vitest";
import {decideMisliWeeklySettlement} from "../src/domain/bets/index.js";

const base={productScope:"confirmed_weekly_special" as const};

describe("Misli weekly special-market settlement policy",()=>{
 it("blocks single-match and unknown product scopes",()=>{
  expect(decideMisliWeeklySettlement({...base,productScope:"single_match",weeklyStatus:"at_least_one_postponed",selectionOutcomeDetermined:false}).status).toBe("blocked");
  expect(decideMisliWeeklySettlement({...base,productScope:"unknown",weeklyStatus:"at_least_one_cancelled",selectionOutcomeDetermined:false}).status).toBe("blocked");
 });
 it("settles normally only after the weekly fixtures complete",()=>{
  const result=decideMisliWeeklySettlement({...base,weeklyStatus:"all_fixtures_completed"});
  expect(result.status).toBe("normal_completion_settlement");
  if(result.status==="normal_completion_settlement") expect(result.period).toBe("scheduled_normal_time");
 });
 it("voids unresolved selections when a covered fixture is postponed, cancelled or not completed in time",()=>{
  for(const weeklyStatus of ["at_least_one_postponed","at_least_one_cancelled","at_least_one_not_completed_in_scheduled_period"] as const) {
   expect(decideMisliWeeklySettlement({...base,weeklyStatus,selectionOutcomeDetermined:false}).status).toBe("void_at_1_00");
  }
 });
 it("preserves already determined selections but blocks unknown finality",()=>{
  const determined=decideMisliWeeklySettlement({...base,weeklyStatus:"at_least_one_postponed",selectionOutcomeDetermined:true});
  expect(determined.status).toBe("settle_determined_selection");
  if(determined.status==="settle_determined_selection") expect(determined.period).toBe("scheduled_normal_time");
  expect(decideMisliWeeklySettlement({...base,weeklyStatus:"at_least_one_cancelled"}).status).toBe("blocked");
 });
});
