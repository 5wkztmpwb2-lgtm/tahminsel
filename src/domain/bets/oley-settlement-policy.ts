export type SportotoFixedOddsEventState =
  | "postponed"
  | "cancelled"
  | "interrupted"
  | "restarted_from_beginning"
  | "resumed"
  | "completed";

export type SportotoSettlementDecision =
  | {status:"wait"; reason:string; deadlineLocalDate:string}
  | {status:"void_at_1_00"; reason:string; deadlineLocalDate:string}
  | {status:"settle_at_interruption"; reason:string; deadlineLocalDate:string}
  | {status:"settle_restarted_fixture_at_interruption_score"; reason:string; deadlineLocalDate:string}
  | {status:"normal_completion_settlement"; reason:string}
  | {status:"blocked"; reason:string};

/** Add one calendar day to a validated ISO date without using a rolling 24-hour duration. */
function nextIsoDate(date:string):string|null {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed=new Date(`${date}T00:00:00.000Z`);
  if(Number.isNaN(parsed.getTime())||parsed.toISOString().slice(0,10)!==date) return null;
  parsed.setUTCDate(parsed.getUTCDate()+1);
  return parsed.toISOString().slice(0,10);
}

function localIsoDate(instant:string,timeZone:string):string|null {
  const date=new Date(instant);
  if(Number.isNaN(date.getTime())) return null;
  try {
    const parts=new Intl.DateTimeFormat("en-CA",{
      timeZone,year:"numeric",month:"2-digit",day:"2-digit"
    }).formatToParts(date);
    const part=(type:string)=>parts.find(item=>item.type===type)?.value;
    const year=part("year"),month=part("month"),day=part("day");
    return year&&month&&day?`${year}-${month}-${day}`:null;
  } catch {
    return null;
  }
}

export interface SportotoFixedOddsSettlementInput {
  /** Must be explicitly confirmed as a fixed-odds İddaa product governed by this plan. */
  productScope:"confirmed_fixed_odds_iddaa"|"other"|"unknown";
  eventState:SportotoFixedOddsEventState;
  scheduledMatchDate:string;
  matchCountryTimeZone:string;
  evaluatedAt:string;
  /** True only when this selection cannot change if the match later resumes. */
  selectionIrrevocablyDetermined?:boolean|null;
}

/**
 * Applies the current Spor Toto fixed-odds game-plan general rules to confirmed
 * confirmed fixed-odds İddaa products. It decides the settlement route only; it does
 * not calculate a winning selection or replace the operator's official result feed.
 */
export function decideSportotoFixedOddsSettlement(input:SportotoFixedOddsSettlementInput):SportotoSettlementDecision {
  if(input.productScope!=="confirmed_fixed_odds_iddaa") {
    return {status:"blocked",reason:"Product is not confirmed as a fixed-odds İddaa product governed by the Spor Toto plan"};
  }
  const nextDay=nextIsoDate(input.scheduledMatchDate);
  const currentLocalDate=localIsoDate(input.evaluatedAt,input.matchCountryTimeZone);
  if(!nextDay||!currentLocalDate) {
    return {status:"blocked",reason:"Scheduled date, evaluation instant, or match-country timezone is invalid"};
  }
  if(input.eventState==="completed") {
    return {status:"normal_completion_settlement",reason:"Completed event follows the normal verified result-settlement path"};
  }
  if(input.eventState==="resumed") {
    return {status:"wait",reason:"The interrupted match has resumed; wait for its official completion",deadlineLocalDate:nextDay};
  }
  if(input.eventState==="restarted_from_beginning") {
    return {
      status:"settle_restarted_fixture_at_interruption_score",
      reason:"A fixture restarted from the beginning is evaluated using the score at the original interruption",
      deadlineLocalDate:nextDay
    };
  }
  const deadlinePassed=currentLocalDate>nextDay;
  if(input.eventState==="postponed"||input.eventState==="cancelled") {
    return deadlinePassed
      ? {status:"void_at_1_00",reason:"The match was not played by the end of the next local calendar day",deadlineLocalDate:nextDay}
      : {status:"wait",reason:"The next local calendar-day window has not expired",deadlineLocalDate:nextDay};
  }
  if(input.eventState==="interrupted") {
    if(input.selectionIrrevocablyDetermined===true) {
      return {status:"settle_at_interruption",reason:"The selection outcome was irrevocably determined at interruption",deadlineLocalDate:nextDay};
    }
    if(!deadlinePassed) {
      return {status:"wait",reason:"Wait for resumption or expiry of the next local calendar-day window",deadlineLocalDate:nextDay};
    }
    if(input.selectionIrrevocablyDetermined===false) {
      return {
        status:"void_at_1_00",
        reason:"The match did not resume within the next local calendar-day window and this selection was not determined",
        deadlineLocalDate:nextDay
      };
    }
    return {status:"blocked",reason:"Selection finality is unknown after the interruption deadline; official settlement evidence is required"};
  }
  return {status:"blocked",reason:"Unsupported event state"};
}

/** Oley wrapper: enable only after the listed product is confirmed as fixed-odds İddaa. */
export type OleyFixedOddsSettlementInput=SportotoFixedOddsSettlementInput;
export function decideOleyFixedOddsSettlement(input:OleyFixedOddsSettlementInput):SportotoSettlementDecision {
  return decideSportotoFixedOddsSettlement(input);
}

/** Bilyoner wrapper: its help centre links to the same current Spor Toto İddaa plan. */
export type BilyonerFixedOddsSettlementInput=SportotoFixedOddsSettlementInput;
export function decideBilyonerFixedOddsSettlement(input:BilyonerFixedOddsSettlementInput):OleySettlementDecision {
  return decideSportotoFixedOddsSettlement(input);
}

/** Nesine wrapper: apply only to a listing verified as fixed-odds İddaa. */
export type NesineFixedOddsSettlementInput=SportotoFixedOddsSettlementInput;
export function decideNesineFixedOddsSettlement(input:NesineFixedOddsSettlementInput):OleySettlementDecision {
  return decideSportotoFixedOddsSettlement(input);
}

/** Direct İddaa wrapper for the official Spor Toto fixed-odds game plan. */
export type IddaaFixedOddsSettlementInput=SportotoFixedOddsSettlementInput;
export function decideIddaaFixedOddsSettlement(input:IddaaFixedOddsSettlementInput):OleySettlementDecision {
  return decideSportotoFixedOddsSettlement(input);
}

/** Misli fixed-odds wrapper; weekly special markets must use the separate weekly policy. */
export type MisliFixedOddsSettlementInput=SportotoFixedOddsSettlementInput;
export function decideMisliFixedOddsSettlement(input:MisliFixedOddsSettlementInput):OleySettlementDecision {
  return decideSportotoFixedOddsSettlement(input);
}

/** Backwards-compatible Oley type aliases. */
export type OleyFixedOddsEventState=SportotoFixedOddsEventState;
export type OleySettlementDecision=SportotoSettlementDecision;
