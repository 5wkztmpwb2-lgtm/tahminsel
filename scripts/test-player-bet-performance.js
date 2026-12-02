"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("scripts/update-bot-performance.js", "utf8");
const normStart = source.indexOf("function norm(v)");
const normEnd = source.indexOf("\nfunction riskLevelForProbability", normStart);
const start = source.indexOf("function playerPicksFor(match, insights)");
const end = source.indexOf("\nfunction picksFor", start);
const picksStart = end + 1;
const picksEnd = source.indexOf("\nfunction numericStat", picksStart);
assert.ok(normStart >= 0 && normEnd > normStart, "Takım/oyuncu normalizasyonu bulunamadı.");
assert.ok(start >= 0 && end > start, "Oyuncu bahis üretim ve sonuç fonksiyonları bulunamadı.");
assert.ok(picksStart > 0 && picksEnd > picksStart, "Oyuncu tercihlerini ana performans akışına ekleyen fonksiyon bulunamadı.");
assert.match(source, /const PICK_CUTOFF_MS=0;/, "Başlamamış hiçbir maç 12 saat sınırı nedeniyle bot tercihinden dışlanmamalı.");

const context = { distribution: () => null, oddsPicksFor: () => [] };
vm.createContext(context);
vm.runInContext(
  source.slice(normStart, normEnd) + "\n" +
  source.slice(start, end) + "\n" +
  source.slice(picksStart, picksEnd) +
  "\nthis.api = { playerPicksFor, playerBetOutcome };",
  context
);

const insights = {
  matches: { "match-1": { homeKey: "home-team", awayKey: "away-team" } },
  teams: {
    "home-team": {
      goalCandidates: [{ name: "Forward One", goalProbability: 65, appearances: 4 }],
      assistCandidates: [{ name: "Midfielder One", assistProbability: 20, appearances: 5 }],
      cardCandidates: [{ name: "Defender One", cardProbability: 80, appearances: 6 }]
    },
    "away-team": {
      goalCandidates: [{ name: "Forward Two", goalProbability: null, appearances: 5 }],
      assistCandidates: [{ name: "Midfielder Two", assistProbability: 40, appearances: 0 }],
      cardCandidates: []
    }
  }
};

const picks = context.api.playerPicksFor({ id: "match-1" }, insights);
assert.equal(picks.length, 3, "Yalnızca örnek sayısı ve olasılığı geçerli oyuncu tercihleri üretilmeli.");
assert.deepEqual(
  JSON.parse(JSON.stringify(picks.map(p => [p.marketKey, p.description, p.selection]))),
  [
    ["player_goal", "Forward One", "Gol Atar"],
    ["player_assist", "Midfielder One", "Asist Yapmaz"],
    ["player_card", "Defender One", "Kart Görür"]
  ]
);
assert.equal(new Set(picks.map(p => p.sourceIdentity)).size, 3, "Aynı pazardaki farklı oyuncular ayrı kayıt olmalı.");
assert.match(source, /return \[\.\.\.modelRowsWithOdds,\.\.\.firstHalfOtherRows,\.\.\.providerRows,\.\.\.playerPicks\];/,
  "Model tercihleri gerçek sağlayıcı oranlarıyla eşleştirilirken oyuncu bahisleri de korunmalı.");

const match = {
  statistics: {
    playerStatistics: [
      { player: "Forward One", goals: 1, assists: 0, yellowCards: 0, redCards: 0 },
      { player: "Midfielder One", goals: 0, assists: 0, yellowCards: 0, redCards: 0 },
      { player: "Defender One", goals: 0, assists: 0, yellowCards: 1, redCards: 0 }
    ]
  }
};
assert.equal(context.api.playerBetOutcome(picks[0], match), true, "Gol atan oyuncunun Gol Atar tercihi doğru olmalı.");
assert.equal(context.api.playerBetOutcome(picks[1], match), true, "Asist yapmayan oyuncunun Asist Yapmaz tercihi doğru olmalı.");
assert.equal(context.api.playerBetOutcome(picks[2], match), true, "Kart gören oyuncunun Kart Görür tercihi doğru olmalı.");
assert.equal(context.api.playerBetOutcome({ ...picks[0], description: "Unknown Player" }, match), null,
  "Oyuncu istatistiği yoksa tercih yanlış sayılmamalı; sonuç beklemede kalmalı.");
assert.equal(context.api.playerBetOutcome(picks[0], {
  statistics: { playerStatistics: [{ player: "Forward One" }] }
}), null, "Gol istatistiği eksikse sonuç beklemede kalmalı.");

console.log("BAŞARILI: Oyuncu gol, asist ve kart bahisleri üretim ve sonuç testleri geçti.");
