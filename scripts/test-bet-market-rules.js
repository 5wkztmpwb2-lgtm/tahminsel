"use strict";
const assert = require("node:assert/strict");
const rules = require("./bet-market-rules");
const bot = require("./bot-decisions");

const match = { home: "Barcelona", away: "Atletico Madrid" };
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

// The decision output carries the canonical Turkish meaning, not only a translated label.
const oddsOnlyDecision = bot.analyzeMarkets([{
  category: "KG",
  name: "Karşılıklı Gol",
  market_key: "btts",
  source_market_key: "btts",
  marketOddsFallback: true,
  outcomeCount: 2,
  samples: 1,
  updatedAt: new Date().toISOString(),
  outcomes: [{ name: "Var", odds: 1.7 }, { name: "Yok", odds: 2.1 }]
}], { match });
assert.equal(oddsOnlyDecision[0].marketRule, "btts");
assert.equal(oddsOnlyDecision[0].semanticRecognized, true);
assert.equal(oddsOnlyDecision[0].pick.selectionKey, "yes");
assert.equal(oddsOnlyDecision[0].pick.selectionMeaning, "Var");

const unknownOddsDecision = bot.analyzeMarkets([{
  category: "Oyuncu",
  name: "Player Shots On Target",
  market_key: "bsd_player_shots_on_target",
  source_market_key: "bsd_player_shots_on_target",
  marketOddsFallback: true,
  outcomeCount: 2,
  samples: 1,
  updatedAt: new Date().toISOString(),
  outcomes: [{ name: "Over 0.5", odds: 1.7 }, { name: "Under 0.5", odds: 2.1 }]
}], { match });
assert.equal(unknownOddsDecision[0].semanticRecognized, false);
assert.equal(unknownOddsDecision[0].pick, null);
assert.match(unknownOddsDecision[0].reason, /sözlükte tanımlı değil/);
console.log("bot decision semantic integration tests: PASS");
