"use strict";

const assert = require("node:assert/strict");
const Engine = require("./bot-engine-v2.js");

const now = Date.parse("2026-12-02T01:00:00.000Z");
const match = { home: "Home FC", away: "Away FC" };
const fresh = "2026-12-02T00:30:00.000Z";

function btts(overrides = {}) {
  return {
    market_key: "btts",
    name: "Karşılıklı Gol",
    category: "KG",
    samples: 120,
    updatedAt: fresh,
    outcomes: [
      { name: "Var", odds: 1.8, model_probability: 0.6 },
      { name: "Yok", odds: 2.0, model_probability: 0.4 }
    ],
    ...overrides
  };
}

// Complete, recognized binary market: both sides retain their correct model/market probabilities.
const valid = Engine.analyzeMarketV2(btts(), {
  now,
  match,
  config: { minEdgePct: -100, minExpectedValuePct: -100, minConfidence: 0 }
});
assert.equal(valid.length, 2);
assert.ok(valid.every(row => row.marketRule === "btts"));
assert.ok(valid.every(row => row.modelProbability !== null));
assert.ok(valid.every(row => row.marketProbability !== null));
assert.ok(valid.every(row => row.estimatedProbability >= 0 && row.estimatedProbability <= 100));

// A partial bookmaker outcome set must not be normalized into a fake 100% market.
const partialOdds = Engine.analyzeMarketV2(btts({
  outcomes: [{ name: "Var", odds: 1.8, model_probability: 0.6 },
    { name: "Yok", odds: null, model_probability: 0.4 }]
}), { now, match });
assert.ok(partialOdds.every(row => row.marketProbability === null));
assert.ok(partialOdds.every(row => row.actionable === false));

// Incomplete model probabilities must not be normalized into false certainty.
const partialModel = Engine.analyzeMarketV2(btts({
  outcomes: [{ name: "Var", odds: 1.8, model_probability: 0.6 },
    { name: "Yok", odds: 2.0, model_probability: null }]
}), { now, match });
assert.ok(partialModel.every(row => row.modelProbability === null));
assert.ok(partialModel.every(row => row.actionable === false));

// Model probabilities that do not sum to a full outcome distribution are rejected.
const malformedModel = Engine.analyzeMarketV2(btts({
  outcomes: [{ name: "Var", odds: 1.8, model_probability: 0.6 },
    { name: "Yok", odds: 2.0, model_probability: 0.2 }]
}), { now, match });
assert.ok(malformedModel.every(row => row.modelProbability === null));
assert.ok(malformedModel.every(row => row.actionable === false));

// Stale odds are not treated as a current market reference.
const stale = Engine.analyzeMarketV2(btts({ updatedAt: "2026-11-30T00:00:00.000Z" }), {
  now, match, config: { maxOddsAgeHours: 12 }
});
assert.ok(stale.every(row => row.marketProbability === null));
assert.ok(stale.every(row => row.actionable === false));

// Unknown markets and incomplete result sets are excluded completely.
assert.deepEqual(Engine.analyzeMarketV2(btts({ market_key: "provider_unknown_999", name: "Bilinmeyen Pazar" }), { now, match }), []);
assert.deepEqual(Engine.analyzeMarketV2(btts({
  outcomes: [{ name: "Var", odds: 1.8, model_probability: 0.6 }]
}), { now, match }), []);

// Home/away selection identity must preserve fixture order.
const threeWay = Engine.analyzeMarketV2({
  market_key: "h2h_3_way",
  name: "Maç Sonucu",
  samples: 100,
  updatedAt: fresh,
  outcomes: [
    { name: "Home FC", odds: 2.0, model_probability: 0.5 },
    { name: "Beraberlik", odds: 3.2, model_probability: 0.25 },
    { name: "Away FC", odds: 4.0, model_probability: 0.25 }
  ]
}, { now, match });
assert.equal(threeWay.length, 3);
assert.equal(threeWay[0].selectionKey, "home");
assert.equal(threeWay[1].selectionKey, "draw");
assert.equal(threeWay[2].selectionKey, "away");

// Probability conversion accepts percent or fraction but rejects out-of-range values.
assert.equal(Engine.probability(62), 0.62);
assert.equal(Engine.probability(0.62), 0.62);
assert.equal(Engine.probability(120), null);
assert.equal(Engine.probability(-1), null);

console.log("BAŞARILI: Tahminsel V2 motoru tam pazar seti, model olasılığı, oran güncelliği ve ev/deplasman testleri geçti.");
