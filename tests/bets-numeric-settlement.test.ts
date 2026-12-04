import {describe,expect,it} from "vitest";
import {calculateCardPoints,settleEuropeanOverUnder} from "../src/domain/bets/index.js";
describe("European over/under settlement",()=>{
 it("settles half-point lines without push",()=>{expect(settleEuropeanOverUnder(3,2.5,"over")).toEqual({status:"settled",outcome:"win"});expect(settleEuropeanOverUnder(2,2.5,"over")).toEqual({status:"settled",outcome:"loss"});expect(settleEuropeanOverUnder(2,2.5,"under")).toEqual({status:"settled",outcome:"win"});});
 it("rejects quarter lines and invalid totals",()=>{expect(settleEuropeanOverUnder(3,2.25,"over").status).toBe("invalid");expect(settleEuropeanOverUnder(-1,2.5,"over").status).toBe("invalid");});
});
describe("operator-configured card points",()=>{
 it("uses explicit policy rather than assuming universal card scoring",()=>expect(calculateCardPoints([
  {id:"a",type:"yellow",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
  {id:"b",type:"direct_red",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
  {id:"c",type:"second_yellow_red",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false}
 ],{yellow:1,directRed:2,secondYellowRed:3})).toBe(6));
 it("excludes post-match cards and non-participant cards",()=>expect(calculateCardPoints([
  {id:"a",type:"yellow",isPlayingParticipant:false,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
  {id:"b",type:"yellow",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:true}
 ],{yellow:1,directRed:2,secondYellowRed:3})).toBe(0));
});
