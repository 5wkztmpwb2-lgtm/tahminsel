import {describe,expect,it} from "vitest";
import {settleMatchResult,settleDoubleChance,settleFullTimeBtts,settleFirstHalfBtts,settleSecondHalfBtts,settleHomeTeamScoresBothHalves,settleAwayTeamScoresBothHalves,settleBothTeamsScoreInBothHalves,settleFirstHalfExactOrOther,settleFirstHalfResultAndBtts,settleFirstAndSecondHalfBtts,settleHalfTimeFullTime} from "../src/domain/bets/index.js";
describe("score-based settlement outcomes",()=>{
 it("settles regulation-time match result with X as canonical draw",()=>{
  expect(settleMatchResult({halfTimeHome:0,halfTimeAway:0,fullTimeHome:1,fullTimeAway:1})).toEqual({status:"settled",winningSelectionId:"X"});
  expect(settleMatchResult({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1})).toEqual({status:"settled",winningSelectionId:"1"});
  expect(settleMatchResult({halfTimeHome:0,halfTimeAway:1,fullTimeHome:0,fullTimeAway:2})).toEqual({status:"settled",winningSelectionId:"2"});
 });
 it("settles the three double-chance outcomes",()=>{
  expect(settleDoubleChance({halfTimeHome:0,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1})).toEqual({status:"settled",winningSelectionIds:["1x","12"]});
  expect(settleDoubleChance({halfTimeHome:0,halfTimeAway:0,fullTimeHome:1,fullTimeAway:1})).toEqual({status:"settled",winningSelectionIds:["1x","x2"]});
  expect(settleDoubleChance({halfTimeHome:0,halfTimeAway:0,fullTimeHome:0,fullTimeAway:1})).toEqual({status:"settled",winningSelectionIds:["x2","12"]});
  expect(settleDoubleChance({halfTimeHome:0,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0})).toEqual({status:"settled",winningSelectionIds:["1x","12"]});
 });
  it("settles HFT from half-time and full-time results",()=>expect(settleHalfTimeFullTime({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1})).toEqual({status:"settled",winningSelectionId:"1-1"}));
 it("settles full-time, first-half and second-half BTTS independently",()=>{
  const s={halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1};
  expect(settleFullTimeBtts(s)).toEqual({status:"settled",winningSelectionId:"yes"});
  expect(settleFirstHalfBtts(s)).toEqual({status:"settled",winningSelectionId:"no"});
  expect(settleSecondHalfBtts(s)).toEqual({status:"settled",winningSelectionId:"yes"});
  const secondHalfBoth={halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1};
  expect(settleSecondHalfBtts(secondHalfBoth).winningSelectionId).toBe("yes");
  expect(settleSecondHalfBtts({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0}).winningSelectionId).toBe("no");
 });
 it("settles first-half result plus BTTS",()=>expect(settleFirstHalfResultAndBtts({halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:1})).toEqual({status:"settled",winningSelectionId:"1-yes"}));
 it("returns Other for unlisted first-half score",()=>expect(settleFirstHalfExactOrOther({halfTimeHome:2,halfTimeAway:2,fullTimeHome:2,fullTimeAway:2},new Set(["0-0","1-0","0-1"]))).toEqual({status:"settled",winningSelectionId:"other"}));
 it("settles each team's own both-halves scoring independently",()=>{
  const homeOnly={halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0};
  expect(settleHomeTeamScoresBothHalves(homeOnly)).toEqual({status:"settled",winningSelectionId:"yes"});
  expect(settleAwayTeamScoresBothHalves(homeOnly)).toEqual({status:"settled",winningSelectionId:"no"});
  const awayOnly={halfTimeHome:0,halfTimeAway:1,fullTimeHome:0,fullTimeAway:2};
  expect(settleHomeTeamScoresBothHalves(awayOnly).winningSelectionId).toBe("no");
  expect(settleAwayTeamScoresBothHalves(awayOnly).winningSelectionId).toBe("yes");
  const firstHalfOnly={halfTimeHome:1,halfTimeAway:1,fullTimeHome:1,fullTimeAway:1};
  expect(settleHomeTeamScoresBothHalves(firstHalfOnly).winningSelectionId).toBe("no");
  expect(settleAwayTeamScoresBothHalves(firstHalfOnly).winningSelectionId).toBe("no");
 });
 it("cross-checks each team's scoring in both halves independently",()=>{
  const cases=[
   [{halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0},"yes","no"],
   [{halfTimeHome:0,halfTimeAway:1,fullTimeHome:0,fullTimeAway:2},"no","yes"],
   [{halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:2},"yes","yes"],
   [{halfTimeHome:1,halfTimeAway:1,fullTimeHome:1,fullTimeAway:1},"no","no"],
   [{halfTimeHome:0,halfTimeAway:0,fullTimeHome:1,fullTimeAway:0},"no","no"],
   [{halfTimeHome:0,halfTimeAway:1,fullTimeHome:0,fullTimeAway:1},"no","no"]
  ] as const;
  for(const [score,home,away] of cases){
   expect(settleHomeTeamScoresBothHalves(score).winningSelectionId).toBe(home);
   expect(settleAwayTeamScoresBothHalves(score).winningSelectionId).toBe(away);
  }
 });
 it("requires both teams to score in each half",()=>expect(settleBothTeamsScoreInBothHalves({halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:2})).toEqual({status:"settled",winningSelectionId:"yes"}));
 it("settles first-half and second-half BTTS as four distinct outcomes",()=>{
  expect(settleFirstAndSecondHalfBtts({halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:2}).winningSelectionId).toBe("yes-yes");
  expect(settleFirstAndSecondHalfBtts({halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:1}).winningSelectionId).toBe("yes-no");
  expect(settleFirstAndSecondHalfBtts({halfTimeHome:1,halfTimeAway:0,fullTimeHome:1,fullTimeAway:1}).winningSelectionId).toBe("no-yes");
  expect(settleFirstAndSecondHalfBtts({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0}).winningSelectionId).toBe("no-no");
 });
 it("cross-checks the four half-by-half BTTS combinations against both-halves BTTS",()=>{
  const cases=[
   [{halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:2},"yes-yes","yes"],
   [{halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:1},"yes-no","no"],
   [{halfTimeHome:1,halfTimeAway:0,fullTimeHome:1,fullTimeAway:1},"no-yes","no"],
   [{halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0},"no-no","no"]
  ] as const;
  for(const [score,combined,bothHalves] of cases){
   expect(settleFirstAndSecondHalfBtts(score).winningSelectionId).toBe(combined);
   expect(settleBothTeamsScoreInBothHalves(score).winningSelectionId).toBe(bothHalves);
   expect(settleBothTeamsScoreInBothHalves(score).winningSelectionId).toBe(combined==="yes-yes"?"yes":"no");
  }
 });
 it("rejects inconsistent score snapshots",()=>expect(settleHalfTimeFullTime({halfTimeHome:2,halfTimeAway:0,fullTimeHome:1,fullTimeAway:0}).status).toBe("invalid"));
});
