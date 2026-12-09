"use strict";
const assert = require("node:assert/strict");
const { buildCoupon, combinations, validateSelections } = require("../engine/coupon-engine");
const picks = [
  { id: "a", matchId: "m1", marketId: "btts", outcomeId: "yes", odds: 1.5 },
  { id: "b", matchId: "m2", marketId: "result", outcomeId: "home", odds: 2 },
  { id: "c", matchId: "m3", marketId: "totals", outcomeId: "over", odds: 1.8 }
];
assert.equal(validateSelections(picks).valid, true);
assert.equal(combinations(picks, 2).length, 3);
const misli = buildCoupon({ selections: picks, stake: 10, mode: "misli" });
assert.equal(misli.status, "ready");
assert.equal(misli.columnCount, 1);
assert.equal(misli.totalStake, 10);
assert.equal(Number(misli.combinedOdds.toFixed(2)), 5.4);
assert.equal(Number(misli.potentialReturn.toFixed(2)), 54);
const system = buildCoupon({ selections: picks, stake: 5, mode: "system", systemSizes: [2, 3] });
assert.equal(system.status, "ready");
assert.equal(system.columnCount, 4);
assert.equal(system.totalStake, 20);
assert.equal(Number(system.potentialReturn.toFixed(2)), 73.5);
assert.equal(buildCoupon({ selections: picks, stake: 0 }).reason, "invalid_stake");
assert.equal(buildCoupon({ selections: [{ ...picks[0], odds: 1 }], stake: 5 }).reason, "invalid_decimal_odds");
assert.equal(buildCoupon({ selections: [picks[0], picks[0]], stake: 5 }).reason, "missing_or_duplicate_selection_id");
assert.equal(buildCoupon({ selections: picks, stake: 5, mode: "system", systemSizes: [] }).reason, "valid_system_sizes_required");
console.log("coupon-engine tests: PASS");
