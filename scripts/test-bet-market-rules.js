"use strict";

const assert = require("node:assert/strict");
const Rules = require("./bet-market-rules.js");

const match = { home: "Barcelona", away: "Atletico Madrid" };

const combo = Rules.identifyMarket({ key: "h2h_3_way", name: "İY/MS" });
assert.equal(combo?.key, "halftime_fulltime");
const nine = ["1/1", "1/X", "1/2", "X/1", "X/X", "X/2", "2/1", "2/X", "2/2"];
for (const selection of nine) {
  assert.ok(Rules.normalizeSelection(selection, "combo", match), "İY/MS seçimi tanınmalı: " + selection);
}
assert.equal(Rules.normalizeSelection("1/2", "combo", match), "12");
assert.equal(Rules.selectionMeaning(combo, "1/2", match), "ev sahibi takım / deplasman takımı");
assert.equal(Rules.validateOutcomes(combo, nine.map(name => ({ name })), match), true);
assert.equal(Rules.validateOutcomes(combo, nine.slice(1).map(name => ({ name })), match), false);

assert.equal(Rules.identifyMarket({ key: "btts", name: "İlk Yarı KG Var" })?.key, "btts_h1");
assert.equal(Rules.identifyMarket({ key: "btts", name: "İkinci Yarı KG Var" })?.key, "btts_h2");
assert.equal(Rules.identifyMarket({ key: "btts", name: "Her İki Yarıda KG Var" })?.key, "both_halves_btts");
assert.equal(Rules.identifyMarket({ key: "h2h_3_way", name: "İlk Yarı Maç Sonucu" })?.key, "h2h_3_way_h1");
assert.equal(Rules.identifyMarket({ key: "h2h_3_way", name: "İkinci Yarı Maç Sonucu" })?.key, "h2h_3_way_h2");

const firstHalf = Rules.buildFirstHalfComboOutcomes([
  { hh: 1, ha: 0, probability: 0.2 },
  { hh: 1, ha: 1, p: 0.3 },
  { hh: 0, ha: 0, probability: 0.5 }
]);
assert.equal(firstHalf.length, 6);
assert.ok(Math.abs(firstHalf.reduce((sum, item) => sum + item.p, 0) - 1) < 1e-12);
assert.equal(firstHalf.find(item => item.name === "1 ve Yok").p, 0.2);
assert.equal(firstHalf.find(item => item.name === "1 ve Var").p, 0.3);
assert.equal(firstHalf.find(item => item.name === "X ve Yok").p, 0.5);

const bothHalves = Rules.bothHalvesBttsOutcomes([
  { hh: 1, ha: 1, sh: 1, sa: 1, probability: 0.4 },
  { hh: 1, ha: 0, sh: 0, sa: 1, p: 0.6 }
]);
assert.equal(bothHalves.length, 4);
assert.ok(Math.abs(bothHalves.reduce((sum, item) => sum + item.p, 0) - 1) < 1e-12);
assert.equal(bothHalves.find(item => item.name === "Var/Var").p, 0.4);
assert.equal(bothHalves.find(item => item.name === "Yok/Var").p, 0.6);

assert.equal(Rules.settleBothHalvesBtts(1, 1, 2, 2), "yes_yes");
assert.equal(Rules.settleBothHalvesBtts(1, 0, 1, 1), "no_yes");
assert.equal(Rules.settleBothHalvesBtts(1, 1, 1, 1), "yes_no");
assert.equal(Rules.settleBothHalvesBtts(0, 0, 0, 0), "no_no");
assert.equal(Rules.settleBothHalvesBtts(null, 0, 0, 0), null);

assert.equal(Rules.identifyMarket({ key: "provider_market_42", name: "Pazarı 42" }), null);
assert.match(Rules.description({ key: "unknown", name: "Bilinmeyen" }, "Var", match), /doğrulanamadı/);

console.log("BAŞARILI: İY/MS ve yarı bazlı KG anlamlandırma regresyon testleri geçti.");
