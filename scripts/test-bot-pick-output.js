"use strict";
const assert = require("node:assert/strict");
const { hasRealOdds, matchKey, uniqueRowsForMatch } = require("./bot-pick-output.js");

assert.equal(hasRealOdds({ odds: 1.85 }), true);
assert.equal(hasRealOdds({ odds: null }), false, "Oransız model tahmini yaklaşan bahis listesine girmemeli.");
assert.equal(hasRealOdds({ odds: 1 }), false, "Geçersiz oran bahis listesine girmemeli.");

const first = {
  matchId: "eng.4-bsd-224755",
  home: "Crawley Town",
  away: "Port Vale",
  kickoff: "2026-12-01T19:45:00+00:00"
};
const alias = {
  matchId: "odds-eng.4-bsd-224755",
  home: "Crawley Town",
  away: "Port Vale",
  kickoff: "2026-12-01T19:45:00Z"
};
assert.equal(matchKey(first), matchKey(alias), "Aynı ev sahibi-deplasman ve başlama saati farklı sağlayıcı ID'lerinde tek maça bağlanmalı.");
const { sameTeam } = require("./bot-pick-output.js");
assert.equal(sameTeam("Houston Dynamo FC","Houston Dynamo"),true,
  "Sağlayıcıların FC eki farklılığı aynı takımı eşleştirmeyi engellememeli.");
assert.equal(sameTeam("Tottenham Hotspur","Tottenham Hotspur"),true);
assert.equal(sameTeam("Arsenal","Chelsea"),false);


const picks = uniqueRowsForMatch([
  { marketKey: "odds:alternate_totals_corners", point: 7.5, selection: "Üst 7.5", probability: 75, sourceProvider: "BSD" },
  { marketKey: "odds:alternate_totals_corners", point: 7.5, selection: "Üst 7.5", probability: 75, sourceProvider: "BSD" },
  { marketKey: "odds:alternate_totals_corners", point: 8.5, selection: "Üst 8.5", probability: 70, sourceProvider: "BSD" },
  { marketKey: "odds:nesine_market_658", point: 2.5, selection: "Üst", description: "Kart puanı", probability: 74, sourceProvider: "Nesine" },
  { marketKey: "odds:nesine_market_658", point: 2.5, selection: "Üst", description: "Kart puanı", probability: 73, sourceProvider: "Nesine" }
]);
assert.equal(picks.length, 3, "Aynı pazar/çizgi/seçim tek kez kalmalı; farklı çizgiler korunmalı.");
assert.equal(picks.filter(item => item.marketKey === "odds:alternate_totals_corners" && item.point === 7.5).length, 1);
assert.equal(picks.filter(item => item.marketKey === "odds:alternate_totals_corners" && item.point === 8.5).length, 1);
assert.equal(picks.find(item => item.marketKey === "odds:nesine_market_658").probability, 74,
  "Yinelenen seçimlerde en yüksek öncelikli kayıt korunmalı.");
console.log("BAŞARILI: Aynı maçın sağlayıcı kimlikleri ve yinelenen bot seçimleri tekilleştirildi.");
