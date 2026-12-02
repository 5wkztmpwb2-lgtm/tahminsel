"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const couponEngine = require("./coupon-engine.js");
const betRules = require("./bet-market-rules.js");

const source = fs.readFileSync(path.join(__dirname, "update-bot-performance.js"), "utf8");
const couponMappingDiagnostics = { matches:0, modelPicks:{}, providerRows:{}, sameTypeRows:{}, matchedRows:{}, unmatchedExamples:[] };
const start = source.indexOf("function oddsPicksFor(match){");
const end = source.indexOf("\nfunction playerPicksFor", start);
assert.ok(start >= 0 && end > start, "oddsPicksFor source block must exist");
const oddsPicksForFactory = new Function("oddsData", "couponEngine", "norm", "couponMappingDiagnostics", "betRules", "return (" + source.slice(start, end) + ");");
const norm = value => String(value || "").toLowerCase().normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/[^a-z0-9]/g, "");

const htf = ["1/1","1/0","1/2","0/1","0/0","0/2","2/1","2/0","2/2"];
const markets = [
  { key:"btts", name:"1. Yarı Karşılıklı Gol", outcomes:[{name:"Var",price:2.2},{name:"Yok",price:1.6}] },
  { key:"btts", name:"1. Yarı ve 2. Yarıda Karşılıklı Gol Olur", outcomes:[
    {name:"Evet / Evet",price:6},{name:"Evet / Hayır",price:3},{name:"Hayır / Evet",price:3},{name:"Hayır / Hayır",price:1.5}
  ]},
  { key:"alternate_totals", name:"Ev Sahibi 1. Yarı Altı/Üstü 0.5", outcomes:[
    {name:"Üst 0.5",price:2.2,point:.5},{name:"Alt 0.5",price:1.6,point:.5}
  ]},
  { key:"alternate_totals", name:"Deplasman 1. Yarı Altı/Üstü 0.5", outcomes:[
    {name:"Üst 0.5",price:2.4,point:.5},{name:"Alt 0.5",price:1.5,point:.5}
  ]},
  { key:"h2h_3_way", name:"1. Yarı / Maç Sonucu", outcomes:htf.map((name,index)=>({name,price:2+index*.2})) },
  { key:"correct_score_h1", name:"İlk Yarı Doğru Skor", outcomes:[
    {name:"0:0",price:4},{name:"1:0",price:5},{name:"Diğer",price:3}
  ]},
  { key:"total_goals_5.5", name:"Toplam Gol", outcomes:[
    {name:"Üst 5.5",price:5.5,point:5.5},{name:"Alt 5.5",price:1.1,point:5.5}
  ]}
];
const kickoff = new Date(Date.now()+3600000).toISOString();
const oddsData = { results:[{
  home:"Home",away:"Away",match:"Home - Away",kickoff,sourceProvider:"Nesine",
  bookmakers:[{name:"Nesine",markets}]
}]};
const oddsPicksFor = oddsPicksForFactory(oddsData,couponEngine,norm,couponMappingDiagnostics,betRules);
const bothRuleForTest = betRules.identifyMarket({key:"btts",name:markets[1].name});
assert.equal(bothRuleForTest?.key,"both_halves_btts","Her iki yarı KG açık pazar adı doğru tanınmalı.");
assert.equal(betRules.normalizeSelection("Var",bothRuleForTest.type),null,"Her iki yarı KG tek başına Var seçimi iki yarıyı ayrı ayrı belirtmediği için reddedilmeli.");
assert.equal(couponEngine.classify({market:markets[1].name,market_key:"odds:both_halves_btts",pick:{selection:"Var/Var"}}),"both_halves_btts","Her iki yarı KG Var/Var kupon pazarı olarak sınıflandırılmalı.");
assert.equal(couponEngine.classify({market:markets[1].name,market_key:"odds:both_halves_btts",pick:{selection:"Var"}}),null,"Her iki yarı KG tek taraflı Var seçimi belirsiz sayılmalı.");
const rows = oddsPicksFor({id:"m1",home:"Home",away:"Away",date:kickoff});
const typeOf = row => couponEngine.classify({market:row.market,market_key:row.marketKey,point:row.point,pick:{selection:row.selection}});
const picks = type => rows.filter(row=>typeOf(row)===type);
assert.ok(picks("first_half_btts").some(row=>row.selection==="Var"), "first-half BTTS Var outcome must map");
assert.ok(picks("both_halves_btts").some(row=>row.selection==="Var/Var"), "both-halves Evet/Evet outcome must map");
for(const selection of ["Var/Var","Var/Yok","Yok/Var","Yok/Yok"]) assert.ok(picks("both_halves_btts").some(row=>row.selection===selection),"both-halves paired outcome must map: "+selection);
assert.ok(picks("first_half_goal_1_2").some(row=>row.market.startsWith("Ev Sahibi")&&row.selection==="Var"), "home first-half goal market must map");
assert.ok(picks("first_half_goal_1_2").some(row=>row.market.startsWith("Deplasman")&&row.selection==="Var"), "away first-half goal market must map");
assert.equal(picks("iyms").length,9,"all nine HT/FT odds selections must map");
assert.ok(picks("first_half_other").some(row=>row.scoreOutcomes?.length>=2), "first-half other must retain score outcomes");
assert.ok(picks("over_six_goals").some(row=>row.selection.startsWith("Üst")), "over 5.5 must map to six-plus goals");
assert.equal(couponEngine.allowedCouponSelection("first_half_btts","Yok"),false,"first-half BTTS Yok must not enter coupon candidates");

const picksStart = source.indexOf("function picksFor(match, feature, rows, insights) {");
const picksEnd = source.indexOf("\\nfunction numericStat", picksStart);
assert.ok(picksStart >= 0 && picksEnd > picksStart, "V3 picksFor source block must exist.");
const v3 = require("./prediction-engine-v3.js");
const diagnostics = { matches:0, modelPicks:{}, providerRows:{}, sameTypeRows:{}, matchedRows:{}, unmatchedExamples:[] };
const picksFor = new Function("predictionEngineV3","oddsPicksFor","playerPicksFor","norm","couponEngine","betRules","riskLevelForProbability","couponMappingDiagnostics",
  "return (" + source.slice(picksStart,picksEnd) + ");")(
    v3, oddsPicksFor, () => [], norm, couponEngine, betRules, () => "Orta", diagnostics
);
const historyRows = [];
for (let i = 0; i < 8; i++) {
  const day = String(i + 1).padStart(2, "0");
  historyRows.push({
    date:"2026-11-" + day, home:"Home", away:"Opponent-" + i,
    ft_home:2 + (i % 2), ft_away:1, ht_home:1, ht_away:0,
    home_corners:6, away_corners:4, home_yellow:2, away_yellow:2,
    home_red:0, away_red:0, home_shots:12, away_shots:9,
    home_target:5, away_target:3, home_fouls:10, away_fouls:12,
    home_offsides:1, away_offsides:1, home_throw_ins:18, away_throw_ins:17,
    home_goal_kicks:8, away_goal_kicks:9
  });
  historyRows.push({
    date:"2026-11-" + day, home:"OpponentAway-" + i, away:"Away",
    ft_home:1, ft_away:2 + (i % 2), ht_home:0, ht_away:1,
    home_corners:4, away_corners:6, home_yellow:2, away_yellow:3,
    home_red:0, away_red:0, home_shots:8, away_shots:13,
    home_target:3, away_target:6, home_fouls:12, away_fouls:10,
    home_offsides:1, away_offsides:2, home_throw_ins:17, away_throw_ins:19,
    home_goal_kicks:9, away_goal_kicks:8
  });
}
const matchPicks = picksFor({id:"m1",home:"Home",away:"Away",date:kickoff},null,historyRows,{});
const modelProviderPicks = matchPicks.filter(row =>
  row.probabilitySource==="Tahminsel istatistik modeli" && row.sourceProvider==="Nesine"
);
const decisions = modelProviderPicks.map(row=>({
  market:row.market,
  market_key:row.settlementMarketKey || row.marketKey,
  point:row.point,
  sourceProvider:row.sourceProvider,
  pick:{selection:row.selection,modelProbability:row.probability,odds:row.odds}
}));
const couponCandidates = couponEngine.collectCandidates([{id:"m1",home:"Home",away:"Away",date:kickoff}],()=>decisions);
const candidateTypes = new Set(couponCandidates.map(row=>row.type));
for (const type of ["first_half_btts","both_halves_btts","first_half_goal_1_2","iyms","first_half_other","over_six_goals"]) {
  assert.ok(candidateTypes.has(type),"V3 model probabilities and real provider odds must map to coupon market: "+type);
}
assert.ok(diagnostics.matches === 1, "V3 background diagnostics must count processed matches.");

console.log("BAŞARILI: V3 motoru gerçek oranlı altı kupon pazarına eşleştirildi.");