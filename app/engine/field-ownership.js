"use strict";
const { isProductionEnabled, normalizeProviderId } = require("./provider-registry");

function authorizeObservation(observation, registry) {
  if (!observation || typeof observation !== "object") {
    return { allowed: false, reason: "invalid_observation" };
  }
  const provider = normalizeProviderId(observation.provider);
  const field = String(observation.field || "").trim();
  if (!provider || !field) return { allowed: false, reason: "provider_or_field_missing" };
  const entry = Object.values(registry || {}).find(item => normalizeProviderId(item.id) === provider);
  if (!entry || !isProductionEnabled(provider, registry)) {
    return { allowed: false, reason: "provider_not_verified_and_enabled" };
  }
  const fields = Array.isArray(entry.allowedFields) ? entry.allowedFields : [];
  if (!fields.includes(field)) return { allowed: false, reason: "field_not_owned_by_provider" };
  return { allowed: true, owner: provider, field };
}

function filterAuthorizedObservations(observations, registry) {
  if (!Array.isArray(observations)) throw new TypeError("observations must be an array");
  const results = observations.map((observation, index) => ({
    index, ...authorizeObservation(observation, registry), observation
  }));
  return {
    accepted: results.filter(item => item.allowed),
    quarantined: results.filter(item => !item.allowed)
  };
}
module.exports = { authorizeObservation, filterAuthorizedObservations };
