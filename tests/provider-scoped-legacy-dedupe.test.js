"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  providerScopedRecordId,
  deduplicateMatchesById,
  deduplicateArchiveRecords,
  sameFixture
} = require("../scripts/mackolik-fixtures");

test("legacy fixture dedupe keeps equal raw IDs from different providers separate", () => {
  const rows = [
    { id: "123", sourceProvider: "ESPN", home: "A", away: "B" },
    { id: "123", sourceProvider: "BSD", home: "C", away: "D" }
  ];
  assert.equal(deduplicateMatchesById(rows).length, 2);
});

test("legacy fixture dedupe merges repeated IDs from the same provider", () => {
  const rows = [
    { id: "123", sourceProvider: "ESPN", markets: [] },
    { id: "123", sourceProvider: "ESPN", markets: [{ id: "m1" }] }
  ];
  const result = deduplicateMatchesById(rows);
  assert.equal(result.length, 1);
  assert.equal(result[0].markets.length, 1);
});

test("unscoped raw IDs are not assumed to share a provider namespace", () => {
  const rows = [
    { id: "123", home: "A", away: "B" },
    { id: "123", home: "C", away: "D" }
  ];
  assert.equal(deduplicateMatchesById(rows).length, 2);
});

test("Maçkolik-prefixed IDs are recognized as the same provider namespace", () => {
  assert.equal(providerScopedRecordId({ id: "123", sourceProvider: "Maçkolik" }), "mackolik:123");
  const rows = [
    { id: "mackolik-123", mackolikId: "123", sourceProvider: "Maçkolik" },
    { id: "mackolik-123", sourceProvider: "ESPN" }
  ];
  assert.equal(deduplicateMatchesById(rows).length, 1);
});

test("archive dedupe does not merge cross-provider raw ID collisions", () => {
  const rows = [
    { id: "123", sourceProvider: "ESPN", statistics: { available: true, teamStatistics: [] } },
    { id: "123", sourceProvider: "BSD", statistics: { available: true, teamStatistics: [] } }
  ];
  assert.equal(deduplicateArchiveRecords(rows).length, 2);
});

test("archive dedupe still merges records from the same provider", () => {
  const rows = [
    { id: "123", sourceProvider: "ESPN", statistics: { available: false } },
    { id: "123", sourceProvider: "ESPN", statistics: { available: true, teamStatistics: [] } }
  ];
  assert.equal(deduplicateArchiveRecords(rows).length, 1);
});

test("legacy fixture fallback refuses kickoff differences beyond five minutes", () => {
  const a = { leagueSlug: "eng.1", home: "A", away: "B", date: "2026-12-10T20:00:00Z" };
  const b = { ...a, date: "2026-12-10T20:06:00Z" };
  assert.equal(sameFixture(a, b), false);
});

test("legacy fixture fallback keeps home and away orientation", () => {
  const a = { leagueSlug: "eng.1", home: "A", away: "B", date: "2026-12-10T20:00:00Z" };
  const b = { ...a, home: "B", away: "A" };
  assert.equal(sameFixture(a, b), false);
});

test("legacy fixture fallback quarantines a missing season on either side", () => {
  const known = { leagueSlug: "eng.1", home: "A", away: "B", season: "2026-2027", date: "2026-12-10T20:00:00Z" };
  const missing = { ...known, season: "" };
  assert.equal(sameFixture(known, missing), false);
  assert.equal(sameFixture(missing, known), false);
});

test("legacy fixture fallback rejects known season conflicts", () => {
  const a = { leagueSlug: "eng.1", home: "A", away: "B", season: "2025-2026", date: "2026-12-10T20:00:00Z" };
  const b = { ...a, season: "2026-2027" };
  assert.equal(sameFixture(a, b), false);
});

test("Maçkolik fixture ID conflict is quarantined instead of overwriting another match", () => {
  const { applyFixtures } = require("../scripts/mackolik-fixtures");
  const wrong = {
    id: "mackolik-123", mackolikId: "123", sourceProvider: "Maçkolik",
    leagueSlug: "eng.1", home: "Arsenal", away: "Chelsea",
    date: "2026-12-10T20:00:00Z"
  };
  const result = applyFixtures({
    latest: { matches: [wrong], history: [] },
    archive: { matches: [] },
    publicArchive: { matches: [] },
    leagues: [{ slug: "eng.1", country: "England", name: "Premier League" }],
    rawMatches: [{
      mackolikId: "123", country: "England", mackolikLeague: "Premier League",
      season: "2026-2027", home: "Manchester United", away: "Liverpool",
      date: "2026-12-10T20:00:00Z", status: "FT", completed: true,
      homeScore: 1, awayScore: 0, winner: "home",
      halfTimeHomeScore: 0, halfTimeAwayScore: 0
    }]
  });
  assert.equal(result.identityConflicts.length, 1);
  assert.equal(result.identityConflicts[0].reason, "provider_id_fixture_conflict");
  assert.equal(result.latest.matches.length, 1);
  assert.equal(result.latest.matches[0].home, "Arsenal");
});

test("Maçkolik fixture ID mapping merges only when fixture facts agree", () => {
  const { applyFixtures } = require("../scripts/mackolik-fixtures");
  const existing = {
    id: "mackolik-123", mackolikId: "123", sourceProvider: "Maçkolik",
    leagueSlug: "eng.1", home: "Manchester United", away: "Liverpool",
    season: "2026-2027", date: "2026-12-10T20:00:00Z"
  };
  const result = applyFixtures({
    latest: { matches: [existing], history: [] },
    archive: { matches: [] },
    publicArchive: { matches: [] },
    leagues: [{ slug: "eng.1", country: "England", name: "Premier League" }],
    rawMatches: [{
      mackolikId: "123", country: "England", mackolikLeague: "Premier League",
      season: "2026-2027", home: "Manchester United", away: "Liverpool",
      date: "2026-12-10T20:00:00Z", status: "FT", completed: false,
      homeScore: null, awayScore: null, winner: null,
      halfTimeHomeScore: null, halfTimeAwayScore: null
    }]
  });
  assert.equal(result.identityConflicts.length, 0);
  assert.equal(result.merged, 1);
  assert.equal(result.latest.matches.length, 1);
});
