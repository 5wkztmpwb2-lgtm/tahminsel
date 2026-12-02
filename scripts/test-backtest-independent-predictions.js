"use strict";

const assert = require("node:assert/strict");
const { historicalDataset, eventActual, runHistoricalBacktest } = require("./backtest-independent-predictions.js");
const { buildFeatures } = require("./build-match-features.js");

const rows = [
  { date: "2026-01-01T12:00:00Z", home: "A FC", away: "B FC", ft_home: 2, ft_away: 1, ht_home: 1, ht_away: 0 },
  { date: "2026-01-08T12:00:00Z", home: "A FC", away: "C FC", ft_home: 3, ft_away: 2, ht_home: 1, ht_away: 1 },
  { date: "2026-01-15T12:00:00Z", home: "D FC", away: "B FC", ft_home: 2, ft_away: 3, ht_home: 0, ht_away: 1 },
  { date: "2026-01-22T12:00:00Z", home: "A FC", away: "B FC", ft_home: 4, ft_away: 3, ht_home: 2, ht_away: 1 },
  { date: "2026-01-29T12:00:00Z", home: "A FC", away: "C FC", ft_home: 1, ft_away: 2, ht_home: 1, ht_away: 1 },
  { date: "2026-02-05T12:00:00Z", home: "D FC", away: "B FC", ft_home: 1, ft_away: 3, ht_home: 0, ht_away: 1 },
  { date: "2026-02-12T12:00:00Z", home: "A FC", away: "B FC", ft_home: 3, ft_away: 3, ht_home: 1, ht_away: 1 },
  { date: "2026-02-19T12:00:00Z", home: "A FC", away: "C FC", ft_home: 6, ft_away: 1, ht_home: 3, ht_away: 0 }
];
for (const [index, row] of rows.entries()) {
  Object.assign(row, {
    home_corners: 5 + (index % 2), away_corners: 4,
    home_corners_1h: 4, away_corners_1h: 2,
    home_corners_2h: 2, away_corners_2h: 2,
    home_shots: 15, away_shots: 12,
    home_target: 5, away_target: 4,
    home_fouls: 12, away_fouls: 13,
    home_yellow: 2, away_yellow: 2,
    home_red: 0, away_red: 0,
    home_offsides: 2, away_offsides: 1,
    home_saves: 3, away_saves: 3,
    home_throwins: 16, away_throwins: 15
  });
}
const latest = { stats_history: { "test-league": rows } };
const dataset = historicalDataset(latest, { matches: [] });
assert.equal(dataset.fixtures.length, rows.length);
assert.ok(dataset.results.every(row => row.status === "finished"));
const missingHalfResult = { homeGoals: 2, awayGoals: 1, htHomeGoals: null, htAwayGoals: null };
assert.equal(eventActual("btts", missingHalfResult), true);
assert.equal(eventActual("total_goals_over_25", missingHalfResult), true);
assert.equal(eventActual("first_half_total_goals_over_05", missingHalfResult), null);
assert.equal(eventActual("second_half_total_goals_over_05", missingHalfResult), null);
assert.equal(dataset.results[0].homeCorners1H, 4);
assert.equal(dataset.results[0].awayCorners1H, 2);
const cornerFeatures = buildFeatures({
  stats_history: latest.stats_history,
  matches: dataset.matchFixtures
}, { matches: [] }, []);
const cornerTarget = cornerFeatures.features[dataset.matchFixtures[3].id];
assert.equal(cornerTarget.home.venueLast10.rates.corners1Over55, 100);
assert.equal(cornerTarget.away.venueLast10.rates.corners1Over55, 100);
assert.equal(cornerTarget.home.venueLast10.rates.throwInsForOver145, 100);
assert.equal(cornerTarget.away.venueLast10.rates.throwInsForOver145, 100);
assert.equal(cornerTarget.home.venueLast10.rates.shotsForOver125, 100);
assert.equal(cornerTarget.away.venueLast10.rates.shotsForOver105, 100);
assert.equal(cornerTarget.home.venueLast10.rates.secondHalfOver15, 100);
assert.equal(cornerTarget.away.venueLast10.rates.secondHalfOver15, 100);
assert.equal(cornerTarget.home.venueLast10.rates.firstHalfOver25, 0);
assert.equal(cornerTarget.away.venueLast10.rates.firstHalfOver25, 0);
assert.ok(dataset.matchFixtures.every(row => row.completed === false));

// Duplicate sources resolve to one historical fixture and prefer available half-time data.
const duplicateArchive = {
  matches: [{
    id: "archive-copy", leagueSlug: "test-league", date: rows[0].date,
    home: "A FC", away: "B FC", completed: true,
    homeScore: 2, awayScore: 1, halfTimeHomeScore: 1, halfTimeAwayScore: 0
  }]
};
const deduped = historicalDataset(latest, duplicateArchive);
assert.equal(deduped.fixtures.length, rows.length);
assert.equal(deduped.fixtures[0].htHomeGoals, 1);

const report = runHistoricalBacktest({
  latest,
  archive: { matches: [] },
  minSamplesPerSignal: 1,
  minLeaguePriorSamples: 2
});
assert.equal(report.modelVersion, "independent-multimarket-engine-1.8.1-half-goal-null-guard");
assert.equal(report.coverage.historicalMatches, rows.length);
assert.ok(report.coverage.forecasts > 0);
assert.ok(Array.isArray(report.marketCoverage));
assert.equal(report.marketCoverage.length, require("./independent-prediction-engine.js").MARKET_DEFINITIONS.length);
assert.ok(report.marketCoverage.some(item => item.marketKey === "home_yellow_cards_over_15"));
assert.ok(report.marketCoverage.some(item => item.marketKey === "btts"));
assert.ok(report.marketCoverage.some(item => item.marketKey === "total_goals_over_25"));
for (const key of [
  "first_half_total_goals_over_05","first_half_total_goals_over_15","first_half_total_goals_over_25",
  "second_half_total_goals_over_05","second_half_total_goals_over_15","second_half_total_goals_over_25"
]) assert.ok(report.marketCoverage.some(item => item.marketKey === key));
assert.ok(report.marketCoverage.some(item => item.marketKey === "home_throw_ins_over_145"));
assert.ok(report.marketCoverage.every(item =>
  ["active", "low_historical_coverage", "no_eligible_historical_samples"].includes(item.status)
));
assert.ok(report.marketCoverage.every(item => item.forecastCount >= 0));
assert.ok(report.marketCoverage.every(item => item.minimumForecastsForActive === 50));
assert.ok(report.overall.totals.predictions > 0);
assert.ok(report.byLeague["test-league"]);
assert.ok(report.positiveSelectionValidation);
assert.match(report.positiveSelectionValidation.method, /chronological holdout/);
assert.ok(report.positiveSelectionValidation.markets.corners_over_85.walkForward);
assert.ok(Array.isArray(report.positiveSelectionValidation.markets.corners_over_85.walkForward.folds));
for (const key of [
  "btts_h1", "btts_h2", "both_halves_btts",
  "first_half_home_goal", "first_half_away_goal", "six_plus_goals",
  "corners_over_85", "first_half_corners_over_55", "second_half_corners_over_55",
  "shots_over_235", "cards_over_35",
  "offsides_over_25", "saves_over_55", "throw_ins_over_295"
]) {
  assert.ok(Object.prototype.hasOwnProperty.call(report.overall.markets, key), `Missing market: ${key}`);
}
assert.equal(report.overall.rejected.postKickoff, 0);
assert.equal(report.rejected.missingHalfTimeResult, 0);
assert.equal(report.audit.postKickoffForecasts, 0);
assert.equal(report.audit.forecastsCreatedBeforeKickoff, report.coverage.forecasts);

// Default report compares three minimum-history thresholds using the same engine.
const scenarios = runHistoricalBacktest({ latest, archive: { matches: [] } });
assert.deepEqual(Object.keys(scenarios.scenarios), ["3", "5", "10"]);
assert.equal(scenarios.configuration.primaryMinSamplesPerSignal, 3);
assert.equal(scenarios.audit.postKickoffForecasts, 0);

console.log("BAŞARILI: gerçek tahmin motoru kronolojik geçmiş maç testi geçti.");
