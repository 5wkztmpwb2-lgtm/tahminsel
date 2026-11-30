"use strict";

const assert = require("node:assert/strict");
const { cleanBookmakers } = require("./market-odds.js");

const result = cleanBookmakers({
  bookmakers: [
    {
      key: "book-a",
      title: "Book A",
      last_update: "2026-11-30T00:00:00Z",
      markets: [
        {
          key: "totals",
          outcomes: [
            { name: "Over", price: 1.8, point: 1.5 },
            { name: "Under", price: 2.0, point: 1.5 },
            { name: "Over", price: 3.8, point: 5.5 },
            { name: "Under", price: 1.25, point: 5.5 },
            { name: "Over", price: 1.5, point: 1.75 }
          ]
        },
        {
          key: "player_shots",
          outcomes: [
            { name: "Over", price: 1.7, point: 1.5, description: "Player X" }
          ]
        }
      ]
    },
    {
      key: "book-b",
      title: "Book B",
      last_update: "2026-11-30T00:01:00Z",
      markets: [
        {
          key: "totals",
          outcomes: [
            { name: "Over", price: 2.0, point: 1.5 },
            { name: "Under", price: 1.8, point: 1.5 },
            { name: "Over", price: 3.6, point: 5.5 },
            { name: "Under", price: 1.3, point: 5.5 },
            { name: "Over", price: 1.6, point: 1.75 }
          ]
        },
        {
          key: "player_shots",
          outcomes: [
            { name: "Over", price: 1.9, point: 1.5, description: "Player X" }
          ]
        }
      ]
    }
  ]
});

assert.equal(result.length, 1);
assert.equal(result[0].name, "Ortalama piyasa oranı");
const totals = result[0].markets.find(market => market.key === "totals");
assert.ok(totals);
assert.equal(totals.outcomes.some(outcome => outcome.point === 1.75), false);
assert.equal(totals.outcomes.length, 4);
const sixPlus = totals.outcomes.find(outcome => outcome.point === 5.5 && outcome.name === "over");
assert.equal(sixPlus.price, 3.7);
const over = totals.outcomes.find(outcome => outcome.name === "over");
const under = totals.outcomes.find(outcome => outcome.name === "under");
assert.equal(over.price, 1.9);
assert.equal(under.price, 1.9);
assert.equal(over.sourceBookmakerCount, 2);
const player = result[0].markets.find(market => market.key === "player_shots");
assert.equal(player.outcomes[0].description, "Player X");
assert.equal(player.outcomes[0].price, 1.8);

console.log("BAŞARILI: ortak oran, Avrupa çizgileri ve oyuncu pazarı testleri geçti.");
