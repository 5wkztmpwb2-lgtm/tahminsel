"use strict";
const assert = require("node:assert/strict");
const { isGenericMarketName, repairNesineSnapshotMarketNames } = require("./market-name-repair.js");

assert.equal(isGenericMarketName("Nesine Pazarı 719"), true);
assert.equal(isGenericMarketName("Market 12"), true);
assert.equal(isGenericMarketName("İlk Yarı Karşılıklı Gol"), false);

const snapshots = [
  { sourceProvider: "Nesine", home: "Arsenal", away: "Chelsea", kickoff: "2026-11-30T20:00:00Z", marketKey: "odds:nesine_market_719", market: "Nesine Pazarı 719" },
  { sourceProvider: "Nesine", home: "Arsenal", away: "Chelsea", kickoff: "2026-11-30T20:00:00Z", marketKey: "odds:nesine_market_658", market: "Kart Puanı ({{SOV}})" },
  { sourceProvider: "BSD", home: "Arsenal", away: "Chelsea", kickoff: "2026-11-30T20:00:00Z", marketKey: "odds:nesine_market_719", market: "Nesine Pazarı 719" },
  { sourceProvider: "Nesine", home: "Arsenal", away: "Chelsea", kickoff: "2026-11-30T20:00:00Z", marketKey: "odds:nesine_market_999", market: "Nesine Pazarı 999" }
];
const odds = [{
  sourceProvider: "Nesine", home: "Arsenal", away: "Chelsea", kickoff: "2026-11-30T20:05:00Z",
  bookmakers: [{ key: "nesine", markets: [
    { key: "nesine_market_719", name: "İlk Yarı Karşılıklı Gol" },
    { key: "nesine_market_658", name: "Kart Puanı ({{SOV}})" }
  ] }]
}];
assert.equal(repairNesineSnapshotMarketNames(snapshots, odds), 2);
assert.equal(snapshots[0].market, "İlk Yarı Karşılıklı Gol");
assert.equal(snapshots[1].market, "Kart Puanı", "Kart puanı pazarındaki SOV yer tutucusu performans geçmişinde temizlenmeli.");
assert.equal(snapshots[1].market, "Nesine Pazarı 719", "Başka sağlayıcının kaydı değişmemeli.");
assert.equal(snapshots[2].market, "Nesine Pazarı 999", "Eşleşmeyen market ID için tahmin yürütülmemeli.");
console.log("BAŞARILI: Eski Nesine performans kayıtlarının pazar adı onarımı geçti.");
