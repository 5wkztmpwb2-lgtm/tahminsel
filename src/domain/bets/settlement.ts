import {settleEuropeanOverUnder, type OverUnderSide, type BinarySettlement} from "./numeric-settlement.js";
export type ResultCode="1"|"X"|"2";
export interface FootballScoreSnapshot {halfTimeHome:number;halfTimeAway:number;fullTimeHome:number;fullTimeAway:number}
export type SettlementResult={status:"settled";winningSelectionId:string}|{status:"invalid";reason:string;winningSelectionId?:never};
function valid(s:FootballScoreSnapshot):boolean {
 if(!s || typeof s !== "object")return false;
 return Object.values(s).every(v=>Number.isInteger(v)&&v>=0)&&s.fullTimeHome>=s.halfTimeHome&&s.fullTimeAway>=s.halfTimeAway;
}
function result(h:number,a:number):ResultCode{return h>a?"1":h<a?"2":"X";}

/** Full-time result and double chance use regulation time plus referee-added time only. */
/** First-half goals are settled from the half-time score only. */
export function settleMatchResultAndTotalGoals(s:FootballScoreSnapshot,line:number):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const total=settleEuropeanOverUnder(s.fullTimeHome+s.fullTimeAway,line,"over");
 if(total.status==="invalid")return {status:"invalid",reason:total.reason};
 const resultCode=result(s.fullTimeHome,s.fullTimeAway);
 return {status:"settled",winningSelectionId:resultCode+"-"+(total.outcome==="win"?"over":"under")};
}
export function settleTotalGoalsOverUnderAndBtts(s:FootballScoreSnapshot,line:number):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const total=settleEuropeanOverUnder(s.fullTimeHome+s.fullTimeAway,line,"over");
 if(total.status==="invalid")return {status:"invalid",reason:total.reason};
 const btts=s.fullTimeHome>0&&s.fullTimeAway>0;
 return {status:"settled",winningSelectionId:(total.outcome==="win"?"over":"under")+"-"+(btts?"yes":"no")};
}
export function settleFullTimeGoalsOverUnder(s:FootballScoreSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 return settleEuropeanOverUnder(s.fullTimeHome+s.fullTimeAway,line,side);
}
export function settleFirstHalfGoalsOverUnder(s:FootballScoreSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 return settleEuropeanOverUnder(s.halfTimeHome+s.halfTimeAway,line,side);
}
/**
 * Both-halves Alt/Üst evaluates each half against its own bulletin line.
 * The selected side must win in both periods for the combined "yes" outcome.
 */
export function settleBothHalvesGoalsOverUnder(
 s:FootballScoreSnapshot,
 firstHalfLine:number,
 secondHalfLine:number,
 side:OverUnderSide,
):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const first=settleEuropeanOverUnder(s.halfTimeHome+s.halfTimeAway,firstHalfLine,side);
 const secondHalfGoals=(s.fullTimeHome-s.halfTimeHome)+(s.fullTimeAway-s.halfTimeAway);
 const second=settleEuropeanOverUnder(secondHalfGoals,secondHalfLine,side);
 if(first.status==="invalid")return {status:"invalid",reason:first.reason};
 if(second.status==="invalid")return {status:"invalid",reason:second.reason};
 return {status:"settled",winningSelectionId:first.outcome==="win"&&second.outcome==="win"?"yes":"no"};
}
/** Second-half goals exclude every goal scored before half-time. */
export function settleSecondHalfGoalsOverUnder(s:FootballScoreSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const secondHalfGoals=(s.fullTimeHome-s.halfTimeHome)+(s.fullTimeAway-s.halfTimeAway);
 return settleEuropeanOverUnder(secondHalfGoals,line,side);
}
export function settleFirstHalfResult(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 return {status:"settled",winningSelectionId:result(s.halfTimeHome,s.halfTimeAway)};
}
export function settleSecondHalfResult(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 return {status:"settled",winningSelectionId:result(s.fullTimeHome-s.halfTimeHome,s.fullTimeAway-s.halfTimeAway)};
}
export type DrawNoBetSettlementResult={status:"settled";winningSelectionId:"1"|"2"}|{status:"void";reason:string}|{status:"invalid";reason:string};
/** Draw refunds the stake; only a home or away win settles a selection. */
export function settleDrawNoBet(s:FootballScoreSnapshot):DrawNoBetSettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const outcome=result(s.fullTimeHome,s.fullTimeAway);
 return outcome==="X"?{status:"void",reason:"Draw: stake refunded"}:{status:"settled",winningSelectionId:outcome};
}
export function settleMatchResult(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 return {status:"settled",winningSelectionId:result(s.fullTimeHome,s.fullTimeAway)};
}
export type MultiSettlementResult={status:"settled";winningSelectionIds:string[]}|{status:"invalid";reason:string};
export function settleDoubleChance(s:FootballScoreSnapshot):MultiSettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const outcome=result(s.fullTimeHome,s.fullTimeAway);
 const winningSelectionIds=outcome==="1"?["1x","12"]:outcome==="X"?["1x","x2"]:["x2","12"];
 return {status:"settled",winningSelectionIds};
}
export type TeamWinMargin="win_by_1"|"win_by_2"|"win_by_3_plus"|"draw"|"lose_by_1"|"lose_by_2"|"lose_by_3_plus";
/** Team perspective: goal margin is calculated from the final regulation-time score. */
export function settleFirstHalfDoubleChance(s:FootballScoreSnapshot):MultiSettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const outcome=result(s.halfTimeHome,s.halfTimeAway);
 const winningSelectionIds=outcome==="1"?["1x","12"]:outcome==="X"?["1x","x2"]:["x2","12"];
 return {status:"settled",winningSelectionIds};
}
export function settleSecondHalfDoubleChance(s:FootballScoreSnapshot):MultiSettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const home=s.fullTimeHome-s.halfTimeHome;
 const away=s.fullTimeAway-s.halfTimeAway;
 const outcome=result(home,away);
 const winningSelectionIds=outcome==="1"?["1x","12"]:outcome==="X"?["1x","x2"]:["x2","12"];
 return {status:"settled",winningSelectionIds};
}
export function settleWinningMargin(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const margin=s.fullTimeHome-s.fullTimeAway;
 const winningSelectionId=margin===0?"X":margin>0?(margin>=3?"home-3-plus":margin===2?"home-2":"home-1"):(margin<=-3?"away-3-plus":margin===-2?"away-2":"away-1");
 return {status:"settled",winningSelectionId};
}
export function settleTeamMostGoalsHalf(s:FootballScoreSnapshot,team:"home"|"away"):SettlementResult {
 if(!valid(s) || (team!=="home"&&team!=="away"))return {status:"invalid",reason:"Invalid score snapshot or team selector"};
 const firstHalf=team==="home"?s.halfTimeHome:s.halfTimeAway;
 const secondHalf=team==="home"?s.fullTimeHome-s.halfTimeHome:s.fullTimeAway-s.halfTimeAway;
 return {status:"settled",winningSelectionId:firstHalf>secondHalf?"first_half":secondHalf>firstHalf?"second_half":"equal"};
}
export function settleMostGoalsHalf(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const firstHalf=s.halfTimeHome+s.halfTimeAway;
 const secondHalf=(s.fullTimeHome-s.halfTimeHome)+(s.fullTimeAway-s.halfTimeAway);
 return {status:"settled",winningSelectionId:firstHalf>secondHalf?"first_half":secondHalf>firstHalf?"second_half":"equal"};
}
export function settleTeamWinMargin(s:FootballScoreSnapshot,team:"home"|"away"):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 if(team!=="home"&&team!=="away")return {status:"invalid",reason:"Unknown team side"};
 const own=team==="home"?s.fullTimeHome:s.fullTimeAway;
 const opponent=team==="home"?s.fullTimeAway:s.fullTimeHome;
 const margin=own-opponent;
 const winningSelectionId:TeamWinMargin=margin===0?"draw":margin>0?(margin===1?"win_by_1":margin===2?"win_by_2":"win_by_3_plus"):(margin===-1?"lose_by_1":margin===-2?"lose_by_2":"lose_by_3_plus");
 return {status:"settled",winningSelectionId};
}
/** Team's full-time goal count paired with the canonical full-time result (1/X/2). */
export function settleTeamGoalsAndMatchResult(s:FootballScoreSnapshot,team:"home"|"away"):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 if(team!=="home"&&team!=="away")return {status:"invalid",reason:"Unknown team side"};
 const goals=team==="home"?s.fullTimeHome:s.fullTimeAway;
 return {status:"settled",winningSelectionId:`${goals}-${result(s.fullTimeHome,s.fullTimeAway)}`};
}
/** A clean-sheet win requires the selected team to win and concede zero goals. */
export function settleHomeTeamWinsBothHalves(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const first=s.halfTimeHome>s.halfTimeAway;
 const second=s.fullTimeHome-s.halfTimeHome>s.fullTimeAway-s.halfTimeAway;
 return {status:"settled",winningSelectionId:first&&second?"yes":"no"};
}
export function settleAwayTeamWinsBothHalves(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const first=s.halfTimeAway>s.halfTimeHome;
 const second=s.fullTimeAway-s.halfTimeAway>s.fullTimeHome-s.halfTimeHome;
 return {status:"settled",winningSelectionId:first&&second?"yes":"no"};
}
export function settleHomeTeamWinsAtLeastOneHalf(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const first=s.halfTimeHome>s.halfTimeAway;
 const second=s.fullTimeHome-s.halfTimeHome>s.fullTimeAway-s.halfTimeAway;
 return {status:"settled",winningSelectionId:first||second?"yes":"no"};
}
export function settleAwayTeamWinsAtLeastOneHalf(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const first=s.halfTimeAway>s.halfTimeHome;
 const second=s.fullTimeAway-s.halfTimeAway>s.fullTimeHome-s.halfTimeHome;
 return {status:"settled",winningSelectionId:first||second?"yes":"no"};
}
export function settleTeamWinToNil(s:FootballScoreSnapshot,team:"home"|"away"):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 if(team!=="home"&&team!=="away")return {status:"invalid",reason:"Unknown team side"};
 const own=team==="home"?s.fullTimeHome:s.fullTimeAway;
 const opponent=team==="home"?s.fullTimeAway:s.fullTimeHome;
 return {status:"settled",winningSelectionId:own>opponent&&opponent===0?"yes":"no"};
}

/** Combines a team's first/second-half scoring or conceding pattern with the regulation-time match result. */
export type TeamHalfGoalResultMetric="scored"|"conceded";
export function settleTeamHalfGoalsAndMatchResult(s:FootballScoreSnapshot,team:"home"|"away",metric:TeamHalfGoalResultMetric):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 if(team!=="home"&&team!=="away")return {status:"invalid",reason:"Unknown team side"};
 if(metric!=="scored"&&metric!=="conceded")return {status:"invalid",reason:"Unknown team goal metric"};
 const teamFirst=team==="home"?s.halfTimeHome:s.halfTimeAway;
 const opponentFirst=team==="home"?s.halfTimeAway:s.halfTimeHome;
 const teamSecond=team==="home"?s.fullTimeHome-s.halfTimeHome:s.fullTimeAway-s.halfTimeAway;
 const opponentSecond=team==="home"?s.fullTimeAway-s.halfTimeAway:s.fullTimeHome-s.halfTimeHome;
 const first=(metric==="scored"?teamFirst:opponentFirst)>0;
 const second=(metric==="scored"?teamSecond:opponentSecond)>0;
 const pattern=first?(second?"yes-yes":"yes-no"):(second?"no-yes":"no-no");
 return {status:"settled",winningSelectionId:`${pattern}-${result(s.fullTimeHome,s.fullTimeAway)}`};
}

export function settleHalfTimeFullTime(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 return {status:"settled",winningSelectionId:`${result(s.halfTimeHome,s.halfTimeAway)}-${result(s.fullTimeHome,s.fullTimeAway)}`};
}
/** Full-match BTTS is based on both teams scoring at least once in regulation time. */
export function settleMatchResultAndBtts(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const resultCode=result(s.fullTimeHome,s.fullTimeAway);
 const btts=s.fullTimeHome>0&&s.fullTimeAway>0;
 return {status:"settled",winningSelectionId:resultCode+"-"+(btts?"yes":"no")};
}
export function settleFullTimeBtts(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 return {status:"settled",winningSelectionId:s.fullTimeHome>0&&s.fullTimeAway>0?"yes":"no"};
}
export function settleFirstHalfBtts(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 return {status:"settled",winningSelectionId:s.halfTimeHome>0&&s.halfTimeAway>0?"yes":"no"};
}
export function settleSecondHalfBtts(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const secondHalfHome=s.fullTimeHome-s.halfTimeHome;
 const secondHalfAway=s.fullTimeAway-s.halfTimeAway;
 return {status:"settled",winningSelectionId:secondHalfHome>0&&secondHalfAway>0?"yes":"no"};
}
export function settleFirstHalfResultAndBtts(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const btts=s.halfTimeHome>0&&s.halfTimeAway>0?"yes":"no";
 return {status:"settled",winningSelectionId:`${result(s.halfTimeHome,s.halfTimeAway)}-${btts}`};
}
export function settleFirstHalfExactOrOther(s:FootballScoreSnapshot,listed:ReadonlySet<string>):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const exact=`${s.halfTimeHome}-${s.halfTimeAway}`;
 return {status:"settled",winningSelectionId:s.halfTimeHome>=3||s.halfTimeAway>=3||!listed.has(exact)?"other":exact};
}
/** Each team must score at least once in each half for its own selection to win. */
export function settleHomeTeamScoresBothHalves(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const homeSecondHalf=s.fullTimeHome-s.halfTimeHome;
 return {status:"settled",winningSelectionId:s.halfTimeHome>0&&homeSecondHalf>0?"yes":"no"};
}
export function settleAwayTeamScoresBothHalves(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const awaySecondHalf=s.fullTimeAway-s.halfTimeAway;
 return {status:"settled",winningSelectionId:s.halfTimeAway>0&&awaySecondHalf>0?"yes":"no"};
}
export function settleBothTeamsScoreInBothHalves(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const first=s.halfTimeHome>0&&s.halfTimeAway>0;
 const second=s.fullTimeHome-s.halfTimeHome>0&&s.fullTimeAway-s.halfTimeAway>0;
 return {status:"settled",winningSelectionId:first&&second?"yes":"no"};
}

export function settleFirstAndSecondHalfBtts(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 const first=s.halfTimeHome>0&&s.halfTimeAway>0;
 const second=s.fullTimeHome-s.halfTimeHome>0&&s.fullTimeAway-s.halfTimeAway>0;
 return {status:"settled",winningSelectionId:`${first?"yes":"no"}-${second?"yes":"no"}`};
}
