"use strict";
const assert = require("node:assert/strict");
const engine = require("./coupon-engine.js");

const match = {id:"m1",home:"Home",away:"Away",date:new Date(Date.now()+3600000).toISOString()};
const decision = (market, market_key, selection, p=.72, odds=1.9, sourceProvider="Nesine") => ({
  market, market_key, sourceProvider, pick:{selection,modelProbability:p,odds}
});

const halftimeFulltimeSelections = ["1/1","1/X","1/2","X/1","X/X","X/2","2/1","2/X","2/2"];
for (const selection of halftimeFulltimeSelections) {
  assert.equal(engine.classify(decision("Model · İY/MS","halftime_fulltime",selection)), "iyms", "İY/MS selection missing: " + selection);
}
assert.equal(engine.classify(decision("Model · İlk Yarı Karşılıklı Gol","btts_h1","Var")), "first_half_btts");
assert.equal(engine.classify(decision("1. Yarı Karşılıklı Gol","btts","Var")), "first_half_btts");
assert.equal(engine.classify(decision("1. Yarı / Maç Sonucu","h2h_3_way","X/2")), "iyms");
assert.equal(engine.classify(decision("Her İki Yarı KG","both_halves_btts","Evet / Evet")), "both_halves_btts");
assert.equal(engine.classify(decision("1. Yarı ve 2. Yarıda Karşılıklı Gol Olur","btts","Evet / Evet")), "both_halves_btts");
assert.equal(engine.classify(decision("1. Yarı ve 2. Yarıda Karşılıklı Gol Olur","btts","Hayır / Hayır")), null);
assert.equal(engine.classify(decision("1. Yarı Karşılıklı Gol","btts","Yok")), null);
assert.equal(engine.classify({...decision("Toplam Gol","total_goals_5.5","Üst 5.5",.72,2.2),point:5.5}), "over_six_goals");
assert.equal(engine.classify(decision("Model · Her İki Yarı Karşılıklı Gol","model_both_halves_btts","Var")), "both_halves_btts");
assert.equal(engine.classify(decision("İlk Yarı Doğru Skor","correct_score_h1","Diğer")), "first_half_other");
assert.equal(engine.classify(decision("İlk Yarı Gol Var 1","first_half_goal_yes_home","Var")), "first_half_goal_1_2");
assert.equal(engine.classify(decision("İlk Yarı Gol Var 2","first_half_goal_yes_away","Var")), "first_half_goal_1_2");
assert.equal(engine.classify({...decision("Toplam Gol","alternate_totals","Alt 5.5"),point:5.5}), null, "Alt 5.5 cannot be mistaken for six-plus goals");
assert.equal(engine.classify({...decision("Toplam Gol","alternate_totals","Üst 5.5"),point:5.5}), "over_six_goals");
assert.equal(engine.classify(decision("Maç Sonucu","h2h_3_way","1")), null);

const candidates = engine.collectCandidates([match], () => [
  decision("Model · İY/MS","halftime_fulltime","X/2"),
  decision("Model · İlk Yarı Karşılıklı Gol","btts_h1","Var"),
  decision("Maç Sonucu","h2h_3_way","1"),
  decision("Model · İY/MS","halftime_fulltime","X/2",.75,2.1,"Bilyoner")
]);
assert.equal(candidates.length,2);
const negativeValue = engine.collectCandidates([match], () => [decision("Model · İY/MS","halftime_fulltime","1/2",.3,2.0,"Nesine")]);
assert.equal(negativeValue.length,0,"Negatif beklenen değerli seçim kupona alınmamalı.");
assert.equal(candidates.find(x=>x.type==="iyms").provider,"Nesine","Nesine must be preferred over fallback provider");
assert.deepEqual(engine.suggestSystem(10),[2,3,4]);
assert.deepEqual(engine.availableSystemSizes(5),[2,3,4,5]);
assert.equal(engine.buildLines(Array.from({length:4},(_,i)=>({matchId:String(i),odds:2,probability:.5})),[2,3]).length,10);
assert.ok(engine.systemProfitProbability([
 {matchId:"1",odds:2,probability:.9},
 {matchId:"2",odds:2,probability:.9}
],[2]) > .7);
const coupon=engine.makeCoupon([candidates[0],
 {matchId:"m2",home:"A",away:"B",kickoff:match.date,type:"iyms",market:"İY/MS",selection:"1/1",probability:.6,odds:2,provider:"Nesine",expectedValue:.2}
],"2026-12-01","test");
assert.equal(coupon.frozen,true);
assert.ok(coupon.picks.length<=10);
const twelvePicks = Array.from({length:12},(_,i)=>({matchId:"cap-"+i,home:"H"+i,away:"A"+i,type:"iyms",market:"İY/MS",selection:"1/1",probability:.65,odds:2,provider:"Nesine",expectedValue:.3}));
assert.equal(engine.makeCoupon(twelvePicks,"2026-12-01","cap").picks.length,10,"Kupon on maç sınırını aşmamalı.");
const simulated=engine.settleFromPickResults(coupon,{m1:"correct",m2:"correct"});
assert.equal(simulated.status,"settled");
const settled=engine.settleByReturn(coupon,200,1200);
assert.equal(settled.outcome,"won");
assert.equal(settled.net,1000);
assert.equal(engine.settleByReturn(coupon,200,200).outcome,"lost");
const store={coupons:[{date:"2026-11-30",status:"settled"},{date:"2026-11-30",status:"ready"}],archive:[]};
engine.archivePreviousMonths(store,new Date("2026-12-01T00:00:00Z"));
assert.equal(store.archive.length,1);
assert.equal(store.coupons.length,1);
require("./test-coupon-provider-matching.js");
console.log("Tahminsel kupon motoru testleri başarılı.");
