"use strict";

const MARKET_TYPES = Object.freeze({
  h2h_3_way: "match_result_1x2",
  btts: "both_teams_to_score",
  btts_h1: "both_teams_to_score",
  btts_h2: "both_teams_to_score",
  totals: "total_goals",
  totals_h1: "total_goals",
  totals_h2: "total_goals",
  alternate_totals: "total_goals",
  alternate_totals_h1: "total_goals_h1",
  alternate_totals_h2: "total_goals_h2"
});
const REQUIRED_PERIOD = Object.freeze({
  h2h_3_way: "MS",
  btts: "MS", btts_h1: "IY", btts_h2: "2Y",
  totals: "MS", totals_h1: "IY", totals_h2: "2Y",
  alternate_totals: "MS", alternate_totals_h1: "IY", alternate_totals_h2: "2Y"
});
const PERIOD_NAME = Object.freeze({ MS: "full_time", IY: "first_half", "2Y": "second_half" });
const REQUIRED_SELECTIONS = Object.freeze({
  match_result_1x2: ["1", "x", "2"],
  both_teams_to_score: ["yes", "no"],
  total_goals: ["over", "under"],
  total_goals_h1: ["over", "under"],
  total_goals_h2: ["over", "under"]
});

function probabilityFor(market, outcome) {
  const selection = outcome.canonicalSelection;
  if (market.market === "match_result_1x2") {
    const key = selection === "x" ? "draw" : selection === "1" ? "home" : selection === "2" ? "away" : null;
    return key ? market.outcomes[key] : null;
  }
  if (market.market === "both_teams_to_score") {
    const key = selection === "yes" ? "yes" : selection === "no" ? "no" : null;
    return key ? market.outcomes[key] : null;
  }
  if (market.market === "total_goals") {
    const key = selection === "over" ? "over" : selection === "under" ? "under" : null;
    return key ? market.outcomes[key] : null;
  }
  return null;
}

/**
 * Attaches estimates only to complete, exact canonical markets.
 * Partial outcome sets, duplicate selections, missing provider IDs and period/line
 * mismatches are quarantined; no fuzzy or combination-market guesses are made.
 */
function attachProbabilitiesToProviderMarkets(normalizedMarkets, forecast) {
  const rows = Array.isArray(normalizedMarkets) ? normalizedMarkets : [];
  if (!forecast || forecast.status !== "estimated" || !Array.isArray(forecast.markets)) {
    return { attached: [], skipped: rows.map(row => ({ providerMarketId: row.providerMarketId, reason: "forecast_unavailable" })) };
  }
  const attached = [];
  const skipped = [];
  for (const row of rows) {
    const key = row.canonicalMarketKey;
    const forecastType = MARKET_TYPES[key];
    if (!forecastType) {
      skipped.push({ providerMarketId: row.providerMarketId, reason: "market_not_supported_by_model" });
      continue;
    }
    if (row.period !== REQUIRED_PERIOD[key]) {
      skipped.push({ providerMarketId: row.providerMarketId, reason: "period_mismatch" });
      continue;
    }
    const period = PERIOD_NAME[REQUIRED_PERIOD[key]];
    const line = row.line == null ? null : Number(row.line);
    if (forecastType.startsWith("total_goals") && ![0.5, 1.5, 2.5, 3.5].includes(line)) {
      skipped.push({ providerMarketId: row.providerMarketId, reason: "unsupported_european_goal_line" });
      continue;
    }
    const modelType = forecastType.startsWith("total_goals") ? "total_goals" : forecastType;
    const modelPeriod = forecastType === "total_goals_h1" ? "first_half"
      : forecastType === "total_goals_h2" ? "second_half" : period;
    const modelMarket = forecast.markets.find(item =>
      item.market === modelType && item.period === modelPeriod &&
      (modelType !== "total_goals" || item.line === line)
    );
    if (!modelMarket) {
      skipped.push({ providerMarketId: row.providerMarketId, reason: "matching_model_market_unavailable" });
      continue;
    }

    const required = REQUIRED_SELECTIONS[forecastType];
    const sourceOutcomes = Array.isArray(row.outcomes) ? row.outcomes : [];
    const selections = sourceOutcomes.map(item => item.canonicalSelection);
    if (sourceOutcomes.length !== required.length ||
        new Set(selections).size !== selections.length ||
        required.some(selection => !selections.includes(selection))) {
      skipped.push({ providerMarketId: row.providerMarketId, reason: "incomplete_or_duplicate_selection_set" });
      continue;
    }
    if (sourceOutcomes.some(item => !Array.isArray(item.providerSelectionIds) || item.providerSelectionIds.length === 0)) {
      skipped.push({ providerMarketId: row.providerMarketId, reason: "provider_selection_id_missing" });
      continue;
    }
    const outcomes = [];
    let incomplete = false;
    for (const outcome of sourceOutcomes) {
      const probability = probabilityFor(modelMarket, outcome);
      if (typeof probability !== "number" || !Number.isFinite(probability) || probability < 0 || probability > 1) {
        incomplete = true;
        break;
      }
      outcomes.push({
        canonicalSelection: outcome.canonicalSelection,
        providerSelectionIds: outcome.providerSelectionIds,
        probability,
        estimatedFairOdds: probability > 0 ? 1 / probability : null,
        providerOdds: outcome.odds ?? null
      });
    }
    if (incomplete) {
      skipped.push({ providerMarketId: row.providerMarketId, reason: "selection_probability_not_available" });
      continue;
    }
    attached.push({
      provider: row.provider,
      providerMarketId: row.providerMarketId,
      canonicalMarketKey: key,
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
