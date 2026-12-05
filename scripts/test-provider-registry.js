"use strict";

const assert = require("node:assert/strict");
const {
  observationKey, deduplicateObservations, selectObservation,
  canProviderWriteField, PROVIDERS, FIELD_POLICY, LEAGUE_FIELD_POLICY
} = require("./provider-registry");

const base = {
  matchId: "bsd-1001", provider: "apiFootball", metric: "shotsOnTarget",
  period: "full_time", entityType: "team", entityId: "team-home",
  value: 5, observedAt: "2026-11-30T12:00:00Z"
};

assert.equal(
  observationKey({ ...base, model: "xg-v1" }),
  observationKey({ ...base, model: "xg-v1" })
);
assert.notEqual(
  observationKey({ ...base, provider: "apiFootball" }),
  observationKey({ ...base, provider: "highlightly" }),
  "Different providers must remain separately auditable"
);
assert.notEqual(
  observationKey({ ...base, metric: "xg", model: "provider-a" }),
  observationKey({ ...base, metric: "xg", model: "provider-b" }),
  "Provider-specific model metrics must never collapse"
);

const merged = deduplicateObservations([
  base,
  { ...base, value: 6, observedAt: "2026-11-30T13:00:00Z" },
  { ...base, provider: "highlightly", value: 5 }
]);
assert.equal(merged.length, 2, "Same-source duplicates collapse; cross-source records remain");
assert.equal(merged.find(x => x.provider === "apiFootball").value, 6,
  "Latest observation from the same provider wins");

const chosen = selectObservation([
  { ...base, provider: "highlightly", value: 7 },
  { ...base, provider: "apiFootball", value: 5 }
], { priority: ["apiFootball", "highlightly"], tolerance: 0 });
assert.equal(chosen.selected.provider, "apiFootball");
assert.equal(chosen.status, "conflict");
assert.equal(chosen.conflicts.length, 1, "Disagreement is surfaced, never averaged");

const missing = selectObservation([
  { ...base, provider: "apiFootball", value: null }
], { priority: ["apiFootball"] });
assert.equal(missing.status, "missing", "Null is missing, not zero");

assert.equal(canProviderWriteField("mackolik", "fixture"), true, "Maçkolik is the preferred fixture source when reachable.");
assert.equal(canProviderWriteField("espn", "fixture"), true, "ESPN remains an explicit fallback.");
assert.deepEqual(FIELD_POLICY.fixture, ["mackolik", "espn", "bsd"]);
assert.deepEqual(FIELD_POLICY.kickoff, ["mackolik", "espn", "bsd"]);
assert.equal(canProviderWriteField("bsd", "fixture"), true);
assert.equal(canProviderWriteField("bsd", "odds"), false);
assert.equal(canProviderWriteField("nesine", "odds"), true);
assert.equal(canProviderWriteField("bilyoner", "odds"), false, "Bilyoner is disabled by product decision.");
assert.equal(canProviderWriteField("iddaa", "odds"), false, "iddaa.com is disabled; Nesine is the sole bookmaker.");
assert.equal(canProviderWriteField("oley", "odds"), false, "Oley remains disabled until its collector is verified.");
assert.equal(canProviderWriteField("misli", "odds"), false, "Misli remains disabled until its collector is verified.");
assert.equal(canProviderWriteField("highlightly", "fixture"), false);
assert.equal(canProviderWriteField("bsd", "shots", "den.1"), true);
assert.equal(canProviderWriteField("bsd", "shots", "nor.1"), true);
assert.equal(canProviderWriteField("bsd", "shots", "swe.2"), true);
assert.equal(canProviderWriteField("bsd", "shots", "ned.2"), true);
assert.equal(canProviderWriteField("bsd", "shots", "por.2"), true);
assert.equal(canProviderWriteField("bsd", "shots", "nor.3"), false);
assert.equal(canProviderWriteField("bsd", "halfTimeScore", "den.1"), true);
assert.equal(canProviderWriteField("bsd", "halfTimeScore", "nor.1"), true);
assert.equal(canProviderWriteField("bsd", "shots", "nor.2"), false, "BSD stats approval must remain league-scoped.");
assert.equal(canProviderWriteField("bsd", "shots"), false, "Unapproved leagues must not inherit BSD stats ownership.");
assert.deepEqual(FIELD_POLICY.odds, ["nesine"]);
assert.equal(PROVIDERS.bsd.production, true);
assert.equal(PROVIDERS.nesine.production, true);
assert.equal(PROVIDERS.bilyoner.enabled, false);
assert.equal(PROVIDERS.bilyoner.production, false);
assert.equal(PROVIDERS.oley.production, false);
assert.equal(PROVIDERS.misli.production, false);
assert.deepEqual(LEAGUE_FIELD_POLICY["den.1"].shots, ["bsd"]);
assert.deepEqual(LEAGUE_FIELD_POLICY["swe.2"].shots, ["bsd"]);
assert.deepEqual(LEAGUE_FIELD_POLICY["ned.2"].shots, ["bsd"]);
assert.deepEqual(LEAGUE_FIELD_POLICY["por.2"].shots, ["bsd"]);

console.log("Provider registry tests: PASS");
