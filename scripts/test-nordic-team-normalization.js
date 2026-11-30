"use strict";
const assert = require("node:assert/strict");
const merge = require("./merge-bsd-fixtures.js");
const stats = require("./enrich-bsd-league-stats.js");
const nesine = require("./nesine-market-odds.js");
const iddaa = require("./iddaa-market-odds.js");
const bsd = require("./bsd-market-odds.js");
const odds = require("./the-odds-api.js");

for (const normalize of [merge.norm, stats.normalize, nesine.normalize, iddaa.normalize, bsd.languageKey, odds.normalize]) {
  assert.equal(normalize("Lillestrøm"), normalize("Lillestrom"), "ø harfli takım adları aynı eşleşmeli");
  assert.equal(normalize("Nordsjælland"), normalize("Nordsjaelland"), "æ harfli takım adları aynı eşleşmeli");
  assert.equal(normalize("Ålesund"), normalize("Aalesund"), "å harfli takım adları aynı eşleşmeli");
}
console.log("BAŞARILI: Danimarka/Norveç takım adlarında İskandinav harf normalizasyonu geçti.");
