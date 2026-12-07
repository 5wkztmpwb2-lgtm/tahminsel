import {describe,expect,it} from "vitest";
import type {CardEvent} from "../src/domain/bets/numeric-settlement.js";
import {arePassCountsConsistent,settlePassesOverUnder,settlePossessionOverUnder,settleThrowInsOverUnder,calculateGoalMethodCount,settleOddEven,settleVarEventOccurred,settleGoalInMinuteRange,settleFirstOrLastGoalTeam,settleFirstOrLastGoalTeamAndPeriod,settleFirstGoalTeam,settleLastGoalTeam,settlePenaltyOccurs,settleTeamGoalsOverUnder,settleTeamGoalBand,settleTeamToScore,settleTeamCleanSheet,settleTeamHalfGoalPattern} from "../src/domain/bets/index.js";
import {calculateCardCount,calculateCardCountForPeriod,calculateCardPoints,calculateCardPointsForPeriod,isValidCardPointPolicy,NESINE_CARD_COUNT_POLICY,settleEuropeanOverUnder,settleEuropeanHandicapResult,settleFirstHalfFoulsCommittedOverUnder,settleSecondHalfFoulsCommittedOverUnder,settleFullTimeFoulsCommittedOverUnder,settleFirstHalfFoulsWonOverUnder,settleSecondHalfFoulsWonOverUnder,settleFullTimeFoulsWonOverUnder,settleFirstHalfShotsOverUnder,settleSecondHalfShotsOverUnder,settleFullTimeShotsOverUnder,settleFirstHalfShotsOnTargetOverUnder,settleSecondHalfShotsOnTargetOverUnder,settleFullTimeShotsOnTargetOverUnder,settleFirstHalfOffsidesOverUnder,settleFullTimeOffsidesOverUnder,settleSecondHalfOffsidesOverUnder,settleFirstHalfCornersOverUnder,settleFullTimeCornersOverUnder,settleSecondHalfCornersOverUnder,settleTotalCornersRange,settleFirstHalfCornersRange,settleMostCornersTeam,settleFirstCornerTeam,settleRedCardOccurs,settleTotalGoalsRange,settleVerifiedNesineCardCountOverUnder,settleVerifiedNesineTeamCardCountOverUnder,settleVerifiedNesineMostCardsTeam,reconcileCardEventFeeds} from "../src/domain/bets/index.js";
describe("European over/under settlement",()=>{
 it("settles half-point lines without push",()=>{expect(settleEuropeanOverUnder(3,2.5,"over")).toEqual({status:"settled",outcome:"win"});expect(settleEuropeanOverUnder(2,2.5,"over")).toEqual({status:"settled",outcome:"loss"});expect(settleEuropeanOverUnder(2,2.5,"under")).toEqual({status:"settled",outcome:"win"});});
 it("rejects quarter, integer, negative lines and invalid totals",()=>{expect(settleEuropeanOverUnder(3,2.25,"over").status).toBe("invalid");expect(settleEuropeanOverUnder(3,2,"over").status).toBe("invalid");expect(settleEuropeanOverUnder(3,-0.5,"over").status).toBe("invalid");expect(settleEuropeanOverUnder(-1,2.5,"over").status).toBe("invalid");});
 it("handles first-half and second-half totals as independent inputs",()=>{expect(settleEuropeanOverUnder(1,0.5,"over")).toEqual({status:"settled",outcome:"win"});expect(settleEuropeanOverUnder(0,0.5,"under")).toEqual({status:"settled",outcome:"win"});});
});

describe("European football handicap result settlement",()=>{
 it("settles 1/X/2 using the accepted signed home handicap",()=>{
  expect(settleEuropeanHandicapResult(2,1,-1)).toEqual({status:"settled",winningSelectionId:"X"});
  expect(settleEuropeanHandicapResult(2,1,-0.5)).toEqual({status:"settled",winningSelectionId:"1"});
  expect(settleEuropeanHandicapResult(1,2,1)).toEqual({status:"settled",winningSelectionId:"X"});
  expect(settleEuropeanHandicapResult(1,2,0.5)).toEqual({status:"settled",winningSelectionId:"2"});
 });
 it("rejects quarter handicaps and invalid score snapshots",()=>{
  expect(settleEuropeanHandicapResult(2,1,0.25).status).toBe("invalid");
  expect(settleEuropeanHandicapResult(-1,1,0.5).status).toBe("invalid");
  expect(settleEuropeanHandicapResult(2,1,Number.NaN).status).toBe("invalid");
 });
});

describe("period-specific corner over/under settlement",()=>{
 it("settles the team with the most corners and ties",()=>{
  expect(settleMostCornersTeam({metric:"corners",home:8,away:5})).toEqual({status:"settled",winningSelectionId:"1"});
  expect(settleMostCornersTeam({metric:"corners",home:4,away:7})).toEqual({status:"settled",winningSelectionId:"2"});
  expect(settleMostCornersTeam({metric:"corners",home:6,away:6})).toEqual({status:"settled",winningSelectionId:"X"});
  expect(settleMostCornersTeam(null as never).status).toBe("invalid");
 });
 it("settles first corner team from strict event chronology and no-corner cases",()=>{
  const events=[{id:"c1",team:"away" as const,period:"first_half" as const,matchMinute:12,sequence:1,occurredDuringMarketPeriod:true,afterFinalWhistle:false},{id:"c2",team:"home" as const,period:"first_half" as const,matchMinute:12,sequence:2,occurredDuringMarketPeriod:true,afterFinalWhistle:false}];
  expect(settleFirstCornerTeam(events)).toEqual({status:"settled",winningSelectionId:"2"});
  expect(settleFirstCornerTeam([])).toEqual({status:"settled",winningSelectionId:"none"});
  expect(settleFirstCornerTeam([{...events[0]!,afterFinalWhistle:true}])).toEqual({status:"settled",winningSelectionId:"none"});
  expect(settleFirstCornerTeam([events[0]!,{...events[0]!,id:"c3"}]).status).toBe("invalid");
  expect(settleFirstCornerTeam(null as never).status).toBe("invalid");
 });
 it("settles total and first-half corner range buckets",()=>{
  const fullCases:readonly [number,string][]=[[0,"0-8"],[8,"0-8"],[9,"9-11"],[11,"9-11"],[12,"12-plus"],[18,"12-plus"]];
  for(const [total,expected] of fullCases) expect(settleTotalCornersRange({metric:"corners",firstHalf:0,fullTime:total})).toEqual({status:"settled",winningSelectionId:expected});
  const halfCases:readonly [number,string][]=[[0,"0-4"],[4,"0-4"],[5,"5-6"],[6,"5-6"],[7,"7-plus"],[10,"7-plus"]];
  for(const [total,expected] of halfCases) expect(settleFirstHalfCornersRange({metric:"corners",firstHalf:total,fullTime:total})).toEqual({status:"settled",winningSelectionId:expected});
  expect(settleTotalCornersRange(null as never).status).toBe("invalid");
  expect(settleFirstHalfCornersRange({metric:"corners",firstHalf:7,fullTime:6}).status).toBe("invalid");
 });

 const s={metric:"corners" as const,firstHalf:4,fullTime:7};
 it("keeps first-half, second-half and full-time corner counts separate",()=>{
  expect(settleFirstHalfCornersOverUnder(s,3.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleSecondHalfCornersOverUnder(s,2.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleSecondHalfCornersOverUnder(s,3.5,"over")).toEqual({status:"settled",outcome:"loss"});
  expect(settleFullTimeCornersOverUnder(s,6.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleFullTimeCornersOverUnder(s,7.5,"under")).toEqual({status:"settled",outcome:"win"});
 });
 it("rejects negative, fractional or inconsistent corner counts",()=>{
  expect(settleFirstHalfCornersOverUnder({metric:"corners",firstHalf:-1,fullTime:2},0.5,"over").status).toBe("invalid");
  expect(settleSecondHalfCornersOverUnder({metric:"corners",firstHalf:2.5,fullTime:4},0.5,"over").status).toBe("invalid");
  expect(settleFullTimeCornersOverUnder({metric:"corners",firstHalf:5,fullTime:4},0.5,"over").status).toBe("invalid");
 });
});

describe("total goals range",()=>{
 it.each([[0,0,"0-1"],[0,1,"0-1"],[1,1,"2-3"],[2,1,"2-3"],[3,2,"4-5"],[3,3,"6-plus"],[4,3,"6-plus"]] as const)("maps %i-%i to %s", (home,away,expected)=>expect(settleTotalGoalsRange(home,away)).toEqual({status:"settled",winningSelectionId:expected}));
 it.each([[0,2,"2-3"],[0,3,"2-3"],[2,2,"4-5"],[1,4,"4-5"],[0,6,"6-plus"],[5,1,"6-plus"]] as const)("checks exact range boundary %i-%i => %s",(home,away,expected)=>{
  expect(settleTotalGoalsRange(home,away)).toEqual({status:"settled",winningSelectionId:expected});
 });
 it("rejects fractional, non-finite and negative scores",()=>{
  expect(settleTotalGoalsRange(1.5,2).status).toBe("invalid");
  expect(settleTotalGoalsRange(Number.NaN,2).status).toBe("invalid");
  expect(settleTotalGoalsRange(Number.POSITIVE_INFINITY,2).status).toBe("invalid");
  expect(settleTotalGoalsRange(1,-1).status).toBe("invalid");
 });
 it("rejects invalid score values",()=>expect(settleTotalGoalsRange(-1,2).status).toBe("invalid"));
});
describe("period-specific fouls settlement",()=>{
 const committed={metric:"fouls_committed" as const,firstHalf:7,fullTime:13};
 const won={metric:"fouls_won" as const,firstHalf:6,fullTime:11};
 it("settles committed fouls independently by period",()=>{
  expect(settleFirstHalfFoulsCommittedOverUnder(committed,6.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleSecondHalfFoulsCommittedOverUnder(committed,6.5,"over")).toEqual({status:"settled",outcome:"loss"});
  expect(settleFullTimeFoulsCommittedOverUnder(committed,12.5,"over")).toEqual({status:"settled",outcome:"win"});
 });
 it("settles fouls won separately from fouls committed",()=>{
  expect(settleFirstHalfFoulsWonOverUnder(won,5.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleSecondHalfFoulsWonOverUnder(won,4.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleFullTimeFoulsWonOverUnder(won,10.5,"over")).toEqual({status:"settled",outcome:"win"});
 });
 it("rejects invalid counts and cross-metric inputs",()=>{
  expect(settleFirstHalfFoulsCommittedOverUnder({metric:"fouls_committed",firstHalf:-1,fullTime:4},0.5,"over").status).toBe("invalid");
  expect(settleFullTimeFoulsCommittedOverUnder(won as never,0.5,"over").status).toBe("invalid");
  expect(settleFullTimeFoulsWonOverUnder(committed as never,0.5,"over").status).toBe("invalid");
 });
});

describe("period-specific shots and shots-on-target settlement",()=>{
 const totalShots={metric:"shots" as const,firstHalf:8,fullTime:15};
 const shotsOnTarget={metric:"shots_on_target" as const,firstHalf:3,fullTime:6};
 it("settles total shots independently for each period",()=>{
  expect(settleFirstHalfShotsOverUnder(totalShots,7.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleSecondHalfShotsOverUnder(totalShots,6.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleSecondHalfShotsOverUnder(totalShots,7.5,"over")).toEqual({status:"settled",outcome:"loss"});
  expect(settleFullTimeShotsOverUnder(totalShots,14.5,"over")).toEqual({status:"settled",outcome:"win"});
 });
 it("settles shots on target using its own separate counts",()=>{
  expect(settleFirstHalfShotsOnTargetOverUnder(shotsOnTarget,2.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleSecondHalfShotsOnTargetOverUnder(shotsOnTarget,2.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleFullTimeShotsOnTargetOverUnder(shotsOnTarget,5.5,"over")).toEqual({status:"settled",outcome:"win"});
 });
 it("rejects invalid or inconsistent shot snapshots",()=>{
  expect(settleFirstHalfShotsOverUnder({metric:"shots" as const,firstHalf:-1,fullTime:4},0.5,"over").status).toBe("invalid");
  expect(settleSecondHalfShotsOverUnder({metric:"shots" as const,firstHalf:4.5,fullTime:8},0.5,"over").status).toBe("invalid");
  expect(settleFullTimeShotsOnTargetOverUnder({metric:"shots_on_target" as const,firstHalf:7,fullTime:6},0.5,"over").status).toBe("invalid");
 });
});

describe("period-specific offside over/under settlement",()=>{
 const s={firstHalf:2,fullTime:5};
 it("keeps first-half, second-half and full-time offside counts separate",()=>{
  expect(settleFirstHalfOffsidesOverUnder(s,1.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleSecondHalfOffsidesOverUnder(s,2.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleSecondHalfOffsidesOverUnder(s,3.5,"over")).toEqual({status:"settled",outcome:"loss"});
  expect(settleFullTimeOffsidesOverUnder(s,4.5,"over")).toEqual({status:"settled",outcome:"win"});
 });
 it("fails closed when an offside snapshot is missing or malformed",()=>{
  expect(settleFirstHalfOffsidesOverUnder(null as never,0.5,"over").status).toBe("invalid");
  expect(settleSecondHalfOffsidesOverUnder(undefined as never,0.5,"over").status).toBe("invalid");
  expect(settleFullTimeOffsidesOverUnder({firstHalf:1} as never,0.5,"over").status).toBe("invalid");
 });
 it("rejects negative, fractional or inconsistent offside counts",()=>{
  expect(settleFirstHalfOffsidesOverUnder({firstHalf:-1,fullTime:2},0.5,"over").status).toBe("invalid");
  expect(settleSecondHalfOffsidesOverUnder({firstHalf:2.5,fullTime:4},0.5,"over").status).toBe("invalid");
  expect(settleFullTimeOffsidesOverUnder({firstHalf:5,fullTime:4},0.5,"over").status).toBe("invalid");
 });
});

describe("card counts and card point policy",()=>{
 const events:CardEvent[]=[
  {id:"y1",type:"yellow" as const,period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
  {id:"r1",type:"direct_red" as const,period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
  {id:"s1",type:"second_yellow_red" as const,period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
  {id:"late",type:"yellow" as const,period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:true},
  {id:"staff",type:"yellow" as const,period:"first_half",isPlayingParticipant:false,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
  {id:"outside",type:"yellow" as const,period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:false,afterFinalWhistle:false},
 ];
 it("settles red-card occurrence for direct and second-yellow reds only",()=>{
  const base={period:"first_half" as const,isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false};
  expect(settleRedCardOccurs([{id:"y",type:"yellow",...base}])).toEqual({status:"settled",winningSelectionId:"no"});
  expect(settleRedCardOccurs([{id:"r",type:"direct_red",...base}])).toEqual({status:"settled",winningSelectionId:"yes"});
  expect(settleRedCardOccurs([{id:"s",type:"second_yellow_red",...base}])).toEqual({status:"settled",winningSelectionId:"yes"});
  expect(settleRedCardOccurs([{id:"late",type:"direct_red",...base,afterFinalWhistle:true}])).toEqual({status:"settled",winningSelectionId:"no"});
  expect(settleRedCardOccurs([{id:"staff",type:"direct_red",...base,isPlayingParticipant:false}])).toEqual({status:"settled",winningSelectionId:"no"});
  expect(settleRedCardOccurs([{id:"r",type:"direct_red",...base},{id:"r",type:"direct_red",...base}]).status).toBe("invalid");
 });
 it("counts distinct eligible card events, not card points",()=>expect(calculateCardCount(events)).toBe(3));
 it("separates first-half cards from full-time cards",()=>{
  const split=[
   {id:"h1",type:"yellow" as const,period:"first_half" as const,isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
   {id:"h2",type:"direct_red" as const,period:"first_half" as const,isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
   {id:"s1",type:"yellow" as const,period:"second_half" as const,isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false}
  ];
  expect(calculateCardCountForPeriod(split,"first_half")).toBe(2);
  expect(calculateCardCountForPeriod(split,"second_half")).toBe(1);
  expect(calculateCardCountForPeriod(split,"full_time")).toBe(3);
  expect(calculateCardPointsForPeriod(split,{yellow:1,directRed:2,secondYellowRed:3},"first_half")).toBe(3);
  expect(calculateCardPointsForPeriod(split,{yellow:1,directRed:2,secondYellowRed:3},"full_time")).toBe(4);
 });

 it("validates operator card-point policies",()=>{
  expect(isValidCardPointPolicy({yellow:1,directRed:2,secondYellowRed:3})).toBe(true);
  expect(isValidCardPointPolicy({yellow:1,directRed:-1,secondYellowRed:3})).toBe(false);
  expect(isValidCardPointPolicy({yellow:1,directRed:Number.NaN,secondYellowRed:3})).toBe(false);
  expect(calculateCardPoints(events,{yellow:1,directRed:-1,secondYellowRed:3})).toBe(Number.NaN);
 });
});
describe("operator-configured card points",()=>{
 it("uses explicit policy rather than assuming universal card scoring",()=>expect(calculateCardPoints([
  {id:"a",type:"yellow",period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
  {id:"b",type:"direct_red",period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
  {id:"c",type:"second_yellow_red",period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false}
 ],{yellow:1,directRed:2,secondYellowRed:3})).toBe(6));
 it("excludes post-match cards and non-participant cards",()=>expect(calculateCardPoints([
  {id:"a",type:"yellow",period:"first_half",isPlayingParticipant:false,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
  {id:"b",type:"yellow",period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:true}
 ],{yellow:1,directRed:2,secondYellowRed:3})).toBe(0));
});


describe("period-specific pass settlement",()=>{
 const attempted={metric:"passes_attempted" as const,firstHalf:100,fullTime:220};
 const completed={metric:"passes_completed" as const,firstHalf:82,fullTime:185};
 const failed={metric:"passes_failed" as const,firstHalf:18,fullTime:35};
 it("settles attempted, completed and failed passes separately by period",()=>{
  expect(settlePassesOverUnder(attempted,"first_half",99.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settlePassesOverUnder(completed,"second_half",102.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settlePassesOverUnder(failed,"full_time",34.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settlePassesOverUnder(failed,"second_half",17.5,"over")).toEqual({status:"settled",outcome:"loss"});
 });
 it("checks completed plus failed equals attempted in each period",()=>{
  expect(arePassCountsConsistent(attempted,completed,failed)).toBe(true);
  expect(arePassCountsConsistent(attempted,completed,{...failed,fullTime:34})).toBe(false);
  expect(arePassCountsConsistent(attempted,failed,completed)).toBe(false);
 });
 it("rejects invalid pass counts",()=>{
  expect(settlePassesOverUnder({...attempted,firstHalf:-1},"first_half",0.5,"over").status).toBe("invalid");
  expect(settlePassesOverUnder({...completed,fullTime:80},"full_time",0.5,"over").status).toBe("invalid");
 });
});


describe("period-specific possession percentage settlement",()=>{
 const s={
  firstHalf:{home:56.5,away:43.5},
  secondHalf:{home:48.5,away:51.5},
  fullTime:{home:52.5,away:47.5}
 };
 it("settles possession using the requested team and period percentages",()=>{
  expect(settlePossessionOverUnder(s,"first_half","home",55.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settlePossessionOverUnder(s,"second_half","away",50.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settlePossessionOverUnder(s,"full_time","home",52.5,"under")).toEqual({status:"settled",outcome:"push"});
 });
 it("accepts decimal percentages and rejects invalid or inconsistent pairs",()=>{
  expect(settlePossessionOverUnder({...s,firstHalf:{home:55.25,away:44.75}},"first_half","home",55.5,"under").status).toBe("settled");
  expect(settlePossessionOverUnder({...s,firstHalf:{home:105,away:-5}},"first_half","home",50.5,"over").status).toBe("invalid");
  expect(settlePossessionOverUnder({...s,secondHalf:{home:60,away:45}},"second_half","home",50.5,"over").status).toBe("invalid");
  expect(settlePossessionOverUnder(s,"full_time","home",100.5,"over").status).toBe("invalid");
 });
});



describe("period-specific throw-in settlement",()=>{
 const s={metric:"throw_ins" as const,firstHalf:14,fullTime:29};
 it("settles first-half, second-half and full-time throw-ins separately",()=>{
  expect(settleThrowInsOverUnder(s,"first_half",13.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleThrowInsOverUnder(s,"second_half",14.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleThrowInsOverUnder(s,"second_half",15.5,"over")).toEqual({status:"settled",outcome:"loss"});
  expect(settleThrowInsOverUnder(s,"full_time",28.5,"over")).toEqual({status:"settled",outcome:"win"});
 });
 it("rejects invalid counts and cross-metric inputs",()=>{
  expect(settleThrowInsOverUnder({...s,firstHalf:-1},"first_half",0.5,"over").status).toBe("invalid");
  expect(settleThrowInsOverUnder({...s,fullTime:12},"full_time",0.5,"over").status).toBe("invalid");
  expect(settleThrowInsOverUnder({...s,metric:"corners" as "throw_ins"},"full_time",0.5,"over").status).toBe("invalid");
 });
});


describe("first goal team and penalty occurrence",()=>{
 it("settles the first scoring team and no-goal outcome from goal chronology",()=>{
  const events=[{goalId:"g1",scoringSide:"away" as const,matchMinute:12,period:"first_half" as const,sequence:1},{goalId:"g2",scoringSide:"home" as const,matchMinute:40,period:"first_half" as const,sequence:2}];
  expect(settleFirstGoalTeam(events)).toEqual({status:"settled",winningSelectionId:"2"});
  expect(settleLastGoalTeam(events)).toEqual({status:"settled",winningSelectionId:"1"});
  expect(settleFirstGoalTeam([])).toEqual({status:"settled",winningSelectionId:"none"});
  expect(settleLastGoalTeam([])).toEqual({status:"settled",winningSelectionId:"none"});
  expect(settleFirstGoalTeam(null as never).status).toBe("invalid");
  expect(settleLastGoalTeam(null as never).status).toBe("invalid");
 });
 it("settles penalty occurrence when awarded, even if the penalty is missed",()=>{
  expect(settlePenaltyOccurs([{id:"p1",period:"first_half",awarded:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false}])).toEqual({status:"settled",winningSelectionId:"yes"});
  expect(settlePenaltyOccurs([{id:"p2",period:"second_half",awarded:false,occurredDuringMarketPeriod:true,afterFinalWhistle:false}])).toEqual({status:"settled",winningSelectionId:"no"});
  expect(settlePenaltyOccurs([{id:"p3",period:"second_half",awarded:true,occurredDuringMarketPeriod:true,afterFinalWhistle:true}])).toEqual({status:"settled",winningSelectionId:"no"});
  expect(settlePenaltyOccurs([])).toEqual({status:"settled",winningSelectionId:"no"});
  expect(settlePenaltyOccurs(null as never).status).toBe("invalid");
  expect(settlePenaltyOccurs([{id:"p1",period:"first_half",awarded:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false},{id:"p1",period:"first_half",awarded:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false}]).status).toBe("invalid");
 });
});
describe("goal method event classification",()=>{
 const events=[
  {goalId:"g1",method:"header" as const,period:"first_half" as const},
  {goalId:"g2",method:"right_foot" as const,period:"second_half" as const},
  {goalId:"g3",method:"own_goal" as const,period:"second_half" as const},
  {goalId:"g1",method:"header" as const,period:"first_half" as const}
 ];
 it("counts canonical goal methods separately by half and full time",()=>{
  expect(calculateGoalMethodCount(events,"header","first_half")).toBe(1);
  expect(calculateGoalMethodCount(events,"right_foot","second_half")).toBe(1);
  expect(calculateGoalMethodCount(events,"own_goal","full_time")).toBe(1);
  expect(calculateGoalMethodCount(events,"left_foot","full_time")).toBe(0);
 });
 it("ignores duplicate goal IDs and rejects unknown method or period values",()=>{
  expect(calculateGoalMethodCount(events,"header","full_time")).toBe(1);
  expect(calculateGoalMethodCount([{goalId:"g4",method:"unknown" as "header",period:"first_half"}],"header","full_time")).toBe(Number.NaN);
  expect(calculateGoalMethodCount(events,"header","extra" as "full_time")).toBe(Number.NaN);
 });
});


describe("market-specific odd-even settlement",()=>{
 it("settles first-half goals, second-half goals and full-time corners independently",()=>{
  const goals={metric:"goals" as const,firstHalf:1,fullTime:4};
  const corners={metric:"corners" as const,firstHalf:5,fullTime:8};
  expect(settleOddEven(goals,"first_half","odd")).toEqual({status:"settled",outcome:"win"});
  expect(settleOddEven(goals,"second_half","odd")).toEqual({status:"settled",outcome:"win"});
  expect(settleOddEven(goals,"full_time","even")).toEqual({status:"settled",outcome:"win"});
  expect(settleOddEven(corners,"full_time","even")).toEqual({status:"settled",outcome:"win"});
  expect(settleOddEven(corners,"first_half","odd")).toEqual({status:"settled",outcome:"win"});
 });
 it("rejects invalid totals, cross-metric values and unknown selections",()=>{
  expect(settleOddEven({metric:"goals",firstHalf:5,fullTime:4},"full_time","even").status).toBe("invalid");
  expect(settleOddEven({metric:"shots" as "goals",firstHalf:1,fullTime:2},"full_time","even").status).toBe("invalid");
  expect(settleOddEven({metric:"goals",firstHalf:1,fullTime:2},"full_time","draw" as "even").status).toBe("invalid");
 });
});


describe("distinct VAR event settlement",()=>{
 const events=[
  {eventId:"v1",eventType:"check" as const,period:"first_half" as const},
  {eventId:"v2",eventType:"monitor_review" as const,period:"second_half" as const},
  {eventId:"v3",eventType:"decision_changed" as const,period:"second_half" as const},
  {eventId:"v2",eventType:"monitor_review" as const,period:"second_half" as const}
 ];
 it("does not treat a VAR check, monitor review and changed decision as the same event",()=>{
  expect(settleVarEventOccurred(events,"check","first_half","yes")).toEqual({status:"settled",outcome:"win"});
  expect(settleVarEventOccurred(events,"monitor_review","first_half","no")).toEqual({status:"settled",outcome:"win"});
  expect(settleVarEventOccurred(events,"decision_changed","full_time","yes")).toEqual({status:"settled",outcome:"win"});
  expect(settleVarEventOccurred(events,"monitor_review","full_time","yes")).toEqual({status:"settled",outcome:"win"});
 });
 it("rejects malformed VAR records and unknown selections",()=>{
  expect(settleVarEventOccurred([{eventId:"v4",eventType:"unknown" as "check",period:"first_half"}],"check","full_time","yes").status).toBe("invalid");
  expect(settleVarEventOccurred(events,"check","full_time","maybe" as "yes").status).toBe("invalid");
 });
});


describe("inclusive goal-minute interval settlement",()=>{
 const events=[
  {goalId:"g1",matchMinute:15,period:"first_half" as const},
  {goalId:"g2",matchMinute:45,addedTime:3,period:"first_half" as const},
  {goalId:"g3",matchMinute:46,period:"second_half" as const},
  {goalId:"g4",matchMinute:90,addedTime:5,period:"second_half" as const},
  {goalId:"g1",matchMinute:15,period:"first_half" as const}
 ];
 it("includes interval boundaries and added-time goals in their displayed base minute",()=>{
  expect(settleGoalInMinuteRange(events,1,15,"yes")).toEqual({status:"settled",outcome:"win"});
  expect(settleGoalInMinuteRange(events,16,45,"yes")).toEqual({status:"settled",outcome:"win"});
  expect(settleGoalInMinuteRange(events,46,60,"yes")).toEqual({status:"settled",outcome:"win"});
  expect(settleGoalInMinuteRange(events,61,90,"yes")).toEqual({status:"settled",outcome:"win"});
  expect(settleGoalInMinuteRange(events,16,30,"no")).toEqual({status:"settled",outcome:"win"});
 });
 it("rejects invalid intervals and inconsistent event timestamps",()=>{
  expect(settleGoalInMinuteRange(events,0,15,"yes")).toEqual({status:"settled",outcome:"win"});
  expect(settleGoalInMinuteRange(events,31,20,"yes").status).toBe("invalid");
  expect(settleGoalInMinuteRange([{goalId:"bad",matchMinute:46,period:"first_half"}],1,90,"yes").status).toBe("invalid");
  expect(settleGoalInMinuteRange([{goalId:"bad",matchMinute:45,addedTime:-1,period:"first_half"}],1,90,"yes").status).toBe("invalid");
 });
});






describe("team first/second-half goal patterns",()=>{
 const events=[
  {goalId:"h1",scoringSide:"home" as const,matchMinute:20,period:"first_half" as const,sequence:1},
  {goalId:"a2",scoringSide:"away" as const,matchMinute:55,period:"second_half" as const,sequence:2},
  {goalId:"h3",scoringSide:"home" as const,matchMinute:70,period:"second_half" as const,sequence:3}
 ];
 it("settles scoring patterns in first-half then second-half order",()=>{
  expect(settleTeamHalfGoalPattern(events,"home","scored","yes_yes")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamHalfGoalPattern(events,"away","scored","no_yes")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamHalfGoalPattern(events,"away","scored","yes_no")).toEqual({status:"settled",outcome:"loss"});
  expect(settleTeamHalfGoalPattern([],"home","scored","no_no")).toEqual({status:"settled",outcome:"win"});
 });
 it("settles conceded-goal patterns independently from scoring patterns",()=>{
  expect(settleTeamHalfGoalPattern(events,"home","conceded","no_yes")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamHalfGoalPattern(events,"away","conceded","yes_yes")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamHalfGoalPattern(events,"home","conceded","yes_yes")).toEqual({status:"settled",outcome:"loss"});
 });
 it("rejects unknown team, metric, pattern and inconsistent events",()=>{
  expect(settleTeamHalfGoalPattern(events,"draw" as "home","scored","yes_yes").status).toBe("invalid");
  expect(settleTeamHalfGoalPattern(events,"home","other" as "scored","yes_yes").status).toBe("invalid");
  expect(settleTeamHalfGoalPattern(events,"home","scored","yes_no_no" as "yes_yes").status).toBe("invalid");
  expect(settleTeamHalfGoalPattern([events[0]!,{...events[0]!,scoringSide:"away"}],"home","scored","yes_no").status).toBe("invalid");
 });
});

describe("team scoring and clean sheet settlement",()=>{
 const events=[
  {goalId:"home-1",scoringSide:"home" as const,matchMinute:22,period:"first_half" as const,sequence:1},
  {goalId:"away-1",scoringSide:"away" as const,matchMinute:58,period:"second_half" as const,sequence:2}
 ];
 it("settles team-to-score separately by team and period",()=>{
  expect(settleTeamToScore(events,"home","first_half","yes")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamToScore(events,"home","second_half","no")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamToScore(events,"away","full_time","yes")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamToScore(events,"home","full_time","no")).toEqual({status:"settled",outcome:"loss"});
  expect(settleTeamToScore([],"away","full_time","no")).toEqual({status:"settled",outcome:"win"});
 });
 it("settles clean sheets from opponent goals, not the team's own goals",()=>{
  expect(settleTeamCleanSheet(events,"home","first_half","yes")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamCleanSheet(events,"home","full_time","no")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamCleanSheet(events,"away","first_half","no")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamCleanSheet([],"away","full_time","yes")).toEqual({status:"settled",outcome:"win"});
 });
 it("rejects unknown team, period, selection and inconsistent goal events",()=>{
  expect(settleTeamToScore(events,"draw" as "home","full_time","yes").status).toBe("invalid");
  expect(settleTeamToScore(events,"home","extra" as "full_time","yes").status).toBe("invalid");
  expect(settleTeamToScore(events,"home","full_time","maybe" as "yes").status).toBe("invalid");
  expect(settleTeamCleanSheet([events[0]!,{...events[0]!,scoringSide:"away"}],"home","full_time","yes").status).toBe("invalid");
 });
});

describe("team goal band settlement",()=>{
 const events=[
  {goalId:"g1",scoringSide:"home" as const,matchMinute:10,period:"first_half" as const,sequence:1},
  {goalId:"g2",scoringSide:"home" as const,matchMinute:50,period:"second_half" as const,sequence:2},
  {goalId:"g3",scoringSide:"away" as const,matchMinute:65,period:"second_half" as const,sequence:3},
  {goalId:"g4",scoringSide:"home" as const,matchMinute:78,period:"second_half" as const,sequence:4},
  {goalId:"g5",scoringSide:"home" as const,matchMinute:88,period:"second_half" as const,sequence:5}
 ];
 it("settles exact buckets and the inclusive four-plus bucket",()=>{
  expect(settleTeamGoalBand(events,"home","first_half","1")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamGoalBand(events,"home","second_half","3")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamGoalBand(events,"home","full_time","4_plus")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamGoalBand(events,"away","full_time","0")).toEqual({status:"settled",outcome:"loss"});
  expect(settleTeamGoalBand([],"away","full_time","0")).toEqual({status:"settled",outcome:"win"});
 });
 it("rejects invalid team, period, bucket and contradictory goal data",()=>{
  expect(settleTeamGoalBand(events,"draw" as "home","full_time","1").status).toBe("invalid");
  expect(settleTeamGoalBand(events,"home","extra" as "full_time","1").status).toBe("invalid");
  expect(settleTeamGoalBand(events,"home","full_time","5" as "4_plus").status).toBe("invalid");
  expect(settleTeamGoalBand([events[0]!,{...events[0]!,scoringSide:"away"}],"home","full_time","1").status).toBe("invalid");
 });
});

describe("team-specific goal count settlement",()=>{
 const events=[
  {goalId:"h1",scoringSide:"home" as const,matchMinute:18,period:"first_half" as const,sequence:1},
  {goalId:"a1",scoringSide:"away" as const,matchMinute:42,period:"first_half" as const,sequence:2},
  {goalId:"h2",scoringSide:"home" as const,matchMinute:67,period:"second_half" as const,sequence:3},
  {goalId:"a2",scoringSide:"away" as const,matchMinute:84,period:"second_half" as const,sequence:4},
  {goalId:"h2",scoringSide:"home" as const,matchMinute:67,period:"second_half" as const,sequence:3}
 ];
 it("settles each team's first-half, second-half and full-time goals separately",()=>{
  expect(settleTeamGoalsOverUnder(events,"home","first_half",0.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamGoalsOverUnder(events,"away","first_half",1.5,"under")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamGoalsOverUnder(events,"home","second_half",0.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamGoalsOverUnder(events,"away","full_time",1.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamGoalsOverUnder(events,"home","full_time",2.5,"under")).toEqual({status:"settled",outcome:"win"});
 });
 it("rejects invalid sides, periods and conflicting duplicate goal records",()=>{
  expect(settleTeamGoalsOverUnder(events,"draw" as "home","full_time",0.5,"over").status).toBe("invalid");
  expect(settleTeamGoalsOverUnder(events,"home","extra" as "full_time",0.5,"over").status).toBe("invalid");
  expect(settleTeamGoalsOverUnder([events[0]!,{...events[0]!,scoringSide:"away"}],"home","full_time",0.5,"over").status).toBe("invalid");
 });
 it("credits own goals to the team awarded the goal by the event feed",()=>{
  const ownGoal={goalId:"og1",scoringSide:"away" as const,matchMinute:30,period:"first_half" as const,sequence:1};
  expect(settleTeamGoalsOverUnder([ownGoal],"away","first_half",0.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleTeamGoalsOverUnder([ownGoal],"home","first_half",0.5,"over")).toEqual({status:"settled",outcome:"loss"});
 });
});

describe("first and last goal scoring-team settlement",()=>{
 const events=[
  {goalId:"g2",scoringSide:"away" as const,matchMinute:90,addedTime:4,period:"second_half" as const,sequence:2},
  {goalId:"g1",scoringSide:"home" as const,matchMinute:12,period:"first_half" as const,sequence:1},
  {goalId:"g3",scoringSide:"away" as const,matchMinute:45,addedTime:2,period:"first_half" as const,sequence:3},
  {goalId:"g1",scoringSide:"home" as const,matchMinute:12,period:"first_half" as const,sequence:1}
 ];
 it("determines first and last scorers chronologically, independent of array order",()=>{
  expect(settleFirstOrLastGoalTeam(events,"first","home")).toEqual({status:"settled",outcome:"win"});
  expect(settleFirstOrLastGoalTeam(events,"last","away")).toEqual({status:"settled",outcome:"win"});
  expect(settleFirstOrLastGoalTeam(events,"first","away")).toEqual({status:"settled",outcome:"loss"});
 });
 it("settles no-goal matches and rejects ambiguous or malformed records",()=>{
  expect(settleFirstOrLastGoalTeam([],"first","no_goal")).toEqual({status:"settled",outcome:"win"});
  expect(settleFirstOrLastGoalTeam([],"last","home")).toEqual({status:"settled",outcome:"loss"});
  expect(settleFirstOrLastGoalTeam([{...events[0]!,sequence:-1}],"first","away").status).toBe("invalid");
  expect(settleFirstOrLastGoalTeam([{...events[0]!,scoringSide:"draw" as "away"}],"last","away").status).toBe("invalid");
  expect(settleFirstOrLastGoalTeam([events[1]!,{...events[1]!,scoringSide:"away"}],"first","home").status).toBe("invalid");
  expect(settleFirstOrLastGoalTeam([events[1]!,{...events[1]!,matchMinute:13}],"first","home").status).toBe("invalid");
  expect(settleFirstOrLastGoalTeam([events[0]!,{...events[1]!,sequence:events[0]!.sequence}],"last","home").status).toBe("invalid");
 });
});

describe("first and last goal team plus half settlement",()=>{
 const events=[
  {goalId:"late",scoringSide:"away" as const,matchMinute:90,addedTime:4,period:"second_half" as const,sequence:4},
  {goalId:"early",scoringSide:"home" as const,matchMinute:12,period:"first_half" as const,sequence:1},
  {goalId:"middle",scoringSide:"away" as const,matchMinute:45,addedTime:2,period:"first_half" as const,sequence:2},
  {goalId:"early",scoringSide:"home" as const,matchMinute:12,period:"first_half" as const,sequence:1}
 ];
 it("settles scorer and half together using chronology, not array order",()=>{
  expect(settleFirstOrLastGoalTeamAndPeriod(events,"first","home-first_half")).toEqual({status:"settled",outcome:"win"});
  expect(settleFirstOrLastGoalTeamAndPeriod(events,"first","away-first_half")).toEqual({status:"settled",outcome:"loss"});
  expect(settleFirstOrLastGoalTeamAndPeriod(events,"last","away-second_half")).toEqual({status:"settled",outcome:"win"});
  expect(settleFirstOrLastGoalTeamAndPeriod(events,"last","away-first_half")).toEqual({status:"settled",outcome:"loss"});
 });
 it("uses provider sequence to resolve same-minute events and retains stoppage-time ordering",()=>{
  const tied=[
   {goalId:"second",scoringSide:"away" as const,matchMinute:20,period:"first_half" as const,sequence:2},
   {goalId:"first",scoringSide:"home" as const,matchMinute:20,period:"first_half" as const,sequence:1}
  ];
  expect(settleFirstOrLastGoalTeamAndPeriod(tied,"first","home-first_half")).toEqual({status:"settled",outcome:"win"});
  expect(settleFirstOrLastGoalTeamAndPeriod(tied,"last","away-first_half")).toEqual({status:"settled",outcome:"win"});
  expect(settleFirstOrLastGoalTeamAndPeriod(events,"last","away-second_half")).toEqual({status:"settled",outcome:"win"});
 });
 it("settles no-goal matches and rejects invalid selections or event records",()=>{
  expect(settleFirstOrLastGoalTeamAndPeriod([],"first","no_goal")).toEqual({status:"settled",outcome:"win"});
  expect(settleFirstOrLastGoalTeamAndPeriod([],"last","home-first_half")).toEqual({status:"settled",outcome:"loss"});
  expect(settleFirstOrLastGoalTeamAndPeriod(events,"first","no_goal")).toEqual({status:"settled",outcome:"loss"});
  expect(settleFirstOrLastGoalTeamAndPeriod(events,"first","home" as any).status).toBe("invalid");
  expect(settleFirstOrLastGoalTeamAndPeriod([{...events[0]!,period:"first_half" as any}],"first","away-second_half").status).toBe("invalid");
  expect(settleFirstOrLastGoalTeamAndPeriod([events[0]!,{...events[0]!,matchMinute:89}],"last","away-second_half").status).toBe("invalid");
 });
});

describe("null snapshot runtime guards",()=>{
 it("returns invalid instead of throwing for null numeric snapshots",()=>{
  const nil=null as any;
  expect(settleFirstHalfCornersOverUnder(nil,0.5,"over").status).toBe("invalid");
  expect(settleFullTimeShotsOverUnder(nil,0.5,"over").status).toBe("invalid");
  expect(settleFullTimeFoulsCommittedOverUnder(nil,0.5,"over").status).toBe("invalid");
  expect(settleFullTimeFoulsWonOverUnder(nil,0.5,"over").status).toBe("invalid");
  expect(settleFullTimeOffsidesOverUnder(nil,0.5,"over").status).toBe("invalid");
  expect(settlePassesOverUnder(nil,"full_time",0.5,"over").status).toBe("invalid");
  expect(arePassCountsConsistent(nil,nil,nil)).toBe(false);
  expect(settlePossessionOverUnder(nil,"full_time","home",50.5,"over").status).toBe("invalid");
  expect(settleThrowInsOverUnder(nil,"full_time",0.5,"over").status).toBe("invalid");
  expect(settleOddEven(nil,"full_time","even").status).toBe("invalid");
 });
});

describe("null event collection guards",()=>{
 it("fails closed for null event lists and card policies",()=>{
  const nil=null as any;
  expect(calculateCardCount(nil)).toBe(Number.NaN);
  expect(calculateCardCountForPeriod(nil,"full_time")).toBe(Number.NaN);
  expect(calculateCardPoints(nil,{yellow:1,directRed:2,secondYellowRed:3})).toBe(Number.NaN);
  expect(isValidCardPointPolicy(nil)).toBe(false);
  expect(calculateGoalMethodCount(nil,"header","full_time")).toBe(Number.NaN);
  expect(settleVarEventOccurred(nil,"check","full_time","yes").status).toBe("invalid");
  expect(settleGoalInMinuteRange(nil,1,90,"yes").status).toBe("invalid");
  expect(settleTeamToScore(nil,"home","full_time","yes").status).toBe("invalid");
  expect(calculateCardCount([nil])).toBe(Number.NaN);
  expect(calculateGoalMethodCount([nil],"header","full_time")).toBe(Number.NaN);
  expect(settleVarEventOccurred([nil],"check","full_time","yes").status).toBe("invalid");
  expect(settleGoalInMinuteRange([nil],1,90,"yes").status).toBe("invalid");
  expect(settleTeamToScore([nil],"home","full_time","yes").status).toBe("invalid");
 });
});

describe("shot metric identity across periods",()=>{
 it("rejects total-shot and shots-on-target snapshots used in the wrong market",()=>{
  const total={metric:"shots",firstHalf:2,fullTime:5};
  const target={metric:"shots_on_target",firstHalf:1,fullTime:2};
  expect(settleFirstHalfShotsOverUnder(target as any,0.5,"over").status).toBe("invalid");
  expect(settleSecondHalfShotsOverUnder(target as any,0.5,"over").status).toBe("invalid");
  expect(settleFirstHalfShotsOnTargetOverUnder(total as any,0.5,"over").status).toBe("invalid");
  expect(settleSecondHalfShotsOnTargetOverUnder(total as any,0.5,"over").status).toBe("invalid");
 });
});

describe("nested snapshot and metric identity guards",()=>{
 it("rejects missing nested stat pairs and mismatched shot metrics",()=>{
  expect(settleFullTimeFoulsCommittedOverUnder({metric:"fouls_committed"} as any,0.5,"over").status).toBe("invalid");
  expect(settleFullTimeShotsOverUnder({metric:"shots_on_target",firstHalf:1,fullTime:2} as any,0.5,"over").status).toBe("invalid");
  expect(settleFullTimeShotsOnTargetOverUnder({metric:"shots",firstHalf:1,fullTime:2} as any,0.5,"over").status).toBe("invalid");
 });
});

describe("card event schema validation",()=>{
 it("rejects malformed card event types and flags",()=>{
  expect(calculateCardCount([{id:"c1",type:"mystery",period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false}] as any)).toBe(Number.NaN);
  const duplicate={id:"same",type:"yellow",period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false};
  expect(calculateCardCount([duplicate,duplicate] as any)).toBe(Number.NaN);
  expect(calculateCardCount([duplicate,{...duplicate,type:"direct_red"}] as any)).toBe(Number.NaN);
   expect(calculateCardCountForPeriod([{id:"c1",type:"yellow",period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:"false"}] as any,"first_half")).toBe(Number.NaN);
  expect(calculateCardPoints([{id:"c1",type:"yellow",period:"first_half",isPlayingParticipant:"yes",occurredDuringMarketPeriod:true,afterFinalWhistle:false}] as any,{yellow:1,directRed:2,secondYellowRed:3})).toBe(Number.NaN);
   expect(calculateCardPointsForPeriod([{id:"c1",type:"yellow",period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:"yes",afterFinalWhistle:false}] as any,{yellow:1,directRed:2,secondYellowRed:3},"first_half")).toBe(Number.NaN);
 });
});

describe("pass settlement period validation",()=>{
 it("rejects an unknown runtime period instead of treating it as full time",()=>{
  expect(settlePassesOverUnder({metric:"passes_attempted",firstHalf:10,fullTime:20},"extra" as any,5,"over").status).toBe("invalid");
 });
});

describe("Nesine source-specific card settlement",()=>{
 const events:CardEvent[]=[
  {id:"ny",type:"yellow",period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
  {id:"nr",type:"direct_red",period:"second_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
  {id:"ns",type:"second_yellow_red",period:"second_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false},
 ];
 const reconciliation=reconcileCardEventFeeds("m1","nesine-card-v1",[{sourceId:"official-nesine",matchId:"m1",authority:"official",completeness:"complete",fetchedAt:"2026-12-07T00:00:00Z",definitionId:"nesine-card-v1",events}]);
 it("uses its own policy and separates half/full-time scoring",()=>{
  expect(NESINE_CARD_COUNT_POLICY).toEqual({yellow:1,directRed:2,secondYellowRed:2});
  expect(settleVerifiedNesineCardCountOverUnder(reconciliation,"first_half",0.5,"over")).toMatchObject({status:"settled",outcome:"win",period:"first_half"});
  expect(settleVerifiedNesineCardCountOverUnder(reconciliation,"second_half",3.5,"over")).toMatchObject({status:"settled",outcome:"win",period:"second_half"});
  expect(settleVerifiedNesineCardCountOverUnder(reconciliation,"full_time",4.5,"over")).toMatchObject({status:"settled",outcome:"win",period:"full_time"});
 });
 it("blocks unknown evidence and invalid European lines",()=>{
  expect(settleVerifiedNesineCardCountOverUnder({status:"unknown",reason:"no official feed"},"full_time",2.5,"over")).toMatchObject({status:"blocked",cause:"unknown"});
  expect(settleVerifiedNesineCardCountOverUnder(reconciliation,"full_time",2.25,"over")).toMatchObject({status:"blocked",cause:"invalid"});
 });
});

describe("Nesine team-scoped card settlement",()=>{
 const events:CardEvent[]=[
  {id:"home-yellow",type:"yellow",period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false,teamId:"home",teamSide:"home"},
  {id:"away-red",type:"direct_red",period:"second_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false,teamId:"away",teamSide:"away"},
  {id:"away-second-yellow-red",type:"second_yellow_red",period:"second_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false,teamId:"away",teamSide:"away"}
 ];
 const reconciliation=reconcileCardEventFeeds("m2","nesine-card-v1",[{sourceId:"official-nesine",matchId:"m2",authority:"official",completeness:"complete",fetchedAt:"2026-12-07T03:00:00Z",definitionId:"nesine-card-v1",homeTeamId:"home",awayTeamId:"away",events}]);
 it("settles home and away card totals independently",()=>{
  expect(settleVerifiedNesineTeamCardCountOverUnder(reconciliation,"first_half","home",0.5,"over")).toMatchObject({status:"settled",outcome:"win"});
  expect(settleVerifiedNesineTeamCardCountOverUnder(reconciliation,"second_half","away",3.5,"over")).toMatchObject({status:"settled",outcome:"win"});
  expect(settleVerifiedNesineMostCardsTeam(reconciliation,"full_time")).toEqual({status:"settled",winningSelectionId:"2"});
 });
 it("does not guess team identity when event feeds are aggregate-only",()=>{
  const aggregate=reconcileCardEventFeeds("m3","nesine-card-v1",[{sourceId:"official-nesine",matchId:"m3",authority:"official",completeness:"complete",fetchedAt:"2026-12-07T03:00:00Z",definitionId:"nesine-card-v1",events:[{id:"unknown-team-yellow",type:"yellow",period:"first_half",isPlayingParticipant:true,occurredDuringMarketPeriod:true,afterFinalWhistle:false}]}]);
  expect(settleVerifiedNesineTeamCardCountOverUnder(aggregate,"full_time","home",0.5,"over")).toMatchObject({status:"blocked",cause:"invalid"});
  expect(settleVerifiedNesineMostCardsTeam(aggregate,"full_time")).toMatchObject({status:"invalid"});
 });
});
