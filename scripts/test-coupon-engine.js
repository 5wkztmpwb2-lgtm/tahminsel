"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const engine = require("./coupon-engine.js");
const betRules = require("./bet-market-rules.js");

const match = {id:"m1",home:"Home",away:"Away",date:new Date(Date.now()+3600000).toISOString()};
const decision = (market, market_key, selection, p=.72, odds=1.9, sourceProvider="Nesine") => ({
  market, market_key, sourceProvider, pick:{selection,modelProbability:p,odds}
});

assert.equal(engine.classify(decision("Model · İY/MS","halftime_fulltime","X/2")), "iyms");
const halftimeFulltimeSelections = ["1/1","1/X","1/2","X/1","X/X","X/2","2/1","2/X","2/2"];
for (const selection of halftimeFulltimeSelections) assert.equal(engine.classify(decision("Model · İY/MS","halftime_fulltime",selection)), "iyms", "Missing HT/FT: "+selection);
assert.equal(engine.classify(decision("Model · İlk Yarı Karşılıklı Gol","btts_h1","Var")), "first_half_btts");
assert.equal(engine.classify(decision("Model · Her İki Yarı Karşılıklı Gol","model_both_halves_btts","Var/Var")), "both_halves_btts");
assert.equal(engine.classify(decision("İlk Yarı Doğru Skor","correct_score_h1","Diğer")), "first_half_other");
assert.equal(engine.classify(decision("İlk Yarı Gol Var 1","first_half_goal_yes_home","Var")), "first_half_goal_1_2");
assert.equal(engine.classify({...decision("Toplam Gol","alternate_totals","Üst 5.5"),point:5.5}), "over_six_goals");
assert.equal(engine.classify(decision("Maç Sonucu","h2h_3_way","1")), null);

assert.equal(engine.classify(decision("İkinci Yarı Karşılıklı Gol","btts_h2","Var")), "second_half_btts");
assert.equal(engine.allowedCouponSelection("second_half_btts","Var"), true);
assert.equal(engine.classify(decision("İlk Yarı 2+ Gol","total_goals_h1_2_plus","Üst 1.5")), "first_half_total_goals");
assert.equal(engine.allowedCouponSelection("first_half_total_goals","Üst 1.5"), true);
assert.equal(engine.classify(decision("İkinci Yarı Ev Sahibi Golü","home_scores_h2","Var")), "second_half_team_goal");
assert.equal(engine.allowedCouponSelection("second_half_team_goal","Var"), true);
assert.equal(engine.classify(decision("Maç Toplam Korner 9+","total_corners_9_plus","Üst 8.5")), "total_corners");
assert.equal(engine.classify(decision("Toplam Şut 20+","total_shots_20_plus","Üst 19.5")), "total_shots");
assert.equal(engine.classify(decision("Toplam Faul 23+","total_fouls_23_plus","Üst 22.5")), "total_fouls");
const performanceSource = fs.readFileSync("scripts/update-bot-performance.js","utf8");
assert.match(performanceSource,/isHomeFirstHalfGoals/);
assert.match(performanceSource,/isAwayFirstHalfGoals/);
assert.match(performanceSource,/sideMatches/);
assert.match(performanceSource,/archiveHistoryByLeague/,"Arşiv geçmişi lig bazında indekslenmeli; her maç için tüm arşiv tekrar taranmamalı.");
assert.match(performanceSource,/Number\(row\.point\) === 0\.5/);
assert.match(performanceSource,/modelType === "iyms"/);
assert.match(performanceSource,/Number\(row\.point\) === 0/);
assert.match(performanceSource,/isBothHalvesBtts/);
assert.match(performanceSource,/write\("bot-picks\.json"/,"Yaklaşan maç tahminleri ayrı hafif JSON dosyasına yazılmalı.");
assert.match(performanceSource,/upcomingPicksByMatch/,"Ana ekran tahminleri kickoff zamanına göre hazırlanmalı.");
const bothHalvesRule = betRules.identifyMarket({name:"Her İki Yarı Karşılıklı Gol"});
assert.equal(betRules.normalizeSelection("Evet / Evet",bothHalvesRule.type), "yes_yes");
assert.equal(betRules.normalizeSelection("Evet / Hayır",bothHalvesRule.type), "yes_no");
assert.equal(betRules.normalizeSelection("Hayır / Evet",bothHalvesRule.type), "no_yes");
assert.equal(betRules.normalizeSelection("Hayır / Hayır",bothHalvesRule.type), "no_no");
assert.equal(betRules.normalizeSelection("Yok",bothHalvesRule.type), null);
assert.equal(betRules.selectionMeaning(bothHalvesRule,"Var/Yok"), "İlk yarı: iki takım da gol atar; ikinci yarı: en az bir takım gol atamaz");
const iymsRule = betRules.identifyMarket({key:"halftime_fulltime"});
assert.equal(betRules.selectionMeaning(iymsRule,"1/X"), "ev sahibi takım / beraberlik");
assert.equal(betRules.normalizeSelection("1/0","combo"), "1x");
assert.equal(betRules.normalizeSelection("0/1","combo"), "x1");
assert.equal(betRules.normalizeSelection("0/0","combo"), "xx");
assert.equal(betRules.normalizeSelection("0/2","combo"), "x2");
assert.equal(betRules.normalizeSelection("2/0","combo"), "2x");
assert.equal(betRules.normalizeSelection("0","threeway"), "x");
assert.equal(betRules.normalizeSelection("0 ve Var","firstHalfCombo"), "x_yes");
assert.equal(engine.classify(decision("İlk Yarı/Maç Sonucu","halftime_fulltime","1/0")), "iyms");
assert.equal(engine.allowedCouponSelection("iyms","0/2"), true);
assert.match(betRules.description({key:"both_halves_btts"},"Var/Var"), /İlk yarı: iki takım da gol atar; ikinci yarı: iki takım da gol atar/);
assert.equal(betRules.normalizeSelection("Var",bothHalvesRule.type), null);
assert.equal(betRules.normalizeSelection("Evet / Yok",bothHalvesRule.type), "yes_no");
assert.equal(betRules.normalizeSelection("Hayır / Var",bothHalvesRule.type), "no_yes");
assert.equal(betRules.normalizeSelection("No / Yes",bothHalvesRule.type), "no_yes");
assert.equal(betRules.normalizeSelection("Yes / No",bothHalvesRule.type), "yes_no");
assert.equal(betRules.normalizeSelection("Hayır Var",bothHalvesRule.type), "no_yes");
assert.equal(betRules.normalizeSelection("Yes No",bothHalvesRule.type), "yes_no");
assert.equal(betRules.validateOutcomes(bothHalvesRule, ["Var/Var","Var/Yok","Yok/Var","Yok/Yok"].map(name=>({name})), match), true);
assert.equal(betRules.validateOutcomes(bothHalvesRule, ["Var/Var","Var/Yok","Yok/Var"].map(name=>({name})), match), false);
assert.equal(betRules.identifyMarket({key:"both_halves_btts"}).key, "both_halves_btts");
assert.equal(betRules.identifyMarket({name:"Her İki Yarı KG"}).key, "both_halves_btts");
assert.equal(betRules.identifyMarket({key:"btts",name:"Both Teams To Score in Both Halves"}).key, "both_halves_btts");
assert.equal(engine.classify({market:"Both Teams To Score in Both Halves",market_key:"odds:btts",pick:{selection:"Yes / Yes"}}), "both_halves_btts");
assert.equal(betRules.identifyMarket({key:"first_half_home_goal"}).key, "first_half_home_goal");
assert.equal(betRules.identifyMarket({key:"first_half_away_goal"}).key, "first_half_away_goal");
assert.equal(betRules.identifyMarket({name:"İlk Yarı Gol Var 1"}).key, "first_half_home_goal");
assert.equal(betRules.identifyMarket({name:"İlk Yarı Gol Var 2"}).key, "first_half_away_goal");
assert.equal(betRules.identifyMarket({key:"first_half_goal_yes_home"}).key, "first_half_home_goal");
assert.equal(betRules.identifyMarket({key:"first_half_goal_yes_away"}).key, "first_half_away_goal");
assert.equal(betRules.settleBothHalvesBtts(1,1,2,2), "yes_yes");
assert.equal(betRules.settleBothHalvesBtts(1,0,2,1), "no_yes");
assert.equal(betRules.settleBothHalvesBtts(0,0,0,0), "no_no");
assert.equal(betRules.settleBothHalvesBtts(1,1,1,2), "yes_no");
assert.equal(betRules.settleBothHalvesBtts(null,1,2,2), null);
const fourWayBtts = betRules.bothHalvesBttsOutcomes([
  {hh:1,ha:1,sh:1,sa:1,p:.1},
  {hh:1,ha:1,sh:1,sa:0,p:.2},
  {hh:1,ha:0,sh:1,sa:1,p:.3},
  {hh:0,ha:0,sh:0,sa:0,p:.4}
]);
assert.deepEqual(fourWayBtts.map(row=>row.name), ["Var/Var","Var/Yok","Yok/Var","Yok/Yok"]);
assert.deepEqual(fourWayBtts.map(row=>row.p), [.1,.2,.3,.4]);
assert.match(performanceSource,/candidateSelection="Yok"/);
assert.match(performanceSource,/function v2PicksFor\(match\)/,
  "Doğrulanmış V2 oranlı tahminleri performans ve kupon havuzuna aktarılmalı.");
assert.match(performanceSource,/v2CommentaryByMatch/,
  "V2 yorumları maç kimliğiyle eşleştirilmeli.");

assert.equal(engine.classify({market:"İlk Yarı/Maç Sonucu",market_key:"odds:nesine_market_90",pick:{selection:"1/1"}}),"iyms");
assert.equal(engine.classify({market:"1. Yarı Karşılıklı Gol",market_key:"odds:btts",pick:{selection:"Var"}}),"first_half_btts");
assert.equal(engine.classify({market:"1. Yarı ve 2. Yarıda Karşılıklı Gol Olur",market_key:"odds:btts",pick:{selection:"Evet / Evet"}}),"both_halves_btts");
assert.equal(engine.classify({market:"1. Yarı ve 2. Yarıda Karşılıklı Gol Olur",market_key:"odds:btts",pick:{selection:"Hayır / Hayır"}}),"both_halves_btts");
assert.equal(engine.classify({market:"1. Yarı ve 2. Yarıda Karşılıklı Gol Olur",market_key:"odds:btts",pick:{selection:"Evet / Hayır"}}),"both_halves_btts");
assert.equal(engine.classify({market:"1. Yarı ve 2. Yarıda Karşılıklı Gol Olur",market_key:"odds:btts",pick:{selection:"Hayır / Evet"}}),"both_halves_btts");
assert.equal(engine.classify({market:"1. Yarı ve 2. Yarıda Karşılıklı Gol Olur",market_key:"odds:btts",pick:{selection:"Var"}}),null,"Belirsiz tekli Var seçimi birleşik pazarda kabul edilmemeli.");
assert.equal(engine.classify({market:"1. Yarı ve 2. Yarıda Karşılıklı Gol Olur",market_key:"odds:btts",pick:{selection:"Yok"}}),null,"Belirsiz tekli Yok seçimi birleşik pazarda kabul edilmemeli.");
assert.equal(engine.allowedCouponSelection("both_halves_btts","Evet / Evet"),true);
assert.equal(engine.allowedCouponSelection("both_halves_btts","Evet / Hayır"),false);
assert.equal(engine.allowedCouponSelection("both_halves_btts","Yok"),false);
assert.equal(engine.classify({market:"1. Yarı Karşılıklı Gol",market_key:"odds:btts",pick:{selection:"Yok"}}),"first_half_btts");
assert.equal(engine.classify({market:"Ev Sahibi 1. Yarı Altı/Üstü 0.5",point:0.5,pick:{selection:"Alt 0.5"}}),"first_half_goal_1_2");
assert.equal(engine.classify({market:"Deplasman 1. Yarı Altı/Üstü 0.5",point:0.5,pick:{selection:"Alt 0.5"}}),"first_half_goal_1_2");
assert.equal(engine.classify({market:"Ev Sahibi 1. Yarı Altı/Üstü 0.5",point:0.5,pick:{selection:"Üst 0.5"}}),"first_half_goal_1_2");
assert.equal(engine.classify({market:"Deplasman 1. Yarı Altı/Üstü 0.5",point:0.5,pick:{selection:"Üst 0.5"}}),"first_half_goal_1_2");
const firstHalfHome = engine.collectCandidates([match], () => [decision("İlk Yarı Gol Var 1","first_half_goal_home","Var")]);
const firstHalfAway = engine.collectCandidates([match], () => [decision("İlk Yarı Gol Var 2","first_half_goal_away","Var")]);
assert.equal(firstHalfHome[0].market,"İlk yarı gol var 1");
assert.equal(firstHalfAway[0].market,"İlk yarı gol var 2");
const withCountry = engine.collectCandidates([{...match,country:"Türkiye",leagueName:"Süper Lig"}], () => [decision("Model · İY/MS","halftime_fulltime","1/1")]);
assert.equal(withCountry[0].country,"Türkiye");
assert.equal(withCountry[0].league,"Süper Lig");
assert.equal(engine.classify({market:"Alt/Üst 5.5",market_key:"odds:iddaa_market_altust55",point:5.5,pick:{selection:"Üst 5.5"}}),"over_six_goals");


const candidates = engine.collectCandidates([match], () => [
  decision("Model · İY/MS","halftime_fulltime","X/2"),
  decision("Model · İlk Yarı Karşılıklı Gol","btts_h1","Var"),
  decision("Maç Sonucu","h2h_3_way","1"),
  decision("Model · İY/MS","halftime_fulltime","X/2",.75,2.1,"Bilyoner")
]);
assert.equal(candidates.length,2);
const negativeSides = engine.collectCandidates([match], () => [
  decision("Model · Her İki Yarı KG","both_halves_btts","Yok/Yok"),
  decision("Model · İlk Yarı Karşılıklı Gol","btts_first_half","Yok"),
  decision("İlk Yarı Gol Var 1","first_half_goal_home","Yok")
]);
assert.equal(negativeSides.length,0,"İzinli KG var pazarlarında Yok seçimi kupona alınmamalı.");
const negativeMarket = engine.collectCandidates([match], () => [decision("Model · İlk Yarı Karşılıklı Gol","btts_h1","Yok",.8,2.0,"Nesine")]);
assert.equal(negativeMarket.length,0,"İzinli KG var pazarında KG yok seçimi kupona alınmamalı.");
const negativeHalfGoal = engine.collectCandidates([match], () => [decision("Model · İlk Yarı Gol Var 1","first_half_goal_home","Yok",.8,2.0,"Nesine")]);
assert.equal(negativeHalfGoal.length,0,"İlk yarı takım golü pazarında Yok seçimi kupona alınmamalı.");
const negativeValue = engine.collectCandidates([match], () => [decision("Model · İY/MS","halftime_fulltime","1/2",.3,2.0,"Nesine")]);
assert.equal(negativeValue.length,0,"Negatif beklenen değerli seçim kupona alınmamalı.");
const evidenceBackedRisk = engine.collectCandidates([match], () => [decision("Model · İY/MS","halftime_fulltime","1/2",.35,3.2,"Nesine")]);
assert.equal(evidenceBackedRisk.length,1,"Pozitif beklenen değerli riskli seçimler kupona girebilmeli.");
assert.ok(evidenceBackedRisk[0].expectedValue > 0);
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


assert.equal(engine.classify(decision("Model · İlk Yarı Sonucu ve Karşılıklı Gol","first_half_result_btts","1 ve Var")), "first_half_result_btts");
assert.equal(engine.classify(decision("Model · İlk Yarı Sonucu ve Karşılıklı Gol","first_half_result_btts","2 ve Yok")), "first_half_result_btts");
assert.equal(engine.allowedCouponSelection("first_half_result_btts","2 ve Var"), true);
assert.equal(engine.classify(decision("İlk Yarı Sonucu ve Karşılıklı Gol","first_half_result_btts","1.Y 2 ve Var")), "first_half_result_btts");
assert.equal(engine.allowedCouponSelection("first_half_result_btts","1.Y 2 ve Var"), true);
assert.equal(engine.allowedCouponSelection("first_half_result_btts","3 ve Var"), false);


const homeFirstHalfGoal = engine.collectCandidates([match], () => [decision("İlk Yarı Gol Var 1","first_half_home_goal","Var")]);
const awayFirstHalfGoal = engine.collectCandidates([match], () => [decision("İlk Yarı Gol Var 2","first_half_away_goal","Var")]);
assert.equal(homeFirstHalfGoal[0]?.market, "İlk yarı gol var 1");
assert.equal(awayFirstHalfGoal[0]?.market, "İlk yarı gol var 2");
