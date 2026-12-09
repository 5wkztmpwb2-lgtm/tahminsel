"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const store = require("../engine/observation-store");

const base = {
  matchUuid: "match-1", provider: "Maçkolik", providerEntityId: "fixture-77",
  field: "corners", period: "second_half", participant: "home",
  observedAt: "2026-12-10T18:00:00Z", unit: "count"
};

test("preserves a real zero as an observed value", () => {
  const result = store.normalizeObservation({ ...base, value: 0 });
  assert.equal(result.status, "normalized");
  assert.equal(result.observation.value, 0);
  assert.equal(result.observation.state, "observed");
});

test("distinguishes unavailable and not-provided from observed zero", () => {
  const unavailable = store.normalizeObservation({ ...base, state: "unavailable" });
  const notProvided = store.normalizeObservation({ ...base, state: "not_provided" });
  assert.equal(unavailable.observation.value, null);
  assert.equal(unavailable.observation.state, "unavailable");
  assert.equal(notProvided.observation.state, "not_provided");
  assert.notEqual(unavailable.observation.state, store.normalizeObservation({ ...base, value: 0 }).observation.state);
});

test("requires an explicit value for observed records", () => {
  const result = store.normalizeObservation(base);
  assert.equal(result.status, "quarantined");
  assert.equal(result.reason, "observed_value_missing");
});

test("deduplicates same match, provider entity, field, period and participant", () => {
  const result = store.ingestObservations([{ ...base, value: 2 }, { ...base, value: 2 }]);
  assert.equal(result.results[0].status, "accepted");
  assert.equal(result.results[1].status, "duplicate");
});

test("keeps first-half and second-half observations separate", () => {
  const result = store.ingestObservations([
    { ...base, period: "first_half", value: 1 },
    { ...base, period: "second_half", value: 2 }
  ]);
  assert.equal(result.counts.accepted, 2);
});

test("rejects invalid period and timestamps", () => {
  assert.equal(store.normalizeObservation({ ...base, value: 1, period: "halftime-ish" }).reason, "invalid_period");
  assert.equal(store.normalizeObservation({ ...base, value: 1, observedAt: "bad-date" }).reason, "invalid_observed_at");
});
