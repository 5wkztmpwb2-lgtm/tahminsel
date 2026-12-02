"use strict";
const assert = require("node:assert/strict");
const rules = require("./bet-market-rules");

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
