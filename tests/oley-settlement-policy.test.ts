import {describe,expect,it} from "vitest";
import {decideBilyonerFixedOddsSettlement,decideIddaaFixedOddsSettlement,decideMisliFixedOddsSettlement,decideNesineFixedOddsSettlement,decideOleyFixedOddsSettlement} from "../src/domain/bets/index.js";

const base={
 productScope:"confirmed_fixed_odds_iddaa" as const,
 scheduledMatchDate:"2026-12-04",
 matchCountryTimeZone:"Europe/Istanbul",
 evaluatedAt:"2026-12-06T00:00:00+03:00"
};

describe("Oley fixed-odds postponement and interruption policy",()=>{
 it("blocks products whose Spor Toto fixed-odds scope is not confirmed",()=>{
  expect(decideOleyFixedOddsSettlement({...base,eventState:"postponed",productScope:"unknown"}).status).toBe("blocked");
  expect(decideOleyFixedOddsSettlement({...base,eventState:"postponed",productScope:"other"}).status).toBe("blocked");
 });
 it("uses the end of the next match-country calendar day, not a rolling 24-hour period",()=>{
  expect(decideOleyFixedOddsSettlement({...base,eventState:"postponed",evaluatedAt:"2026-12-05T23:59:59+03:00"}).status).toBe("wait");
  expect(decideOleyFixedOddsSettlement({...base,eventState:"postponed",evaluatedAt:"2026-12-06T00:00:00+03:00"}).status).toBe("void_at_1_00");
 });
 it("uses the match country's timezone when evaluating the deadline",()=>{
  const decision=decideOleyFixedOddsSettlement({...base,eventState:"cancelled",matchCountryTimeZone:"Europe/London",evaluatedAt:"2026-12-05T23:30:00Z"});
  expect(decision.status).toBe("wait");
 });
 it("settles only irrevocably determined interrupted selections before the deadline",()=>{
  expect(decideOleyFixedOddsSettlement({...base,eventState:"interrupted",evaluatedAt:"2026-12-05T12:00:00+03:00",selectionIrrevocablyDetermined:true}).status).toBe("settle_at_interruption");
  expect(decideOleyFixedOddsSettlement({...base,eventState:"interrupted",evaluatedAt:"2026-12-05T12:00:00+03:00",selectionIrrevocablyDetermined:false}).status).toBe("wait");
 });
 it("voids unresolved selections after the deadline",()=>{
  expect(decideOleyFixedOddsSettlement({...base,eventState:"interrupted",selectionIrrevocablyDetermined:false}).status).toBe("void_at_1_00");
 });
 it("blocks unknown selection finality after the deadline instead of guessing",()=>{
  expect(decideOleyFixedOddsSettlement({...base,eventState:"interrupted"}).status).toBe("blocked");
 });
 it("keeps restart-from-beginning, resumed and completed fixtures distinct",()=>{
  expect(decideOleyFixedOddsSettlement({...base,eventState:"restarted_from_beginning"}).status).toBe("settle_restarted_fixture_at_interruption_score");
  expect(decideOleyFixedOddsSettlement({...base,eventState:"resumed"}).status).toBe("wait");
  expect(decideOleyFixedOddsSettlement({...base,eventState:"completed"}).status).toBe("normal_completion_settlement");
 });
 it("blocks invalid dates and timezones rather than guessing",()=>{
  expect(decideOleyFixedOddsSettlement({...base,eventState:"postponed",scheduledMatchDate:"04/12/2026"}).status).toBe("blocked");
  expect(decideOleyFixedOddsSettlement({...base,eventState:"postponed",matchCountryTimeZone:"Mars/Olympus"}).status).toBe("blocked");
 });
});

describe("Bilyoner fixed-odds settlement wrapper",()=>{
 it("uses the current shared Spor Toto calendar-day and interruption rules",()=>{
  expect(decideBilyonerFixedOddsSettlement({...base,eventState:"postponed",evaluatedAt:"2026-12-06T00:00:00+03:00"}).status).toBe("void_at_1_00");
  expect(decideBilyonerFixedOddsSettlement({...base,eventState:"interrupted",selectionIrrevocablyDetermined:false}).status).toBe("void_at_1_00");
  expect(decideBilyonerFixedOddsSettlement({...base,eventState:"interrupted"}).status).toBe("blocked");
 });
});

describe("Nesine and direct İddaa fixed-odds wrappers",()=>{
 it("apply the same current official plan only within confirmed fixed-odds product scope",()=>{
  expect(decideNesineFixedOddsSettlement({...base,eventState:"interrupted",selectionIrrevocablyDetermined:false}).status).toBe("void_at_1_00");
  expect(decideIddaaFixedOddsSettlement({...base,eventState:"interrupted"}).status).toBe("blocked");
  expect(decideNesineFixedOddsSettlement({...base,eventState:"postponed",productScope:"other"}).status).toBe("blocked");
 });
});

describe("Misli ordinary fixed-odds settlement wrapper",()=>{
 it("uses the shared fixed-odds rule while weekly specials remain separate",()=>{
  expect(decideMisliFixedOddsSettlement({...base,eventState:"postponed",evaluatedAt:"2026-12-06T00:00:00+03:00"}).status).toBe("void_at_1_00");
  expect(decideMisliFixedOddsSettlement({...base,eventState:"interrupted",selectionIrrevocablyDetermined:false}).status).toBe("void_at_1_00");
  expect(decideMisliFixedOddsSettlement({...base,eventState:"interrupted"}).status).toBe("blocked");
 });
});
