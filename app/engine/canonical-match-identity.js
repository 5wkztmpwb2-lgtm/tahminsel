"use strict";

const { randomUUID } = require("node:crypto");

const DEFAULT_KICKOFF_TOLERANCE_MS = 5 * 60 * 1000;

function normalizeToken(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");
}

function providerIdentityKey(provider, providerMatchId) {
  const source = normalizeToken(provider);
  const id = String(providerMatchId ?? "").trim();
  if (!source || !id) throw new TypeError("provider and providerMatchId are required");
  return source + ":" + id;
}

function teamIdentity(match, side) {
  const canonicalId = match[side + "TeamCanonicalId"];
  if (canonicalId !== undefined && canonicalId !== null && String(canonicalId).trim()) {
    return "team:" + String(canonicalId).trim();
  }
  const name = normalizeToken(match[side]);
  return name ? "name:" + name : null;
}

function fixtureFingerprint(match) {
  const competition = normalizeToken(match.competitionCanonicalId || match.competition);
  const season = normalizeToken(match.season);
  const home = teamIdentity(match, "home");
  const away = teamIdentity(match, "away");
  const kickoff = Date.parse(match.kickoffAt || match.date || "");
  if (!competition || !season || !home || !away || home === away || !Number.isFinite(kickoff)) return null;
  return { competition, season, home, away, kickoff };
}

function validateProviderRecord(match) {
  if (!match || typeof match !== "object") return "record_not_object";
  if (!match.provider || !String(match.provider).trim()) return "provider_missing";
  if (match.providerMatchId === undefined || match.providerMatchId === null || !String(match.providerMatchId).trim()) return "provider_match_id_missing";
  if (!fixtureFingerprint(match)) return "required_fixture_identity_missing";
  return null;
}

/**
 * Resolves an incoming provider fixture against a canonical registry.
 * registry = { matches: [{ matchUuid, ...fixture fields }], providerIds: { "provider:id": "matchUuid" } }
 * Only an explicitly authoritative source may create a new canonical match.
 */
function resolveFixtureIdentity(incoming, registry, options = {}) {
  const invalidReason = validateProviderRecord(incoming);
  if (invalidReason) return { status: "quarantined", reason: invalidReason };

  const matches = Array.isArray(registry?.matches) ? registry.matches : [];
  const providerIds = registry?.providerIds && typeof registry.providerIds === "object"
    ? registry.providerIds
    : {};
  const sourceKey = providerIdentityKey(incoming.provider, incoming.providerMatchId);
  const tolerance = Number.isFinite(options.kickoffToleranceMs)
    ? Math.max(0, options.kickoffToleranceMs)
    : DEFAULT_KICKOFF_TOLERANCE_MS;
  const mappedUuid = providerIds[sourceKey];

  if (mappedUuid) {
    const mappedMatch = matches.find(item => item.matchUuid === mappedUuid);
    if (!mappedMatch) return { status: "quarantined", reason: "provider_mapping_target_missing", sourceKey };
    const mappedFingerprint = fixtureFingerprint(mappedMatch);
    const incomingFingerprint = fixtureFingerprint(incoming);
    const sameFixture = mappedFingerprint
      && mappedFingerprint.competition === incomingFingerprint.competition
      && mappedFingerprint.season === incomingFingerprint.season
      && mappedFingerprint.home === incomingFingerprint.home
      && mappedFingerprint.away === incomingFingerprint.away
      && Math.abs(mappedFingerprint.kickoff - incomingFingerprint.kickoff) <= tolerance;
    if (!sameFixture) return { status: "quarantined", reason: "provider_id_mapping_conflict", sourceKey, mappedUuid };
    return { status: "matched", matchUuid: mappedUuid, sourceKey, match: mappedMatch, via: "provider_id" };
  }

  const incomingFingerprint = fixtureFingerprint(incoming);

  const candidates = matches.filter(candidate => {
    if (!candidate?.matchUuid) return false;
    const fingerprint = fixtureFingerprint(candidate);
    if (!fingerprint) return false;
    return fingerprint.competition === incomingFingerprint.competition
      && fingerprint.season === incomingFingerprint.season
      && fingerprint.home === incomingFingerprint.home
      && fingerprint.away === incomingFingerprint.away
      && Math.abs(fingerprint.kickoff - incomingFingerprint.kickoff) <= tolerance;
  });

  if (candidates.length > 1) {
    return { status: "quarantined", reason: "ambiguous_fixture_match", sourceKey, candidateUuids: candidates.map(item => item.matchUuid) };
  }

  if (candidates.length === 1) {
    return { status: "matched", matchUuid: candidates[0].matchUuid, sourceKey, match: candidates[0], via: "fixture_fingerprint" };
  }

  const authorizedCreators = Array.isArray(options.authoritativeProviders) ? options.authoritativeProviders.map(normalizeToken) : [];
  if (options.allowCreate === true && authorizedCreators.includes(normalizeToken(incoming.provider))) {
    const matchUuid = options.matchUuid || randomUUID();
    const canonicalMatch = { ...incoming, matchUuid };
    delete canonicalMatch.provider;
    delete canonicalMatch.providerMatchId;
    delete canonicalMatch.homeTeamProviderId;
    delete canonicalMatch.awayTeamProviderId;
    return { status: "created", matchUuid, sourceKey, canonicalMatch };
  }

  if (options.allowCreate === true) {
    return { status: "quarantined", reason: "provider_not_authorized_to_create", sourceKey };
  }
  return { status: "quarantined", reason: "no_confident_fixture_match", sourceKey };
}

function buildProviderIdMapping(provider, providerMatchId, matchUuid) {
  if (!matchUuid || !String(matchUuid).trim()) throw new TypeError("matchUuid is required");
  return { key: providerIdentityKey(provider, providerMatchId), matchUuid: String(matchUuid) };
}

function buildObservationIdempotencyKey({ matchUuid, provider, providerEntityId, field, period = "", participant = "" }) {
  for (const [name, value] of Object.entries({ matchUuid, provider, providerEntityId, field })) {
    if (value === undefined || value === null || !String(value).trim()) {
      throw new TypeError(name + " is required");
    }
  }
  return [
    String(matchUuid), normalizeToken(provider), String(providerEntityId),
    normalizeToken(field), normalizeToken(period), normalizeToken(participant)
  ].join("|");
}

module.exports = {
  DEFAULT_KICKOFF_TOLERANCE_MS,
  normalizeToken,
  providerIdentityKey,
  fixtureFingerprint,
  resolveFixtureIdentity,
  buildProviderIdMapping,
  buildObservationIdempotencyKey
};
