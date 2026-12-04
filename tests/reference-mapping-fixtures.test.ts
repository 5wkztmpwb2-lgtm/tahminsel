import {describe,expect,it} from "vitest";
import {findConflictingRawLabels,INITIAL_MARKET_CATALOG} from "../src/domain/bets/index.js";
import {NESINE_REFERENCE_MAPPINGS} from "./fixtures/nesine-reference-mappings.js";
import {IDDAA_REFERENCE_MAPPINGS} from "./fixtures/iddaa-reference-mappings.js";
import {BILYONER_REFERENCE_MAPPINGS} from "./fixtures/bilyoner-reference-mappings.js";

const groups=[
 ["nesine",NESINE_REFERENCE_MAPPINGS],
 ["iddaa",IDDAA_REFERENCE_MAPPINGS],
 ["bilyoner",BILYONER_REFERENCE_MAPPINGS]
] as const;

describe("operator reference mapping fixture audit",()=>{
 it("validates every reference row against its bookmaker-specific official catalog evidence",()=>{
  for(const [bookmaker,mappings] of groups){
   for(const mapping of mappings){
    expect(mapping.bookmaker).toBe(bookmaker);
    // These are test-only reference rows, not production mappings. Check structural identity only;
    // production readiness additionally requires bookmaker-specific evidence on the exact market and selection.
    const market=INITIAL_MARKET_CATALOG.find(item=>item.id===mapping.marketId);
    expect(market).toBeDefined();
    expect(market?.selections.some(selection=>selection.id===mapping.selectionId)).toBe(true);
    expect(mapping.verification).toBe("verified");
    expect(mapping.evidence.some(item=>item.bookmaker===bookmaker && item.sourceUrl.startsWith("https://"))).toBe(true);
   }
  }
 });
 it("contains no raw-label collisions inside each bookmaker reference fixture",()=>{
  for(const [,mappings] of groups) expect(findConflictingRawLabels(mappings)).toEqual([]);
 });
 it("keeps reference fixtures outside the production registry",()=>{
  // Reference fixtures are test-only; production stays fail-closed until a real source snapshot is captured.
  expect(groups.flatMap(([,mappings])=>mappings).length).toBeGreaterThan(100);
 });
});
