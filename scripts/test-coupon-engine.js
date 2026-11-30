"use strict";
const assert = require("node:assert/strict");
const engine = require("./coupon-engine");

assert.equal(engine.MAX_MATCHES, 10);
assert.equal(engine.marketId({ marketKey: "halftime_fulltime", market: "İY/MS" }), "halftime_fulltime");
assert.equal(engine.marketId({ marketKey: "btts_h1", market: "İlk Yarı Karşılıklı Gol" }), "first_half_btts");
assert.equal(engine.marketId({ marketKey: "both_halves_btts", market: "Her İki Yarı KG" }), "both_halves_btts");
assert.equal(engine.marketId({ market: "İlk Yarı Diğer (Skor)", selection: "Diğer" }), "first_half_correct_score_other");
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
assert.ok(coupon.system.includes("/10"));
assert.ok(coupon.successProbability >= 0 && coupon.successProbability <= 1);
assert.equal(engine.buildCoupon([picks[0]], {}), null);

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
assert.equal(summary.net, 800);
console.log("BAŞARILI: kupon oluşturma, 10 maç sınırı, sistem olasılığı, sabitleme ve kâr-zarar testleri geçti.");
