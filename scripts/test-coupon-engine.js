"use strict";
const assert = require("node:assert/strict");
const engine = require("./coupon-engine");

assert.equal(engine.MAX_MATCHES, 10);
assert.equal(engine.marketId({ marketKey: "halftime_fulltime", market: "İY/MS" }), "halftime_fulltime");
assert.equal(engine.marketId({ marketKey: "halftime_fulltime", market: "İY/MS", selection: "1/1" }), "halftime_fulltime");
assert.equal(engine.marketId({ marketKey: "halftime_fulltime", market: "İY/MS", selection: "1/X" }), "halftime_fulltime");
assert.equal(engine.marketId({ marketKey: "halftime_fulltime", market: "İY/MS", selection: "1/2" }), "halftime_fulltime");
assert.equal(engine.marketId({ marketKey: "halftime_fulltime", market: "İY/MS", selection: "X/1" }), "halftime_fulltime");
assert.equal(engine.marketId({ marketKey: "halftime_fulltime", market: "İY/MS", selection: "X/X" }), "halftime_fulltime");
assert.equal(engine.marketId({ marketKey: "halftime_fulltime", market: "İY/MS", selection: "X/2" }), "halftime_fulltime");
assert.equal(engine.marketId({ marketKey: "halftime_fulltime", market: "İY/MS", selection: "2/1" }), "halftime_fulltime");
assert.equal(engine.marketId({ marketKey: "halftime_fulltime", market: "İY/MS", selection: "2/X" }), "halftime_fulltime");
assert.equal(engine.marketId({ marketKey: "halftime_fulltime", market: "İY/MS", selection: "2/2" }), "halftime_fulltime");
assert.equal(engine.marketId({ marketKey: "btts_h1", market: "İlk Yarı Karşılıklı Gol" }), "first_half_btts");
assert.equal(engine.marketId({ marketKey: "both_halves_btts", market: "Her İki Yarı KG" }), "both_halves_btts");
assert.equal(engine.marketId({ marketKey: "model_both_halves_btts", market: "Model · Her İki Yarıda Karşılıklı Gol", selection: "Var" }), "both_halves_btts");
assert.equal(engine.marketId({ marketKey: "totals_h1", market: "İlk Yarı Toplam Gol", selection: "Üst 0.5" }), "first_half_goal_1_2");
assert.equal(engine.marketId({ marketKey: "halftime_fulltime", market: "Model · İY/MS", selection: "X/X" }), "halftime_fulltime");
assert.equal(engine.marketId({ marketKey: "correct_score_h1", market: "İlk Yarı Doğru Skor", selection: "Diğer" }), "first_half_correct_score_other");
assert.equal(engine.marketId({ marketKey: "first_half_total_goals", market: "İlk Yarı Toplam Gol", point: 1.5, selection: "Üst" }), "first_half_goal_1_2");
assert.equal(engine.marketId({ marketKey: "total_goals_6.5", market: "Toplam Gol", selection: "Üst" }), "over_6_goals");
assert.equal(engine.marketId({ market: "Model · Toplam Gol", selection: "Üst 5.5 · 6+ Gol" }), "over_6_goals");
assert.equal(engine.probability({ pick: { modelProbability: 74 } }), 0.74);
assert.equal(engine.probability({ probability: 72 }), 0.72);
assert.equal(engine.probability({ probability: 0.72 }), 0.72);
assert.equal(engine.probability({ probability: 0 }), null);

const picks = Array.from({ length: 11 }, (_, index) => ({
  id: "match-" + index,
  matchId: "match-" + index,
  home: "Home " + index,
  away: "Away " + index,
  marketKey: "halftime_fulltime",
  market: "İY/MS",
  selection: "1/1",
  probability: 0.72 + index / 1000
}));
const coupon = engine.buildCoupon(picks, { id: "test-coupon", createdAt: "2026-12-01T00:00:00.000Z" });
assert.ok(coupon);
assert.equal(coupon.matchCount, 10);
assert.equal(coupon.frozen, true);
assert.equal(coupon.picks.length, 10);
assert.equal(coupon.system, "2-3-4/10");
assert.deepEqual(coupon.systemLegs, [2, 3, 4]);
assert.equal(coupon.tierProbabilities.length, 3);
assert.ok(coupon.successProbability >= 0 && coupon.successProbability <= 1);
assert.equal(engine.buildCoupon([picks[0]], {}), null);
assert.equal(engine.buildCoupon([...picks, { ...picks[0], probability: 0.99 }]).matchCount, 10);

const won = engine.settleCoupon(coupon, 200, 1200, "2026-12-01T01:00:00.000Z");
assert.equal(won.status, "won");
assert.equal(won.net, 1000);
const lost = engine.settleCoupon(coupon, 200, 200);
assert.equal(lost.status, "lost");
const summary = engine.summarize([won, lost, coupon]);
assert.equal(summary.total, 3);
assert.equal(summary.won, 1);
assert.equal(summary.lost, 1);
assert.equal(summary.pending, 1);
assert.equal(summary.successRate, 50);
assert.equal(summary.net, 1000);
console.log("BAŞARILI: kupon oluşturma, 10 maç sınırı, sistem olasılığı, sabitleme ve kâr-zarar testleri geçti.");
