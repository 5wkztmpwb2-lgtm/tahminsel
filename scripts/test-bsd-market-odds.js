"use strict";
const assert = require("node:assert/strict");
const { normalizeMarket, toBookmakers } = require("./bsd-market-odds.js");
const match = { home: "Inter", away: "Milan" };

const cases = [
  [{ market: "Over/Under", line: 2.5, outcome: "Over", price: 1.8 }, "Üst"],
  [{ market: "Over/Under", line: 2.5, outcome: "Under", price: 2.0 }, "Alt"],
  [{ market: "Both Teams To Score", outcome: "Yes", price: 1.7 }, "Var"],
  [{ market: "Both Teams To Score", outcome: "No", price: 2.1 }, "Yok"],
  [{ market: "Risultato finale", outcome: "Pareggio", price: 3.2 }, "Beraberlik"],
  [{ market: "1X2", outcome: "Casa", price: 1.9 }, "Inter"],
  [{ market: "1X2", outcome: "Ospite", price: 4.1 }, "Milan"],
  [{ market: "Over/Under", period: "Primo tempo", line: 1.5, outcome: "Over", price: 1.9 }, "Üst"],
  [{ market: "Half Time Full Time", outcome: "Home/Draw", price: 8.0 }, "1/X"],
  [{ market: "Half Time Full Time", outcome: "Draw/Away", price: 9.0 }, "X/2"]
];
for (const [row, expected] of cases) {
  const normalized = normalizeMarket(row, match);
  assert.ok(normalized, "Pazar tanınmalı: " + JSON.stringify(row));
  assert.equal(normalized.name, expected, "Türkçe karşılık: " + JSON.stringify(row));
}
const converted = toBookmakers([
  { market: "Over/Under", line: 2.5, outcome: "Más de", price: 1.85 },
  { market: "Over/Under", line: 2.5, outcome: "Menos de", price: 1.95 },
  { market: "Both Teams To Score", outcome: "Sí", price: 1.75 },
  { market: "Both Teams To Score", outcome: "No", price: 2.05 }
], match);
const outcomes = converted[0].markets.flatMap(m => m.outcomes.map(o => o.name));
assert.ok(outcomes.includes("Üst"));
assert.ok(outcomes.includes("Alt"));
assert.ok(outcomes.includes("Var"));
assert.ok(outcomes.includes("Yok"));
console.log("BAŞARILI: Çok dilli BSD pazarları Türkçe karşılıklarla normalize edildi.");
