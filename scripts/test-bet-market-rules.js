"use strict";

const assert = require("node:assert/strict");
const Rules = require("./bet-market-rules.js");

const match = { home: "Barcelona", away: "Atletico Madrid" };
const rule = Rules.identifyMarket({ name: "İlk Yarı Sonucu ve Karşılıklı Gol" });
assert.equal(rule?.key, "first_half_result_btts");

const valid = [
  ["1 & KG Var", "1_yes"],
  ["İY 1 & KG Yok", "1_no"],
  ["İY 1 & KG Var", "1_yes"],
  ["İlk Yarı 1 / Karşılıklı Gol Var", "1_yes"],
  ["X + KG Yok", "x_no"],
  ["İY Beraberlik & KG Yok", "x_no"],
  ["2 / KG Var", "2_yes"],
  ["İY Deplasman / Karşılıklı Gol Var", "2_yes"]
];
for (const [selection, expected] of valid) {
  assert.equal(Rules.normalizeSelection(selection, "firstHalfCombo", match), expected, selection);
}

const invalid = ["1 & KG Belirsiz", "3 & KG Var", "KG Var", "İY 1"];
for (const selection of invalid) {
  assert.equal(Rules.normalizeSelection(selection, "firstHalfCombo", match), null, selection);
}

const combo = Rules.identifyMarket({ name: "İY/MS" });
assert.equal(combo?.key, "halftime_fulltime");
const nine = ["1/1", "1/X", "1/2", "X/1", "X/X", "X/2", "2/1", "2/X", "2/2"];
assert.equal(Rules.validateOutcomes(combo, nine.map(name => ({ name })), match), true);
assert.equal(Rules.normalizeSelection("İY 1 / MS 2", combo.type, match), "12");
assert.equal(Rules.normalizeSelection("İY X / MS 1", combo.type, match), "x1");


const bothHalves = Rules.identifyMarket({ name: "Her İki Yarı Karşılıklı Gol" });
assert.equal(bothHalves?.key, "both_halves_btts");
const bothHalvesCases = [
  ["Var/Var", "yes_yes"],
  ["İlk Yarı KG Var / İkinci Yarı KG Yok", "yes_no"],
  ["1Y BTTS Yok / 2Y BTTS Var", "no_yes"],
  ["KG Var / KG Yok", "yes_no"],
  ["Yok/Yok", "no_no"]
];
for (const [selection, expected] of bothHalvesCases) {
  assert.equal(Rules.normalizeSelection(selection, bothHalves.type), expected, selection);
}

const firstHalf = Rules.identifyMarket({ name: "İlk Yarı Karşılıklı Gol" });
assert.equal(firstHalf?.key, "btts_h1");
assert.equal(Rules.normalizeSelection("KG Var", firstHalf.type), "yes");
assert.equal(Rules.normalizeSelection("KG Yok", firstHalf.type), "no");
assert.equal(
  Rules.identifyMarket({ key: "h2h_3_way", name: "İY/MS" })?.key,
  "halftime_fulltime",
  "Sağlayıcı anahtarı, açık İY/MS pazar adını ezmemeli."
);

console.log("BAŞARILI: ilk yarı KG, her iki yarı KG ve dokuz İY/MS kombinasyonu testleri geçti.");
