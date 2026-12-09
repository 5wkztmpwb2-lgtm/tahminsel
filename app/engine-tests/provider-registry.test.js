"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const registry = require("../engine/provider-registry");
const ownership = require("../engine/field-ownership");

test("BSD is hard-disabled and never production-enabled", () => {
  const bsd = registry.getProvider("BSD");
  assert.equal(bsd.status, "blocked_by_user");
  assert.equal(bsd.enabled, false);
  assert.equal(registry.isProductionEnabled("BSD"), false);
});

test("Maçkolik and Nesine remain disabled until access and field semantics are verified", () => {
  assert.equal(registry.getProvider("Maçkolik").status, "unverified");
  assert.equal(registry.isProductionEnabled("mackolik"), false);
  assert.equal(registry.getProvider("Nesine").status, "planned");
  assert.equal(registry.isProductionEnabled("nesine"), false);
});

test("research-only provider cannot enter production observations", () => {
  assert.equal(registry.isProductionEnabled("statsbomb_open"), false);
});

test("field ownership requires verified provider and exact field allowlist", () => {
  const configured = {
    testfeed: { id: "testfeed", status: "verified", enabled: true, production: true, allowedFields: ["shots", "corners"] }
  };
  assert.deepEqual(ownership.authorizeObservation({ provider: "testfeed", field: "shots" }, configured), {
    allowed: true, owner: "testfeed", field: "shots"
  });
  assert.equal(ownership.authorizeObservation({ provider: "testfeed", field: "xg" }, configured).reason, "field_not_owned_by_provider");
});

test("unverified providers cannot claim fields even if a field is listed", () => {
  const configured = {
    feed: { id: "feed", status: "unverified", enabled: true, production: true, allowedFields: ["shots"] }
  };
  assert.equal(ownership.authorizeObservation({ provider: "feed", field: "shots" }, configured).allowed, false);
});

test("filters observations without silently merging conflicting field sources", () => {
  const configured = {
    feeda: { id: "feeda", status: "verified", enabled: true, production: true, allowedFields: ["shots"] },
    feedb: { id: "feedb", status: "verified", enabled: true, production: true, allowedFields: ["corners"] }
  };
  const result = ownership.filterAuthorizedObservations([
    { provider: "feeda", field: "shots", value: 4 },
    { provider: "feedb", field: "shots", value: 5 }
  ], configured);
  assert.equal(result.accepted.length, 1);
  assert.equal(result.quarantined.length, 1);
});
