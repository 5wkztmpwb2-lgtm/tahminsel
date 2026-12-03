"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");
const start = html.indexOf("function buildPlayerBetMarkets(match, insightData)");
const end = html.indexOf("\nfunction getMarkets(match)", start);
assert.ok(start >= 0 && end > start, "Oyuncu bahis pazarı üreticisi bulunamadı.");

const context = {
  makeOutcome(name, probability) {
    return { name, model_probability: Number((probability * 100).toFixed(2)) };
  }
};
vm.createContext(context);
vm.runInContext(
  html.slice(start, end) + "\nthis.buildPlayerBetMarkets = buildPlayerBetMarkets;",
  context
);

const fixture = { id: "fixture-1", home: "Home FC", away: "Away FC" };
const insights = {
  matches: {
    "fixture-1": { homeKey: "homefc", awayKey: "awayfc" }
  },
  teams: {
    homefc: {
      team: "Home FC",
      goalCandidates: [
        { name: "Striker A", team: "Home FC", appearances: 5, goalProbability: 42.5 },
        { name: "Unknown Probability", appearances: 3, goalProbability: null }
      ],
      assistCandidates: [
        { name: "Creator A", team: "Home FC", appearances: 4, assistProbability: 25 }
      ],
      cardCandidates: [
        { name: "Defender A", team: "Home FC", appearances: 5, cardProbability: 30 }
      ]
    },
    awayfc: {
      team: "Away FC",
      goalCandidates: [
        { name: "Striker B", team: "Away FC", appearances: 3, goalProbability: 18 }
      ],
      assistCandidates: [],
      cardCandidates: []
    }
  }
};

const markets = context.buildPlayerBetMarkets(fixture, insights);
assert.equal(markets.length, 4, "Yalnızca doğrulanmış olasılığı bulunan isimli oyuncu pazarları üretilmeli.");
assert.ok(markets.every(item => item.category === "Oyuncu Bahisleri"));
assert.ok(markets.every(item => item.modelOnly === true && item.playerName));
assert.ok(markets.some(item => item.name === "Striker A · Gol Atar"));
assert.ok(markets.some(item => item.name === "Creator A · Asist Yapar"));
assert.ok(markets.some(item => item.name === "Defender A · Kart Görür"));
assert.ok(markets.some(item => item.name === "Striker B · Gol Atar"));
const striker = markets.find(item => item.playerName === "Striker A");
assert.equal(striker.outcomes[0].name, "Gol Atar");
assert.equal(striker.outcomes[0].model_probability, 42.5);
assert.equal(striker.outcomes[1].model_probability, 57.5);
assert.equal(context.buildPlayerBetMarkets(fixture, { matches: {}, teams: {} }).length, 0);

assert.ok(html.includes('markets.push(...buildPlayerBetMarkets(match, playerInsightData))'));
assert.ok(html.includes("...modelOnlyMarkets"), "Oyuncu model pazarları maç bahis listesine dahil edilmeli.");
assert.ok(html.includes('category: "Oyuncu Bahisleri"'));
assert.ok(html.includes('["Diğer","⋯","Diğer pazarlar"]'));
assert.ok(html.includes('["Kale Vuruşu","🥅","Kale vuruşları"]'));
assert.doesNotMatch(html.slice(html.indexOf("const categoryCards"), html.indexOf("const categories =")), /\["Oyuncu"/,
  "Oyuncu bahisleri ana ikon kategorileri arasında gösterilmemeli; oyuncu istatistikleri destekleyici analiz olarak kalmalı.");

console.log("BAŞARILI: Oyuncu isimli gol, asist ve kart bahis pazarları doğru olasılıklarla üretildi.");
