"use strict";
const assert = require("node:assert/strict");
const { normalizeProviderMarkets } = require("../engine/provider-market-adapter");

const match = { home: "Barcelona", away: "Atletico Madrid" };
const result = normalizeProviderMarkets("Nesine", [
  { id: "m-iy-kg", name: "İY Sonucu + KG", period: "İY", outcomes: [
    { id: "s1", name: "İY 1 ve Var", odds: 2.1 },
    { id: "s2", name: "İY 1 ve Yok", odds: 2.4 },
    { id: "sx1", name: "İY X ve Var", odds: 8 },
    { id: "sx2", name: "İY X ve Yok", odds: 3 },
    { id: "s21", name: "İY 2 ve Var", odds: 5 },
    { id: "s22", name: "İY 2 ve Yok", odds: 2.2 }
  ]},
  { id: "m-both-halves", name: "Her İki Yarı Karşılıklı Gol", period: "MS", outcomes: [
    { id: "a", name: "Var/Var" }, { id: "b", name: "Var/Yok" },
    { id: "c", name: "Yok/Var" }, { id: "d", name: "Yok/Yok" }
  ]},
  { id: "m-unknown", name: "Özel Pazar 999", outcomes: [{ id: "u", name: "Evet" }] },
  { id: "m-duplicate", name: "Karşılıklı Gol", outcomes: [{ id: "yes", name: "Var" }, { id: "no", name: "Yok" }] },
  { id: "m-duplicate", name: "Maç Sonucu", outcomes: [{ id: "1", name: "1" }, { id: "x", name: "X" }, { id: "2", name: "2" }] }
], match);

assert.equal(result.accepted.length, 3);
assert.equal(result.accepted[0].canonicalMarketKey, "first_half_result_btts");
assert.equal(result.accepted[0].outcomes.find(x => x.sourceName === "İY 2 ve Var").canonicalSelection, "2_yes");
assert.equal(result.accepted[1].canonicalMarketKey, "both_halves_btts");
assert.equal(result.accepted[1].outcomes.length, 4);
assert.equal(result.quarantined.length, 2);
assert.ok(result.quarantined.some(x => x.reason === "unknown_market"));
assert.ok(result.quarantined.some(x => x.reason === "duplicate_provider_market_id"));
assert.equal(normalizeProviderMarkets("", [], match).quarantined[0].reason, "missing_provider");
console.log("provider-market-adapter tests: PASS");
