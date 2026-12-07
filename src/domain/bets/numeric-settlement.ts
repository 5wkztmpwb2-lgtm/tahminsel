export type OverUnderSide="over"|"under";
export type BinarySettlement={status:"settled";outcome:"win"|"loss"}|{status:"invalid";reason:string};

/** European half-goal lines only: integer event totals cannot push on x.5 lines. */
export function settleEuropeanOverUnder(actual:number,line:number,side:OverUnderSide):BinarySettlement {
 if(!Number.isInteger(actual)||actual<0)return {status:"invalid",reason:"Actual total must be a non-negative integer"};
 if(!Number.isFinite(line)||line<0||!Number.isInteger(line*2)||line*2%2===0)return {status:"invalid",reason:"Only non-negative European half-point lines ending in .5 are supported"};
 if(side!=="over"&&side!=="under")return {status:"invalid",reason:"Unknown over/under side"};
 const over=actual>line;
 const win=side==="over"?over:!over;
 return {status:"settled",outcome:win?"win":"loss"};
}


/**
 * Settles a football 1/X/2 handicap result.
 * homeHandicap is signed from the home team's perspective; the caller must
 * normalize an away-team handicap to the equivalent signed home value.
 * Only integer and European half-point handicaps are accepted.
 */
export function settleEuropeanHandicapResult(homeGoals:number,awayGoals:number,homeHandicap:number):{status:"settled";winningSelectionId:"1"|"X"|"2"}|{status:"invalid";reason:string} {
 if(!Number.isInteger(homeGoals)||homeGoals<0||!Number.isInteger(awayGoals)||awayGoals<0)return {status:"invalid",reason:"Home and away goals must be non-negative integers"};
 if(!Number.isFinite(homeHandicap)||!Number.isInteger(homeHandicap*2))return {status:"invalid",reason:"Only integer and European half-point handicaps are supported"};
 const adjustedHome=homeGoals+homeHandicap;
 return {status:"settled",winningSelectionId:adjustedHome>awayGoals?"1":adjustedHome<awayGoals?"2":"X"};
}

export interface CornerCountSnapshot {metric:"corners";firstHalf:number;fullTime:number}
export interface CornerTeamSnapshot {metric:"corners";home:number;away:number}
function validCornerTeamSnapshot(s:CornerTeamSnapshot):boolean {
 return !!s&&typeof s==="object"&&s.metric==="corners"&&Number.isInteger(s.home)&&s.home>=0&&Number.isInteger(s.away)&&s.away>=0;
}
export function settleMostCornersTeam(s:CornerTeamSnapshot):{status:"settled";winningSelectionId:"1"|"X"|"2"}|{status:"invalid";reason:string} {
 if(!validCornerTeamSnapshot(s))return {status:"invalid",reason:"Invalid home/away corner snapshot"};
 return {status:"settled",winningSelectionId:s.home===s.away?"X":s.home>s.away?"1":"2"};
}
export interface CornerEvent {
 id:string;
 team:"home"|"away";
 period:"first_half"|"second_half";
 matchMinute:number;
 sequence:number;
 occurredDuringMarketPeriod:boolean;
 afterFinalWhistle:boolean;
}
function validCornerEvents(events:readonly CornerEvent[]):boolean {
 if(!Array.isArray(events))return false;
 const ids=new Set<string>();
 const sequences=new Set<number>();
 return events.every(event=>{
  if(!event||typeof event!=="object"||typeof event.id!=="string"||event.id.length===0||ids.has(event.id)||
   !(event.team==="home"||event.team==="away")||
   !(event.period==="first_half"||event.period==="second_half")||
   !Number.isInteger(event.matchMinute)||event.matchMinute<0||
   !Number.isInteger(event.sequence)||event.sequence<0||sequences.has(event.sequence)||
   typeof event.occurredDuringMarketPeriod!=="boolean"||typeof event.afterFinalWhistle!=="boolean")return false;
  ids.add(event.id);sequences.add(event.sequence);return true;
 });
}
export function settleFirstCornerTeam(events:readonly CornerEvent[]):{status:"settled";winningSelectionId:"1"|"2"|"none"}|{status:"invalid";reason:string} {
 if(!validCornerEvents(events))return {status:"invalid",reason:"Invalid or incomplete corner event chronology"};
 const eligible=events.filter(event=>event.occurredDuringMarketPeriod&&!event.afterFinalWhistle);
 if(eligible.length===0)return {status:"settled",winningSelectionId:"none"};
 const first=[...eligible].sort((a,b)=>a.matchMinute-b.matchMinute||a.sequence-b.sequence)[0]!;
 return {status:"settled",winningSelectionId:first.team==="home"?"1":"2"};
}
function validCornerSnapshot(s:CornerCountSnapshot):boolean {
 return !!s&&typeof s==="object"&&s.metric==="corners"&&Number.isInteger(s.firstHalf)&&s.firstHalf>=0&&Number.isInteger(s.fullTime)&&s.fullTime>=s.firstHalf;
}
/** Full-time corner markets use the match's complete corner count. */
export function settleFullTimeCornersOverUnder(s:CornerCountSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!validCornerSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent corner-count snapshot"};
 return settleEuropeanOverUnder(s.fullTime,line,side);
}
export function settleTotalCornersRange(s:CornerCountSnapshot):{status:"settled";winningSelectionId:string}|{status:"invalid";reason:string} {
 if(!validCornerSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent corner-count snapshot"};
 const total=s.fullTime;
 return {status:"settled",winningSelectionId:total<=8?"0-8":total<=11?"9-11":"12-plus"};
}
export function settleFirstHalfCornersRange(s:CornerCountSnapshot):{status:"settled";winningSelectionId:string}|{status:"invalid";reason:string} {
 if(!validCornerSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent corner-count snapshot"};
 const total=s.firstHalf;
 return {status:"settled",winningSelectionId:total<=4?"0-4":total<=6?"5-6":"7-plus"};
}
/** First-half corner markets use only corners recorded before half-time. */
export function settleFirstHalfCornersOverUnder(s:CornerCountSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!validCornerSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent corner-count snapshot"};
 return settleEuropeanOverUnder(s.firstHalf,line,side);
}
/** Second-half corners are the full-time count minus the first-half count. */
export function settleSecondHalfCornersOverUnder(s:CornerCountSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!validCornerSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent corner-count snapshot"};
 return settleEuropeanOverUnder(s.fullTime-s.firstHalf,line,side);
}

export interface ShotCountSnapshot {metric:"shots";firstHalf:number;fullTime:number}
export interface ShotsOnTargetCountSnapshot {metric:"shots_on_target";firstHalf:number;fullTime:number}
function validShotSnapshot(s:{firstHalf:number;fullTime:number}):boolean {
 return !!s&&typeof s==="object"&&Number.isInteger(s.firstHalf)&&s.firstHalf>=0&&Number.isInteger(s.fullTime)&&s.fullTime>=s.firstHalf;
}
/** Total shots and shots on target use separate snapshots and must never be interchanged. */

/** Full-time total shots. */
export function settleFullTimeShotsOverUnder(s:ShotCountSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!s||s.metric!=="shots"||!validShotSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent shot-count snapshot"};
 return settleEuropeanOverUnder(s.fullTime,line,side);
}
/** First-half total shots. */
export function settleFirstHalfShotsOverUnder(s:ShotCountSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!s||s.metric!=="shots"||!validShotSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent shot-count snapshot"};
 return settleEuropeanOverUnder(s.firstHalf,line,side);
}
/** Second-half total shots are full-time shots minus first-half shots. */
export function settleSecondHalfShotsOverUnder(s:ShotCountSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!s||s.metric!=="shots"||!validShotSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent shot-count snapshot"};
 return settleEuropeanOverUnder(s.fullTime-s.firstHalf,line,side);
}
/** Full-time shots on target; the caller must supply the shots-on-target feed, not total shots. */
export function settleFullTimeShotsOnTargetOverUnder(s:ShotsOnTargetCountSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!s||s.metric!=="shots_on_target"||!validShotSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent shots-on-target snapshot"};
 return settleEuropeanOverUnder(s.fullTime,line,side);
}
/** First-half shots on target. */
export function settleFirstHalfShotsOnTargetOverUnder(s:ShotsOnTargetCountSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!s||s.metric!=="shots_on_target"||!validShotSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent shots-on-target snapshot"};
 return settleEuropeanOverUnder(s.firstHalf,line,side);
}
/** Second-half shots on target are full-time shots on target minus first-half shots on target. */
export function settleSecondHalfShotsOnTargetOverUnder(s:ShotsOnTargetCountSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!s||s.metric!=="shots_on_target"||!validShotSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent shots-on-target snapshot"};
 return settleEuropeanOverUnder(s.fullTime-s.firstHalf,line,side);
}

export interface FoulsCommittedSnapshot {metric:"fouls_committed";firstHalf:number;fullTime:number}
export interface FoulsWonSnapshot {metric:"fouls_won";firstHalf:number;fullTime:number}
function validFoulSnapshot(s:{firstHalf:number;fullTime:number}):boolean {
 return !!s&&typeof s==="object"&&Number.isInteger(s.firstHalf)&&s.firstHalf>=0&&Number.isInteger(s.fullTime)&&s.fullTime>=s.firstHalf;
}
/** Fouls committed and fouls won are distinct statistics and use separate inputs. */
export function settleFullTimeFoulsCommittedOverUnder(s:FoulsCommittedSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!s||typeof s!=="object"||s.metric!=="fouls_committed"||!validFoulSnapshot(s))return {status:"invalid",reason:"Invalid fouls-committed snapshot"};
 return settleEuropeanOverUnder(s.fullTime,line,side);
}
export function settleFirstHalfFoulsCommittedOverUnder(s:FoulsCommittedSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!s||typeof s!=="object"||s.metric!=="fouls_committed"||!validFoulSnapshot(s))return {status:"invalid",reason:"Invalid fouls-committed snapshot"};
 return settleEuropeanOverUnder(s.firstHalf,line,side);
}
export function settleSecondHalfFoulsCommittedOverUnder(s:FoulsCommittedSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!s||typeof s!=="object"||s.metric!=="fouls_committed"||!validFoulSnapshot(s))return {status:"invalid",reason:"Invalid fouls-committed snapshot"};
 return settleEuropeanOverUnder(s.fullTime-s.firstHalf,line,side);
}
export function settleFullTimeFoulsWonOverUnder(s:FoulsWonSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!s||typeof s!=="object"||s.metric!=="fouls_won"||!validFoulSnapshot(s))return {status:"invalid",reason:"Invalid fouls-won snapshot"};
 return settleEuropeanOverUnder(s.fullTime,line,side);
}
export function settleFirstHalfFoulsWonOverUnder(s:FoulsWonSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!s||typeof s!=="object"||s.metric!=="fouls_won"||!validFoulSnapshot(s))return {status:"invalid",reason:"Invalid fouls-won snapshot"};
 return settleEuropeanOverUnder(s.firstHalf,line,side);
}
export function settleSecondHalfFoulsWonOverUnder(s:FoulsWonSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!s||typeof s!=="object"||s.metric!=="fouls_won"||!validFoulSnapshot(s))return {status:"invalid",reason:"Invalid fouls-won snapshot"};
 return settleEuropeanOverUnder(s.fullTime-s.firstHalf,line,side);
}

export interface OffsideCountSnapshot {firstHalf:number;fullTime:number}
function validOffsideSnapshot(s:OffsideCountSnapshot):boolean {
 return !!s&&typeof s==="object"&&Number.isInteger(s.firstHalf)&&s.firstHalf>=0&&Number.isInteger(s.fullTime)&&s.fullTime>=s.firstHalf;
}
/** Full-time offside markets use the complete match count. */
export function settleFullTimeOffsidesOverUnder(s:OffsideCountSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!validOffsideSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent offside-count snapshot"};
 return settleEuropeanOverUnder(s.fullTime,line,side);
}
/** First-half offside markets use only the first-half count. */
export function settleFirstHalfOffsidesOverUnder(s:OffsideCountSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!validOffsideSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent offside-count snapshot"};
 return settleEuropeanOverUnder(s.firstHalf,line,side);
}
/** Second-half offsides are the full-time count minus the first-half count. */
export function settleSecondHalfOffsidesOverUnder(s:OffsideCountSnapshot,line:number,side:OverUnderSide):BinarySettlement {
 if(!validOffsideSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent offside-count snapshot"};
 return settleEuropeanOverUnder(s.fullTime-s.firstHalf,line,side);
}

export type CardEventType="yellow"|"direct_red"|"second_yellow_red";
export type CardPeriod="first_half"|"second_half";
export type CardMarketPeriod=CardPeriod|"full_time";
export interface CardEvent {id:string;type:CardEventType;period:CardPeriod;isPlayingParticipant:boolean;occurredDuringMarketPeriod:boolean;afterFinalWhistle:boolean;teamId?:string;teamSide?:"home"|"away"}
export interface CardPointPolicy {yellow:number;directRed:number;secondYellowRed:number}
/** Official iddaa total-card rule: yellow=1, direct red=2, second-yellow red=2; the second yellow is not separately counted. */
export const IDDAA_CARD_COUNT_POLICY:CardPointPolicy={yellow:1,directRed:2,secondYellowRed:2};
/** Nesine official football rules: yellow=1, direct/second-yellow red=2. Kept source-specific even though current weights match Iddaa. */
export const NESINE_CARD_COUNT_POLICY:CardPointPolicy={yellow:1,directRed:2,secondYellowRed:2};
function validCardEventList(events:readonly CardEvent[]):boolean {
 if(!Array.isArray(events))return false;
 const ids=new Set<string>();
 return events.every(event=>{
  if(!event||typeof event!=="object"||typeof event.id!=="string"||event.id.length===0||ids.has(event.id)||
   !(event.type==="yellow"||event.type==="direct_red"||event.type==="second_yellow_red")||
   !(event.period==="first_half"||event.period==="second_half")||
   typeof event.isPlayingParticipant!=="boolean"||typeof event.occurredDuringMarketPeriod!=="boolean"||
   typeof event.afterFinalWhistle!=="boolean")return false;
  ids.add(event.id);
  return true;
 });
}
function eligibleCardEvents(events:readonly CardEvent[],period?:CardMarketPeriod):CardEvent[] {
 const ids=new Set<string>();
 return events.filter(event=>{
  if(!event||typeof event!=="object"||!event.id||ids.has(event.id)||!event.isPlayingParticipant||!event.occurredDuringMarketPeriod||event.afterFinalWhistle||(period!=="full_time"&&period!==undefined&&event.period!==period))return false;
  ids.add(event.id);
  return true;
 });
}
/** Counts distinct eligible card events; it does not convert cards into points. */
export function settleRedCardOccurs(events:readonly CardEvent[]):{status:"settled";winningSelectionId:"yes"|"no"}|{status:"invalid";reason:string} {
 if(!validCardEventList(events))return {status:"invalid",reason:"Invalid or incomplete card events"};
 const occurred=eligibleCardEvents(events).some(event=>event.type==="direct_red"||event.type==="second_yellow_red");
 return {status:"settled",winningSelectionId:occurred?"yes":"no"};
}
export function calculateCardCount(events:readonly CardEvent[]):number {
 if(!validCardEventList(events))return Number.NaN;
 return eligibleCardEvents(events).length;
}
/** Counts eligible cards in one period; full_time aggregates both halves. */
export function calculateCardCountForPeriod(events:readonly CardEvent[],period:CardMarketPeriod):number {
 if(!validCardEventList(events))return Number.NaN;
 if(period!=="first_half"&&period!=="second_half"&&period!=="full_time")return Number.NaN;
 return eligibleCardEvents(events,period).length;
}
/** Card points are policy-injected because operator scoring rules can differ. */
export function isValidCardPointPolicy(policy:CardPointPolicy):boolean {
 if(!policy||typeof policy!=="object")return false;
 return [policy.yellow,policy.directRed,policy.secondYellowRed].every(value=>Number.isFinite(value)&&value>=0);
}
/** Calculates operator-defined card points for one period; full_time aggregates both halves. */
export function calculateCardPointsForPeriod(events:readonly CardEvent[],policy:CardPointPolicy,period:CardMarketPeriod):number {
 if(!validCardEventList(events))return Number.NaN;
 if(period!=="first_half"&&period!=="second_half"&&period!=="full_time")return Number.NaN;
 if(!isValidCardPointPolicy(policy))return Number.NaN;
 return eligibleCardEvents(events,period).reduce((sum,event)=>sum+(event.type==="yellow"?policy.yellow:event.type==="direct_red"?policy.directRed:policy.secondYellowRed),0);
}
/** Returns NaN for an invalid operator policy so callers can fail closed. */
export function calculateCardPoints(events:readonly CardEvent[],policy:CardPointPolicy):number {
 if(!validCardEventList(events))return Number.NaN;
 if(!isValidCardPointPolicy(policy))return Number.NaN;
 return eligibleCardEvents(events).reduce((sum,event)=>sum+(event.type==="yellow"?policy.yellow:event.type==="direct_red"?policy.directRed:policy.secondYellowRed),0);
}

export function settleTotalGoalsRange(homeGoals:number,awayGoals:number):{status:"settled";winningSelectionId:string}|{status:"invalid";reason:string} {
 if(!Number.isInteger(homeGoals)||!Number.isInteger(awayGoals)||homeGoals<0||awayGoals<0)return {status:"invalid",reason:"Scores must be non-negative integers"};
 const total=homeGoals+awayGoals;
 const winningSelectionId=total<=1?"0-1":total<=3?"2-3":total<=5?"4-5":"6-plus";
 return {status:"settled",winningSelectionId};
}


export interface PassCountSnapshot {
 metric:"passes_attempted"|"passes_completed"|"passes_failed";
 firstHalf:number;
 fullTime:number;
}
function validPassSnapshot(s:PassCountSnapshot):boolean {
 return Number.isInteger(s.firstHalf)&&s.firstHalf>=0&&Number.isInteger(s.fullTime)&&s.fullTime>=s.firstHalf;
}
function passValueForPeriod(s:PassCountSnapshot,period:"first_half"|"second_half"|"full_time"):number {
 return period==="first_half"?s.firstHalf:period==="second_half"?s.fullTime-s.firstHalf:s.fullTime;
}
/** Pass attempts, completions and failures are separate metrics. */
export function settlePassesOverUnder(s:PassCountSnapshot,period:"first_half"|"second_half"|"full_time",line:number,side:OverUnderSide):BinarySettlement {
 if(!s||typeof s!=="object"||!["passes_attempted","passes_completed","passes_failed"].includes(s.metric)||!validPassSnapshot(s))return {status:"invalid",reason:"Invalid pass-count snapshot"};
 if(period!=="first_half"&&period!=="second_half"&&period!=="full_time")return {status:"invalid",reason:"Unknown pass-count period"};
 return settleEuropeanOverUnder(passValueForPeriod(s,period),line,side);
}
/** Checks that completed + failed passes reconcile to attempts for each half and full time. */
export function arePassCountsConsistent(attempted:PassCountSnapshot,completed:PassCountSnapshot,failed:PassCountSnapshot):boolean {
 if(!attempted||typeof attempted!=="object"||!completed||typeof completed!=="object"||!failed||typeof failed!=="object"||attempted.metric!=="passes_attempted"||completed.metric!=="passes_completed"||failed.metric!=="passes_failed")return false;
 if(!validPassSnapshot(attempted)||!validPassSnapshot(completed)||!validPassSnapshot(failed))return false;
 return attempted.firstHalf===completed.firstHalf+failed.firstHalf&&attempted.fullTime===completed.fullTime+failed.fullTime;
}


export type PossessionPeriod="first_half"|"second_half"|"full_time";
export type PossessionTeam="home"|"away";
export interface PossessionSnapshot {
 firstHalf:{home:number;away:number};
 secondHalf:{home:number;away:number};
 fullTime:{home:number;away:number};
}
function validPossessionPair(pair:{home:number;away:number}):boolean {
 return !!pair&&typeof pair==="object"&&Number.isFinite(pair.home)&&Number.isFinite(pair.away)&&pair.home>=0&&pair.home<=100&&pair.away>=0&&pair.away<=100&&Math.abs(pair.home+pair.away-100)<=1.5;
}
function validPossessionSnapshot(s:PossessionSnapshot):boolean {
 return !!s&&typeof s==="object"&&!!s.firstHalf&&!!s.secondHalf&&!!s.fullTime&&validPossessionPair(s.firstHalf)&&validPossessionPair(s.secondHalf)&&validPossessionPair(s.fullTime);
}
/** Possession is a percentage, not an event count. Each period must come from its own provider value. */
export type PossessionSettlement={status:"settled";outcome:"win"|"loss"|"push"}|{status:"invalid";reason:string};
export function settlePossessionOverUnder(s:PossessionSnapshot,period:PossessionPeriod,team:PossessionTeam,line:number,side:OverUnderSide):PossessionSettlement {
 if(!validPossessionSnapshot(s))return {status:"invalid",reason:"Invalid or inconsistent possession percentages"};
 if(period!=="first_half"&&period!=="second_half"&&period!=="full_time")return {status:"invalid",reason:"Unknown possession period"};
 if(team!=="home"&&team!=="away")return {status:"invalid",reason:"Unknown possession team"};
 if(!Number.isFinite(line)||line<0||line>100||!Number.isInteger(line*2)||line*2%2===0)return {status:"invalid",reason:"Possession line must be a valid half-point percentage from 0.5 to 99.5"};
 if(side!=="over"&&side!=="under")return {status:"invalid",reason:"Unknown over/under side"};
 const value=period==="first_half"?s.firstHalf[team]:period==="second_half"?s.secondHalf[team]:s.fullTime[team];
 if(value===line)return {status:"settled",outcome:"push"};
 const over=value>line;
 return {status:"settled",outcome:(side==="over"?over:!over)?"win":"loss"};
}




export interface ThrowInCountSnapshot {metric:"throw_ins";firstHalf:number;fullTime:number}
function validThrowInSnapshot(s:ThrowInCountSnapshot):boolean {
 return !!s&&typeof s==="object"&&s.metric==="throw_ins"&&Number.isInteger(s.firstHalf)&&s.firstHalf>=0&&Number.isInteger(s.fullTime)&&s.fullTime>=s.firstHalf;
}
/** Throw-ins are counted separately from corners, fouls and free kicks. */
export function settleThrowInsOverUnder(s:ThrowInCountSnapshot,period:"first_half"|"second_half"|"full_time",line:number,side:OverUnderSide):BinarySettlement {
 if(!validThrowInSnapshot(s))return {status:"invalid",reason:"Invalid throw-in count snapshot"};
 if(period!=="first_half"&&period!=="second_half"&&period!=="full_time")return {status:"invalid",reason:"Unknown throw-in period"};
 const value=period==="first_half"?s.firstHalf:period==="second_half"?s.fullTime-s.firstHalf:s.fullTime;
 return settleEuropeanOverUnder(value,line,side);
}


export type GoalMethod="header"|"right_foot"|"left_foot"|"other_body_part"|"own_goal"|"penalty"|"direct_free_kick";
export type GoalMethodPeriod="first_half"|"second_half"|"full_time";
export interface GoalMethodEvent {goalId:string;method:GoalMethod;period:"first_half"|"second_half"}
const GOAL_METHODS:readonly GoalMethod[]=["header","right_foot","left_foot","other_body_part","own_goal","penalty","direct_free_kick"];
/** Counts provider-mapped primary goal categories only. Each goal must map to exactly one category (e.g. penalty is not also counted as right_foot); no category is inferred. Duplicate goal IDs are ignored; unknown methods fail closed. */
export function calculateGoalMethodCount(events:readonly GoalMethodEvent[],method:GoalMethod,period:GoalMethodPeriod):number {
 if(!Array.isArray(events))return Number.NaN;
 if(!GOAL_METHODS.includes(method)||(period!=="first_half"&&period!=="second_half"&&period!=="full_time"))return Number.NaN;
 const ids=new Set<string>();
 let count=0;
 for(const event of events){
  if(!event||typeof event!=="object")return Number.NaN;
  if(!event.goalId||ids.has(event.goalId))continue;
  ids.add(event.goalId);
  if(!GOAL_METHODS.includes(event.method)||(event.period!=="first_half"&&event.period!=="second_half"))return Number.NaN;
  if(event.method===method&&(period==="full_time"||event.period===period))count++;
 }
 return count;
}


export interface PenaltyAwardEvent {
 id:string;
 period:"first_half"|"second_half";
 awarded:boolean;
 occurredDuringMarketPeriod:boolean;
 afterFinalWhistle:boolean;
}
function validPenaltyAwardEvents(events:readonly PenaltyAwardEvent[]):boolean {
 if(!Array.isArray(events))return false;
 const ids=new Set<string>();
 return events.every(event=>{
  if(!event||typeof event!=="object"||typeof event.id!=="string"||event.id.length===0||ids.has(event.id)||
   !(event.period==="first_half"||event.period==="second_half")||
   typeof event.awarded!=="boolean"||typeof event.occurredDuringMarketPeriod!=="boolean"||
   typeof event.afterFinalWhistle!=="boolean")return false;
  ids.add(event.id);
  return true;
 });
}
/** A penalty counts when awarded, whether scored or missed; a goal-method record alone is insufficient. */
export function settlePenaltyOccurs(events:readonly PenaltyAwardEvent[]):{status:"settled";winningSelectionId:"yes"|"no"}|{status:"invalid";reason:string} {
 if(!validPenaltyAwardEvents(events))return {status:"invalid",reason:"Invalid or incomplete penalty-award events"};
 const occurred=events.some(event=>event.awarded&&event.occurredDuringMarketPeriod&&!event.afterFinalWhistle);
 return {status:"settled",winningSelectionId:occurred?"yes":"no"};
}
export type OddEvenSide="odd"|"even";
export type OddEvenPeriod="first_half"|"second_half"|"full_time";
export interface OddEvenCountSnapshot {metric:"goals"|"corners";firstHalf:number;fullTime:number}
function validOddEvenSnapshot(s:OddEvenCountSnapshot):boolean {
 return !!s&&typeof s==="object"&&(s.metric==="goals"||s.metric==="corners")&&Number.isInteger(s.firstHalf)&&s.firstHalf>=0&&Number.isInteger(s.fullTime)&&s.fullTime>=s.firstHalf;
}
/** Parity applies to the numeric event total, never to a score string (e.g. 1-0). */
export function settleOddEven(s:OddEvenCountSnapshot,period:OddEvenPeriod,selection:OddEvenSide):BinarySettlement {
 if(!validOddEvenSnapshot(s))return {status:"invalid",reason:"Invalid odd/even count snapshot"};
 if(period!=="first_half"&&period!=="second_half"&&period!=="full_time")return {status:"invalid",reason:"Unknown odd/even period"};
 if(selection!=="odd"&&selection!=="even")return {status:"invalid",reason:"Unknown odd/even selection"};
 const total=period==="first_half"?s.firstHalf:period==="second_half"?s.fullTime-s.firstHalf:s.fullTime;
 const isOdd=total%2===1;
 return {status:"settled",outcome:(selection==="odd"?isOdd:!isOdd)?"win":"loss"};
}


export type VarEventType="check"|"monitor_review"|"decision_changed";
export type VarEventPeriod="first_half"|"second_half";
export interface VarEvent {eventId:string;eventType:VarEventType;period:VarEventPeriod}
export type YesNoSelection="yes"|"no";
export type VarMarketPeriod=VarEventPeriod|"full_time";
const VAR_EVENT_TYPES:readonly VarEventType[]=["check","monitor_review","decision_changed"];
/** A VAR check is not automatically a monitor review or a changed decision. Count only explicit provider-classified events. */
export function settleVarEventOccurred(events:readonly VarEvent[],eventType:VarEventType,period:VarMarketPeriod,selection:YesNoSelection):BinarySettlement {
 if(!Array.isArray(events))return {status:"invalid",reason:"Invalid VAR event list"};
 if(!VAR_EVENT_TYPES.includes(eventType))return {status:"invalid",reason:"Unknown VAR event type"};
 if(period!=="first_half"&&period!=="second_half"&&period!=="full_time")return {status:"invalid",reason:"Unknown VAR period"};
 if(selection!=="yes"&&selection!=="no")return {status:"invalid",reason:"Unknown VAR yes/no selection"};
 const ids=new Set<string>();
 let occurred=false;
 for(const event of events){
  if(!event||typeof event!=="object")return {status:"invalid",reason:"Invalid VAR event record"};
  if(!event.eventId||ids.has(event.eventId))continue;
  ids.add(event.eventId);
  if(!VAR_EVENT_TYPES.includes(event.eventType)||(event.period!=="first_half"&&event.period!=="second_half"))return {status:"invalid",reason:"Invalid VAR event record"};
  if(event.eventType===eventType&&(period==="full_time"||event.period===period))occurred=true;
 }
 return {status:"settled",outcome:(selection==="yes"?occurred:!occurred)?"win":"loss"};
}


export interface TimedGoalEvent {goalId:string;matchMinute:number;addedTime?:number;period:"first_half"|"second_half"}
export type GoalTimeSelection="yes"|"no";
/** Added-time goals use their displayed base minute (45+ => 45, 90+ => 90). Minute ranges are inclusive. */
export function settleGoalInMinuteRange(events:readonly TimedGoalEvent[],startMinute:number,endMinute:number,selection:GoalTimeSelection):BinarySettlement {
 if(!Array.isArray(events))return {status:"invalid",reason:"Invalid goal event list"};
 if(!Number.isInteger(startMinute)||!Number.isInteger(endMinute)||startMinute<0||endMinute>90||startMinute>endMinute)return {status:"invalid",reason:"Invalid inclusive goal-minute range"};
 if(selection!=="yes"&&selection!=="no")return {status:"invalid",reason:"Unknown goal-time selection"};
 const ids=new Set<string>();
 let found=false;
 for(const event of events){
  if(!event||typeof event!=="object")return {status:"invalid",reason:"Invalid timed-goal event"};
  if(!event.goalId||ids.has(event.goalId))continue;
  ids.add(event.goalId);
  if(!Number.isInteger(event.matchMinute)||event.matchMinute<1||event.matchMinute>90||
     (event.period!=="first_half"&&event.period!=="second_half")||
     (event.period==="first_half"&&event.matchMinute>45)||
     (event.period==="second_half"&&event.matchMinute<46)||
     (event.addedTime!==undefined&&(!Number.isInteger(event.addedTime)||event.addedTime<0))||
     (event.addedTime!==undefined&&event.matchMinute!==45&&event.matchMinute!==90)){
   return {status:"invalid",reason:"Invalid timed-goal event"};
  }
  if(event.matchMinute>=startMinute&&event.matchMinute<=endMinute)found=true;
 }
 return {status:"settled",outcome:(selection==="yes"?found:!found)?"win":"loss"};
}


export type GoalScoringSide="home"|"away";
export type FirstLastGoalSelection=GoalScoringSide|"no_goal";
export type FirstLastGoalKind="first"|"last";
export interface TeamGoalEvent {goalId:string;scoringSide:GoalScoringSide;matchMinute:number;addedTime?:number;period:"first_half"|"second_half";sequence:number}
function validTeamGoalEvents(events:readonly TeamGoalEvent[]):boolean {
 if(!Array.isArray(events))return false;
 const ids=new Map<string,TeamGoalEvent>();
 const sequences=new Set<number>();
 for(const event of events){
  if(!event||typeof event!=="object"||!event.goalId)return false;
  const previous=ids.get(event.goalId);
  if(previous){
   const same=previous.scoringSide===event.scoringSide&&
    previous.matchMinute===event.matchMinute&&
    previous.addedTime===event.addedTime&&
    previous.period===event.period&&
    previous.sequence===event.sequence;
   if(!same)return false;
   continue;
  }
  if(!Number.isInteger(event.sequence)||event.sequence<0||sequences.has(event.sequence))return false;
  sequences.add(event.sequence);
  ids.set(event.goalId,event);
  if((event.scoringSide!=="home"&&event.scoringSide!=="away")||
     !Number.isInteger(event.matchMinute)||event.matchMinute<1||event.matchMinute>90||
     (event.period!=="first_half"&&event.period!=="second_half")||
     (event.period==="first_half"&&event.matchMinute>45)||
     (event.period==="second_half"&&event.matchMinute<46)||
     (event.addedTime!==undefined&&(!Number.isInteger(event.addedTime)||event.addedTime<0))||
     (event.addedTime!==undefined&&event.matchMinute!==45&&event.matchMinute!==90))return false;
 }
 return true;
}
export type GoalAddedTimePeriod="first_half"|"second_half";
/** A stoppage-time goal must be explicitly timestamped as 45+N or 90+N by the verified event feed. */
export function settleGoalInAddedTime(
 events:readonly TeamGoalEvent[],period:GoalAddedTimePeriod,selection:YesNoSelection
):BinarySettlement {
 if(period!=="first_half"&&period!=="second_half")return {status:"invalid",reason:"Unknown added-time period"};
 if(selection!=="yes"&&selection!=="no")return {status:"invalid",reason:"Unknown yes/no selection"};
 if(!validTeamGoalEvents(events))return {status:"invalid",reason:"Invalid or inconsistent goal event data"};
 const targetMinute=period==="first_half"?45:90;
 const found=events.some(event=>event.matchMinute===targetMinute&&(event.addedTime??0)>0);
 return {status:"settled",outcome:(selection==="yes")===found?"win":"loss"};
}

/** Team goals are credited to the scoringSide supplied by the official event feed, including own goals. */
export type TeamGoalCountPeriod="first_half"|"second_half"|"full_time";
export function settleTeamGoalsOverUnder(events:readonly TeamGoalEvent[],team:GoalScoringSide,period:TeamGoalCountPeriod,line:number,side:OverUnderSide):BinarySettlement {
 if(team!=="home"&&team!=="away")return {status:"invalid",reason:"Unknown team side"};
 if(period!=="first_half"&&period!=="second_half"&&period!=="full_time")return {status:"invalid",reason:"Unknown team-goal period"};
 if(!validTeamGoalEvents(events))return {status:"invalid",reason:"Invalid or inconsistent goal event data"};
 const unique=events.filter((event,index)=>events.findIndex(other=>other.goalId===event.goalId)===index);
 const actual=unique.filter(event=>event.scoringSide===team&&(period==="full_time"||event.period===period)).length;
 return settleEuropeanOverUnder(actual,line,side);
}

/** Total goals across both teams in one period; own goals follow the official scoring-side attribution. */
export function settleTotalGoalsOverUnder(events:readonly TeamGoalEvent[],period:TeamGoalCountPeriod,line:number,side:OverUnderSide):BinarySettlement {
 if(period!=="first_half"&&period!=="second_half"&&period!=="full_time")return {status:"invalid",reason:"Unknown total-goal period"};
 if(!validTeamGoalEvents(events))return {status:"invalid",reason:"Invalid or inconsistent goal event data"};
 const unique=events.filter((event,index)=>events.findIndex(other=>other.goalId===event.goalId)===index);
 const actual=unique.filter(event=>period==="full_time"||event.period===period).length;
 return settleEuropeanOverUnder(actual,line,side);
}


/** Team-to-score means at least one goal credited to that team's official scoring side in the selected period. */
export function settleTeamToScore(events:readonly TeamGoalEvent[],team:GoalScoringSide,period:TeamGoalCountPeriod,selection:YesNoSelection):BinarySettlement {
 if(team!=="home"&&team!=="away")return {status:"invalid",reason:"Unknown team side"};
 if(period!=="first_half"&&period!=="second_half"&&period!=="full_time")return {status:"invalid",reason:"Unknown team-goal period"};
 if(selection!=="yes"&&selection!=="no")return {status:"invalid",reason:"Unknown yes/no selection"};
 if(!validTeamGoalEvents(events))return {status:"invalid",reason:"Invalid or inconsistent goal event data"};
 const unique=events.filter((event,index)=>events.findIndex(other=>other.goalId===event.goalId)===index);
 const scored=unique.some(event=>event.scoringSide===team&&(period==="full_time"||event.period===period));
 return {status:"settled",outcome:(selection==="yes")===scored?"win":"loss"};
}
/** Clean sheet is settled from the opponent's official goal events; own-team scoring is irrelevant. */
export function settleTeamCleanSheet(events:readonly TeamGoalEvent[],team:GoalScoringSide,period:TeamGoalCountPeriod,selection:YesNoSelection):BinarySettlement {
 if(team!=="home"&&team!=="away")return {status:"invalid",reason:"Unknown team side"};
 if(period!=="first_half"&&period!=="second_half"&&period!=="full_time")return {status:"invalid",reason:"Unknown clean-sheet period"};
 if(selection!=="yes"&&selection!=="no")return {status:"invalid",reason:"Unknown yes/no selection"};
 if(!validTeamGoalEvents(events))return {status:"invalid",reason:"Invalid or inconsistent goal event data"};
 const unique=events.filter((event,index)=>events.findIndex(other=>other.goalId===event.goalId)===index);
 const conceded=unique.some(event=>event.scoringSide!==(team)&&(period==="full_time"||event.period===period));
 const keptClean= !conceded;
 return {status:"settled",outcome:(selection==="yes")===keptClean?"win":"loss"};
}

export type TeamHalfGoalPattern="no_no"|"yes_no"|"yes_yes"|"no_yes";
export type TeamHalfGoalMetric="scored"|"conceded";
/** Pattern order is always first half, then second half; scored and conceded are distinct markets. */
export function settleTeamHalfGoalPattern(events:readonly TeamGoalEvent[],team:GoalScoringSide,metric:TeamHalfGoalMetric,selection:TeamHalfGoalPattern):BinarySettlement {
 if(team!=="home"&&team!=="away")return {status:"invalid",reason:"Unknown team side"};
 if(metric!=="scored"&&metric!=="conceded")return {status:"invalid",reason:"Unknown team half-goal metric"};
 if(!["no_no","yes_no","yes_yes","no_yes"].includes(selection))return {status:"invalid",reason:"Unknown first/second-half goal pattern"};
 if(!validTeamGoalEvents(events))return {status:"invalid",reason:"Invalid or inconsistent goal event data"};
 const unique=events.filter((event,index)=>events.findIndex(other=>other.goalId===event.goalId)===index);
 const belongs=(event:TeamGoalEvent)=>metric==="scored"?event.scoringSide===team:event.scoringSide!==(team);
 const first=unique.some(event=>belongs(event)&&event.period==="first_half");
 const second=unique.some(event=>belongs(event)&&event.period==="second_half");
 const actual:TeamHalfGoalPattern=first?(second?"yes_yes":"yes_no"):(second?"no_yes":"no_no");
 return {status:"settled",outcome:actual===selection?"win":"loss"};
}

export type TeamGoalBand="0"|"1"|"2"|"3"|"4_plus";
/** Exact team-goal buckets; 4_plus includes four or more goals. */
export function settleTeamGoalBand(events:readonly TeamGoalEvent[],team:GoalScoringSide,period:TeamGoalCountPeriod,selection:TeamGoalBand):BinarySettlement {
 if(team!=="home"&&team!=="away")return {status:"invalid",reason:"Unknown team side"};
 if(period!=="first_half"&&period!=="second_half"&&period!=="full_time")return {status:"invalid",reason:"Unknown team-goal period"};
 if(!["0","1","2","3","4_plus"].includes(selection))return {status:"invalid",reason:"Unknown team-goal band"};
 if(!validTeamGoalEvents(events))return {status:"invalid",reason:"Invalid or inconsistent goal event data"};
 const unique=events.filter((event,index)=>events.findIndex(other=>other.goalId===event.goalId)===index);
 const actual=unique.filter(event=>event.scoringSide===team&&(period==="full_time"||event.period===period)).length;
 const outcome=selection==="4_plus"?actual>=4? "win":"loss":actual===Number(selection)?"win":"loss";
 return {status:"settled",outcome};
}

/** Uses match period, displayed minute and provider event sequence; never guesses order from array position. */
export function settleFirstOrLastGoalTeam(events:readonly TeamGoalEvent[],kind:FirstLastGoalKind,selection:FirstLastGoalSelection):BinarySettlement {
 if(kind!=="first"&&kind!=="last")return {status:"invalid",reason:"Unknown first/last goal market"};
 if(selection!=="home"&&selection!=="away"&&selection!=="no_goal")return {status:"invalid",reason:"Unknown scoring-team selection"};
 if(!validTeamGoalEvents(events))return {status:"invalid",reason:"Invalid or inconsistent goal event data"};
 const unique=events.filter((event,index)=>events.findIndex(other=>other.goalId===event.goalId)===index);
 if(unique.length===0)return {status:"settled",outcome:selection==="no_goal"?"win":"loss"};
 const sorted=[...unique].sort((a,b)=>{
  const periodOrder=(a.period==="first_half"?0:1)-(b.period==="first_half"?0:1);
  if(periodOrder!==0)return periodOrder;
  const minuteOrder=a.matchMinute-b.matchMinute;
  if(minuteOrder!==0)return minuteOrder;
  const addedOrder=(a.addedTime??0)-(b.addedTime??0);
  if(addedOrder!==0)return addedOrder;
  return a.sequence-b.sequence;
 });
 const chosen=(kind==="first"?sorted[0]:sorted[sorted.length-1])!;
 return {status:"settled",outcome:selection===chosen.scoringSide?"win":"loss"};
}

export function settleFirstGoalTeam(events:readonly TeamGoalEvent[]):{status:"settled";winningSelectionId:"1"|"2"|"none"}|{status:"invalid";reason:string} {
 const selections:[FirstLastGoalSelection,"1"|"2"|"none"][]=[["home","1"],["away","2"],["no_goal","none"]];
 for(const [selection,winningSelectionId] of selections){
  const result=settleFirstOrLastGoalTeam(events,"first",selection);
  if(result.status==="invalid")return {status:"invalid",reason:result.reason};
  if(result.outcome==="win")return {status:"settled",winningSelectionId};
 }
 return {status:"invalid",reason:"First-goal outcome could not be resolved"};
}
export function settleLastGoalTeam(events:readonly TeamGoalEvent[]):{status:"settled";winningSelectionId:"1"|"2"|"none"}|{status:"invalid";reason:string} {
 const selections:[FirstLastGoalSelection,"1"|"2"|"none"][]=[["home","1"],["away","2"],["no_goal","none"]];
 for(const [selection,winningSelectionId] of selections){
  const result=settleFirstOrLastGoalTeam(events,"last",selection);
  if(result.status==="invalid")return {status:"invalid",reason:result.reason};
  if(result.outcome==="win")return {status:"settled",winningSelectionId};
 }
 return {status:"invalid",reason:"Last-goal outcome could not be resolved"};
}
export type FirstLastGoalTeamPeriodSelection=
 | "home-first_half"|"home-second_half"
 | "away-first_half"|"away-second_half"
 | "no_goal";

/** Settles first/last scorer together with the half, using official goal-event chronology. */
export function settleFirstOrLastGoalTeamAndPeriod(
 events:readonly TeamGoalEvent[],
 kind:FirstLastGoalKind,
 selection:FirstLastGoalTeamPeriodSelection
):BinarySettlement {
 if(kind!=="first"&&kind!=="last")return {status:"invalid",reason:"Unknown first/last goal market"};
 if(!["home-first_half","home-second_half","away-first_half","away-second_half","no_goal"].includes(selection))return {status:"invalid",reason:"Unknown scoring-team and period selection"};
 if(!validTeamGoalEvents(events))return {status:"invalid",reason:"Invalid or inconsistent goal event data"};
 const unique=events.filter((event,index)=>events.findIndex(other=>other.goalId===event.goalId)===index);
 if(unique.length===0)return {status:"settled",outcome:selection==="no_goal"?"win":"loss"};
 const sorted=[...unique].sort((a,b)=>{
  const periodOrder=(a.period==="first_half"?0:1)-(b.period==="first_half"?0:1);
  if(periodOrder!==0)return periodOrder;
  const minuteOrder=a.matchMinute-b.matchMinute;
  if(minuteOrder!==0)return minuteOrder;
  const addedOrder=(a.addedTime??0)-(b.addedTime??0);
  if(addedOrder!==0)return addedOrder;
  return a.sequence-b.sequence;
 });
 const chosen=(kind==="first"?sorted[0]:sorted[sorted.length-1])!;
 const winningSelection=`${chosen.scoringSide}-${chosen.period}`;
 return {status:"settled",outcome:selection===winningSelection?"win":"loss"};
}
