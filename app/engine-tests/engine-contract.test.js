"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../engine");

test("market catalog has unique IDs and excludes player markets", () => {
  const ids = engine.MARKETS.map(m => m.market_id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(engine.MARKETS.length > 0);
  assert.ok(engine.MARKETS.every(m => !m.requires_player));
});

test("all nine halftime/fulltime outcomes are recognized", () => {
  const match = { home: "Barcelona", away: "Atletico Madrid" };
  const rule = engine.betRules.identifyMarket({ key: "halftime_fulltime", name: "İY/MS" });
  assert.ok(rule);
  for (const selection of ["1/1","1/X","1/2","X/1","X/X","X/2","2/1","2/X","2/2"]) {
    assert.ok(engine.betRules.normalizeSelection(selection, "combo", match), selection);
  }
});

test("first-half result plus BTTS is normalized semantically", () => {
  const match = { home: "Barcelona", away: "Atletico Madrid" };
  assert.equal(engine.betRules.normalizeSelection("İY 2 ve VAR", "firstHalfCombo", match), "2_yes");
});

test("same raw provider ID cannot collide across providers", () => {
  assert.notEqual(
    engine.identity.providerIdentityKey("ESPN", "123"),
    engine.identity.providerIdentityKey("Maçkolik", "123")
  );
});
