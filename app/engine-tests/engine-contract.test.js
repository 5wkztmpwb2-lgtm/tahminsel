"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../engine");

test("catalogue has unique stable market IDs and no player markets", () => {
  const ids = engine.MARKETS.map(m => m.market_id);
  assert.ok(ids.length > 0);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(engine.MARKETS.every(m => m.requires_player === false));
});

test("all nine halftime/fulltime combinations normalize", () => {
  const match = { home: "Barcelona", away: "Atletico Madrid" };
  const expected = ["11","1x","12","x1","xx","x2","21","2x","22"];
  const input = ["1/1","1/X","1/2","X/1","X/X","X/2","2/1","2/X","2/2"];
  assert.deepEqual(input.map(x => engine.betRules.normalizeSelection(x, "combo", match)), expected);
});

test("first-half result and first-half BTTS are interpreted together", () => {
  const match = { home: "Barcelona", away: "Atletico Madrid" };
  assert.equal(engine.betRules.normalizeSelection("İY 2 ve Var", "firstHalfCombo", match), "2_yes");
  assert.equal(engine.betRules.normalizeSelection("İY 1 ve Yok", "firstHalfCombo", match), "1_no");
});

test("provider match IDs are namespaced by provider", () => {
  assert.notEqual(
    engine.identity.providerIdentityKey("ESPN", "123"),
    engine.identity.providerIdentityKey("Maçkolik", "123")
  );
});

test("goal totals use only approved European half-goal lines", () => {
  const goalTotals = engine.MARKETS.filter(m => /_GOL_AU_/.test(m.market_id));
  assert.ok(goalTotals.length > 0);
  assert.ok(goalTotals.every(m => /_(0\.5|1\.5|2\.5|3\.5)$/.test(m.market_id)));
  assert.equal(goalTotals.some(m => /_(4\.5|5\.5|6\.5|1\.75|2\.25)$/.test(m.market_id)), false);
});
