import {describe,expect,it} from "vitest";
import {BettingMappingRegistry,INITIAL_MARKET_CATALOG} from "../src/domain/bets/index.js";
import {IDDAA_REFERENCE_MAPPINGS} from "./fixtures/iddaa-reference-mappings.js";

const registry=new BettingMappingRegistry(IDDAA_REFERENCE_MAPPINGS,INITIAL_MARKET_CATALOG);

describe("official iddaa bulletin reference mappings",()=>{
 it("maps 1/0/2 result labels to canonical 1/X/2 identities",()=>{
  expect(registry.resolve("iddaa","MAÇ SONUCU","0")).toMatchObject({status:"matched",marketId:"match-result",selectionId:"X"});
  expect(registry.resolve("iddaa","İLK YARI SONUCU","0")).toMatchObject({status:"matched",marketId:"first-half-result",selectionId:"X"});
  expect(registry.resolve("iddaa","İKİNCİ YARI SONUCU","0")).toMatchObject({status:"matched",marketId:"second-half-result",selectionId:"X"});
 });
 it("maps match result plus 2.5 goals using line-aware canonical outcomes",()=>{
  expect(registry.resolve("iddaa","MAÇ SONUCU ve ALTI / ÜSTÜ 2,5","0A",2.5)).toMatchObject({status:"matched",marketId:"match-result-and-total-goals",selectionId:"X-under",line:2.5});
  expect(registry.resolve("iddaa","MAÇ SONUCU ve ALTI / ÜSTÜ 2,5","2Ü",2.5)).toMatchObject({status:"matched",marketId:"match-result-and-total-goals",selectionId:"2-over",line:2.5});
  expect(registry.resolve("iddaa","MAÇ SONUCU ve ALTI / ÜSTÜ 2,5","0A",1.5).status).toBe("unknown");
 });
 it("maps exact total-goals and first-half Alt/Üst lines",()=>{
  expect(registry.resolve("iddaa","ALTI / ÜSTÜ 2,5","ALT",2.5)).toMatchObject({status:"matched",marketId:"total-goals-over-under",selectionId:"under",line:2.5});
  expect(registry.resolve("iddaa","ALTI / ÜSTÜ 3,5","ÜST",3.5)).toMatchObject({status:"matched",marketId:"total-goals-over-under",selectionId:"over",line:3.5});
  expect(registry.resolve("iddaa","İLK YARI 1,5 A/Ü","ALT",1.5)).toMatchObject({status:"matched",marketId:"first-half-goals-over-under",selectionId:"under",line:1.5});
 });
 it("maps total goals range, BTTS and odd/even options",()=>{
  expect(registry.resolve("iddaa","TOPLAM GOL SAYISI","6+")).toMatchObject({status:"matched",marketId:"total-goals-range",selectionId:"6-plus"});
  expect(registry.resolve("iddaa","KARŞILIKLI GOL","VAR")).toMatchObject({status:"matched",marketId:"both-teams-to-score",selectionId:"yes"});
  expect(registry.resolve("iddaa","TEK / ÇİFT","ÇİFT")).toMatchObject({status:"matched",marketId:"total-goals-odd-even",selectionId:"even"});
 });
 it("maps all nine 0-draw HFT combinations",()=>{
  const outcomes:readonly (readonly [string,string])[]=[["1/1","1-1"],["1/0","1-X"],["1/2","1-2"],["0/1","X-1"],["0/0","X-X"],["0/2","X-2"],["2/1","2-1"],["2/0","2-X"],["2/2","2-2"]];
  for(const [raw,canonical] of outcomes) expect(registry.resolve("iddaa","İLK YARI / MAÇ SONUCU",raw)).toMatchObject({status:"matched",marketId:"half-time-full-time",selectionId:canonical});
 });
 it("maps first-goal, half-goal and team outcome markets",()=>{
  const cases:readonly [string,string,string,string][]=[
   ["İLK GOLÜ KİM ATAR","OLMAZ","first-goal-team","none"],
   ["HANGİ YARI DAHA ÇOK GOL OLUR","EŞİT","most-goals-half","equal"],
   ["EVS. HANGİ YARI DAHA ÇOK GOL ATAR","2","home-team-most-goals-half","second_half"],
   ["DEP. HANGİ YARI DAHA ÇOK GOL ATAR","1","away-team-most-goals-half","first_half"],
   ["EVS. İKİ YARIDA DA KAZANIR","E","home-team-wins-both-halves","yes"],
   ["DEP. İKİ YARIDA DA KAZANIR","H","away-team-wins-both-halves","no"],
   ["EVS. GOL YEMEDEN KAZANIR","E","home-team-win-to-nil","yes"],
   ["DEP. GOL YEMEDEN KAZANIR","H","away-team-win-to-nil","no"],
   ["HANGİ TAKIM KAÇ FARKLA KAZANIR","D3+","winning-margin","away-3-plus"]
  ];
  for(const [market,raw,canonicalMarket,selection] of cases) expect(registry.resolve("iddaa",market,raw)).toMatchObject({status:"matched",marketId:canonicalMarket,selectionId:selection});
 });
 it("maps corner ranges, corner leaders and red-card outcomes",()=>{
  const cases:readonly [string,string,string,string][]=[
   ["TOPLAM KORNER","12+","total-corners-range","12-plus"],
   ["İLK YARI KORNER SAYISI","5-6","first-half-corners-range","5-6"],
   ["KİM DAHA ÇOK KORNER KULLANIR","0","most-corners-team","X"],
   ["İLK KORNERİ KİM KULLANIR","OLMAZ","first-corner-team","none"],
   ["KIRMIZI KART OLUR MU","H","red-card-occurs","no"]
  ];
  for(const [market,raw,canonicalMarket,selection] of cases) expect(registry.resolve("iddaa",market,raw)).toMatchObject({status:"matched",marketId:canonicalMarket,selectionId:selection});
  expect(registry.resolve("iddaa","KORNER 9,5 A/Ü","ÜST",9.5)).toMatchObject({status:"matched",marketId:"total-corners-over-under",selectionId:"over",line:9.5});
 });
 it("rejects changed labels, unsupported Asian lines and cross-bookmaker reuse",()=>{
  expect(registry.resolve("iddaa","MAÇ SONUCU","3").status).toBe("unknown");
  expect(registry.resolve("iddaa","ALTI / ÜSTÜ 2,5","ALT",2.25).status).toBe("unknown");
  expect(registry.resolve("nesine","MAÇ SONUCU","1").status).toBe("unknown");
 });
});
