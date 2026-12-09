"use strict";
const rules = require("./bet-market-rules");

/**
 * Normalize a provider's raw market rows without guessing unknown market names.
 * This adapter intentionally does not grant production access to any provider.
 */
function normalizeProviderMarkets(provider, markets, match) {
  const source = String(provider || "").trim().toLowerCase();
  if (!source) return { accepted: [], quarantined: [{ reason: "missing_provider" }] };
  const rows = Array.isArray(markets) ? markets : [];
  const seen = new Set();
  const accepted = [];
  const quarantined = [];
  for (const raw of rows) {
    const id = raw?.providerMarketId ?? raw?.provider_market_id ?? raw?.id ?? null;
    if (id === null || id === undefined || String(id).trim() === "") {
      quarantined.push({ reason: "missing_provider_market_id", raw });
      continue;
    }
    const providerMarketId = String(id);
    if (seen.has(providerMarketId)) {
      quarantined.push({ reason: "duplicate_provider_market_id", providerMarketId });
      continue;
    }
    seen.add(providerMarketId);
    const market = {
      ...raw,
      sourceProvider: source,
      providerMarketId,
      key: raw?.key ?? raw?.market_key ?? raw?.marketKey,
      name: raw?.name ?? raw?.market ?? raw?.market_name,
      period: raw?.period ?? raw?.periodName ?? raw?.period_name,
      point: raw?.point ?? raw?.line ?? raw?.handicap,
      outcomes: Array.isArray(raw?.outcomes) ? raw.outcomes.map(outcome => ({
        ...outcome,
        name: outcome?.name ?? outcome?.label ?? outcome?.selection,
        providerSelectionId: outcome?.providerSelectionId ?? outcome?.provider_selection_id ?? outcome?.id ?? null,
        odds: outcome?.odds ?? outcome?.price ?? null
      })) : []
    };
    const audit = rules.auditMarkets([market], match);
    const checked = audit.recognized[0] || audit.unrecognized[0];
    if (!checked?.ruleKey) {
      quarantined.push({ reason: "unknown_market", providerMarketId, sourceName: checked?.sourceName || market.name || "" });
      continue;
    }
    if (!checked.valid) {
      quarantined.push({ reason: "invalid_market_definition", providerMarketId, audit: checked });
      continue;
    }
    accepted.push({
      provider: source,
      providerMarketId,
      canonicalMarketKey: checked.ruleKey,
      type: checked.type,
      period: checked.expectedPeriod || checked.canonicalPeriod,
      line: checked.line,
      outcomes: checked.normalizedOutcomes.map(outcome => ({
        sourceName: outcome.sourceName,
        canonicalSelection: outcome.canonical,
        providerSelectionIds: outcome.providerSelectionIds,
        conditions: outcome.conditions,
        odds: outcome.odds
      }))
    });
  }
  return { accepted, quarantined };
}

module.exports = { normalizeProviderMarkets };
