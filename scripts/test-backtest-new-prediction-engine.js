"use strict";

const assert = require("node:assert/strict");
const { addScore, summarizeScores } = require("./backtest-new-prediction-engine.js");

function accumulator() {
  return {
    n: 0, brier: 0, logLoss: 0, correct: 0,
    positives: 0, truePositives: 0, falsePositives: 0, falseNegatives: 0,
    probabilitySum: 0, baselineBrier: 0, baselineProbabilitySum: 0,
    baselineN: 0,
    calibration: Array.from({ length: 10 }, (_, index) => ({
      lower: index / 10, upper: (index + 1) / 10,
      samples: 0, probabilitySum: 0, positives: 0
    }))
  };
}

const acc = accumulator();
addScore(acc, 0.8, true, 0.5);
addScore(acc, 0.2, false, 0.5);
const report = summarizeScores(acc);
assert.equal(report.samples, 2);
assert.equal(report.observedEventRate, 50);
assert.equal(report.meanModelProbability, 50);
assert.equal(report.brierScore, 0.04);
assert.equal(report.leagueBaselineBrier, 0.25);
assert.equal(report.brierSkillVsLeagueBaseline, 0.84);
assert.equal(report.accuracyAt50Percent, 100);
assert.equal(report.precisionAt50Percent, 100);
assert.equal(report.recallAt50Percent, 100);
assert.equal(report.calibrationBins.length, 2);
assert.deepEqual(report.calibrationBins.map(bin => bin.range), ["20-30%", "80-90%"]);

const noBaseline = accumulator();
addScore(noBaseline, 0.4, false, null);
const noBaselineReport = summarizeScores(noBaseline);
assert.equal(noBaselineReport.leagueBaselineBrier, null);
assert.equal(noBaselineReport.brierSkillVsLeagueBaseline, null);
assert.equal(noBaselineReport.baselineSamples, 0);

assert.deepEqual(summarizeScores(accumulator()), { samples: 0 });
console.log("BAŞARILI: walk-forward backtest metrikleri, kalibrasyon dilimleri ve baseline karşılaştırması testleri geçti.");
