import {describe,expect,it} from "vitest";
import {decideOleyFixedOddsSettlement} from "../src/domain/bets/index.js";

const base={
 productScope:"confirmed_fixed_odds_iddaa" as const,
 scheduledMatchDate:"2026-12-04",
 matchCountryTimeZone:"Europe/Istanbul",
 evaluatedAt:"2026-12-06T00:00:00+03:00",
 marketFamily:"match_result" as const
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
 it("settles only match-result, double-chance and HFT families from a second-half interruption after expiry",()=>{
  expect(decideOleyFixedOddsSettlement({...base,eventState:"interrupted",interruptionHalf:"second",marketFamily:"match_result"}).status).toBe("settle_at_interruption");
  expect(decideOleyFixedOddsSettlement({...base,eventState:"interrupted",interruptionHalf:"second",marketFamily:"double_chance"}).status).toBe("settle_at_interruption");
  expect(decideOleyFixedOddsSettlement({...base,eventState:"interrupted",interruptionHalf:"second",marketFamily:"half_time_full_time"}).status).toBe("settle_at_interruption");
  expect(decideOleyFixedOddsSettlement({...base,eventState:"interrupted",interruptionHalf:"second",marketFamily:"goals"}).status).toBe("void_at_1_00");
  expect(decideOleyFixedOddsSettlement({...base,eventState:"interrupted",interruptionHalf:"first",marketFamily:"match_result"}).status).toBe("void_at_1_00");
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
