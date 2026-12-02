"use strict";
const assert = require("node:assert/strict");
const Commentary = require("./prediction-commentary.js");
const prediction = {
  status: "estimated", matchId: "m1", homeTeam: "Ev", awayTeam: "Dep",
  dataCutoff: "2026-12-02T10:00:00.000Z",
  markets: { btts_h1: 70, btts_h2: 45, both_halves_btts: 20, home_scores_h1: 80, away_scores_h1: 55, total_goals_6_plus: 12 }
};
const result = Commentary.explainMatch(prediction, [
  { key: "btts_h1", outcomes: [{ name: "Var", price: 1.8 }] },
  { key: "alternate_totals", point: 5.5, outcomes: [{ name: "Üst", price: 9 }] }
]);
assert.equal(result.status, "commented");
assert.equal(result.commentary.length, 6);
assert.equal(result.commentary.find(x => x.marketKey === "btts_h1").bookmakerOdds, 1.8);
assert.ok(result.commentary.find(x => x.marketKey === "btts_h1").expectedValuePercent > 0);
assert.equal(result.commentary.find(x => x.marketKey === "btts_h2").bookmakerOdds, null);
assert.equal(result.commentary.find(x => x.marketKey === "total_goals_6_plus").bookmakerOdds, 9);
assert.equal(Commentary.explainMatch({ status: "insufficient_data" }).status, "insufficient_data");
console.log("BAŞARILI: gelecek maç pazar açıklamaları, oran eşleştirme ve eksik veri testleri geçti.");
