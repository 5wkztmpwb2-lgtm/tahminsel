"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const registry = require("../engine/provider-registry");
const ownership = require("../engine/field-ownership");

test("BSD is no longer user-blocked but stays disabled pending verification", () => {
  const bsd = registry.getProvider("BSD");
  assert.equal(bsd.status, "planned");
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
    testfeed: { id: "testfeed", status: "verified", enabled: true, production: true, roles: ["match_statistics"], allowedFields: ["shots", "corners"] }
  };
  assert.deepEqual(ownership.authorizeObservation({ provider: "testfeed", field: "shots" }, configured), {
    allowed: true, owner: "testfeed", field: "shots", domain: "match_statistics"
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
    feeda: { id: "feeda", status: "verified", enabled: true, production: true, roles: ["match_statistics"], allowedFields: ["shots"] },
    feedb: { id: "feedb", status: "verified", enabled: true, production: true, roles: ["match_statistics"], allowedFields: ["corners"] }
  };
  const result = ownership.filterAuthorizedObservations([
    { provider: "feeda", field: "shots", value: 4 },
    { provider: "feedb", field: "shots", value: 5 }
  ], configured);
  assert.equal(result.accepted.length, 1);
  assert.equal(result.quarantined.length, 1);
});

test("only the designated source domains may provide match facts versus odds", () => {
  const configured = {
    mackolik: { id: "mackolik", status: "verified", enabled: true, production: true,
      roles: ["fixtures", "results", "live_scores", "match_statistics", "historical_match_statistics"],
      allowedFields: ["shots", "corners", "goals", "live_score"] },
    nesine: { id: "nesine", status: "verified", enabled: true, production: true,
      roles: ["betting_markets", "odds"], allowedFields: ["odds", "betting_market"] }
  };
  assert.equal(ownership.authorizeObservation({ provider: "mackolik", field: "shots" }, configured).allowed, true);
  assert.equal(ownership.authorizeObservation({ provider: "nesine", field: "shots" }, configured).reason,
    "provider_not_authorized_for_data_domain");
  assert.equal(ownership.authorizeObservation({ provider: "nesine", field: "odds" }, configured).allowed, true);
  assert.equal(ownership.authorizeObservation({ provider: "mackolik", field: "odds" }, configured).reason,
    "provider_not_authorized_for_data_domain");
});
test("unknown fields are quarantined instead of being assigned a guessed owner", () => {
  const configured = {
    mackolik: { id: "mackolik", status: "verified", enabled: true, production: true,
      roles: ["match_statistics"], allowedFields: ["xg"] }
  };
  assert.equal(ownership.authorizeObservation({ provider: "mackolik", field: "some_new_metric" }, configured).reason,
    "unknown_field_domain");
});
