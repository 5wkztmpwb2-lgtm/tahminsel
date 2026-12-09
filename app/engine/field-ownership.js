"use strict";
const { isProductionEnabled, normalizeProviderId } = require("./provider-registry");

const FIELD_DOMAINS = Object.freeze({
  fixture: "fixtures", kickoff_at: "fixtures", competition: "fixtures", season: "fixtures",
  home_team: "fixtures", away_team: "fixtures",
  status: "live_scores", live_score: "live_scores", halftime_score: "results", fulltime_score: "results",
  goals: "match_statistics", shots: "match_statistics", shots_on_target: "match_statistics",
  corners: "match_statistics", cards: "match_statistics", possession: "match_statistics",
  xg: "match_statistics", first_half_goals: "historical_match_statistics",
  second_half_goals: "historical_match_statistics",
  betting_market: "betting_markets", odds: "odds"
});

function authorizeObservation(observation, registry) {
  if (!observation || typeof observation !== "object") return { allowed: false, reason: "invalid_observation" };
  const provider = normalizeProviderId(observation.provider);
  const field = String(observation.field || "").trim();
  if (!provider || !field) return { allowed: false, reason: "provider_or_field_missing" };
  const entry = Object.values(registry || {}).find(item => normalizeProviderId(item.id) === provider);
  if (!entry || !isProductionEnabled(provider, registry)) {
    return { allowed: false, reason: "provider_not_verified_and_enabled" };
  }
  const domain = FIELD_DOMAINS[field];
  if (!domain) return { allowed: false, reason: "unknown_field_domain" };
  if (!Array.isArray(entry.roles) || !entry.roles.includes(domain)) {
    return { allowed: false, reason: "provider_not_authorized_for_data_domain", domain };
  }
  const fields = Array.isArray(entry.allowedFields) ? entry.allowedFields : [];
  if (!fields.includes(field)) return { allowed: false, reason: "field_not_owned_by_provider", domain };
  return { allowed: true, owner: provider, field, domain };
}

function filterAuthorizedObservations(observations, registry) {
  if (!Array.isArray(observations)) throw new TypeError("observations must be an array");
  const results = observations.map((observation, index) => ({ index, ...authorizeObservation(observation, registry), observation }));
  return { accepted: results.filter(item => item.allowed), quarantined: results.filter(item => !item.allowed) };
}
module.exports = { FIELD_DOMAINS, authorizeObservation, filterAuthorizedObservations };
