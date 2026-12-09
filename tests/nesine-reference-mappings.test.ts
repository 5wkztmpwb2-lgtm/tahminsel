import {describe,expect,it} from "vitest";
import {BettingMappingRegistry,INITIAL_MARKET_CATALOG} from "../src/domain/bets/index.js";
import {NESINE_REFERENCE_MAPPINGS} from "./fixtures/nesine-reference-mappings.js";
import {createProductionBettingMappingRegistry,getProductionMarketMappingReadiness,PRODUCTION_SOURCE_MARKET_MAPPINGS} from "../src/domain/bets/production-mappings.js";

const registry=new BettingMappingRegistry(NESINE_REFERENCE_MAPPINGS,INITIAL_MARKET_CATALOG);
const productionRegistry=createProductionBettingMappingRegistry();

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
   ["1. Yarı / 2. Yarı Karşılıklı Gol","Evet/Hayır","both-halves-btts","yes-no"],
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
  expect(registry.resolve("nesine","1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol","1.Y X & Belki").status).toBe("unknown");
  expect(registry.resolve("nesine","Hangi Takım Kaç Farkla Kazanır?","Deplasman 3+").status).toBe("unknown");
 });
 it("normalizes source draw token 0 to canonical X without changing home/away identities",()=>{
  const cases:readonly [string,string,string,string][]=[
   ["Maç Sonucu","0","match-result","X"],
   ["Çifte Şans","1-0","double-chance","1x"],
   ["Çifte Şans","0-2","double-chance","x2"],
   ["1. Yarı Sonucu","1.Y 0","first-half-result","X"],
   ["2. Yarı Sonucu","2.Y 0","second-half-result","X"],
   ["İlk Yarı/Maç Sonucu","1/0","half-time-full-time","1-X"],
   ["İlk Yarı/Maç Sonucu","0/1","half-time-full-time","X-1"],
   ["İlk Yarı/Maç Sonucu","0/0","half-time-full-time","X-X"],
   ["İlk Yarı/Maç Sonucu","0/2","half-time-full-time","X-2"],
   ["İlk Yarı/Maç Sonucu","2/0","half-time-full-time","2-X"],
  ];
  for(const [market,selection,marketId,selectionId] of cases) {
   expect(registry.resolve("nesine",market,selection)).toMatchObject({status:"matched",marketId,selectionId});
  }
 });
 it("does not fuzzy-match altered operator labels or invented outcomes",()=>{
  expect(registry.resolve("nesine","İlk Yarı / Maç Sonucu","1/X").status).toBe("unknown");
  expect(registry.resolve("nesine","Çifte Şans","1/0").status).toBe("unknown");
  expect(registry.resolve("nesine","Maç Sonucu","3").status).toBe("unknown");
 });
 it("enables only verified Nesine production markets and resolves 0/X aliases",()=>{
  const production=createProductionBettingMappingRegistry();
  expect(PRODUCTION_SOURCE_MARKET_MAPPINGS.length).toBeGreaterThan(0);
  expect(production.getConflicts()).toEqual([]);
  expect(production.resolve("nesine","Maç Sonucu","0")).toMatchObject({status:"matched",marketId:"match-result",selectionId:"X"});
  expect(production.resolve("nesine","İlk Yarı/Maç Sonucu","0/0")).toMatchObject({status:"matched",marketId:"half-time-full-time",selectionId:"X-X"});
  expect(production.resolve("nesine","1. Yarı Sonucu","1.Y 0")).toMatchObject({status:"matched",marketId:"first-half-result",selectionId:"X"});
  expect(production.resolve("nesine","Maç Sonucu","3").status).toBe("unknown");
  const firstHalfBtts=["1.Y 1 & Var","1.Y 1 & Yok","1.Y X & Var","1.Y 0 & Var","1.Y X & Yok","1.Y 0 & Yok","1.Y 2 & Var","1.Y 2 & Yok"];
   for(const raw of firstHalfBtts) {
    expect(production.resolve("nesine","1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol",raw)).toMatchObject({status:"matched",marketId:"first-half-result-and-btts"});
   }
   expect(production.resolve("nesine","Karşılıklı Gol","Var")).toMatchObject({status:"matched",marketId:"both-teams-to-score",selectionId:"yes"});
  expect(production.resolve("nesine","Karşılıklı Gol","Yok")).toMatchObject({status:"matched",marketId:"both-teams-to-score",selectionId:"no"});
  expect(production.resolve("nesine","İlk Yarı Karşılıklı Gol","Var")).toMatchObject({status:"matched",marketId:"first-half-btts",selectionId:"yes"});
  expect(production.resolve("nesine","İkinci Yarı Karşılıklı Gol","Yok")).toMatchObject({status:"matched",marketId:"second-half-btts",selectionId:"no"});
  expect(production.resolve("nesine","Ev Sahibi Her İki Yarıda da Gol Atar mı?","Evet")).toMatchObject({status:"matched",marketId:"home-team-scores-both-halves",selectionId:"yes"});
  expect(production.resolve("nesine","Deplasman Her İki Yarıda da Gol Atar mı?","Hayır")).toMatchObject({status:"matched",marketId:"away-team-scores-both-halves",selectionId:"no"});
  expect(production.resolve("nesine","İlk Yarıda / İkinci Yarıda Karşılıklı Gol Olur","Evet / Evet")).toMatchObject({status:"matched",marketId:"both-halves-btts",selectionId:"yes-yes"});
  expect(production.resolve("nesine","İlk Yarıda / İkinci Yarıda Karşılıklı Gol Olur","Hayır / Evet")).toMatchObject({status:"matched",marketId:"both-halves-btts",selectionId:"no-yes"});
  expect(production.resolve("nesine","Maç Geneli Toplam Gol Tek/Çift","Tek")).toMatchObject({status:"matched",marketId:"total-goals-odd-even",selectionId:"odd"});
  expect(production.resolve("nesine","İlk Yarı Toplam Gol Tek/Çift","Çift")).toMatchObject({status:"matched",marketId:"first-half-score-odd-even",selectionId:"even"});
  expect(production.resolve("nesine","Korner Tek/Çift","Tek")).toMatchObject({status:"matched",marketId:"corner-odd-even",selectionId:"odd"});
  expect(production.resolve("nesine","Golün Atılış Şekli","Penaltı")).toMatchObject({status:"matched",marketId:"goal-method",selectionId:"penalty"});
  expect(production.resolve("nesine","İlk Golü Atan Takım","Olmaz (Gol Yok)")).toMatchObject({status:"matched",marketId:"first-goal-team",selectionId:"none"});
  expect(production.resolve("nesine","İlk Yarı Çifte Şans","0 veya 2")).toMatchObject({status:"matched",marketId:"first-half-double-chance",selectionId:"x2"});
  expect(production.resolve("nesine","İkinci Yarı Çifte Şans","1 veya 2")).toMatchObject({status:"matched",marketId:"second-half-double-chance",selectionId:"12"});
  expect(production.resolve("nesine","Beraberlikte İade","Ev Sahibi")).toMatchObject({status:"matched",marketId:"draw-no-bet",selectionId:"1"});
  expect(production.resolve("nesine","Maç Sonucu ve Karşılıklı Gol","0 & Yok")).toMatchObject({status:"matched",marketId:"match-result-and-btts",selectionId:"X-no"});
  expect(production.resolve("nesine","İlk Yarı Sonucu ve Karşılıklı Gol","1 ve Var")).toMatchObject({status:"matched",marketId:"first-half-result-and-btts",selectionId:"1-yes"});
  expect(production.resolve("nesine","İlk Yarı Sonucu ve Karşılıklı Gol","0 ve Yok")).toMatchObject({status:"matched",marketId:"first-half-result-and-btts",selectionId:"X-no"});
  expect(production.resolve("nesine","Karşılaşma Özel Bahisleri","00:00-05:00 Dakika Aralığında Gol Olur")).toMatchObject({status:"unknown"});
  for(const [label,selectionId] of [
    ["00:00-05:00 Dakika Aralığında Gol Olur","minute_00_05"],
    ["00:00-10:00 Dakika Aralığında Gol Olur","minute_00_10"],
    ["00:00-15:00 Dakika Aralığında Gol Olur","minute_00_15"],
    ["00:00-20:00 Dakika Aralığında Gol Olur","minute_00_20"],
    ["00:00-25:00 Dakika Aralığında Gol Olur","minute_00_25"],
    ["00:00-30:00 Dakika Aralığında Gol Olur","minute_00_30"],
  ] as const){
    expect(production.resolve("nesine","Gol Hangi Aralıkta Olur",label)).toMatchObject({
      status:"matched",marketId:"goal-time",selectionId,
    });
  }
  expect(production.resolve("nesine","İlk Yarı Sonucu ve Karşılıklı Gol","2 ve Yok")).toMatchObject({status:"matched",marketId:"first-half-result-and-btts",selectionId:"2-no"});
  expect(production.resolve("nesine","Uzatmalar Alt / Üst","Üst",1.5)).toMatchObject({status:"matched",marketId:"extra-time-goals-over-under",selectionId:"over",line:1.5});
  expect(production.resolve("nesine","Ev Sahibi Takımı Toplam Korner Alt / Üst","Alt",8.5)).toMatchObject({status:"matched",marketId:"home-team-corners-over-under",selectionId:"under",line:8.5});
  expect(production.resolve("nesine","Deplasman Takımı Toplam Korner Alt / Üst","Üst",9.5)).toMatchObject({status:"matched",marketId:"away-team-corners-over-under",selectionId:"over",line:9.5});
  expect(production.resolve("nesine","Ev Sahibi 1.Y 0,5 Gol Alt/Üst","Üst")).toMatchObject({status:"unknown"});
  expect(production.resolve("nesine","Ev Sahibi 1.Y 0,5 Gol Alt/Üst","Üst",0.5)).toMatchObject({status:"matched",marketId:"home-team-first-half-goals-over-under",selectionId:"over",line:0.5});
  expect(production.resolve("nesine","Ev Sahibi 1.Y 0,5 Gol Alt/Üst","Alt",0.5)).toMatchObject({status:"matched",marketId:"home-team-first-half-goals-over-under",selectionId:"under",line:0.5});
  expect(production.resolve("nesine","Deplasman 1.Y 0,5 Gol Alt/Üst","Üst",0.5)).toMatchObject({status:"matched",marketId:"away-team-first-half-goals-over-under",selectionId:"over",line:0.5});
  expect(production.resolve("nesine","Deplasman 1.Y 0,5 Gol Alt/Üst","Alt",0.5)).toMatchObject({status:"matched",marketId:"away-team-first-half-goals-over-under",selectionId:"under",line:0.5});
  expect(production.resolve("nesine","Ev Sahibi 0,5 Gol Alt/Üst","Üst",0.5)).toMatchObject({status:"matched",marketId:"home-full_time-goals-over-under",selectionId:"over",line:0.5});
  expect(production.resolve("nesine","Ev Sahibi 0,5 Gol Alt/Üst","Alt",0.5)).toMatchObject({status:"matched",marketId:"home-full_time-goals-over-under",selectionId:"under",line:0.5});
  expect(production.resolve("nesine","Deplasman 0,5 Gol Alt/Üst","Üst",0.5)).toMatchObject({status:"matched",marketId:"away-full_time-goals-over-under",selectionId:"over",line:0.5});
  expect(production.resolve("nesine","Deplasman 0,5 Gol Alt/Üst","Alt",0.5)).toMatchObject({status:"matched",marketId:"away-full_time-goals-over-under",selectionId:"under",line:0.5});
  expect(production.resolve("nesine","Ev Sahibi 1,5 Gol Alt/Üst","Üst",1.5)).toMatchObject({status:"matched",marketId:"home-full_time-goals-over-under",selectionId:"over",line:1.5});
  expect(production.resolve("nesine","Ev Sahibi 1,5 Gol Alt/Üst","Alt",1.5)).toMatchObject({status:"matched",marketId:"home-full_time-goals-over-under",selectionId:"under",line:1.5});
  expect(production.resolve("nesine","Ev Sahibi 2,5 Gol Alt/Üst","Üst",2.5)).toMatchObject({status:"matched",marketId:"home-full_time-goals-over-under",selectionId:"over",line:2.5});
  expect(production.resolve("nesine","Ev Sahibi 2,5 Gol Alt/Üst","Alt",2.5)).toMatchObject({status:"matched",marketId:"home-full_time-goals-over-under",selectionId:"under",line:2.5});
  expect(production.resolve("nesine","Deplasman 1,5 Gol Alt/Üst","Üst",1.5)).toMatchObject({status:"matched",marketId:"away-full_time-goals-over-under",selectionId:"over",line:1.5});
  expect(production.resolve("nesine","Deplasman 1,5 Gol Alt/Üst","Alt",1.5)).toMatchObject({status:"matched",marketId:"away-full_time-goals-over-under",selectionId:"under",line:1.5});
  expect(production.resolve("nesine","Deplasman 2,5 Gol Alt/Üst","Üst",2.5)).toMatchObject({status:"matched",marketId:"away-full_time-goals-over-under",selectionId:"over",line:2.5});
  expect(production.resolve("nesine","Deplasman 2,5 Gol Alt/Üst","Alt",2.5)).toMatchObject({status:"matched",marketId:"away-full_time-goals-over-under",selectionId:"under",line:2.5});
  expect(production.resolve("nesine","Ev Sahibi 1,5 Gol Alt/Üst","Üst",1.75).status).toBe("unknown");
  expect(production.resolve("nesine","2.5 Gol Alt / Üst","Alt",2.5)).toMatchObject({status:"matched",marketId:"total-goals-over-under",selectionId:"under",line:2.5});
  expect(production.resolve("nesine","3.5 Gol Alt / Üst","Üst",3.5)).toMatchObject({status:"matched",marketId:"total-goals-over-under",selectionId:"over",line:3.5});
  expect(production.resolve("nesine","2.5 Gol Alt / Üst","Alt").status).toBe("unknown");
  expect(production.resolve("nesine","2.5 Gol Alt / Üst","Alt",1.75).status).toBe("unknown");
  expect(production.resolve("nesine","2.5 Gol Alt / Üst","Üst",2.25).status).toBe("unknown");

  expect(production.resolve("nesine","Toplam Gol Sayısı","2–3 Gol")).toMatchObject({status:"matched",marketId:"total-goals-range",selectionId:"2-3"});
  expect(production.resolve("nesine","Toplam Korner Aralığı","9–11")).toMatchObject({status:"matched",marketId:"total-corners-range",selectionId:"9-11"});
  expect(production.resolve("nesine","İlk Yarı Korner Aralığı","7+")).toMatchObject({status:"matched",marketId:"first-half-corners-range",selectionId:"7-plus"});
  expect(production.resolve("nesine","Korner Sayısı Alt / Üst","Alt",9.5)).toMatchObject({status:"matched",marketId:"total-corners-over-under",selectionId:"under",line:9.5});
  expect(production.resolve("nesine","İlk Yarı Korner Sayısı Alt / Üst","Üst",4.5)).toMatchObject({status:"matched",marketId:"first-half-corners-over-under",selectionId:"over",line:4.5});
  expect(production.resolve("nesine","İkinci Yarıda Kim Daha Çok Korner Kullanır","0 (Beraberlik)")).toMatchObject({status:"matched",marketId:"second-half-most-corners-team",selectionId:"X"});
  expect(production.resolve("nesine","İlk Yarı Toplam Gol Alt / Üst","Alt",1.5)).toMatchObject({status:"matched",marketId:"first-half-goals-over-under",selectionId:"under",line:1.5});
  expect(production.resolve("nesine","Maç Sonucu ve Alt / Üst","0 & Üst",2.5)).toMatchObject({status:"matched",marketId:"match-result-and-total-goals",selectionId:"X-over",line:2.5});
  expect(production.resolve("nesine","İlk Yarı Sonucu ve Alt / Üst","0 & Alt",1.5)).toMatchObject({status:"matched",marketId:"first-half-result-and-total-goals",selectionId:"X-under",line:1.5});
  expect(production.resolve("nesine","Ev Sahibi Gol Alt / Üst","Üst",1.5)).toMatchObject({status:"matched",marketId:"home-team-total-goals-over-under",selectionId:"over",line:1.5});
  expect(production.resolve("nesine","Deplasman Gol Alt / Üst","Alt",0.5)).toMatchObject({status:"matched",marketId:"away-team-total-goals-over-under",selectionId:"under",line:0.5});
  expect(production.resolve("nesine","Ev Sahibi İlk Yarı Gol Alt / Üst","Alt",0.5)).toMatchObject({status:"matched",marketId:"home-team-first-half-goals-over-under",selectionId:"under",line:0.5});
  expect(production.resolve("nesine","Deplasman İlk Yarı Gol Alt / Üst","Üst",0.5)).toMatchObject({status:"matched",marketId:"away-team-first-half-goals-over-under",selectionId:"over",line:0.5});
  expect(production.resolve("nesine","Alt / Üst ve Karşılıklı Gol","Üst & Var",2.5)).toMatchObject({status:"matched",marketId:"total-goals-over-under-and-btts",selectionId:"over-yes",line:2.5});

  expect(production.resolve("nesine","İkinci Yarı Karşılıklı Gol","Var")).toMatchObject({status:"matched",marketId:"second-half-btts",selectionId:"yes"});
  expect(production.resolve("nesine","İkinci Yarı Toplam Gol Tek/Çift","Çift")).toMatchObject({status:"matched",marketId:"second-half-goals-odd-even",selectionId:"even"});
  expect(production.resolve("nesine","Deplasman Korner Tek/Çift","Tek")).toMatchObject({status:"matched",marketId:"away-team-corners-odd-even" ,selectionId:"odd"});
  expect(production.resolve("nesine","Ev Sahibi Her İki Yarıyı da Kazanır mı","Evet")).toMatchObject({status:"matched",marketId:"home-team-wins-both-halves",selectionId:"yes"});
  expect(production.resolve("nesine","Ev Sahibi Maç Geneli Gol Yemez","Evet")).toMatchObject({status:"matched",marketId:"home-full_time-clean-sheet",selectionId:"yes"});
  expect(production.resolve("nesine","Kırmızı Kart Olur mu","Hayır")).toMatchObject({status:"matched",marketId:"red-card-occurs",selectionId:"no"});
  expect(production.resolve("nesine","Penaltı Olur mu","Evet")).toMatchObject({status:"matched",marketId:"penalty-occurs",selectionId:"yes"});
  expect(production.resolve("nesine","İkinci Yarı Sonucu","0 (Beraberlik)")).toMatchObject({status:"matched",marketId:"second-half-result",selectionId:"X"});
  expect(production.resolve("nesine","Hangi Yarıda Daha Çok Gol Olur","2. Yarı")).toMatchObject({status:"matched",marketId:"most-goals-half",selectionId:"second_half"});
  expect(production.resolve("nesine","Karşılıklı Gol Var / Yok","Var")).toMatchObject({status:"matched",marketId:"both-teams-to-score",selectionId:"yes"});
  expect(production.resolve("nesine","İlk Golü Hangi Takım Atar","Olmaz (Gol Yok)")).toMatchObject({status:"matched",marketId:"first-goal-team",selectionId:"none"});
  expect(production.resolve("nesine","Golün Türü","Serbest Vuruş")).toMatchObject({status:"matched",marketId:"goal-method",selectionId:"free-kick"});
  expect(production.resolve("nesine","Ev Sahibi Takım Maçı Gol Yemeden Bitirir mi","Evet")).toMatchObject({status:"matched",marketId:"home-full_time-clean-sheet",selectionId:"yes"});
  expect(production.resolve("nesine","Deplasman Takım Her İki Yarıyı da Kazanır mı","Hayır")).toMatchObject({status:"matched",marketId:"away-team-wins-both-halves",selectionId:"no"});
  expect(production.resolve("nesine","Çifte Şans","0 veya 2")).toMatchObject({status:"matched",marketId:"double-chance",selectionId:"x2"});
  expect(production.resolve("nesine","İlk Yarı / Maç Sonucu","1/X")).toMatchObject({status:"matched",marketId:"half-time-full-time",selectionId:"1-X"});
  expect(production.resolve("nesine","İlk Yarı / Maç Sonucu","0/0")).toMatchObject({status:"matched",marketId:"half-time-full-time",selectionId:"X-X"});
  expect(production.resolve("nesine","İlk Yarı / Maç Sonucu","0/2")).toMatchObject({status:"matched",marketId:"half-time-full-time",selectionId:"X-2"});
  expect(production.resolve("nesine","Penaltı Var / Yok","Evet")).toMatchObject({status:"matched",marketId:"penalty-occurs",selectionId:"yes"});
  expect(production.resolve("nesine","Hangi Takım Gol Atar","İkisi de Gol Atar")).toMatchObject({status:"matched",marketId:"which-team-scores",selectionId:"both"});
  expect(production.resolve("nesine","Ev Sahibi Takım Gol Yemeden Kazanır mı","Evet")).toMatchObject({status:"matched",marketId:"home-team-win-to-nil",selectionId:"yes"});
  expect(production.resolve("nesine","Deplasman Takım Gol Yemeden Kazanır mı","Hayır")).toMatchObject({status:"matched",marketId:"away-team-win-to-nil",selectionId:"no"});
  expect(production.resolve("nesine","İlk Korneri Hangi Takım Kullanır","Korner Olmaz")).toMatchObject({status:"matched",marketId:"first-corner-team",selectionId:"none"});
  expect(production.resolve("nesine","Kim Daha Çok Korner Kullanır","0 (Beraberlik)")).toMatchObject({status:"matched",marketId:"most-corners-team",selectionId:"X"});
  expect(production.resolve("nesine","İlk Yarıda Kim Daha Çok Korner Kullanır","2 (Deplasman)")).toMatchObject({status:"matched",marketId:"first-half-most-corners-team",selectionId:"2"});
  expect(production.resolve("nesine","Uzatma Olur mu","Hayır")).toMatchObject({status:"matched",marketId:"extra-time-occurs",selectionId:"no"});
  expect(production.resolve("nesine","Hangi Takım Tur Atlar","Ev Sahibi Takım")).toMatchObject({status:"matched",marketId:"team-to-qualify",selectionId:"home"});
  expect(production.resolve("nesine","Hangi Takım Tur Atlar","Deplasman Takım")).toMatchObject({status:"matched",marketId:"team-to-qualify",selectionId:"away"});
  expect(production.resolve("nesine","Maç Sonucuna Nasıl Ulaşılır","Deplasman Penaltılarla")).toMatchObject({status:"matched",marketId:"match-result-method",selectionId:"away-penalties"});
  expect(production.resolve("nesine","Ev Sahibi Takım Hangi Yarıda Daha Çok Gol Atar","Eşit")).toMatchObject({status:"matched",marketId:"home-team-most-goals-half",selectionId:"equal"});
  expect(production.resolve("nesine","Deplasman Takımı Hangi Yarıda Daha Çok Gol Atar","2. Yarı")).toMatchObject({status:"matched",marketId:"away-team-most-goals-half",selectionId:"second_half"});
  expect(production.resolve("nesine","Hangi Takım Kaç Farkla Kazanır","Deplasman 3+")).toMatchObject({status:"matched",marketId:"winning-margin",selectionId:"away-3-plus"});
  expect(production.resolve("nesine","Gol Atan Oyuncu","Arda Güler")).toMatchObject({status:"matched",marketId:"player-to-score",selectionId:"player"});
  expect(production.resolve("nesine","Herhangi Bir Gol Atan Oyuncu","Arda Güler")).toMatchObject({status:"matched",marketId:"player-to-score",selectionId:"player"});
  expect(production.resolve("nesine","İlk Golü Atan Oyuncu","Kylian Mbappé")).toMatchObject({status:"matched",marketId:"player-first-goalscorer",selectionId:"player"});
  expect(production.resolve("nesine","Son Golü Atan Oyuncu","Erling Haaland")).toMatchObject({status:"matched",marketId:"player-last-goalscorer",selectionId:"player"});
  expect(production.resolve("nesine","Sıradaki Golü Atan Oyuncu","Hakan Çalhanoğlu")).toMatchObject({status:"matched",marketId:"player-next-goalscorer",selectionId:"player"});
  expect(production.resolve("nesine","Maç Sonucu","Arda Güler").status).toBe("unknown");
  expect(production.resolve("nesine","Gol Atan Oyuncu","").status).toBe("unknown");
  const readiness=getProductionMarketMappingReadiness(["nesine"]);
  const mappedMarketIds=[...new Set(PRODUCTION_SOURCE_MARKET_MAPPINGS.map(mapping=>mapping.marketId))];
  for(const marketId of mappedMarketIds) {
   const expectedStatus="ready";
   expect(readiness.find(row=>row.bookmaker==="nesine" && row.marketId===marketId),JSON.stringify(readiness.find(row=>row.bookmaker==="nesine" && row.marketId===marketId))).toMatchObject({status:expectedStatus});
  }
  for(const marketId of ["match-result","double-chance","first-half-result","second-half-result","half-time-full-time","both-teams-to-score","first-half-btts","second-half-btts","home-team-scores-both-halves","away-team-scores-both-halves","both-halves-btts","total-goals-odd-even","first-half-score-odd-even","corner-odd-even","goal-method","first-goal-team","first-half-double-chance","second-half-double-chance","draw-no-bet","match-result-and-btts","total-goals-over-under","first-half-goals-over-under","match-result-and-total-goals","first-half-result-and-total-goals","home-team-total-goals-over-under","away-team-total-goals-over-under","home-team-first-half-goals-over-under","away-team-first-half-goals-over-under","total-goals-over-under-and-btts","total-goals-range","total-corners-range","first-half-corners-range","home-team-wins-both-halves","away-team-wins-both-halves","home-team-wins-a-half","away-team-wins-a-half","home-full_time-clean-sheet","away-full_time-clean-sheet","red-card-occurs","penalty-occurs","second-half-result","most-goals-half","second-half-goals-odd-even","total-corners-over-under","first-half-corners-over-under","second-half-most-corners-team","home-team-goals-odd-even","away-team-goals-odd-even","first-half-corners-odd-even","second-half-corners-odd-even","home-team-corners-odd-even","away-team-corners-odd-even","home-team-most-goals-half","away-team-most-goals-half","winning-margin","player-to-score","player-first-goalscorer","player-last-goalscorer","player-next-goalscorer"]) {
   expect(readiness.find(row=>row.marketId===marketId)?.status).toBe("ready");
  }
 });
 it("does not transfer Nesine's resolved 2-and-no meaning into the conflicting Iddaa source",()=>{
  const iddaaRegistry=new BettingMappingRegistry([{
   bookmaker:"iddaa",
   rawMarketName:"İlk Yarı Sonucu ve Karşılıklı Gol",
   rawSelectionName:"2 ve Yok",
   marketId:"first-half-result-and-btts",
   selectionId:"2-no",
   verification:"verified",
   evidence:[{bookmaker:"iddaa",sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/ilk-yari-sonucu-ve-karsilikli-gol-7449",checkedAt:"2026-12-05T19:40:00+03:00"}]
  }],INITIAL_MARKET_CATALOG);
  expect(iddaaRegistry.resolve("iddaa","İlk Yarı Sonucu ve Karşılıklı Gol","2 ve Yok").status).toBe("unknown");
 });
 it("keeps reference mappings outside the production registry",()=>{
  expect(registry.resolve("iddaa","Maç Sonucu","1").status).toBe("unknown");
 });
 it("maps Nesine total-card, home/away-card and most-cards markets exactly",()=>{
  const lineCases:readonly [string,string,string,string,number][]=[
   ["Toplam Kart Sayısı Alt / Üst","Alt","total-cards-over-under","under",2.5],
   ["Toplam Kart Sayısı Alt / Üst","Üst","total-cards-over-under","over",2.5],
   ["Ev Sahibi Takımı Toplam Kart Sayısı Alt / Üst","Üst","home-team-cards-over-under","over",2.5],
   ["Deplasman Takımı Toplam Kart Sayısı Alt / Üst","Alt","away-team-cards-over-under","under",2.5]
  ];
  for(const [market,selection,marketId,selectionId,line] of lineCases){
   const result=productionRegistry.resolve("nesine",market,selection,line);
   expect(result,market+" / "+selection+" => "+JSON.stringify(result)).toMatchObject({status:"matched",marketId,selectionId,line});
  }
  const winnerCases:readonly [string,string][]=[["1 (Ev Sahibi)","1"],["0 (Beraberlik)","X"],["2 (Deplasman)","2"]];
  for(const [selection,selectionId] of winnerCases){ const result=productionRegistry.resolve("nesine","Hangi Takım Daha Fazla Kart Görür",selection); expect(result,selection+" => "+JSON.stringify(result)).toMatchObject({status:"matched",marketId:"most-cards-team",selectionId}); }
  expect(getProductionMarketMappingReadiness(["nesine"]).filter(row=>["total-cards-over-under","home-team-cards-over-under","away-team-cards-over-under","most-cards-team"].includes(row.marketId)).every(row=>row.status==="ready")).toBe(true);
 });

 it("maps the official Nesine handicap-result market with its dynamic home-handicap line",()=>{
  for(const [selection,selectionId] of [["1","1"],["X","X"],["2","2"]] as const){
   expect(productionRegistry.resolve("nesine","Handikaplı Maç Sonucu",selection,1)).toMatchObject({status:"matched",marketId:"handicap-match-result",selectionId,line:1});
  }
  expect(productionRegistry.resolve("nesine","Handikaplı Maç Sonucu","X",0.5).status).toBe("unknown");
  expect(productionRegistry.resolve("nesine","Handikaplı Maç Sonucu","1",0.25).status).toBe("unknown");
  expect(getProductionMarketMappingReadiness(["nesine"]).find(row=>row.marketId==="handicap-match-result")?.status).toBe("ready");
 });

 it("maps Nesine full-time, first-half and corner odd/even markets exactly",()=>{
  const cases:readonly [string,string,string,string][]=[
   ["Tek / Çift","Tek","total-goals-odd-even","odd"],
   ["Tek / Çift","Çift","total-goals-odd-even","even"],
   ["İlk Yarı Tek / Çift","Tek","first-half-score-odd-even","odd"],
   ["İlk Yarı Tek / Çift","Çift","first-half-score-odd-even","even"],
   ["Korner Tek / Çift","Tek","corner-odd-even","odd"],
   ["Korner Tek / Çift","Çift","corner-odd-even","even"]
  ];
  for(const [market,selection,marketId,selectionId] of cases) expect(productionRegistry.resolve("nesine",market,selection)).toMatchObject({status:"matched",marketId,selectionId});
  expect(getProductionMarketMappingReadiness(["nesine"]).filter(row=>["total-goals-odd-even","first-half-score-odd-even","corner-odd-even"].includes(row.marketId)).every(row=>row.status==="ready")).toBe(true);
 });

 it("maps all four exact Nesine first-half/second-half BTTS outcomes",()=>{
  const cases:readonly [string,string][]=[
   ["Evet/Evet","yes-yes"],
   ["Evet/Hayır","yes-no"],
   ["Hayır/Evet","no-yes"],
   ["Hayır/Hayır","no-no"]
  ];
  for(const [selection,selectionId] of cases){
   expect(productionRegistry.resolve("nesine","1. Yarı / 2. Yarı Karşılıklı Gol",selection))
    .toMatchObject({status:"matched",marketId:"both-halves-btts",selectionId});
  }
  expect(getProductionMarketMappingReadiness(["nesine"]).find(row=>row.marketId==="both-halves-btts"))
   .toMatchObject({status:"ready",catalogVerified:true,requiredSelectionIds:["no-no","no-yes","yes-no","yes-yes"]});
 });

 it("maps both-halves markets and requires two independent bulletin lines",()=>{
  const cases:readonly [string,string,string,string][]=[
   ["İki Yarı da Üst","Evet","both-halves-over","yes"],
   ["İki Yarı da Üst","Hayır","both-halves-over","no"],
   ["İki Yarı da Alt","Evet","both-halves-under","yes"],
   ["İki Yarı da Alt","Hayır","both-halves-under","no"]
  ];
  for(const [market,selection,marketId,selectionId] of cases) {
   expect(productionRegistry.resolve("nesine",market,selection).status).toBe("unknown");
   expect(productionRegistry.resolve("nesine",market,selection,undefined,undefined,{firstHalf:0.5,secondHalf:1.5})).toMatchObject({status:"matched",marketId,selectionId,firstHalfLine:0.5,secondHalfLine:1.5});
  }
  expect(productionRegistry.resolve("nesine","İki Yarı da Üst","Evet",undefined,undefined,{firstHalf:0.5} as {firstHalf:number;secondHalf:number}).status).toBe("unknown");
  expect(productionRegistry.resolve("nesine","İki Yarı da Üst","Evet",undefined,undefined,{firstHalf:0.25,secondHalf:1.5}).status).toBe("unknown");
  expect(getProductionMarketMappingReadiness(["nesine"]).filter(row=>["both-halves-over","both-halves-under"].includes(row.marketId)).every(row=>row.status==="ready")).toBe(true);
 });

 it("maps all published Nesine first-half and full-time score options exactly",()=>{
  const first:readonly [string,string][]=[["1:0","score-1-0"],["2:0","score-2-0"],["2:1","score-2-1"],["0:0","score-0-0"],["1:1","score-1-1"],["2:2","score-2-2"],["0:1","score-0-1"],["0:2","score-0-2"],["1:2","score-1-2"],["diğer","other"]];
  const full:readonly [string,string][]=[["1:0","score-1-0"],["2:0","score-2-0"],["2:1","score-2-1"],["3:0","score-3-0"],["3:1","score-3-1"],["3:2","score-3-2"],["4:0","score-4-0"],["4:1","score-4-1"],["4:2","score-4-2"],["5:0","score-5-0"],["5:1","score-5-1"],["6:0","score-6-0"],["0:0","score-0-0"],["1:1","score-1-1"],["2:2","score-2-2"],["3:3","score-3-3"],["0:1","score-0-1"],["0:2","score-0-2"],["1:2","score-1-2"],["0:3","score-0-3"],["1:3","score-1-3"],["2:3","score-2-3"],["0:4","score-0-4"],["1:4","score-1-4"],["2:4","score-2-4"],["0:5","score-0-5"],["1:5","score-1-5"],["0:6","score-0-6"],["Diğer","other"]];
  for(const [label,id] of first) expect(productionRegistry.resolve("nesine","1. Yarı Skoru",label)).toMatchObject({status:"matched",marketId:"first-half-score",selectionId:id});
  for(const [label,id] of full) expect(productionRegistry.resolve("nesine","Maç Skoru",label)).toMatchObject({status:"matched",marketId:"match-score",selectionId:id});
  expect(getProductionMarketMappingReadiness(["nesine"]).filter(row=>["first-half-score","match-score"].includes(row.marketId)).every(row=>row.status==="ready")).toBe(true);
 });

 it("maps Nesine result-and-goals combinations at each published European line",()=>{
  for(const line of [2.5,3.5,4.5]){
   const raw=`Maç Sonucu ve ${String(line).replace(".",",")} Alt/Üst`;
   const cases:readonly [string,string][]=[["MS1 & Alt","1-under"],["MSX & Alt","X-under"],["MS2 & Alt","2-under"],["MS1 & Üst","1-over"],["MSX & Üst","X-over"],["MS2 & Üst","2-over"]];
   for(const [selection,selectionId] of cases) expect(productionRegistry.resolve("nesine",raw,selection,line)).toMatchObject({status:"matched",marketId:"match-result-and-total-goals",selectionId,line});
  }
 });

 it("normalizes Nesine MS1/MSX/MS2 combination labels without losing 0/X draw semantics",()=>{
  const cases:readonly [string,string][]=[["MS1 & Var","1-yes"],["MSX & Var","X-yes"],["MS2 & Var","2-yes"],["MS1 & Yok","1-no"],["MSX & Yok","X-no"],["MS2 & Yok","2-no"]];
  for(const [selection,selectionId] of cases) expect(productionRegistry.resolve("nesine","Maç Sonucu ve Karşılıklı Gol",selection)).toMatchObject({status:"matched",marketId:"match-result-and-btts",selectionId});
 });

 it("maps observed Nesine dynamic player markets without hardcoding player names",()=>{
  expect(productionRegistry.resolve("nesine","Oyuncu Asist Yapar (Uzt. Dahil)","Hücumcu A 1+")).toMatchObject({status:"matched",marketId:"player-to-assist",selectionId:"player",threshold:1,subjectName:"Hücumcu A"});
  expect(productionRegistry.resolve("nesine","Oyuncu Gol Atar","Forvet B")).toMatchObject({status:"matched",marketId:"player-to-score",selectionId:"player",subjectName:"Forvet B"});
  expect(productionRegistry.resolve("nesine","Oyuncu İlk Golü Atar","Forvet B")).toMatchObject({status:"matched",marketId:"player-first-goalscorer",selectionId:"player",subjectName:"Forvet B"});
  expect(productionRegistry.resolve("nesine","Oyuncu Asist Yapar (Uzt. Dahil)","Hücumcu A")).toMatchObject({status:"unknown"});
  expect(productionRegistry.resolve("nesine","Kaleci En Az Kaç Kurtarış Yapar? (Uzt. Dahil)","Kaleci A 3+")).toMatchObject({status:"matched",marketId:"player-goalkeeper-saves",selectionId:"player",threshold:3,subjectName:"Kaleci A"});
  expect(productionRegistry.resolve("nesine","Kaleci En Az Kaç Kurtarış Yapar? (Uzt. Dahil)","Kaleci A 2.5").status).toBe("unknown");
  const rows=getProductionMarketMappingReadiness(["nesine"]).filter(row=>["player-to-assist","player-goalkeeper-saves","player-shots","player-shots-on-target","player-offside","player-tackles","player-fouls-committed","player-to-score-or-assist","player-to-score-and-assist"].includes(row.marketId));
  expect(rows).toHaveLength(9);
  expect(rows.every(row=>row.status==="ready")).toBe(true);
 });;
 it("maps the remaining Taraf source labels for first-half chance, winning margin, extra time and shootout",()=>{
  const cases:readonly [string,string,string,string][]=[
   ["İlk Yarı Sonucu","0","first-half-result","X"],
   ["1. Yarı Çifte Şans","1.Y 1-X","first-half-double-chance","1x"],
   ["1. Yarı Çifte Şans","1.Y 1-2","first-half-double-chance","12"],
   ["1. Yarı Çifte Şans","1.Y X-2","first-half-double-chance","x2"],
   ["İlk Yarı Çifte Şans","1 veya 0","first-half-double-chance","1x"],
   ["İlk Yarı Çifte Şans","0 veya 2","first-half-double-chance","x2"],
   ["İlk Yarı Çifte Şans","1 veya 2","first-half-double-chance","12"],
   ["Hangi Takım Kaç Farkla Kazanır?","Ev. 3+","winning-margin","home-3-plus"],
   ["Hangi Takım Kaç Farkla Kazanır?","Ev. 2","winning-margin","home-2"],
   ["Hangi Takım Kaç Farkla Kazanır?","Ev. 1","winning-margin","home-1"],
   ["Hangi Takım Kaç Farkla Kazanır?","0","winning-margin","X"],
   ["Hangi Takım Kaç Farkla Kazanır?","Dep. 1","winning-margin","away-1"],
   ["Hangi Takım Kaç Farkla Kazanır?","Dep. 2","winning-margin","away-2"],
   ["Hangi Takım Kaç Farkla Kazanır?","Dep. 3+","winning-margin","away-3-plus"],
   ["Uzatma Devrelerinin Sonucu","0","extra-time-result","X"],
   ["Seri Penaltı Atışlarını Hangi Takım Kazanır","Ev Sahibi","penalty-shootout-winner","home"],
   ["Seri Penaltı Atışlarını Hangi Takım Kazanır","Deplasman","penalty-shootout-winner","away"],
   ["Hangi Takım Tur Atlar","Ev Sahibi Takım","team-to-qualify","home"],
   ["Hangi Takım Tur Atlar","Deplasman Takım","team-to-qualify","away"],
  ];
  for(const [market,selection,marketId,selectionId] of cases){
   expect(productionRegistry.resolve("nesine",market,selection)).toMatchObject({status:"matched",marketId,selectionId});
  }
 });
 
 it("marks every Taraf market in the app panel fully mapped and Nesine-verified",()=>{
  const ids=["half-time-full-time","first-half-result","match-result","double-chance","team-to-qualify","handicap-match-result","second-half-result","first-half-double-chance","second-half-double-chance","draw-no-bet","winning-margin","match-result-method","extra-time-result","penalty-shootout-winner"];
  const rows=getProductionMarketMappingReadiness(["nesine"]).filter(row=>ids.includes(row.marketId));
  expect(rows).toHaveLength(ids.length);
  expect(rows.filter(row=>row.status!=="ready").map(row=>({marketId:row.marketId,status:row.status,missing:row.missingSelectionIds,invalid:row.invalidMappingCount}))).toEqual([]);
 });

});
