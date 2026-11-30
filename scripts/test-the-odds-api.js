"use strict";
const assert = require("node:assert/strict");
const { sameEvent, buildBookmakers } = require("./the-odds-api.js");
const match = { home: "FC Copenhagen", away: "Brondby", date: "2026-11-30T18:00:00.000Z" };
const event = {
  id: "event-1", home_team: "FC Copenhagen", away_team: "Brondby",
  commence_time: "2026-11-30T18:05:00.000Z",
  bookmakers: [{ key: "pinnacle", title: "Pinnacle", last_update: "2026-11-30T17:00:00.000Z",
    markets: [
      { key: "h2h", outcomes: [
        { name: "FC Copenhagen", price: 1.8 }, { name: "Draw", price: 3.7 }, { name: "Brondby", price: 4.2 }
      ]},
      { key: "spreads", outcomes: [
        { name: "FC Copenhagen", price: 1.91, point: -0.5 }, { name: "Brondby", price: 1.93, point: 0.5 }
      ]},
      { key: "totals", outcomes: [
        { name: "Over", price: 1.9, point: 2.5 }, { name: "Under", price: 1.95, point: 2.5 }
      ]}
    ]
  }]
};
assert.equal(sameEvent(match, event), true, "Ev/deplasman yönü ve başlama saati korunmalı.");
assert.equal(sameEvent(match, { ...event, home_team: "Brondby", away_team: "FC Copenhagen" }), false, "Ev/deplasman ters çevrilmemeli.");
const books = buildBookmakers(event);
assert.equal(books.length, 1);
assert.equal(books[0].markets.length, 3);
assert.equal(books[0].markets[0].outcomes[0].name, "Ev Sahibi");
assert.equal(books[0].markets[0].outcomes[1].name, "Beraberlik");
assert.equal(books[0].markets[1].name, "Handikap");
assert.equal(books[0].markets[1].outcomes[0].name, "Ev Sahibi -0,5");
assert.equal(books[0].markets[2].outcomes[0].name, "Üst 2,5");
assert.equal(books[0].markets[2].outcomes[0].price, 1.9);
console.log("BAŞARILI: The Odds API maç eşleştirme ve oran normalizasyonu testleri geçti.");
