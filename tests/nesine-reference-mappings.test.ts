import {describe,expect,it} from "vitest";
import {BettingMappingRegistry,INITIAL_MARKET_CATALOG,createProductionBettingMappingRegistry} from "../src/domain/bets/index.js";
import {NESINE_REFERENCE_MAPPINGS} from "./fixtures/nesine-reference-mappings.js";

const registry=new BettingMappingRegistry(NESINE_REFERENCE_MAPPINGS,INITIAL_MARKET_CATALOG);
// CI verification branch: exercises exact production labels and fail-closed quarantines.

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
 it("maps additional official Nesine result, BTTS and team markets exactly",()=>{
  const cases:readonly [string,string,string,string][]=[
   ["Maç Sonucu ve Karşılıklı Gol","MS1 & Var","match-result-and-btts","1-yes"],
   ["Maç Sonucu ve Karşılıklı Gol","MSX & Yok","match-result-and-btts","X-no"],
   ["1. Yarı / 2. Yarı Karşılıklı Gol","Evet/Hayır","first-second-half-btts-combination","yes-no"],
   ["1. Yarı Çifte Şans","1.Y X-2","first-half-double-chance","x2"],
   ["1. Yarı Sonucu","1.Y X","first-half-result","X"],
   ["2. Yarı Sonucu","2.Y 2","second-half-result","2"],
   ["Ev Sahibi Her İki Yarıyı da Kazanır","Evet","home-team-wins-both-halves","yes"],
   ["Deplasman Herhangi Bir Yarıyı Kazanır","Hayır","away-team-wins-a-half","no"],
   ["Ev Sahibi İki Yarıda da Gol","Atar","home-team-scores-both-halves","yes"],
   ["İlk Golü Hangi Takım Atar?","Olmaz","first-goal-team","none"],
   ["En Çok Gol Olacak Yarı","Eşit","most-goals-half","equal"],
   ["Toplam Korner Aralığı","12+","total-corners-range","12-plus"],
   ["1. Yarı Korner Aralığı","5-6","first-half-corners-range","5-6"],
   ["Penaltı Olur Mu?","Hayır","penalty-occurs","no"]
  ];
  for(const [rawMarket,rawSelection,marketId,selectionId] of cases) expect(registry.resolve("nesine",rawMarket,rawSelection)).toMatchObject({status:"matched",marketId,selectionId});
  expect(registry.resolve("nesine","1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol","1.Y X & Var")).toMatchObject({status:"matched",marketId:"first-half-result-and-btts",selectionId:"X-yes"});
  expect(registry.resolve("nesine","Hangi Takım Kaç Farkla Kazanır?","Dep. 3+")).toMatchObject({status:"matched",marketId:"winning-margin",selectionId:"away-3-plus"});
 });
 it("does not fuzzy-match altered operator labels or invented outcomes",()=>{
  expect(registry.resolve("nesine","İlk Yarı / Maç Sonucu","1/X").status).toBe("unknown");
  expect(registry.resolve("nesine","Çifte Şans","1/0").status).toBe("unknown");
  expect(registry.resolve("nesine","Maç Sonucu","3").status).toBe("unknown");
 });
 it("maps the screenshot-confirmed home and away team-goal lines without crossing sides or thresholds",()=>{
  const production=createProductionBettingMappingRegistry();
  for(const [side,marketId] of [["Ev Sahibi","home-team-total-goals-over-under"],["Deplasman","away-team-total-goals-over-under"]] as const){
   for(const line of [0.5,1.5,2.5]){
    const label=`${side} ${String(line).replace(".",",")} Gol Alt/Üst`;
    expect(production.resolve("nesine",label,"Alt",line)).toEqual({status:"matched",marketId,selectionId:"under",line});
    expect(production.resolve("nesine",label,"Üst",line)).toEqual({status:"matched",marketId,selectionId:"over",line});
   }
  }
  expect(production.resolve("nesine","Ev Sahibi 0,5 Gol Alt/Üst","Alt",1.5).status).toBe("unknown");
  expect(production.resolve("nesine","Deplasman 2,5 Gol Alt/Üst","Üst",1.5).status).toBe("unknown");
 });
 it("keeps reference mappings outside the production registry",()=>{
  expect(registry.resolve("iddaa","Maç Sonucu","1").status).toBe("unknown");
 });
 it("fails closed for both-halves Alt/Üst until exact Nesine source selection identities exist",()=>{
  const production=createProductionBettingMappingRegistry();
  for(const [market,selection,line] of [
   ["İki Yarı da 1,5 Alt","Evet",1.5],
   ["İki Yarı da 1,5 Alt","Hayır",1.5],
   ["İki Yarı da 1,5 Üst","Evet",1.5],
   ["İki Yarı da 1,5 Üst","Hayır",1.5],
  ] as const) expect(production.resolve("nesine",market,selection,line).status).toBe("unknown");
  for(const [market,selection] of [
   ["İki Yarı da 1,5 Alt","1"],["İki Yarı da 1,5 Alt","2"],
   ["İki Yarı da 1,5 Üst","1"],["İki Yarı da 1,5 Üst","2"],
  ] as const) expect(production.resolve("nesine",market,selection,1.5).status).toBe("unknown");
 });


 it("fails closed for live remaining-time results until exact Nesine bulletin identities are captured",()=>{
  const production=createProductionBettingMappingRegistry();
  for(const [market,selection] of [
   ["Maçın Kalanını Hangi Takım Kazanır","1"],
   ["Maçın Kalanını Hangi Takım Kazanır","X"],
   ["Maçın Kalanını Hangi Takım Kazanır","2"],
   ["İlk Yarı Kalanını Kim Kazanır","1"],
   ["İlk Yarı Kalanını Kim Kazanır","X"],
   ["İlk Yarı Kalanını Kim Kazanır","2"],
  ] as const){
   expect(production.resolve("nesine",market,selection).status).toBe("unknown");
  }
 });
 it("rejects wrong, incomplete, and unknown canonical outcome codes without fuzzy fallback",()=>{
  const production=createProductionBettingMappingRegistry();
  // Exact production labels are MS 1/MS X/MS 2. The short raw alias "2"
  // is absent under "Maç Sonucu" and must remain unknown.
  expect(production.resolve("nesine","Maç Sonucu","MS 1")).toMatchObject({status:"matched",marketId:"match-result",selectionId:"1"});
  expect(production.resolve("nesine","Maç Sonucu","MS X")).toMatchObject({status:"matched",marketId:"match-result",selectionId:"X"});
  expect(production.resolve("nesine","Maç Sonucu","MS 2")).toMatchObject({status:"matched",marketId:"match-result",selectionId:"2"});
  expect(production.resolve("nesine","Maç Sonucu","1")).toMatchObject({status:"matched",marketId:"match-result",selectionId:"1"});
  expect(production.resolve("nesine","Maç Sonucu","X")).toMatchObject({status:"matched",marketId:"match-result",selectionId:"X"});
  expect(production.resolve("nesine","Maç Sonucu","2").status).toBe("unknown");
  for(const invalid of ["","3","1X","draw","HOME","unknown","0-0","1/1"]){
   expect(production.resolve("nesine","Maç Sonucu",invalid).status).toBe("unknown");
  }
  expect(production.resolve("nesine","Maç Sonucu","1",1.5).status).toBe("unknown");
  expect(production.resolve("nesine","Maç Sonucu","1",undefined).status).toBe("matched");
 });

});
