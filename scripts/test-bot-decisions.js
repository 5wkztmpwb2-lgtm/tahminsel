const assert = require("node:assert/strict");
const Bot = require("./bot-decisions.js");

console.log("Tahminsel bot testleri başladı.");

const result = Bot.evaluateMarket({
  category: "KG",
  name: "Karşılıklı Gol",
  market_key: "btts",
  samples: 30,
  bookmaker: "Test Bookmaker",
  outcomes: [
    { name: "Yes", odds: 2.20, model_probability: 55 },
    { name: "No", odds: 1.70, model_probability: 45 }
  ]
});

assert.ok(result.pick, "Uygun seçim bulunmalı.");
assert.equal(result.pick.selection, "Yes");
assert.equal(result.pick.bookmaker, "Test Bookmaker");

const noOdds = Bot.evaluateMarket({
  category: "KG",
  name: "Karşılıklı Gol",
  market_key: "btts",
  samples: 30,
  outcomes: [
    { name: "Yes", odds: null, model_probability: 60 },
    { name: "No", odds: null, model_probability: 40 }
  ]
});

assert.equal(noOdds.pick, null);
assert.match(noOdds.reason, /oran/i);

const lowSamples = Bot.evaluateMarket({
  category: "KG",
  name: "Karşılıklı Gol",
  market_key: "btts",
  samples: 3,
  outcomes: [
    { name: "Yes", odds: 2.20, model_probability: 60 },
    { name: "No", odds: 1.70, model_probability: 40 }
  ]
});

assert.equal(lowSamples.pick, null);
assert.match(lowSamples.reason, /örneği/i);

const joined = Bot.joinModelAndOdds(
  [{
    category: "KG",
    name: "Karşılıklı Gol",
    market_key: "btts",
    samples: 30,
    outcomes: [
      { name: "Yes", model_probability: 60 },
      { name: "No", model_probability: 40 }
    ]
  }],
  [{
    bookmakers: [{
      name: "Test Bookmaker",
      markets: [{
        key: "btts",
        updatedAt: new Date().toISOString(),
        outcomes: [
          { name: "Yes", price: 1.80 },
          { name: "No", price: 2.00 }
        ]
      }]
    }]
  }]
);

assert.equal(joined.length, 1);
assert.equal(joined[0].outcomes.length, 2);
assert.equal(joined[0].outcomes[0].odds, 1.80);

console.log("BAŞARILI: Bütün bot testleri geçti.");
