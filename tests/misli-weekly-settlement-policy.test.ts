import {describe,expect,it} from "vitest";
import {decideMisliWeeklySettlement} from "../src/domain/bets/index.js";

const base={productScope:"confirmed_weekly_special" as const};

describe("Misli weekly special-market settlement policy",()=>{
 it("blocks single-match and unknown product scopes",()=>{
  expect(decideMisliWeeklySettlement({...base,productScope:"single_match",eventState:"postponed",selectionOutcomeDetermined:false}).status).toBe("blocked");
  expect(decideMisliWeeklySettlement({...base,productScope:"unknown",eventState:"cancelled",selectionOutcomeDetermined:false}).status).toBe("blocked");
 });
 it("settles normally only after the weekly fixtures complete",()=>{
  const result=decideMisliWeeklySettlement({...base,eventState:"completed"});
  expect(result.status).toBe("normal_completion_settlement");
  if(result.status==="normal_completion_settlement") expect(result.period).toBe("scheduled_normal_time");
 });
 it("voids unresolved selections when a covered fixture is postponed, cancelled or not completed in time",()=>{
  for(const eventState of ["postponed","cancelled","not_completed_in_scheduled_period"] as const) {
   expect(decideMisliWeeklySettlement({...base,eventState,selectionOutcomeDetermined:false}).status).toBe("void_at_1_00");
  }
 });
 it("preserves already determined selections but blocks unknown finality",()=>{
  const determined=decideMisliWeeklySettlement({...base,eventState:"postponed",selectionOutcomeDetermined:true});
  expect(determined.status).toBe("settle_determined_selection");
  if(determined.status==="settle_determined_selection") expect(determined.period).toBe("scheduled_normal_time");
  expect(decideMisliWeeklySettlement({...base,eventState:"cancelled"}).status).toBe("blocked");
 });
});
