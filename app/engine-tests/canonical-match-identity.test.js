"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  providerIdentityKey,
  resolveFixtureIdentity,
  buildProviderIdMapping,
  buildObservationIdempotencyKey
} = require("../engine/canonical-match-identity");

const base = {
  provider: "ESPN",
  providerMatchId: "991",
  competition: "England Premier League",
  season: "2026-2027",
  home: "Manchester United",
  away: "Liverpool",
  kickoffAt: "2026-12-10T20:00:00Z"
};

const canonical = {
  matchUuid: "canonical-1",
  competition: "England Premier League",
  season: "2026-2027",
  home: "Manchester United",
  away: "Liverpool",
  kickoffAt: "2026-12-10T20:03:00Z"
};

test("provider IDs are namespaced and cannot collide across sources", () => {
  assert.equal(providerIdentityKey("ESPN", "123"), "espn:123");
  assert.notEqual(providerIdentityKey("ESPN", "123"), providerIdentityKey("Maçkolik", "123"));
});

test("matches same fixture despite harmless team-name accents and punctuation", () => {
  const incoming = { ...base, home: "Manchëster United" };
  const result = resolveFixtureIdentity(incoming, { matches: [canonical] });
  assert.equal(result.status, "matched");
  assert.equal(result.matchUuid, "canonical-1");
  assert.equal(result.via, "fixture_fingerprint");
});

test("quarantines different competition or season", () => {
  assert.equal(resolveFixtureIdentity({ ...base, competition: "FA Cup" }, { matches: [canonical] }).reason, "no_confident_fixture_match");
  assert.equal(resolveFixtureIdentity({ ...base, season: "2025-2026" }, { matches: [canonical] }).reason, "no_confident_fixture_match");
});

test("quarantines kickoff outside tolerance", () => {
  const result = resolveFixtureIdentity({ ...base, kickoffAt: "2026-12-10T21:00:00Z" }, { matches: [canonical] });
  assert.equal(result.status, "quarantined");
  assert.equal(result.reason, "no_confident_fixture_match");
});

test("quarantines reversed home and away teams", () => {
  const result = resolveFixtureIdentity({ ...base, home: "Liverpool", away: "Manchester United" }, { matches: [canonical] });
  assert.equal(result.status, "quarantined");
});

test("quarantines ambiguous candidate matches instead of guessing", () => {
  const result = resolveFixtureIdentity(base, { matches: [canonical, { ...canonical, matchUuid: "canonical-2" }] });
  assert.equal(result.status, "quarantined");
  assert.equal(result.reason, "ambiguous_fixture_match");
});

test("uses an existing provider-ID mapping before fuzzy fixture resolution", () => {
  const result = resolveFixtureIdentity({ ...base, kickoffAt: "2026-12-10T20:00:00Z" }, {
    matches: [canonical],
    providerIds: { "espn:991": "canonical-1" }
  });
  assert.equal(result.status, "matched");
  assert.equal(result.via, "provider_id");
});

test("does not create a canonical fixture unless explicitly authorized", () => {
  assert.equal(resolveFixtureIdentity(base, { matches: [] }).reason, "no_confident_fixture_match");
  const unauthorized = resolveFixtureIdentity(base, { matches: [] }, { allowCreate: true, matchUuid: "new-uuid" });
  assert.equal(unauthorized.status, "quarantined");
  assert.equal(unauthorized.reason, "provider_not_authorized_to_create");
  const created = resolveFixtureIdentity(base, { matches: [] }, {
    allowCreate: true, authoritativeProviders: ["ESPN"], matchUuid: "new-uuid"
  });
  assert.equal(created.status, "created");
  assert.equal(created.matchUuid, "new-uuid");
  assert.equal(created.canonicalMatch.matchUuid, "new-uuid");
});

test("rejects missing provider IDs and missing identity fields", () => {
  assert.equal(resolveFixtureIdentity({ ...base, providerMatchId: "" }, { matches: [] }).reason, "provider_match_id_missing");
  assert.equal(resolveFixtureIdentity({ ...base, season: "" }, { matches: [] }).reason, "required_fixture_identity_missing");
});

test("observation idempotency keys include source and semantic dimensions", () => {
  const key = buildObservationIdempotencyKey({
    matchUuid: "m-1", provider: "ESPN", providerEntityId: "991",
    field: "goals", period: "first_half", participant: "home"
  });
  assert.equal(key, "m-1|espn|991|goals|firsthalf|home");
  assert.notEqual(key, buildObservationIdempotencyKey({
    matchUuid: "m-1", provider: "ESPN", providerEntityId: "991",
    field: "goals", period: "full_time", participant: "home"
  }));
});

test("provider mapping requires a canonical UUID", () => {
  assert.deepEqual(buildProviderIdMapping("ESPN", "991", "canonical-1"), {
    key: "espn:991", matchUuid: "canonical-1"
  });
  assert.throws(() => buildProviderIdMapping("ESPN", "991", ""));
});

test("quarantines a stale provider ID mapping that points to a different fixture", () => {
  const wrongFixture = { ...canonical, home: "Arsenal", away: "Chelsea" };
  const result = resolveFixtureIdentity(base, {
    matches: [wrongFixture],
    providerIds: { "espn:991": "canonical-1" }
  });
  assert.equal(result.status, "quarantined");
  assert.equal(result.reason, "provider_id_mapping_conflict");
});

test("uses configured kickoff tolerance when validating an existing provider mapping", () => {
  const result = resolveFixtureIdentity({ ...base, kickoffAt: "2026-12-10T20:10:00Z" }, {
    matches: [canonical],
    providerIds: { "espn:991": "canonical-1" }
  }, { kickoffToleranceMs: 10 * 60 * 1000 });
  assert.equal(result.status, "matched");
});

test("rejects a fixture whose home and away identities are the same", () => {
  const result = resolveFixtureIdentity({ ...base, away: base.home }, { matches: [] });
  assert.equal(result.status, "quarantined");
  assert.equal(result.reason, "required_fixture_identity_missing");
});
