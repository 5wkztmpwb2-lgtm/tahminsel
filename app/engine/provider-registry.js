"use strict";

// A source is inert until its access method, terms and field semantics are verified.
const PROVIDERS = Object.freeze({
  mackolik: Object.freeze({
    id: "mackolik", displayName: "Maçkolik", status: "unverified",
    enabled: false, production: false, roles: Object.freeze(["fixtures", "results", "live_scores", "match_statistics", "historical_match_statistics"]), allowedFields: Object.freeze([])
  }),
  nesine: Object.freeze({
    id: "nesine", displayName: "Nesine", status: "planned",
    enabled: false, production: false, roles: Object.freeze(["betting_markets", "odds"]), allowedFields: Object.freeze([])
  }),
  bsd: Object.freeze({
    id: "bsd", displayName: "BSD", status: "blocked_by_user",
    enabled: false, production: false, roles: Object.freeze([]), allowedFields: Object.freeze([])
  }),
  statsbomb_open: Object.freeze({
    id: "statsbomb_open", displayName: "StatsBomb Open Data", status: "research_only",
    enabled: false, production: false, roles: Object.freeze(["historical_research"]),
    allowedFields: Object.freeze([])
  })
});

function normalizeProviderId(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function getProvider(providerId) {
  const key = normalizeProviderId(providerId);
  return Object.values(PROVIDERS).find(item => normalizeProviderId(item.id) === key) || null;
}
function isProductionEnabled(providerId, registry = PROVIDERS) {
  const key = normalizeProviderId(providerId);
  const item = Object.values(registry).find(entry => normalizeProviderId(entry.id) === key);
  return Boolean(item && item.enabled === true && item.production === true && item.status === "verified");
}
module.exports = { PROVIDERS, normalizeProviderId, getProvider, isProductionEnabled };
