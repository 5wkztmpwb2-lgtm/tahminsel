"use strict";
const assert = require("node:assert/strict");
const { evaluate, settle } = require("./independent-backtest.js");

const score = { homeGoals: 3, awayGoals: 2, htHomeGoals: 1, htAwayGoals: 1 };
assert.equal(settle("btts", "Var", score), true);
assert.equal(settle("btts_h1", "Var", score), true);
assert.equal(settle("btts_h2", "Var", score), true);
assert.equal(settle("both_halves_btts", "Var/Var", score), true);
assert.equal(settle("both_halves_btts", "Var", score), true);
assert.equal(settle("both_halves_btts", "Yok", score), false);
assert.equal(settle("both_halves_btts", "Var/Yok", score), false);
assert.equal(settle("both_halves_btts", "Yok/Var", score), false);
assert.equal(settle("both_halves_btts", "Yok/Yok", score), false);
// Mevcut Tahminsel pazar motorunun canonical yes_no kodlarıyla uyumluluk.
assert.equal(settle("both_halves_btts", "yes_yes", score), true);
assert.equal(settle("both_halves_btts", "yes_no", score), false);
assert.equal(settle("both_halves_btts", "no_yes", score), false);
assert.equal(settle("both_halves_btts", "no_no", score), false);
assert.equal(settle("both_halves_btts", "Var/Yok", {
  homeGoals: 2, awayGoals: 1, htHomeGoals: 1, htAwayGoals: 1
}), true);
assert.equal(settle("both_halves_btts", "Yok/Yok", {
  homeGoals: 1, awayGoals: 0, htHomeGoals: 0, htAwayGoals: 0
}), true);
assert.equal(settle("both_halves_btts", "Var/Var", {
  homeGoals: 1, awayGoals: 0, htHomeGoals: 0, htAwayGoals: 0
}), false);
assert.equal(settle("first_half_home_goal", "Var", score), true);
assert.equal(settle("first_half_away_goal", "Var", score), true);
assert.equal(settle("totals", "Üst 4.5", score), true);
assert.equal(settle("six_plus_goals", "6+", score), false);
assert.equal(settle("six_plus_goals", "Alt 5.5", score), true);
const statScore = {
  ...score, homeGoals: 2, awayGoals: 1, homeCorners: 5, awayCorners: 4, homeCorners1H: 4, awayCorners1H: 2,
  homeCorners2H: 3, awayCorners2H: 2, homeShots: 15, awayShots: 12,
  homeTarget: 5, awayTarget: 4, homeFouls: 12, awayFouls: 13,
  homeYellow: 2, awayYellow: 2, homeRed: 0, awayRed: 0,
  homeOffsides: 2, awayOffsides: 1, homeSaves: 3, awaySaves: 3,
  homeThrowIns: 16, awayThrowIns: 15
};
assert.equal(settle("corners_over_85", "Üst", statScore), true);
assert.equal(settle("home_shots_on_target_over_45", "Üst", statScore), true);
assert.equal(settle("btts", "Var", statScore), true);
assert.equal(settle("total_goals_over_25", "Üst", statScore), true);
assert.equal(settle("total_goals_over_35", "Üst", statScore), false);
assert.equal(settle("first_half_total_goals_over_15", "Üst", statScore), true);
assert.equal(settle("first_half_total_goals_over_25", "Üst", statScore), false);
assert.equal(settle("second_half_total_goals_over_05", "Üst", statScore), true);
assert.equal(settle("second_half_total_goals_over_15", "Üst", statScore), false);
assert.equal(settle("first_half_total_goals_over_05", "Üst", { homeGoals: 2, awayGoals: 1 }), null);
assert.equal(settle("second_half_total_goals_over_05", "Üst", { homeGoals: 2, awayGoals: 1 }), null);
assert.equal(settle("btts", "Var", { homeGoals: 2, awayGoals: 1 }), true);
assert.equal(settle("total_goals_over_25", "Üst", { homeGoals: 2, awayGoals: 1 }), true);
assert.equal(settle("home_shots_over_105", "Üst", statScore), true);
assert.equal(settle("away_shots_over_125", "Üst", statScore), false);
assert.equal(settle("away_shots_on_target_over_45", "Üst", statScore), false);
assert.equal(settle("first_half_corners_over_55", "Üst", statScore), true);
assert.equal(settle("second_half_corners_over_45", "Üst", statScore), true); // İkinci yarı korner sonucu ayrıca doğrulanır.
assert.equal(settle("cards_over_35", "Üst", statScore), true);
assert.equal(settle("home_yellow_cards_over_15", "Üst", statScore), true);
assert.equal(settle("away_yellow_cards_over_25", "Üst", statScore), false);
assert.equal(settle("home_shots_over_105", "Üst", statScore), true);
assert.equal(settle("away_shots_over_125", "Üst", statScore), false);
assert.equal(settle("home_cards_over_15", "Üst", statScore), true);
assert.equal(settle("away_cards_over_25", "Üst", statScore), false);
assert.equal(settle("home_fouls_over_105", "Üst", statScore), true);
assert.equal(settle("away_fouls_over_105", "Üst", statScore), true);
assert.equal(settle("offsides_over_25", "Üst", statScore), true);
assert.equal(settle("home_offsides_over_15", "Üst", statScore), true);
assert.equal(settle("away_offsides_over_15", "Üst", statScore), false);
assert.equal(settle("home_saves_over_25", "Üst", statScore), true);
assert.equal(settle("away_saves_over_35", "Üst", statScore), false);
assert.equal(settle("red_card_yes", "Var", statScore), false);
assert.equal(settle("throw_ins_over_295", "Üst", statScore), true);
assert.equal(settle("home_throw_ins_over_145", "Üst", statScore), true);
assert.equal(settle("away_throw_ins_over_165", "Üst", statScore), false);
assert.equal(settle("home_throw_ins_over_145", "Üst", statScore), true);
assert.equal(settle("away_throw_ins_over_165", "Üst", statScore), false);

const forecasts = [
  { matchId: "m1", market_key: "btts", selection: "Var", probability: 0.8, createdAt: "2026-01-01T10:00:00Z" },
  { matchId: "m2", market_key: "btts", selection: "Yok", probability: 0.8, createdAt: "2026-01-02T10:00:00Z" },
  { matchId: "m1", market_key: "btts_h1", selection: "Var", probability: 0.7, createdAt: "2026-01-01T10:00:00Z" },
  { matchId: "m1", market_key: "btts_h2", selection: "Var", probability: 0.6, createdAt: "2026-01-01T10:00:00Z" },
  { matchId: "m1", market_key: "totals", selection: "Üst 4.5", probability: 0.75, createdAt: "2026-01-01T10:00:00Z" },
  { matchId: "m1", market_key: "corners_over_85", selection: "Üst", probability: 0.8, createdAt: "2026-01-01T10:00:00Z" },
  { matchId: "m1", market_key: "first_half_corners_over_55", selection: "Üst", probability: 0.8, createdAt: "2026-01-01T10:00:00Z" },
  { matchId: "m1", market_key: "second_half_corners_over_45", selection: "Üst", probability: 0.8, createdAt: "2026-01-01T10:00:00Z" },
  { matchId: "m1", market_key: "btts", selection: "Var", probability: 0.9, createdAt: "2026-01-01T13:00:00Z" }
];
const results = [{
  matchId: "m1", status: "finished", kickoff: "2026-01-01T12:00:00Z",
  homeGoals: 3, awayGoals: 2, htHomeGoals: 1, htAwayGoals: 1,
  homeCorners: 5, awayCorners: 4, homeCorners1H: 4, awayCorners1H: 2,
  homeCorners2H: 3, awayCorners2H: 2
}, {
  matchId: "m2", status: "finished", kickoff: "2026-01-02T12:00:00Z",
  homeGoals: 0, awayGoals: 0, htHomeGoals: 0, htAwayGoals: 0
}];
const report = evaluate(forecasts, results);
assert.equal(report.totals.predictions, 8);
assert.equal(report.totals.correct, 8);
assert.equal(report.markets.corners_over_85.accuracy, 100);
assert.equal(report.markets.first_half_corners_over_55.accuracy, 100);
assert.equal(report.markets.second_half_corners_over_45.accuracy, 100);
assert.equal(report.markets.btts.predictions, 2);
assert.equal(report.rejected.postKickoff, 1);
assert.equal(report.markets.btts.accuracy, 100);
assert.equal(report.markets.btts.positiveEventRate, 50);
assert.equal(report.markets.btts.selectionBreakdown.positive.predictions, 1);
assert.equal(report.markets.btts.selectionBreakdown.negative.predictions, 1);
assert.equal(report.markets.btts.selectionBreakdown.positive.accuracy, 100);
assert.equal(report.markets.btts.selectionBreakdown.negative.accuracy, 100);
assert.equal(report.markets.btts.probabilityThresholds.length, 9);
assert.equal(report.markets.btts.topProbabilityBands.length, 4);
assert.equal(report.markets.btts.probabilityThresholds[0].predictions, 2);
assert.equal(report.markets.btts.eventBrierScore, report.markets.btts.brierScore);
assert.ok(report.markets.btts.brierScore >= 0);
assert.ok(report.markets.btts.logLoss >= 0);
assert.ok(report.markets.btts.baselineBrier >= 0);
assert.equal(report.markets.btts.calibrationBins.length, 1);
assert.equal(report.markets.btts.calibrationBins[0].predictions, 2);
console.log("Bağımsız geriye dönük test başarılı.");
