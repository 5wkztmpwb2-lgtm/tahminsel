import {describe,expect,it} from "vitest";
import {BettingMappingRegistry,INITIAL_MARKET_CATALOG} from "../src/domain/bets/index.js";
import {NESINE_REFERENCE_MAPPINGS} from "./fixtures/nesine-reference-mappings.js";

const registry=new BettingMappingRegistry(NESINE_REFERENCE_MAPPINGS,INITIAL_MARKET_CATALOG);

describe("Nesine official UI reference mappings",()=>{
 it("maps the exact public match-result labels",()=>{
  expect(registry.resolve("nesine","Maç Sonucu","1")).toMatchObject({status:"matched",marketId:"match-result",selectionId:"1"});
  expect(registry.resolve("nesine","Maç Sonucu","X")).toMatchObject({status:"matched",marketId:"match-result",selectionId:"X"});
  expect(registry.resolve("nesine","Maç Sonucu","2")).toMatchObject({status:"matched",marketId:"match-result",selectionId:"2"});
 });
 it("maps the exact public double-chance labels to canonical 0/X identities",()=>{
  expect(registry.resolve("nesine","Çifte Şans","1-X")).toMatchObject({status:"matched",marketId:"double-chance",selectionId:"1x"});
  expect(registry.resolve("nesine","Çifte Şans","1-2")).toMatchObject({status:"matched",marketId:"double-chance",selectionId:"12"});
  expect(registry.resolve("nesine","Çifte Şans","X-2")).toMatchObject({status:"matched",marketId:"double-chance",selectionId:"x2"});
 });
 it("maps all official Nesine total-goal range outcomes",()=>{
  const outcomes:readonly (readonly [string,string])[]=[["0-1","0-1"],["2-3","2-3"],["4-5","4-5"],["6+","6-plus"]];
  for(const [raw,canonical] of outcomes) expect(registry.resolve("nesine","Toplam Gol",raw)).toMatchObject({status:"matched",marketId:"total-goals-range",selectionId:canonical});
 });
 it("maps the exact Nesine 2.5-goal Alt/Üst labels with their separate line value",()=>{
  expect(registry.resolve("nesine","2,5 Gol","Alt",2.5)).toEqual({status:"matched",marketId:"total-goals-over-under",selectionId:"under",line:2.5});
  expect(registry.resolve("nesine","2,5 Gol","Üst",2.5)).toEqual({status:"matched",marketId:"total-goals-over-under",selectionId:"over",line:2.5});
  expect(registry.resolve("nesine","2,5 Gol","Alt",1.5).status).toBe("unknown");
 });
 it("maps all nine exact HFT labels from the official Nesine program",()=>{
  const outcomes:readonly (readonly [string,string])[]=[["1/1","1-1"],["1/X","1-X"],["1/2","1-2"],["X/1","X-1"],["X/X","X-X"],["X/2","X-2"],["2/1","2-1"],["2/X","2-X"],["2/2","2-2"]];
  for(const [raw,canonical] of outcomes) expect(registry.resolve("nesine","İlk Yarı/Maç Sonucu",raw)).toMatchObject({status:"matched",marketId:"half-time-full-time",selectionId:canonical});
 });
 it("does not fuzzy-match altered operator labels or invented outcomes",()=>{
  expect(registry.resolve("nesine","İlk Yarı / Maç Sonucu","1/X").status).toBe("unknown");
  expect(registry.resolve("nesine","Çifte Şans","1/0").status).toBe("unknown");
  expect(registry.resolve("nesine","Maç Sonucu","3").status).toBe("unknown");
 });
 it("keeps reference mappings outside the production registry",()=>{
  expect(registry.resolve("iddaa","Maç Sonucu","1").status).toBe("unknown");
 });
});
