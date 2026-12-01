"use strict";

const assert = require("node:assert/strict");
const { historicalDataset, runHistoricalBacktest } = require("./backtest-independent-predictions.js");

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
const latest = { stats_history: { "test-league": rows } };
const dataset = historicalDataset(latest, { matches: [] });
assert.equal(dataset.fixtures.length, rows.length);
assert.ok(dataset.results.every(row => row.status === "finished"));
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
assert.equal(report.modelVersion, "independent-goal-engine-0.1.0");
assert.equal(report.coverage.historicalMatches, rows.length);
assert.ok(report.coverage.forecasts > 0);
assert.ok(report.overall.totals.predictions > 0);
assert.ok(report.byLeague["test-league"]);
for (const key of [
  "btts_h1", "btts_h2", "both_halves_btts",
  "first_half_home_goal", "first_half_away_goal", "six_plus_goals"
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
