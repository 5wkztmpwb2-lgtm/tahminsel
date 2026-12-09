"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const rules = require("../engine/bet-market-rules");

const match = { home: "Barcelona", away: "Atletico Madrid" };

const availabilityPath = path.join(__dirname, "..", "data", "market-availability.json");
if (fs.existsSync(availabilityPath)) {
  const availability = JSON.parse(fs.readFileSync(availabilityPath, "utf8"));
  const activeKeys = [...new Set((availability.results || []).flatMap(row => row.marketKeys || []))];
  for (const key of activeKeys) {
    assert.ok(rules.identifyMarket({key}), "Aktif sağlayıcı pazarı sözlükte tanımlı olmalı: " + key);
  }
}

const firstHalfMarkets = [
  "İlk Yarı Sonucu ve Karşılıklı Gol",
  "İY Sonucu + KG",
  "İY KG ve Sonuç",
  "First Half Result and BTTS"
];
for (const name of firstHalfMarkets) {
  const rule = rules.identifyMarket({ name });
  assert.equal(rule && rule.key, "first_half_result_btts", name);
}
for (const [selection, expected] of [
  ["İY 2 ve VAR", "2_yes"],
  ["İY 1 ve YOK", "1_no"],
  ["İY X ve VAR", "x_yes"],
  ["2 + VAR", "2_yes"]
]) {
  assert.equal(rules.normalizeSelection(selection, "firstHalfCombo", match), expected, selection);
}
assert.equal(
  rules.selectionMeaning(
    rules.identifyMarket({ name: "İY Sonucu + KG" }),
    "İY 2 ve VAR",
    match
  ),
  "İlk yarı sonucu deplasman takımı; ilk yarı karşılıklı gol var"
);
assert.equal(
  rules.normalizeSelection("2", "threeway", match),
  "2"
);
console.log("bet-market-rules regression tests: PASS");

for (const [selection, expected] of [
  ["İY 2 & KG Var", "2_yes"],
  ["İY 2 ve VAR", "2_yes"],
  ["HT 2 & BTTS Yes", "2_yes"],
  ["İlk Yarı 1 + KG Yok", "1_no"],
  ["1st Half X & BTTS No", "x_no"]
]) {
  assert.equal(rules.normalizeSelection(selection, "firstHalfCombo", match), expected, selection);
}
assert.equal(
  rules.explainMarket({name:"İY Sonucu + KG"}, "İY 2 & KG Var", match).selection,
  "2_yes"
);


const audit = rules.auditMarkets([
  { key: "h2h_3_way", name: "Maç Sonucu", outcomes: [{name:"1"},{name:"X"},{name:"2"}] },
  { key: "btts", name: "Karşılıklı Gol", outcomes: [{name:"Var"},{name:"Yok"}] },
  { key: "alternate_totals_corners", name: "Toplam Korner", outcomes: [{name:"2.5 Üst"},{name:"2.5 Alt"}] },
  { key: "provider_unknown_999", name: "Tanımsız özel pazar", outcomes: [{name:"Evet"}] }
], match);
assert.equal(audit.total, 4);
assert.equal(audit.recognizedCount, 3);
assert.equal(audit.unrecognizedCount, 1);
assert.equal(audit.unrecognized[0].ruleKey, null);
assert.equal(
  rules.explainMarket({name:"Karşılıklı Gol"}, "Var", match).selection,
  "yes"
);
assert.equal(
  rules.explainMarket({name:"Tanımsız özel pazar"}, "Evet", match).recognized,
  false
);
console.log("market audit and safe explanation tests: PASS");

const allHtFt = ["1/1","1/X","1/2","X/1","X/X","X/2","2/1","2/X","2/2"];
for (const selection of allHtFt) {
  assert.ok(rules.normalizeSelection(selection, "combo", match), "İY/MS seçeneği tanınmalı: " + selection);
}
const htftRule = rules.identifyMarket({ key: "halftime_fulltime", name: "İY/MS" });
assert.equal(htftRule.key, "halftime_fulltime");
const htftAudit = rules.auditMarkets([{
  key: "halftime_fulltime", name: "İY/MS",
  outcomes: allHtFt.map(name => ({ name }))
}], match);
assert.equal(htftAudit.recognizedCount, 1);
assert.equal(htftAudit.recognized[0].invalidOutcomeCount, 0);

const bothHalves = ["Var/Var","Var/Yok","Yok/Var","Yok/Yok"];
for (const selection of bothHalves) {
  assert.ok(rules.normalizeSelection(selection, "bothHalvesBtts", match),
    "Her iki yarı KG kombinasyonu tanınmalı: " + selection);
}



// Total outcomes frequently carry the line inside the selection label.
for (const [selection, expected] of [
  ["2.5 Üst", "over"],
  ["Alt 1.5", "under"],
  ["Over 2.5", "over"],
  ["Under 3.5", "under"]
]) {
  assert.equal(rules.normalizeSelection(selection, "total", match), expected, selection);
}

assert.equal(rules.identifyMarket({key:"total_goals_6_plus"}).type,"sixPlus");
assert.equal(rules.identifyMarket({key:"correct_score",name:"İlk Yarı Diğer (Skor)"}).key,"correct_score_h1");
assert.equal(rules.identifyMarket({key:"correct_score",name:"First Half Other Score"}).key,"correct_score_h1");
assert.equal(rules.normalizeSelection("6+","sixPlus",match),"6plus");
assert.equal(rules.normalizeSelection("6 or more","sixPlus",match),"6plus");
assert.equal(rules.normalizeSelection("6 ve üzeri","sixPlus",match),"6plus");
assert.equal(rules.normalizeSelection("6 gol ve üstü","sixPlus",match),"6plus");
assert.equal(rules.normalizeSelection("6 veya daha fazla","sixPlus",match),"6plus");
assert.equal(rules.normalizeSelection("5+","sixPlus",match),null);

const dnbRule=rules.identifyMarket({key:"draw_no_bet"});
assert.equal(dnbRule.type,"drawNoBet");
assert.equal(rules.normalizeSelection("Home","drawNoBet",match),"1");
assert.equal(rules.normalizeSelection("Atletico Madrid","drawNoBet",match),"2");
assert.equal(rules.normalizeSelection("Draw","drawNoBet",match),null);

const provenanceAudit = rules.auditMarkets([{
  sourceProvider: "Nesine",
  providerMarketId: "717",
  key: "nesine_market_717",
  name: "İlk Yarı Doğru Skor",
  period: "İlk Yarı",
  outcomes: [{name:"0-0"},{name:"1-0"},{name:"Diğer"}]
}], match);
assert.equal(provenanceAudit.recognized[0].sourceProvider, "Nesine");
assert.equal(provenanceAudit.recognized[0].providerMarketId, "717");
assert.equal(provenanceAudit.recognized[0].canonicalPeriod, "IY");
assert.equal(provenanceAudit.recognized[0].expectedPeriod, "IY");
assert.equal(provenanceAudit.recognized[0].valid, true);

assert.equal(rules.identifyMarket({key:"h2h_3_way",name:"Maç Sonucu",period:"IY"}).key,"h2h_3_way_h1");
assert.equal(rules.identifyMarket({key:"btts",name:"Karşılıklı Gol",period:"2Y"}).key,"btts_h2");
assert.equal(rules.identifyMarket({key:"alternate_totals",name:"Toplam Gol",period:"İlk Yarı"}).key,"totals_h1");
assert.equal(rules.canonicalPeriod("HT"),"IY");
assert.equal(rules.canonicalPeriod("FT"),"MS");
assert.equal(rules.canonicalPeriod("1H"),"IY");
assert.equal(rules.canonicalPeriod("2H"),"2Y");

const structuredAudit = rules.auditMarkets([{
  sourceProvider: "Nesine",
  providerMarketId: "first-half-combo",
  key: "first_half_result_btts",
  name: "İY Sonucu + KG",
  outcomes: [
    {name:"İY 1 ve KG Var",providerSelectionId:"101"},
    {name:"İY 1 ve KG Yok",providerSelectionId:"102"},
    {name:"İY X ve KG Var",providerSelectionId:"103"},
    {name:"İY X ve KG Yok",providerSelectionId:"104"},
    {name:"İY 2 ve KG Var",providerSelectionId:"105"},
    {name:"İY 2 ve KG Yok",providerSelectionId:"106"}
  ]
},{
  sourceProvider: "Bilyoner",
  providerMarketId: "both-halves",
  key: "both_halves_btts",
  name: "Her İki Yarıda KG",
  outcomes: [{name:"Var/Var"},{name:"Var/Yok"},{name:"Yok/Var"},{name:"Yok/Yok"}]
}], match);
assert.deepEqual(structuredAudit.recognized[0].normalizedOutcomes[0].conditions,
  {period:"IY",firstHalfResult:"1",firstHalfBtts:true});
assert.equal(structuredAudit.recognized[0].normalizedOutcomes[0].providerSelectionId,"101");
assert.deepEqual(structuredAudit.recognized[1].normalizedOutcomes[1].conditions,
  {period:"MS",firstHalfBtts:true,secondHalfBtts:false});
const consolidatedAudit = rules.auditMarkets([{
  key: "first_half_result_btts",
  name: "Model · İlk Yarı Sonucu ve Karşılıklı Gol",
  period: "IY",
  sourceProviders: ["Nesine", "iddaa"],
  providerMarketIds: ["603", "300"],
  outcomes: [
    {name:"1 Var", providerSelectionId:"101", providerSelectionIds:["101","201"]},
    {name:"1 Yok", providerSelectionId:"102", providerSelectionIds:["102","202"]},
    {name:"X Var", providerSelectionId:"103", providerSelectionIds:["103","203"]},
    {name:"X Yok", providerSelectionId:"104", providerSelectionIds:["104","204"]},
    {name:"2 Var", providerSelectionId:"105", providerSelectionIds:["105","205"]},
    {name:"2 Yok", providerSelectionId:"106", providerSelectionIds:["106","206"]}
  ]
}], match);
assert.deepEqual(consolidatedAudit.recognized[0].sourceProviders, ["Nesine", "iddaa"]);
assert.deepEqual(consolidatedAudit.recognized[0].providerMarketIds, ["603", "300"]);
assert.deepEqual(consolidatedAudit.recognized[0].normalizedOutcomes[0].providerSelectionIds, ["101", "201"],
  "Birleştirilmiş seçenek tüm sağlayıcı seçim kimliklerini korumalı.");

const wrongPeriodAudit = rules.auditMarkets([{
  sourceProvider: "Bilyoner",
  providerMarketId: "wrong-period",
  key: "h2h_3_way_h1",
  name: "İlk Yarı Maç Sonucu",
  period: "MS",
  outcomes: [{name:"1"},{name:"X"},{name:"2"}]
}], match);
assert.equal(wrongPeriodAudit.recognized[0].periodMismatch, true);
assert.equal(wrongPeriodAudit.recognized[0].valid, false,
  "İlk yarı pazarı maç sonu dönemiyle gelirse tahmine açılmamalı.");

const unknownPeriodAudit = rules.auditMarkets([{
  key: "btts_h1",
  name: "İlk Yarı Karşılıklı Gol",
  period: "period_unknown",
  outcomes: [{name:"Var"},{name:"Yok"}]
}], match);
assert.equal(unknownPeriodAudit.recognized[0].periodUnknown, true);
assert.equal(unknownPeriodAudit.recognized[0].valid, false,
  "Anlaşılamayan açık dönem etiketi tahmine açılmamalı.");

const missingPeriodAudit = rules.auditMarkets([{
  key: "btts_h1",
  name: "İlk Yarı Karşılıklı Gol",
  outcomes: [{name:"Var"},{name:"Yok"}]
}], match);
assert.equal(missingPeriodAudit.recognized[0].valid, true,
  "Sağlayıcının dönem alanı vermemesi tek başına geçerli pazar etiketini bozmamalı.");

const incompleteMarketAudit = rules.auditMarkets([{
  sourceProvider: "Nesine",
  providerMarketId: "incomplete-1x2",
  key: "h2h_3_way",
  name: "Maç Sonucu",
  outcomes: [{name:"1"}]
}], match);
assert.equal(incompleteMarketAudit.recognized[0].outcomeSetValid, false);
assert.equal(incompleteMarketAudit.recognized[0].valid, false,
  "Tek bir seçeneği gelen 1X2 pazarı tam ve tahmine hazır kabul edilmemeli.");

assert.equal(rules.validateOutcomes(rules.identifyMarket({key:"draw_no_bet"}),[
  {name:"1"},{name:"2"}
],match),true);
assert.equal(rules.validateOutcomes(rules.identifyMarket({key:"total_goals_6_plus"}),[
  {name:"6+"}
],match),true);


console.log("V3-compatible bet market rules regression tests: PASS");

const providerOutcomeShapes = [
  { hh: 1, ha: 0, probability: 0.2 },
  { hh: 1, ha: 1, p: 0.3 },
  { hh: 0, ha: 0, probability: 0.5 }
];
const firstHalfCells = rules.buildFirstHalfComboOutcomes(providerOutcomeShapes);
assert.equal(firstHalfCells.length, 6);
assert.ok(Math.abs(firstHalfCells.reduce((sum, item) => sum + item.p, 0) - 1) < 1e-12);
assert.equal(firstHalfCells.find(item => item.name === "1 ve Yok").p, 0.2);
assert.equal(firstHalfCells.find(item => item.name === "0 ve Var").p, 0.3);
assert.equal(firstHalfCells.find(item => item.name === "0 ve Yok").p, 0.5);

const bothHalvesCells = rules.bothHalvesBttsOutcomes([
  { hh: 1, ha: 1, sh: 1, sa: 1, probability: 0.4 },
  { hh: 1, ha: 0, sh: 1, sa: 1, p: 0.6 }
]);
assert.equal(bothHalvesCells.length, 4);
assert.ok(Math.abs(bothHalvesCells.reduce((sum, item) => sum + item.p, 0) - 1) < 1e-12);
assert.equal(bothHalvesCells.find(item => item.name === "Var/Var").p, 0.4);
assert.equal(bothHalvesCells.find(item => item.name === "Yok/Var").p, 0.6);

assert.equal(rules.settleBothHalvesBtts(1, 1, 2, 2), "yes_yes");
assert.equal(rules.settleBothHalvesBtts(1, 0, 2, 1), "no_yes");
assert.equal(rules.settleBothHalvesBtts(1, 1, 1, 1), "yes_no");
assert.equal(rules.settleBothHalvesBtts(0, 0, 0, 0), "no_no");
assert.equal(rules.settleBothHalvesBtts(null, 0, 0, 0), null);

for (const [name, expected] of [
  ["İlk Yarı KG Var", "btts_h1"],
  ["İkinci Yarı KG Var", "btts_h2"],
  ["Her İki Yarıda KG Var", "both_halves_btts"],
  ["İlk Yarı Maç Sonucu", "h2h_3_way_h1"],
  ["İkinci Yarı Maç Sonucu", "h2h_3_way_h2"]
]) {
  assert.equal(rules.identifyMarket({ key: "btts", name })?.key || rules.identifyMarket({ key: "h2h_3_way", name })?.key,
    expected, "Pazar doğru yarıyla eşleşmeli: " + name);
}


const nesineFirstHalfComboRule = rules.identifyMarket({
  key:"nesine_market_300",name:"İlk Yarı Sonucu ve Karşılıklı Gol",period:"IY"
});
const iddaaFirstHalfComboRule = rules.identifyMarket({
  key:"iddaa_market_300",name:"First Half Result & BTTS",period:"HT"
});
assert.equal(nesineFirstHalfComboRule?.type,"firstHalfCombo");
assert.equal(iddaaFirstHalfComboRule?.type,"firstHalfCombo");
assert.equal(rules.normalizeSelection("2 Var",nesineFirstHalfComboRule.type,match),"2_yes");
assert.equal(rules.normalizeSelection("2 Yok",nesineFirstHalfComboRule.type,match),"2_no");
assert.equal(rules.normalizeSelection("2 Yes",iddaaFirstHalfComboRule.type,match),"2_yes");
assert.equal(rules.normalizeSelection("2 No",iddaaFirstHalfComboRule.type,match),"2_no");

const firstHalfComboOutcomes = [
  "İY 1 ve KG Var", "İY 1 ve KG Yok",
  "İY X ve KG Var", "İY X ve KG Yok",
  "İY 2 ve KG Var", "İY 2 ve KG Yok"
].map(name => ({name}));
assert.equal(
  rules.validateOutcomes(rules.identifyMarket({name:"İY Sonucu + KG"}), firstHalfComboOutcomes, match),
  true
);
assert.equal(
  rules.normalizeSelection("İY 2 & KG Var", "firstHalfCombo", match),
  "2_yes"
);
assert.equal(
  rules.normalizeSelection("HT 2 & BTTS Yes", "firstHalfCombo", match),
  "2_yes"
);
assert.equal(
  rules.normalizeSelection("İlk Yarı 1 + KG Yok", "firstHalfCombo", match),
  "1_no"
);
assert.equal(
  rules.normalizeSelection("1st Half X & BTTS No", "firstHalfCombo", match),
  "x_no"
);
for (const [selection, expected] of [
  ["1 Yes","1_yes"], ["1 No","1_no"],
  ["X Yes","x_yes"], ["X No","x_no"],
  ["2 Yes","2_yes"], ["2 No","2_no"],
  ["2 Var","2_yes"], ["2 Yok","2_no"]
]) {
  assert.equal(rules.normalizeSelection(selection,"firstHalfCombo",match),expected,selection);
}

assert.equal(rules.normalizeSelection("2 Yes", "firstHalfCombo", match), "2_yes");
assert.equal(rules.normalizeSelection("2 No", "firstHalfCombo", match), "2_no");
assert.equal(rules.normalizeSelection("Away Yes", "firstHalfCombo", match), "2_yes");
assert.equal(rules.normalizeSelection("Away No", "firstHalfCombo", match), "2_no");



for (const [name, expected] of [
  ["Toplam Korner", "alternate_totals_corners"],
  ["Toplam Sarı Kart", "alternate_totals_yellow_cards"],
  ["Toplam Kırmızı Kart", "alternate_totals_red_cards"],
  ["Toplam İsabetli Şut", "alternate_totals_shots_on_target"],
  ["Toplam Gol", "alternate_totals"]
]) {
  assert.equal(
    rules.identifyMarket({key:"alternate_totals", name})?.key,
    expected,
    "Pazar adı genel sağlayıcı anahtarından öncelikli olmalı: " + name
  );
}


// 0 is the iddaa draw label; X is an accepted provider alias.
// Both must resolve to the same internal draw condition for first-half result + BTTS.
for (const [selection, expected] of [
  ["İY 0 ve Var", "x_yes"],
  ["İY 0 ve Yok", "x_no"],
  ["İY X ve Var", "x_yes"],
  ["İY X ve Yok", "x_no"],
  ["0 & BTTS Yes", "x_yes"],
  ["X + KG Yok", "x_no"]
]) {
  assert.equal(rules.normalizeSelection(selection, "firstHalfCombo", match), expected, selection);
}
const drawLabelAudit = rules.auditMarkets([{
  sourceProvider: "Nesine",
  providerMarketId: "first-half-result-btts-0-label",
  key: "first_half_result_btts",
  name: "İlk Yarı Sonucu ve Karşılıklı Gol",
  period: "IY",
  outcomes: [
    {name:"1 ve Var"}, {name:"1 ve Yok"},
    {name:"0 ve Var"}, {name:"0 ve Yok"},
    {name:"2 ve Var"}, {name:"2 ve Yok"}
  ]
}], match);
assert.equal(drawLabelAudit.recognizedCount, 1);
assert.equal(drawLabelAudit.recognized[0].valid, true);
assert.equal(drawLabelAudit.recognized[0].normalizedOutcomes[2].canonical, "x_yes");
assert.deepEqual(drawLabelAudit.recognized[0].normalizedOutcomes[2].conditions,
  {period:"IY",firstHalfResult:"x",firstHalfBtts:true});
console.log("iddaa 0 / provider X first-half combo compatibility tests: PASS");


const firstHalfComboLabels = rules.buildFirstHalfComboOutcomes([
  {hh:0,ha:0,p:0.1},
  {hh:1,ha:1,p:0.2},
  {hh:2,ha:1,p:0.3},
  {hh:0,ha:1,p:0.4}
]);
assert.ok(firstHalfComboLabels.some(x => x.name === "0 ve Yok"));
assert.ok(firstHalfComboLabels.some(x => x.name === "0 ve Var"));
assert.ok(!firstHalfComboLabels.some(x => /^X ve /.test(x.name)));
console.log("first-half draw display label 0 tests: PASS");


const playerMarkets = [
  [{key:"player_goals",category:"Player",name:"Player Goals",playerName:"Robert Lewandowski"}, "player_goals", "playerTotal"],
  [{key:"player_shots_on_target",category:"Oyuncu",name:"Oyuncu İsabetli Şut",player_id:"p-7"}, "player_shots_on_target", "playerTotal"],
  [{key:"player_assists",category:"Player",name:"Player Assists"}, "player_assists", "playerTotal"],
  [{key:"player_to_score",category:"Player",name:"Anytime Goalscorer"}, "player_to_score", "playerBinary"],
  [{key:"player_to_be_booked",category:"Player",name:"Player to be booked"}, "player_to_be_booked", "playerBinary"]
];
for (const [market, key, type] of playerMarkets) {
  const rule=rules.identifyMarket(market);
  assert.equal(rule?.key,key,"Oyuncu pazarı tanınmalı: "+key);
  assert.equal(rule?.type,type);
}
const playerTotalRule=rules.identifyMarket(playerMarkets[0][0]);
assert.equal(rules.normalizeSelection("2.5 Üst",playerTotalRule.type,match),"over");
assert.deepEqual(rules.selectionConditions(playerTotalRule,"2.5 Üst",match,{line:2.5,playerName:"Robert Lewandowski"}),{
  period:"MS",entityType:"player",playerId:null,playerName:"Robert Lewandowski",metric:"player_goals",operator:"over",line:2.5
});
const playerBinaryRule=rules.identifyMarket(playerMarkets[3][0]);
assert.equal(rules.normalizeSelection("Evet",playerBinaryRule.type,match),"yes");
assert.equal(rules.validateOutcomes(playerBinaryRule,[{name:"Evet"},{name:"Hayır"}],match),true);
assert.equal(rules.identifyMarket({key:"player_shots",category:"Player",name:"Player Shots"}).key,"player_shots");
assert.equal(rules.identifyMarket({key:"player_shots",category:"Player",name:"Player Shots"}).type,"playerTotal");
assert.equal(rules.identifyMarket({key:"alternate_totals_shots",name:"Player Shots",category:"Player"}).key,"player_shots",
  "Oyuncu şutu takım şut pazarına karışmamalı.");

for (const [market,key] of [
  [{key:"penalty_awarded",name:"Penalty awarded"}, "penalty_awarded"],
  [{name:"Penaltı Verilir"}, "penalty_awarded"],
  [{key:"penalty_scored",name:"Penaltıdan Gol"}, "penalty_scored"],
  [{name:"Kendi Kalesine Gol"}, "own_goal"],
  [{name:"Geri Dönüş Galibiyeti"}, "comeback_win"],
  [{name:"Ev Sahibi İki Yarıyı da Kazanır"}, "home_win_both_halves"],
  [{name:"Deplasman İki Yarıda da Gol Atar"}, "away_score_both_halves"]
]) assert.equal(rules.identifyMarket(market)?.key,key,"Özel pazar tanınmalı: "+key);

console.log("player and special market interpretation tests: PASS");


for (const [name,key] of [
  ["Ev Sahibi Korner Alt/Üst","home_total_corners"],
  ["Deplasman Korner Alt/Üst","away_total_corners"],
  ["Ev Sahibi Sarı Kart","home_total_yellow_cards"],
  ["Deplasman Toplam Kart","away_total_cards"],
  ["Home Shots on Target","home_total_shots_on_target"],
  ["Away Shots","away_total_shots"],
  ["Ev Sahibi Faul","home_total_fouls"],
  ["Deplasman Ofsayt","away_total_offsides"]
]) {
  const rule=rules.identifyMarket({name});
  assert.equal(rule?.key,key,"Takım istatistik pazarı doğru ayrılmalı: "+name);
  assert.equal(rules.expectedPeriod(rule),"MS");
  assert.equal(rules.normalizeSelection("2.5 Üst",rule.type,match),"over");
}

console.log("team statistic market tests: PASS");


for (const [name,key] of [
  ["Ev Sahibi Kırmızı Kart","home_total_red_cards"],
  ["Deplasman Kırmızı Kart","away_total_red_cards"],
  ["Ev Sahibi Taç Atışı","home_total_throw_ins"],
  ["Deplasman Aut Atışı","away_total_goal_kicks"],
  ["Ev Sahibi Kaleci Kurtarışı","home_total_saves"],
  ["Away Saves","away_total_saves"]
]) assert.equal(rules.identifyMarket({name})?.key,key,"Ek takım istatistiği tanınmalı: "+name);


const validGoalLineAudit=rules.auditMarkets([{
  key:"alternate_totals",name:"Toplam Gol",point:2.5,
  outcomes:[{name:"2.5 Üst"},{name:"2.5 Alt"}]
}],match);
assert.equal(validGoalLineAudit.recognized[0].valid,true);
assert.equal(validGoalLineAudit.recognized[0].quarterGoalLine,false);
const quarterGoalLineAudit=rules.auditMarkets([{
  key:"alternate_totals",name:"Toplam Gol",point:1.75,
  outcomes:[{name:"1.75 Üst"},{name:"1.75 Alt"}]
}],match);
assert.equal(quarterGoalLineAudit.recognized[0].quarterGoalLine,true);
assert.equal(quarterGoalLineAudit.recognized[0].valid,false,
  "Asya çeyrek gol çizgileri Tahminsel pazarına alınmamalı.");
const missingTotalLineAudit=rules.auditMarkets([{
  key:"alternate_totals",name:"Toplam Gol",
  outcomes:[{name:"Üst"},{name:"Alt"}]
}],match);
assert.equal(missingTotalLineAudit.recognized[0].missingLine,true);
assert.equal(missingTotalLineAudit.recognized[0].valid,false,
  "Çizgisi olmayan alt/üst pazarı tahmine hazır sayılmamalı.");


assert.equal(rules.identifyMarket({name:"Goals",player_name:"Robert Lewandowski"})?.key,"player_goals",
  "Oyuncu kimliği verilmiş pazar, kategori etiketi olmasa da oyuncu pazarı olarak tanınmalı.");


assert.equal(rules.identifyMarket({category:"Player",name:"Player Yellow Cards"})?.key,"player_yellow_cards");
assert.equal(rules.identifyMarket({category:"Player",name:"Player Red Cards"})?.key,"player_red_cards");
assert.equal(rules.identifyMarket({category:"Player",name:"Player to be booked"})?.key,"player_to_be_booked",
  "Oyuncu kart görür mü pazarı kart adedinden ayrı tutulmalı.");


// Composite period labels and decimal-comma lines must be audited without false negatives.
const compositePeriodAudit = rules.auditMarkets([{
  key: "halftime_fulltime", name: "İY/MS", period: "İY/MS",
  outcomes: allHtFt.map(name => ({ name }))
}], match);
assert.equal(compositePeriodAudit.recognized[0].canonicalPeriod, "MS");
assert.equal(compositePeriodAudit.recognized[0].periodUnknown, false);
assert.equal(compositePeriodAudit.recognized[0].periodMismatch, false);
assert.equal(compositePeriodAudit.recognized[0].valid, true);

const decimalCommaAudit = rules.auditMarkets([{
  key: "alternate_totals", name: "Toplam Gol", point: "2,5",
  outcomes: [{name:"2,5 Üst"},{name:"2,5 Alt"}]
}], match);
assert.equal(decimalCommaAudit.recognized[0].line, 2.5);
assert.equal(decimalCommaAudit.recognized[0].missingLine, false);
assert.equal(decimalCommaAudit.recognized[0].valid, true);
console.log("composite period and decimal-comma line tests: PASS");

test("both-halves BTTS settlement rejects impossible halftime scores", () => {
  assert.equal(rules.settleBothHalvesBtts(2, 0, 1, 1), null);
  assert.equal(rules.settleBothHalvesBtts(0, 0, 2, 1), "no_yes");
  assert.equal(rules.settleBothHalvesBtts(1, 1, 2, 2), "yes_yes");
});
test("both-halves BTTS settlement rejects negative and fractional scores", () => {
  assert.equal(rules.settleBothHalvesBtts(-1, 0, 1, 0), null);
  assert.equal(rules.settleBothHalvesBtts(0.5, 0, 1, 0), null);
});
