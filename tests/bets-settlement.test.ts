import {describe,expect,it} from "vitest";
import {settleMatchResult,settleWinningMargin,settleMostGoalsHalf,settleTeamMostGoalsHalf,settleMatchResultAndBtts,settleFirstHalfDoubleChance,settleSecondHalfDoubleChance,settleFirstHalfResult,settleSecondHalfResult,settleDrawNoBet,settleHomeTeamWinsBothHalves,settleAwayTeamWinsBothHalves,settleHomeTeamWinsAtLeastOneHalf,settleAwayTeamWinsAtLeastOneHalf,settleDoubleChance,settleFullTimeBtts,settleFirstHalfBtts,settleSecondHalfBtts,settleHomeTeamScoresBothHalves,settleAwayTeamScoresBothHalves,settleBothTeamsScoreInBothHalves,settleFirstHalfExactOrOther,settleMatchResultAndTotalGoals,settleTotalGoalsOverUnderAndBtts,settleTotalGoalsRange,settleFullTimeGoalsOverUnder,settleFirstHalfGoalsOverUnder,settleSecondHalfGoalsOverUnder,settleBothHalvesGoalsOverUnder,settleFirstHalfResultAndBtts,settleFirstAndSecondHalfBtts,settleHalfTimeFullTime,settleTeamHalfGoalsAndMatchResult,settleTeamGoalsAndMatchResult,settleTeamWinMargin,settleTeamWinToNil} from "../src/domain/bets/index.js";


describe("period-specific double chance",()=>{
 it("settles first-half double chance from the half-time score",()=>{
  expect(settleFirstHalfDoubleChance({halfTimeHome:1,halfTimeAway:0,fullTimeHome:1,fullTimeAway:2})).toEqual({status:"settled",winningSelectionIds:["1x","12"]});
  expect(settleFirstHalfDoubleChance({halfTimeHome:0,halfTimeAway:0,fullTimeHome:1,fullTimeAway:2})).toEqual({status:"settled",winningSelectionIds:["1x","x2"]});
 });
 it("settles second-half double chance from second-half goals only",()=>{
  expect(settleSecondHalfDoubleChance({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0})).toEqual({status:"settled",winningSelectionIds:["1x","12"]});
  expect(settleSecondHalfDoubleChance({halfTimeHome:1,halfTimeAway:0,fullTimeHome:1,fullTimeAway:2})).toEqual({status:"settled",winningSelectionIds:["x2","12"]});
  expect(settleSecondHalfDoubleChance({halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:2})).toEqual({status:"settled",winningSelectionIds:["1x","x2"]});
 });
 it("rejects invalid snapshots for period-specific double chance",()=>{
  expect(settleFirstHalfDoubleChance(null as never).status).toBe("invalid");
  expect(settleSecondHalfDoubleChance(null as never).status).toBe("invalid");
 });
});
describe("half result, draw-no-bet and half-win markets",()=>{
 it("settles first-half and second-half results independently",()=>{
  const score={halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:2};
  expect(settleFirstHalfResult(score)).toEqual({status:"settled",winningSelectionId:"1"});
  expect(settleSecondHalfResult(score)).toEqual({status:"settled",winningSelectionId:"2"});
  expect(settleSecondHalfResult({halfTimeHome:1,halfTimeAway:0,fullTimeHome:1,fullTimeAway:2})).toEqual({status:"settled",winningSelectionId:"2"});
 });
 it("refunds draw-no-bet on a draw and settles only the winning side otherwise",()=>{
  expect(settleDrawNoBet({halfTimeHome:0,halfTimeAway:0,fullTimeHome:1,fullTimeAway:1})).toEqual({status:"void",reason:"Draw: stake refunded"});
  expect(settleDrawNoBet({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0})).toEqual({status:"settled",winningSelectionId:"1"});
  expect(settleDrawNoBet({halfTimeHome:0,halfTimeAway:1,fullTimeHome:0,fullTimeAway:2})).toEqual({status:"settled",winningSelectionId:"2"});
  expect(settleDrawNoBet(null as never).status).toBe("invalid");
 });
 it("requires a selected team to win both halves, not merely the match",()=>{
  const homeWinsBoth={halfTimeHome:1,halfTimeAway:0,fullTimeHome:3,fullTimeAway:1};
  const awayWinsBoth={halfTimeHome:0,halfTimeAway:1,fullTimeHome:1,fullTimeAway:3};
  const splitHalves={halfTimeHome:1,halfTimeAway:0,fullTimeHome:1,fullTimeAway:2};
  expect(settleHomeTeamWinsBothHalves(homeWinsBoth).winningSelectionId).toBe("yes");
  expect(settleAwayTeamWinsBothHalves(awayWinsBoth).winningSelectionId).toBe("yes");
  expect(settleHomeTeamWinsBothHalves(splitHalves).winningSelectionId).toBe("no");
  expect(settleAwayTeamWinsBothHalves(splitHalves).winningSelectionId).toBe("no");
 });
 it("settles at-least-one-half wins separately from both-halves wins",()=>{
  const splitHalves={halfTimeHome:1,halfTimeAway:0,fullTimeHome:1,fullTimeAway:2};
  const noHalfWins={halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:2};
  expect(settleHomeTeamWinsAtLeastOneHalf(splitHalves).winningSelectionId).toBe("yes");
  expect(settleAwayTeamWinsAtLeastOneHalf(splitHalves).winningSelectionId).toBe("yes");
  expect(settleHomeTeamWinsAtLeastOneHalf(noHalfWins).winningSelectionId).toBe("no");
  expect(settleAwayTeamWinsAtLeastOneHalf(noHalfWins).winningSelectionId).toBe("no");
 });
 it("rejects invalid score snapshots for all new settlement functions",()=>{
  for(const settle of [settleFirstHalfResult,settleSecondHalfResult,settleHomeTeamWinsBothHalves,settleAwayTeamWinsBothHalves,settleHomeTeamWinsAtLeastOneHalf,settleAwayTeamWinsAtLeastOneHalf]) expect(settle(null as never).status).toBe("invalid");
 });
});
describe("team goals, full-time result, margin and win-to-nil",()=>{
 it("pairs the selected team's full-time goal count with canonical match result",()=>{
  expect(settleTeamGoalsAndMatchResult({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1},"home")).toEqual({status:"settled",winningSelectionId:"2-1"});
  expect(settleTeamGoalsAndMatchResult({halfTimeHome:0,halfTimeAway:0,fullTimeHome:2,fullTimeAway:2},"away")).toEqual({status:"settled",winningSelectionId:"2-X"});
  expect(settleTeamGoalsAndMatchResult({halfTimeHome:0,halfTimeAway:1,fullTimeHome:1,fullTimeAway:3},"home")).toEqual({status:"settled",winningSelectionId:"1-2"});
 });
 it("settles winning and losing margin from the selected team's perspective",()=>{
  expect(settleTeamWinMargin({halfTimeHome:1,halfTimeAway:0,fullTimeHome:3,fullTimeAway:1},"home")).toEqual({status:"settled",winningSelectionId:"win_by_2"});
  expect(settleTeamWinMargin({halfTimeHome:0,halfTimeAway:0,fullTimeHome:4,fullTimeAway:1},"home")).toEqual({status:"settled",winningSelectionId:"win_by_3_plus"});
  expect(settleTeamWinMargin({halfTimeHome:0,halfTimeAway:1,fullTimeHome:1,fullTimeAway:2},"home")).toEqual({status:"settled",winningSelectionId:"lose_by_1"});
  expect(settleTeamWinMargin({halfTimeHome:0,halfTimeAway:0,fullTimeHome:1,fullTimeAway:1},"away")).toEqual({status:"settled",winningSelectionId:"draw"});
 });
 it("requires both a win and zero conceded goals for win-to-nil",()=>{
  expect(settleTeamWinToNil({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0},"home")).toEqual({status:"settled",winningSelectionId:"yes"});
  expect(settleTeamWinToNil({halfTimeHome:0,halfTimeAway:0,fullTimeHome:1,fullTimeAway:1},"home")).toEqual({status:"settled",winningSelectionId:"no"});
  expect(settleTeamWinToNil({halfTimeHome:0,halfTimeAway:1,fullTimeHome:0,fullTimeAway:2},"away")).toEqual({status:"settled",winningSelectionId:"yes"});
 });
 it("rejects invalid scores and team identifiers",()=>{
  const score={halfTimeHome:2,halfTimeAway:0,fullTimeHome:1,fullTimeAway:0};
  expect(settleTeamGoalsAndMatchResult(score,"home").status).toBe("invalid");
  expect(settleTeamWinMargin(score,"home").status).toBe("invalid");
  expect(settleTeamWinToNil(score,"home").status).toBe("invalid");
  const validScore={halfTimeHome:0,halfTimeAway:0,fullTimeHome:1,fullTimeAway:0};
  expect(settleTeamGoalsAndMatchResult(validScore,"draw" as "home").status).toBe("invalid");
  expect(settleTeamWinMargin(validScore,"draw" as "home").status).toBe("invalid");
  expect(settleTeamWinToNil(validScore,"draw" as "home").status).toBe("invalid");
 });
});

describe("team half-goal pattern with full-time result",()=>{
 it("combines each team's half pattern with the canonical 1/X/2 match result",()=>{
  expect(settleTeamHalfGoalsAndMatchResult({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1},"home","scored")).toEqual({status:"settled",winningSelectionId:"yes-yes-1"});
  expect(settleTeamHalfGoalsAndMatchResult({halfTimeHome:0,halfTimeAway:1,fullTimeHome:1,fullTimeAway:2},"away","scored")).toEqual({status:"settled",winningSelectionId:"yes-yes-2"});
  expect(settleTeamHalfGoalsAndMatchResult({halfTimeHome:0,halfTimeAway:0,fullTimeHome:0,fullTimeAway:0},"home","conceded")).toEqual({status:"settled",winningSelectionId:"no-no-X"});
  expect(settleTeamHalfGoalsAndMatchResult({halfTimeHome:1,halfTimeAway:0,fullTimeHome:1,fullTimeAway:1},"home","conceded")).toEqual({status:"settled",winningSelectionId:"no-yes-X"});
 });
 it("rejects invalid score snapshots, team and metric",()=>{
  expect(settleTeamHalfGoalsAndMatchResult({halfTimeHome:2,halfTimeAway:0,fullTimeHome:1,fullTimeAway:0},"home","scored").status).toBe("invalid");
  expect(settleTeamHalfGoalsAndMatchResult({halfTimeHome:0,halfTimeAway:0,fullTimeHome:0,fullTimeAway:0},"draw" as "home","scored").status).toBe("invalid");
  expect(settleTeamHalfGoalsAndMatchResult({halfTimeHome:0,halfTimeAway:0,fullTimeHome:0,fullTimeAway:0},"home","other" as "scored").status).toBe("invalid");
 });
});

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
 it("settles winning-margin buckets and draw correctly",()=>{
  const cases:readonly [number,number,string][]=[[3,0,"home-3-plus"],[3,1,"home-2"],[2,1,"home-1"],[1,2,"away-1"],[0,2,"away-2"],[0,3,"away-3-plus"],[1,1,"X"]];
  for(const [home,away,expected] of cases) expect(settleWinningMargin({halfTimeHome:0,halfTimeAway:0,fullTimeHome:home,fullTimeAway:away})).toEqual({status:"settled",winningSelectionId:expected});
  expect(settleWinningMargin(null as never).status).toBe("invalid");
 });
 it("settles which half has more goals, including ties",()=>{
  expect(settleMostGoalsHalf({halfTimeHome:2,halfTimeAway:0,fullTimeHome:3,fullTimeAway:0}).winningSelectionId).toBe("first_half");
  expect(settleMostGoalsHalf({halfTimeHome:0,halfTimeAway:0,fullTimeHome:0,fullTimeAway:2}).winningSelectionId).toBe("second_half");
  expect(settleMostGoalsHalf({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0}).winningSelectionId).toBe("equal");
  expect(settleMostGoalsHalf(null as never).status).toBe("invalid");
 });
 it("settles which half each team scores more goals",()=>{
  const score={halfTimeHome:2,halfTimeAway:0,fullTimeHome:3,fullTimeAway:2};
  expect(settleTeamMostGoalsHalf(score,"home").winningSelectionId).toBe("first_half");
  expect(settleTeamMostGoalsHalf(score,"away").winningSelectionId).toBe("second_half");
  expect(settleTeamMostGoalsHalf({halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:1},"home").winningSelectionId).toBe("equal");
  expect(settleTeamMostGoalsHalf(score,"other" as never).status).toBe("invalid");
 });
 it("settles all six match result and BTTS combinations from the final score",()=>{
  const cases:readonly [number,number,string][]=[[2,1,"1-yes"],[1,0,"1-no"],[1,1,"X-yes"],[0,0,"X-no"],[1,2,"2-yes"],[0,1,"2-no"]];
  for(const [home,away,expected] of cases) expect(settleMatchResultAndBtts({halfTimeHome:0,halfTimeAway:0,fullTimeHome:home,fullTimeAway:away})).toEqual({status:"settled",winningSelectionId:expected});
  expect(settleMatchResultAndBtts(null as never).status).toBe("invalid");
 });
 it("settles full-time, first-half and second-half BTTS independently",()=>{
  const s={halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1};
  expect(settleFullTimeBtts(s)).toEqual({status:"settled",winningSelectionId:"yes"});
  expect(settleFirstHalfBtts(s)).toEqual({status:"settled",winningSelectionId:"no"});
  expect(settleSecondHalfBtts(s)).toEqual({status:"settled",winningSelectionId:"yes"});
  const secondHalfBoth={halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1};
  expect(settleSecondHalfBtts(secondHalfBoth).winningSelectionId).toBe("yes");
  expect(settleSecondHalfBtts({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0}).winningSelectionId).toBe("no");
 });
 it("settles match result plus total-goals line as one exact outcome",()=>{
  expect(settleMatchResultAndTotalGoals({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1},2.5)).toEqual({status:"settled",winningSelectionId:"1-over"});
  expect(settleMatchResultAndTotalGoals({halfTimeHome:1,halfTimeAway:1,fullTimeHome:1,fullTimeAway:1},2.5)).toEqual({status:"settled",winningSelectionId:"X-under"});
  expect(settleMatchResultAndTotalGoals({halfTimeHome:0,halfTimeAway:1,fullTimeHome:0,fullTimeAway:2},1.5)).toEqual({status:"settled",winningSelectionId:"2-over"});
 });
 it("settles total-goals line plus BTTS as one exact outcome",()=>{
  expect(settleTotalGoalsOverUnderAndBtts({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1},2.5)).toEqual({status:"settled",winningSelectionId:"over-yes"});
  expect(settleTotalGoalsOverUnderAndBtts({halfTimeHome:1,halfTimeAway:0,fullTimeHome:1,fullTimeAway:0},2.5)).toEqual({status:"settled",winningSelectionId:"under-no"});
  expect(settleTotalGoalsOverUnderAndBtts(null as never,1.5).status).toBe("invalid");
 });
 it("settles all official total-goals range buckets",()=>{
  const cases:readonly [number,string][]=[[0,"0-1"],[1,"0-1"],[2,"2-3"],[3,"2-3"],[4,"4-5"],[5,"4-5"],[6,"6-plus"],[9,"6-plus"]];
  for(const [total,expected] of cases) expect(settleTotalGoalsRange(total,0)).toEqual({status:"settled",winningSelectionId:expected});
  expect(settleTotalGoalsRange(-1,0).status).toBe("invalid");
 });
 it("settles full-time total goals from the final score using European half lines",()=>{
  const score={halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1};
  expect(settleFullTimeGoalsOverUnder(score,2.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleFullTimeGoalsOverUnder(score,3.5,"under")).toEqual({status:"settled",outcome:"win"});
  expect(settleFullTimeGoalsOverUnder(score,1.5,"under")).toEqual({status:"settled",outcome:"loss"});
  expect(settleFullTimeGoalsOverUnder(null as never,0.5,"over").status).toBe("invalid");
 });
 it("settles first-half and second-half goal lines from their own periods",()=>{
  const s={halfTimeHome:2,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1};
  expect(settleFirstHalfGoalsOverUnder(s,1.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleSecondHalfGoalsOverUnder(s,0.5,"over")).toEqual({status:"settled",outcome:"win"});
  expect(settleSecondHalfGoalsOverUnder(s,1.5,"over")).toEqual({status:"settled",outcome:"loss"});
  expect(settleFirstHalfGoalsOverUnder(s,2.5,"under")).toEqual({status:"settled",outcome:"win"});
 });
 it("settles both-halves Alt/Üst against independent first- and second-half lines",()=>{
  const score={halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:1};
  expect(settleBothHalvesGoalsOverUnder(score,1.5,0.5,"over")).toEqual({status:"settled",winningSelectionId:"yes"});
  expect(settleBothHalvesGoalsOverUnder(score,2.5,0.5,"over")).toEqual({status:"settled",winningSelectionId:"no"});
  expect(settleBothHalvesGoalsOverUnder(score,2.5,1.5,"under")).toEqual({status:"settled",winningSelectionId:"yes"});
  expect(settleBothHalvesGoalsOverUnder(score,0.5,0.5,"under")).toEqual({status:"settled",winningSelectionId:"no"});
 });
 it("rejects invalid score snapshots and invalid independent half lines",()=>{
  const score={halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1};
  expect(settleBothHalvesGoalsOverUnder(null as never,0.5,0.5,"over").status).toBe("invalid");
  expect(settleBothHalvesGoalsOverUnder(score,1.75,0.5,"over").status).toBe("invalid");
  expect(settleBothHalvesGoalsOverUnder(score,0.5,2.25,"under").status).toBe("invalid");
 });
 it("rejects inconsistent score snapshots for half-goal totals",()=>{
  const invalid={halfTimeHome:2,halfTimeAway:0,fullTimeHome:1,fullTimeAway:0};
  expect(settleFirstHalfGoalsOverUnder(invalid,0.5,"over").status).toBe("invalid");
  expect(settleSecondHalfGoalsOverUnder(invalid,0.5,"over").status).toBe("invalid");
 });
 it("settles first-half result plus BTTS",()=>expect(settleFirstHalfResultAndBtts({halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:1})).toEqual({status:"settled",winningSelectionId:"X-yes"}));
 it("cross-checks all six first-half result + first-half BTTS outcomes against half-time scores",()=>{
  const cases=[
   [{halfTimeHome:2,halfTimeAway:1,fullTimeHome:2,fullTimeAway:1},"1-yes"],
   [{halfTimeHome:1,halfTimeAway:0,fullTimeHome:1,fullTimeAway:0},"1-no"],
   [{halfTimeHome:1,halfTimeAway:1,fullTimeHome:1,fullTimeAway:1},"X-yes"],
   [{halfTimeHome:0,halfTimeAway:0,fullTimeHome:0,fullTimeAway:0},"X-no"],
   [{halfTimeHome:1,halfTimeAway:2,fullTimeHome:1,fullTimeAway:2},"2-yes"],
   [{halfTimeHome:0,halfTimeAway:1,fullTimeHome:0,fullTimeAway:1},"2-no"]
  ] as const;
  for(const [score,expected] of cases){
   expect(settleFirstHalfResultAndBtts(score)).toEqual({status:"settled",winningSelectionId:expected});
  }
  expect(new Set(cases.map(([score])=>settleFirstHalfResultAndBtts(score).winningSelectionId)).size).toBe(6);
 });
 it("rejects invalid first-half result + BTTS score snapshots",()=>{
  expect(settleFirstHalfResultAndBtts({halfTimeHome:-1,halfTimeAway:0,fullTimeHome:0,fullTimeAway:0}).status).toBe("invalid");
  expect(settleFirstHalfResultAndBtts({halfTimeHome:0.5,halfTimeAway:0,fullTimeHome:1,fullTimeAway:0}).status).toBe("invalid");
  expect(settleFirstHalfResultAndBtts({halfTimeHome:2,halfTimeAway:0,fullTimeHome:1,fullTimeAway:0}).status).toBe("invalid");
 });
 it("maps every first-half score with either side reaching three goals to Other",()=>{
  const scores=[
   {halfTimeHome:3,halfTimeAway:0,fullTimeHome:3,fullTimeAway:0},
   {halfTimeHome:3,halfTimeAway:1,fullTimeHome:3,fullTimeAway:1},
   {halfTimeHome:0,halfTimeAway:3,fullTimeHome:0,fullTimeAway:3},
   {halfTimeHome:1,halfTimeAway:3,fullTimeHome:1,fullTimeAway:3},
   {halfTimeHome:4,halfTimeAway:2,fullTimeHome:4,fullTimeAway:2}
  ];
  for(const score of scores) expect(settleFirstHalfExactOrOther(score,new Set(["0-0","1-0","0-1","2-0","0-2","1-1","2-1","1-2","2-2"])).winningSelectionId).toBe("other");
 });
 it("keeps listed scores below three and maps unlisted low scores to Other",()=>{
  const listed={halfTimeHome:2,halfTimeAway:1,fullTimeHome:2,fullTimeAway:1};
  const unlisted={halfTimeHome:0,halfTimeAway:0,fullTimeHome:0,fullTimeAway:0};
  const options=new Set(["0-0","1-0","0-1","2-0","0-2","1-1","2-1","1-2","2-2"]);
  expect(settleFirstHalfExactOrOther(listed,options).winningSelectionId).toBe("2-1");
  expect(settleFirstHalfExactOrOther(unlisted,new Set(["1-0","0-1"])).winningSelectionId).toBe("other");
 });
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
  expect(settleFirstAndSecondHalfBtts({halfTimeHome:1,halfTimeAway:0,fullTimeHome:1,fullTimeAway:1}).winningSelectionId).toBe("no-no");
  expect(settleFirstAndSecondHalfBtts({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0}).winningSelectionId).toBe("no-no");
 });
 it("cross-checks the four half-by-half BTTS combinations against both-halves BTTS",()=>{
  const cases=[
   [{halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:2},"yes-yes","yes"],
   [{halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:1},"yes-no","no"],
   [{halfTimeHome:1,halfTimeAway:0,fullTimeHome:1,fullTimeAway:1},"no-no","no"],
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

describe("exhaustive half-time/full-time and first-half combined outcomes",()=>{
 it.each([
  [{halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0},"1-1"],
  [{halfTimeHome:1,halfTimeAway:0,fullTimeHome:1,fullTimeAway:1},"1-X"],
  [{halfTimeHome:0,halfTimeAway:1,fullTimeHome:0,fullTimeAway:2},"2-2"],
  [{halfTimeHome:0,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0},"X-1"],
  [{halfTimeHome:0,halfTimeAway:0,fullTimeHome:1,fullTimeAway:1},"X-X"],
  [{halfTimeHome:0,halfTimeAway:0,fullTimeHome:0,fullTimeAway:2},"X-2"],
  [{halfTimeHome:0,halfTimeAway:1,fullTimeHome:2,fullTimeAway:1},"2-1"],
  [{halfTimeHome:0,halfTimeAway:1,fullTimeHome:1,fullTimeAway:1},"2-X"],
  [{halfTimeHome:0,halfTimeAway:1,fullTimeHome:0,fullTimeAway:2},"2-2"]
 ] as const)("settles HFT outcome %s", (score,expected)=>{
  expect(settleHalfTimeFullTime(score)).toEqual({status:"settled",winningSelectionId:expected});
 });
 it.each([
  [{halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0},"1-no"],
  [{halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:1},"X-yes"],
  [{halfTimeHome:1,halfTimeAway:1,fullTimeHome:1,fullTimeAway:1},"X-yes"],
  [{halfTimeHome:0,halfTimeAway:1,fullTimeHome:0,fullTimeAway:2},"2-no"],
  [{halfTimeHome:0,halfTimeAway:0,fullTimeHome:1,fullTimeAway:0},"X-no"],
  [{halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1},"1-no"]
 ] as const)("settles first-half result + BTTS outcome %s", (score,expected)=>{
  expect(settleFirstHalfResultAndBtts(score)).toEqual({status:"settled",winningSelectionId:expected});
 });
 it("returns invalid for null or non-object score snapshots",()=>{
  expect(settleMatchResult(null as never).status).toBe("invalid");
  expect(settleHalfTimeFullTime(null as never).status).toBe("invalid");
  expect(settleFirstHalfGoalsOverUnder(null as never,0.5,"over").status).toBe("invalid");
 });

});
