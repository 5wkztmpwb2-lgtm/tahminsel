"use strict";

const SUPPORTED_MARKETS = Object.freeze({
  match_result_1x2: new Set(["h2h_3_way"]),
  both_teams_to_score: new Set(["btts", "btts_h1", "btts_h2"]),
  total_goals: new Set(["totals", "totals_h1", "totals_h2", "alternate_totals", "alternate_totals_h1", "alternate_totals_h2"])
});
const PERIOD_ALIASES = Object.freeze({
  full_time: new Set(["MS"]),
  first_half: new Set(["IY"]),
  second_half: new Set(["2Y"])
});

function probabilityFor(market, outcome) {
  const type = market.market;
  const selection = outcome.canonicalSelection;
  if (type === "match_result_1x2") {
    const key = selection === "x" ? "draw" : selection === "1" ? "home" : selection === "2" ? "away" : null;
    return key ? market.outcomes[key] : null;
  }
  if (type === "both_teams_to_score") {
    const key = selection === "yes" ? "yes" : selection === "no" ? "no" : null;
    return key ? market.outcomes[key] : null;
  }
  if (type === "total_goals") {
    const key = selection === "over" ? "over" : selection === "under" ? "under" : null;
    return key ? market.outcomes[key] : null;
  }
  return null;
}

/**
 * Attaches estimates only when the provider's audited canonical market, period,
 * goal line and normalized selection exactly match a supported model output.
 * No fuzzy name matching and no probability is copied to unsupported combination markets.
 */
function attachProbabilitiesToProviderMarkets(normalizedMarkets, forecast) {
  const rows = Array.isArray(normalizedMarkets) ? normalizedMarkets : [];
  if (!forecast || forecast.status !== "estimated" || !Array.isArray(forecast.markets)) {
    return {
      attached: [],
      skipped: rows.map(row => ({ providerMarketId: row.providerMarketId, reason: "forecast_unavailable" }))
    };
  }
  const attached = [];
  const skipped = [];
  for (const row of rows) {
    const allowed = SUPPORTED_MARKETS[row.canonicalMarketKey === "h2h_3_way" ? "match_result_1x2"
      : ["btts", "btts_h1", "btts_h2"].includes(row.canonicalMarketKey) ? "both_teams_to_score"
      : ["totals", "totals_h1", "totals_h2", "alternate_totals", "alternate_totals_h1", "alternate_totals_h2"].includes(row.canonicalMarketKey) ? "total_goals"
      : ""] ;
    if (!allowed || !allowed.has(row.canonicalMarketKey)) {
      skipped.push({ providerMarketId: row.providerMarketId, reason: "market_not_supported_by_model" });
      continue;
    }
    const forecastType = row.canonicalMarketKey === "h2h_3_way" ? "match_result_1x2"
      : row.canonicalMarketKey.startsWith("btts") ? "both_teams_to_score" : "total_goals";
    const period = row.period === "IY" ? "first_half" : row.period === "2Y" ? "second_half" : "full_time";
    if (!PERIOD_ALIASES[period]?.has(row.period)) {
      skipped.push({ providerMarketId: row.providerMarketId, reason: "period_mismatch" });
      continue;
    }
    const line = row.line == null ? null : Number(row.line);
    if (forecastType === "total_goals" && (![0.5, 1.5, 2.5, 3.5].includes(line))) {
      skipped.push({ providerMarketId: row.providerMarketId, reason: "unsupported_european_goal_line" });
      continue;
    }
    const modelMarket = forecast.markets.find(item =>
      item.market === forecastType &&
      item.period === period &&
      (forecastType !== "total_goals" || item.line === line)
    );
    if (!modelMarket) {
      skipped.push({ providerMarketId: row.providerMarketId, reason: "matching_model_market_unavailable" });
      continue;
    }
    const outcomes = [];
    let incomplete = false;
    for (const outcome of row.outcomes || []) {
      const probability = probabilityFor(modelMarket, outcome);
      if (typeof probability !== "number" || !Number.isFinite(probability) || probability < 0 || probability > 1) {
        incomplete = true;
        break;
      }
      outcomes.push({
        canonicalSelection: outcome.canonicalSelection,
        providerSelectionIds: outcome.providerSelectionIds || [],
        probability,
        estimatedFairOdds: probability > 0 ? 1 / probability : null,
        providerOdds: outcome.odds ?? null
      });
    }
    if (incomplete || outcomes.length !== (row.outcomes || []).length || outcomes.length === 0) {
      skipped.push({ providerMarketId: row.providerMarketId, reason: "selection_probability_not_available" });
      continue;
    }
    attached.push({
      provider: row.provider,
      providerMarketId: row.providerMarketId,
      canonicalMarketKey: row.canonicalMarketKey,
      period: row.period,
      line,
      model: forecast.model,
      calibration: forecast.calibration,
      outcomes
    });
  }
  return { attached, skipped };
}

module.exports = { attachProbabilitiesToProviderMarkets };
