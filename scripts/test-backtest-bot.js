"use strict";
const assert = require("node:assert/strict");
const {
  dateMs, dedupeRows, estimate, bttsProbability, weightedRate,
  estimateEventProbability, score, runBacktest
} = require("./backtest-bot.js");

assert.equal(dateMs("2026-01-02"), Date.parse("2026-01-02"));
assert.equal(dateMs("02/01/26"), Date.UTC(2026, 0, 2, 12));
const duplicateRows = dedupeRows([
  { date: "2026-01-01", home: "A", away: "B", ft_home: 1, ft_away: 0, ht_home: null, ht_away: null },
  { date: "2026-01-01", home: "A", away: "B", ft_home: 1, ft_away: 0, ht_home: 1, ht_away: 0 }
].map(row => ({ ...row, dateMs: dateMs(row.date) })));
assert.equal(duplicateRows.length, 1);
assert.equal(duplicateRows[0].ht_home, 1);

const history = [
  { home: "A", away: "B", ft_home: 2, ft_away: 1 },
  { home: "A", away: "C", ft_home: 1, ft_away: 0 },
  { home: "D", away: "B", ft_home: 0, ft_away: 1 },
  { home: "A", away: "D", ft_home: 3, ft_away: 1 },
  { home: "C", away: "B", ft_home: 1, ft_away: 2 }
];
const estimateResult = estimate({ home: "A", away: "B" }, history, "ft_home", "ft_away");
assert.ok(estimateResult);
assert.ok(estimateResult.home > 0 && estimateResult.away > 0);
assert.ok(bttsProbability(1.2, 1.1) > 0 && bttsProbability(1.2, 1.1) < 1);
assert.equal(score([]).count, 0);
assert.equal(score([]).balancedAccuracy, null);
const perfectScore = score([{ probability: 0.8, actual: true }, { probability: 0.2, actual: false }]);
assert.equal(perfectScore.balancedAccuracy, 100);
assert.equal(perfectScore.calibrationBins.length, 2);
assert.ok(weightedRate([true, false, true]) > 0 && weightedRate([true, false, true]) < 1);
const eventHistory = [
  { home: "A", away: "X", ht_home: 1, ht_away: 0, sh_home: 1, sh_away: 1, ft_home: 2, ft_away: 1 },
  { home: "A", away: "Y", ht_home: 1, ht_away: 1, sh_home: 1, sh_away: 1, ft_home: 2, ft_away: 2 },
  { home: "D", away: "B", ht_home: 1, ht_away: 0, sh_home: 0, sh_away: 1, ft_home: 1, ft_away: 1 },
  { home: "E", away: "B", ht_home: 0, ht_away: 1, sh_home: 1, sh_away: 1, ft_home: 1, ft_away: 2 }
];
const eventEstimate = estimateEventProbability(
  { home: "A", away: "B" }, eventHistory,
  row => row.ht_home > 0
);
assert.ok(eventEstimate);
assert.equal(eventEstimate.samples, 2);
assert.ok(eventEstimate.probability >= 0 && eventEstimate.probability <= 1);

const latest = { stats_history: { test: [
  { date: "2026-01-01", home: "A", away: "B", ft_home: 1, ft_away: 1, ht_home: 1, ht_away: 0 },
  { date: "2026-01-08", home: "A", away: "C", ft_home: 2, ft_away: 1, ht_home: 1, ht_away: 1 },
  { date: "2026-01-15", home: "D", away: "B", ft_home: 0, ft_away: 2, ht_home: 0, ht_away: 1 },
  { date: "2026-01-22", home: "A", away: "B", ft_home: 1, ft_away: 1, ht_home: 0, ht_away: 0 },
  { date: "2026-01-29", home: "A", away: "C", ft_home: 2, ft_away: 0, ht_home: 1, ht_away: 0 },
  { date: "2026-02-05", home: "D", away: "B", ft_home: 0, ft_away: 1, ht_home: 0, ht_away: 0 }
] } };
const report = runBacktest({ latest, archive: { matches: [] }, minSamplesList: [1] });
assert.equal(report.coverage.historicalMatches, 6);
assert.ok(report.minSamplesScenarios["1"].markets.btts_full_time.count > 0);
const marketResults = report.minSamplesScenarios["1"].markets;
for (const key of [
  "btts_first_half", "btts_second_half", "btts_full_time",
  "both_halves_btts", "first_half_home_goal", "first_half_away_goal", "six_plus_goals"
]) {
  assert.ok(Object.prototype.hasOwnProperty.call(marketResults, key), `Missing market: ${key}`);
}
assert.ok(marketResults.first_half_home_goal.count > 0);
assert.ok(marketResults.first_half_away_goal.count > 0);
assert.ok(report.minSamplesScenarios["1"].byLeague.test);
assert.ok(report.minSamplesScenarios["1"].byLeague.test.btts_full_time.count > 0);
console.log("Backtest tests passed.");
