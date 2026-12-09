"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const adapter = require("../engine/provider-fixture-adapter");

const canonical = {
  matchUuid: "canonical-001",
  competition: "UEFA Champions League",
  season: "2026/27",
  home: "Barcelona",
  away: "Atletico Madrid",
  kickoffAt: "2026-12-11T20:00:00.000Z"
};

test("normalizes provider aliases and preserves provider-scoped identity", () => {
  const result = adapter.normalizeProviderFixture("Maçkolik", {
    id: "same-77",
    league: "UEFA Champions League",
    season: "2026/27",
    homeTeamName: "Barcelona",
    awayTeamName: "Atletico Madrid",
    startTime: "2026-12-11T20:00:00Z"
  });
  assert.equal(result.status, "normalized");
  assert.equal(result.fixture.providerMatchId, "same-77");
  assert.equal(result.fixture.kickoffAt, "2026-12-11T20:00:00.000Z");
});

test("does not merge identical numeric IDs from different providers", () => {
  const registry = {
    matches: [canonical],
    providerIds: { "espn:same-77": "canonical-001" }
  };
  const incoming = [{
    id: "same-77",
    league: "UEFA Champions League",
    season: "2026/27",
    homeTeamName: "Barcelona",
    awayTeamName: "Atletico Madrid",
    startTime: "2026-12-11T20:00:00Z"
  }];
  const result = adapter.ingestProviderFixtures("Maçkolik", incoming, registry);
  assert.equal(result.results[0].status, "matched");
  assert.equal(result.results[0].via, "fixture_fingerprint");
  assert.equal(result.results[0].matchUuid, "canonical-001");
});

test("quarantines malformed dates and incomplete fixtures", () => {
  const badDate = adapter.normalizeProviderFixture("ESPN", {
    id: "1", league: "League", season: "2026", home: "A", away: "B", date: "not-a-date"
  });
  assert.equal(badDate.status, "quarantined");
  assert.equal(badDate.reason, "invalid_or_missing_kickoff");
  const incomplete = adapter.normalizeProviderFixture("ESPN", { id: "2" });
  assert.equal(incomplete.status, "quarantined");
});

test("never creates a canonical match unless provider is explicitly authorized", () => {
  const result = adapter.ingestProviderFixtures("UnverifiedFeed", [{
    id: "3", league: "League", season: "2026", home: "A", away: "B",
    date: "2026-12-11T20:00:00Z"
  }], { matches: [], providerIds: {} }, { allowCreate: true, authoritativeProviders: ["Maçkolik"] });
  assert.equal(result.results[0].status, "quarantined");
  assert.equal(result.results[0].reason, "provider_not_authorized_to_create");
});

test("quarantines repeated provider match IDs inside one incoming batch", () => {
  const row = {
    id: "dup-1", league: "UEFA Champions League", season: "2026/27",
    home: "Barcelona", away: "Atletico Madrid", date: "2026-12-11T20:00:00Z"
  };
  const result = adapter.ingestProviderFixtures("Maçkolik", [row, { ...row }], {
    matches: [canonical], providerIds: {}
  });
  assert.equal(result.results[0].status, "matched");
  assert.equal(result.results[1].status, "quarantined");
  assert.equal(result.results[1].reason, "duplicate_provider_match_id_in_batch");
  assert.equal(result.counts.matched, 1);
  assert.equal(result.counts.quarantined, 1);
});
