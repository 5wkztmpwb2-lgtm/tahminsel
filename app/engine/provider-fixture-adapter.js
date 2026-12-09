"use strict";

const identity = require("./canonical-match-identity");

const FIELD_ALIASES = Object.freeze({
  providerMatchId: ["providerMatchId", "matchId", "fixtureId", "id"],
  competition: ["competition", "league", "tournament", "competitionName"],
  competitionCanonicalId: ["competitionCanonicalId", "leagueId", "competitionId"],
  season: ["season", "seasonName", "seasonId"],
  home: ["home", "homeTeam", "home_name", "homeTeamName"],
  away: ["away", "awayTeam", "away_name", "awayTeamName"],
  kickoffAt: ["kickoffAt", "kickoff", "startTime", "date", "utcDate"],
  homeTeamCanonicalId: ["homeTeamCanonicalId"],
  awayTeamCanonicalId: ["awayTeamCanonicalId"]
});

function firstPresent(record, keys) {
  for (const key of keys) {
    const value = record?.[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") return value;
  }
  return null;
}

function normalizeKickoff(value) {
  if (value === null) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

/**
 * Converts a provider-specific fixture into Tahminsel's provider-neutral shape.
 * Provider IDs are retained only as a provider-scoped mapping key; they are never
 * treated as globally unique match IDs.
 */
function normalizeProviderFixture(provider, record) {
  if (!provider || !String(provider).trim()) {
    return { status: "quarantined", reason: "provider_missing" };
  }
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    return { status: "quarantined", reason: "record_not_object" };
  }

  const fixture = { provider: String(provider).trim() };
  for (const [target, aliases] of Object.entries(FIELD_ALIASES)) {
    const value = firstPresent(record, aliases);
    if (value !== null) fixture[target] = target === "kickoffAt" ? normalizeKickoff(value) : value;
  }
  if (!fixture.kickoffAt) {
    return { status: "quarantined", reason: "invalid_or_missing_kickoff" };
  }
  const required = ["providerMatchId", "competition", "season", "home", "away", "kickoffAt"];
  const missing = required.filter(key => fixture[key] === undefined || fixture[key] === null || String(fixture[key]).trim() === "");
  if (missing.length) return { status: "quarantined", reason: "missing_identity_fields", fields: missing };
  return { status: "normalized", fixture };
}

/**
 * Resolves a batch against the canonical registry. The caller supplies a registry
 * and explicitly authorizes which provider, if any, may create canonical fixtures.
 * Ambiguous or conflicting rows are quarantined, never silently merged.
 */
function ingestProviderFixtures(provider, records, registry, options = {}) {
  if (!Array.isArray(records)) throw new TypeError("records must be an array");
  const seenSourceKeys = new Set();
  const results = records.map((record, index) => {
    const normalized = normalizeProviderFixture(provider, record);
    if (normalized.status !== "normalized") {
      return { index, ...normalized };
    }
    const sourceKey = identity.providerIdentityKey(normalized.fixture.provider, normalized.fixture.providerMatchId);
    if (seenSourceKeys.has(sourceKey)) {
      return { index, status: "quarantined", reason: "duplicate_provider_match_id_in_batch", sourceKey };
    }
    seenSourceKeys.add(sourceKey);
    const resolved = identity.resolveFixtureIdentity(normalized.fixture, registry, options);
    return { index, ...resolved };
  });
  const counts = results.reduce((acc, row) => {
    acc[row.status] = (acc[row.status] || 0) + 1;
    return acc;
  }, {});
  return { results, counts };
}

module.exports = { FIELD_ALIASES, normalizeKickoff, normalizeProviderFixture, ingestProviderFixtures };
