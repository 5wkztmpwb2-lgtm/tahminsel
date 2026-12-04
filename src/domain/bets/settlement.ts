export type ResultCode="1"|"X"|"2";
export interface FootballScoreSnapshot {halfTimeHome:number;halfTimeAway:number;fullTimeHome:number;fullTimeAway:number}
export type SettlementResult={status:"settled";winningSelectionId:string}|{status:"invalid";reason:string};
function valid(s:FootballScoreSnapshot):boolean {
 return Object.values(s).every(v=>Number.isInteger(v)&&v>=0)&&s.fullTimeHome>=s.halfTimeHome&&s.fullTimeAway>=s.halfTimeAway;
}
function result(h:number,a:number):ResultCode{return h>a?"1":h<a?"2":"X";}
export function settleHalfTimeFullTime(s:FootballScoreSnapshot):SettlementResult {
 if(!valid(s))return {status:"invalid",reason:"Invalid or inconsistent score snapshot"};
 return {status:"settled",winningSelectionId:`${result(s.halfTimeHome,s.halfTimeAway)}-${result(s.fullTimeHome,s.fullTimeAway)}`};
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
