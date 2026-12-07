import {describe,expect,it} from "vitest";
import {BettingMappingRegistry,INITIAL_MARKET_CATALOG} from "../src/domain/bets/index.js";
import {BILYONER_REFERENCE_MAPPINGS} from "./fixtures/bilyoner-reference-mappings.js";

const registry=new BettingMappingRegistry(BILYONER_REFERENCE_MAPPINGS,INITIAL_MARKET_CATALOG);

describe("official Bilyoner HFT reference mappings",()=>{
 it("maps all nine 0-draw HFT combinations to canonical X",()=>{
  const outcomes:readonly (readonly [string,string])[]=[["1/1","1-1"],["1/0","1-X"],["1/2","1-2"],["0/1","X-1"],["0/0","X-X"],["0/2","X-2"],["2/1","2-1"],["2/0","2-X"],["2/2","2-2"]];
  for(const [raw,canonical] of outcomes) expect(registry.resolve("bilyoner","İlk Yarı Maç Sonucu",raw)).toMatchObject({status:"matched",marketId:"half-time-full-time",selectionId:canonical});
 });
 it("does not reuse Bilyoner labels for another bookmaker",()=>{
  expect(registry.resolve("nesine","İlk Yarı Maç Sonucu","1/0").status).toBe("unknown");
 });
});
