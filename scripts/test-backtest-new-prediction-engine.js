"use strict";

const assert = require("node:assert/strict");
const { outcome, addScore, summarizeScores, fitPlatt, evaluateCalibrated, temporalValidation, archiveRowsByLeague, mergeHistoryRows } = require("./backtest-new-prediction-engine.js");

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



const archiveFixture = {
  matches: [
    { leagueSlug: "eng.1", date: "2026-01-02", home: "Alpha FC", away: "Beta FC",
      completed: true, status: "Full Time", homeScore: 2, awayScore: 1,
      halfTimeHomeScore: 1, halfTimeAwayScore: 0,
      statistics: { teamStatistics: [
        { team: "Alpha FC", statistics: [{ name: "wonCorners", displayValue: "6" }, { name: "totalShots", displayValue: "12" }] },
        { team: "Beta FC", statistics: [{ name: "wonCorners", displayValue: "4" }, { name: "totalShots", displayValue: "8" }] }
      ] } },
    { leagueSlug: "eng.1", date: "2026-01-03", home: "Gamma FC", away: "Delta FC",
      completed: true, status: "Postponed", homeScore: 0, awayScore: 0 }
  ]
};
const archiveRows = archiveRowsByLeague(archiveFixture);
assert.equal(archiveRows["eng.1"].length, 1, "Ertelenen maçlar backtest'e alınmamalı.");
assert.equal(archiveRows["eng.1"][0].home_corners, 6);
assert.equal(archiveRows["eng.1"][0].away_shots, 8);
const mergedRows = mergeHistoryRows({
  "eng.1": [{ date: "2026-01-02T12:00:00Z", home: "Alpha", away: "Beta", ft_home: 2, ft_away: 1 }]
}, archiveFixture);
assert.equal(mergedRows["eng.1"].length, 1, "Aynı maç arşiv ve geçmişte iki kez sayılmamalı.");
assert.equal(mergedRows["eng.1"][0].home_corners, 6, "Daha kapsamlı istatistik kaydı korunmalı.");

const countOnlyRow = {
  homeGoals: 1, awayGoals: 1, homeHT: null, awayHT: null,
  homeCorners: 7, awayCorners: 6,
  homeCorners1H: 3, awayCorners1H: 2,
  homeCorners2H: 4, awayCorners2H: 3,
  homeYellow: 2, awayYellow: 2, homeRed: 0, awayRed: 0,
  homeShots: 12, awayShots: 10, homeTarget: 5, awayTarget: 3,
  homeFouls: 12, awayFouls: 11,
  homeOffsides: 2, awayOffsides: 1,
  homeThrowIns: 20, awayThrowIns: 18,
  homeGoalKicks: 10, awayGoalKicks: 11
};
assert.equal(outcome(countOnlyRow, "total_corners_9_plus"), true);
assert.equal(outcome(countOnlyRow, "total_corners_12_plus"), true);
assert.equal(outcome(countOnlyRow, "total_corners_h1_5_plus"), true);
assert.equal(outcome(countOnlyRow, "total_corners_h1_7_plus"), false);
assert.equal(outcome(countOnlyRow, "total_corners_h2_5_plus"), true);
assert.equal(outcome(countOnlyRow, "total_corners_h2_7_plus"), true);
assert.equal(outcome(countOnlyRow, "total_yellow_cards_4_plus"), true);
assert.equal(outcome(countOnlyRow, "total_red_cards_1_plus"), false);
assert.equal(outcome(countOnlyRow, "total_shots_20_plus"), true);
assert.equal(outcome(countOnlyRow, "total_shots_on_target_8_plus"), true);
assert.equal(outcome(countOnlyRow, "total_fouls_23_plus"), true);
assert.equal(outcome(countOnlyRow, "total_offsides_3_plus"), true);
assert.equal(outcome(countOnlyRow, "total_throw_ins_35_plus"), true);
assert.equal(outcome(countOnlyRow, "total_goal_kicks_20_plus"), true);
assert.equal(outcome(countOnlyRow, "btts_h1"), null,
  "Devre skoru olmayan maçta devre pazarı sonuçlandırılmamalı.");
const halfGoalRow = {
  homeGoals: 3, awayGoals: 2, homeHT: 1, awayHT: 1,
  homeCorners: 7, awayCorners: 6, homeCorners1H: 3, awayCorners1H: 2,
  homeCorners2H: 4, awayCorners2H: 3
};
assert.equal(outcome(halfGoalRow, "total_goals_h1_2_plus"), true);
assert.equal(outcome(halfGoalRow, "total_goals_h2_3_plus"), true);
assert.equal(outcome(halfGoalRow, "home_scores_h2"), true);
assert.equal(outcome(halfGoalRow, "away_scores_h2"), true);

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

const synthetic = Array.from({ length: 200 }, (_, index) => ({
  kickoff: new Date(Date.UTC(2026, 0, 1 + index)).toISOString(),
  leagueSlug: "test-league",
  markets: { sample_market: 80 },
  actuals: { sample_market: index % 5 < 3 },
  baselineProbabilities: { sample_market: 0.5 }
}));
const calibration = fitPlatt(synthetic.slice(0, 140), "sample_market");
assert.equal(calibration.fitted, true);
assert.equal(calibration.samples, 140);
const rawHoldout = evaluateCalibrated(synthetic.slice(140), "sample_market", {
  slope: 1, intercept: 0
});
const calibratedHoldout = evaluateCalibrated(synthetic.slice(140), "sample_market", calibration);
assert.ok(calibratedHoldout.meanCalibratedProbability < rawHoldout.meanCalibratedProbability);
assert.ok(calibratedHoldout.brierScore < rawHoldout.brierScore);

const temporal = temporalValidation(synthetic, ["sample_market"]);
assert.equal(temporal.trainingFixtures, 140);
assert.equal(temporal.validationFixtures, 60);
assert.ok(temporal.trainingEnd < temporal.validationStart);
assert.equal(temporal.markets.sample_market.calibration.samples, 140);

// Fixtures on the same calendar day must never be split between train and holdout.
const sameDayRows = Array.from({ length: 280 }, (_, index) => ({
  kickoff: new Date(Date.UTC(2026, 0, 1 + Math.floor(index / 2))).toISOString(),
  leagueSlug: "same-day-league",
  markets: { sample_market: 70 },
  actuals: { sample_market: index % 4 === 0 },
  baselineProbabilities: { sample_market: 0.25 }
}));
const sameDayTemporal = temporalValidation(sameDayRows, ["sample_market"]);
assert.notEqual(
  sameDayTemporal.trainingEnd.slice(0, 10),
  sameDayTemporal.validationStart.slice(0, 10)
);

console.log("BAŞARILI: walk-forward backtest metrikleri, kalibrasyon dilimleri ve baseline karşılaştırması testleri geçti.");
