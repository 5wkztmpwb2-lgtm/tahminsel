"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { attachProbabilitiesToProviderMarkets } = require("../engine/market-probability-mapper");

const forecast = {
  status: "estimated", model: "independent_poisson_baseline", calibration: "not_calibrated",
  markets: [
    { market: "match_result_1x2", period: "full_time", outcomes: { home: 0.5, draw: 0.25, away: 0.25 } },
    { market: "both_teams_to_score", period: "full_time", outcomes: { yes: 0.6, no: 0.4 } },
    { market: "both_teams_to_score", period: "first_half", outcomes: { yes: 0.2, no: 0.8 } },
    { market: "total_goals", period: "full_time", line: 2.5, outcomes: { over: 0.55, under: 0.45 } },
    { market: "total_goals", period: "first_half", line: 1.5, outcomes: { over: 0.3, under: 0.7 } }
  ]
};

test("attaches probabilities only to exact canonical markets and selection IDs", () => {
  const result = attachProbabilitiesToProviderMarkets([
    { provider: "nesine", providerMarketId: "m1", canonicalMarketKey: "h2h_3_way", period: "MS", line: null, outcomes: [
      { canonicalSelection: "1", providerSelectionIds: ["s1"], odds: 2 },
      { canonicalSelection: "x", providerSelectionIds: ["sx"], odds: 3 },
      { canonicalSelection: "2", providerSelectionIds: ["s2"], odds: 4 }
    ]},
    { provider: "nesine", providerMarketId: "m2", canonicalMarketKey: "btts_h1", period: "IY", line: null, outcomes: [
      { canonicalSelection: "yes", providerSelectionIds: ["yes"], odds: 2 },
      { canonicalSelection: "no", providerSelectionIds: ["no"], odds: 2 }
    ]},
    { provider: "nesine", providerMarketId: "m3", canonicalMarketKey: "totals", period: "MS", line: 2.5, outcomes: [
      { canonicalSelection: "over", providerSelectionIds: ["o"], odds: 1.9 },
      { canonicalSelection: "under", providerSelectionIds: ["u"], odds: 1.9 }
    ]}
  ], forecast);
  assert.equal(result.attached.length, 3);
  assert.deepEqual(result.attached[0].outcomes.map(x => x.probability), [0.5, 0.25, 0.25]);
  assert.equal(result.attached[0].outcomes[0].providerSelectionIds[0], "s1");
  assert.equal(result.attached[1].outcomes[0].probability, 0.2);
  assert.equal(result.attached[2].outcomes[0].estimatedFairOdds, 1 / 0.55);
  assert.deepEqual(result.skipped, []);
});

test("does not guess unsupported combinations, wrong lines, or mismatched periods", () => {
  const result = attachProbabilitiesToProviderMarkets([
    { providerMarketId: "combo", canonicalMarketKey: "first_half_result_btts", period: "IY", outcomes: [] },
    { providerMarketId: "line", canonicalMarketKey: "totals", period: "MS", line: 1.75, outcomes: [] },
    { providerMarketId: "period", canonicalMarketKey: "btts_h1", period: "MS", outcomes: [] }
  ], forecast);
  assert.equal(result.attached.length, 0);
  assert.deepEqual(result.skipped.map(x => x.reason), [
    "market_not_supported_by_model", "unsupported_european_goal_line", "period_mismatch"
  ]);
});

test("does not attach anything when forecast is unavailable", () => {
  const result = attachProbabilitiesToProviderMarkets([{ providerMarketId: "m" }], { status: "insufficient_evidence" });
  assert.equal(result.attached.length, 0);
  assert.equal(result.skipped[0].reason, "forecast_unavailable");
});

test("quarantines partial and duplicate selection sets", () => {
  const result = attachProbabilitiesToProviderMarkets([
    { providerMarketId: "partial", canonicalMarketKey: "h2h_3_way", period: "MS", outcomes: [
      { canonicalSelection: "1", providerSelectionIds: ["s1"] },
      { canonicalSelection: "x", providerSelectionIds: ["sx"] }
    ]},
    { providerMarketId: "duplicate", canonicalMarketKey: "btts", period: "MS", outcomes: [
      { canonicalSelection: "yes", providerSelectionIds: ["sy"] },
      { canonicalSelection: "yes", providerSelectionIds: ["sy2"] }
    ]}
  ], forecast);
  assert.equal(result.attached.length, 0);
  assert.deepEqual(result.skipped.map(x => x.reason), [
    "incomplete_or_duplicate_selection_set", "incomplete_or_duplicate_selection_set"
  ]);
});

test("quarantines missing provider selection IDs", () => {
  const result = attachProbabilitiesToProviderMarkets([
    { providerMarketId: "missing-id", canonicalMarketKey: "btts", period: "MS", outcomes: [
      { canonicalSelection: "yes", providerSelectionIds: [] },
      { canonicalSelection: "no", providerSelectionIds: ["sn"] }
    ]}
  ], forecast);
  assert.equal(result.attached.length, 0);
  assert.equal(result.skipped[0].reason, "provider_selection_id_missing");
});

test("maps second-half total goals only to second-half model evidence", () => {
  const extendedForecast = {
    ...forecast,
    markets: [...forecast.markets, {
      market: "total_goals", period: "second_half", line: 1.5,
      outcomes: { over: 0.4, under: 0.6 }
    }]
  };
  const result = attachProbabilitiesToProviderMarkets([
    { providerMarketId: "h2", canonicalMarketKey: "alternate_totals_h2", period: "2Y", line: 1.5, outcomes: [
      { canonicalSelection: "over", providerSelectionIds: ["o2"] },
      { canonicalSelection: "under", providerSelectionIds: ["u2"] }
    ]}
  ], extendedForecast);
  assert.equal(result.attached.length, 1);
  assert.equal(result.attached[0].outcomes[0].probability, 0.4);
});
