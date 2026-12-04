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

export type CardEventType="yellow"|"direct_red"|"second_yellow_red";
export interface CardEvent {id:string;type:CardEventType;isPlayingParticipant:boolean;occurredDuringMarketPeriod:boolean;afterFinalWhistle:boolean}
export interface CardPointPolicy {yellow:number;directRed:number;secondYellowRed:number}
/** Card points are policy-injected because operator scoring rules can differ. */
export function calculateCardPoints(events:readonly CardEvent[],policy:CardPointPolicy):number {
 const ids=new Set<string>();
 let points=0;
 for(const event of events){
  if(ids.has(event.id)||!event.isPlayingParticipant||!event.occurredDuringMarketPeriod||event.afterFinalWhistle)continue;
  ids.add(event.id);
  points+=event.type==="yellow"?policy.yellow:event.type==="direct_red"?policy.directRed:policy.secondYellowRed;
 }
 return points;
}

export function settleTotalGoalsRange(homeGoals:number,awayGoals:number):{status:"settled";winningSelectionId:string}|{status:"invalid";reason:string} {
 if(!Number.isInteger(homeGoals)||!Number.isInteger(awayGoals)||homeGoals<0||awayGoals<0)return {status:"invalid",reason:"Scores must be non-negative integers"};
 const total=homeGoals+awayGoals;
 const winningSelectionId=total<=1?"0-1":total<=3?"2-3":total<=5?"4-5":"6-plus";
 return {status:"settled",winningSelectionId};
}
