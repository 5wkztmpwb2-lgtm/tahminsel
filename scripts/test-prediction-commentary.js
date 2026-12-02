"use strict";
const assert = require("node:assert/strict");
const Commentary = require("./prediction-commentary.js");
const prediction = {
  status: "estimated", matchId: "m1", homeTeam: "Ev", awayTeam: "Dep",
  dataCutoff: "2026-12-02T10:00:00.000Z",
  markets: {
    btts_h1: 70, btts_h2: 45, both_halves_btts: 20,
    total_goals_h1_1_plus: 71, total_goals_h1_2_plus: 36,
    total_goals_h1_3_plus: 14, total_goals_h2_1_plus: 80,
    total_goals_h2_2_plus: 48, total_goals_h2_3_plus: 23,
    home_scores_h2: 56, away_scores_h2: 54,
    home_scores_h1: 80, away_scores_h1: 55, total_goals_6_plus: 12,
    total_goals_h1_1_plus: 80, total_goals_h1_2_plus: 60, total_goals_h1_3_plus: 30,
    total_goals_h2_1_plus: 85, total_goals_h2_2_plus: 65, total_goals_h2_3_plus: 35,
    home_scores_h2: 60, away_scores_h2: 55,
    total_corners_9_plus: 65, total_corners_10_plus: 50, total_corners_12_plus: 25,
    total_corners_h1_5_plus: 60, total_corners_h1_7_plus: 30,
    total_corners_h2_5_plus: 55, total_corners_h2_7_plus: 25, total_corners_12_plus: 30,
    total_corners_h1_5_plus: 55, total_corners_h1_7_plus: 32,
    total_corners_h2_5_plus: 52, total_corners_h2_7_plus: 30,
    total_yellow_cards_4_plus: 60, total_yellow_cards_5_plus: 35,
    total_red_cards_1_plus: 12, total_shots_20_plus: 70,
    total_shots_22_plus: 55, total_shots_on_target_8_plus: 60,
    total_fouls_23_plus: 58, total_fouls_25_plus: 42,
    total_offsides_3_plus: 70, total_offsides_4_plus: 50,
    total_throw_ins_35_plus: 65, total_throw_ins_40_plus: 45,
    total_goal_kicks_20_plus: 72, total_goal_kicks_22_plus: 54
  }
};
const result = Commentary.explainMatch(prediction, [
  { key: "btts_h1", outcomes: [{ name: "Var", price: 1.8 }] },
  { key: "alternate_totals", point: 5.5, outcomes: [{ name: "Üst", point: 5.5, price: 9 }] },
  { key: "alternate_totals_corners", outcomes: [
    { name: "Over", point: 8.5, price: 1.8 },
    { name: "Over", point: 9.5, price: 2.2 }
  ] },
  { key: "alternate_totals_cards", outcomes: [
    { name: "Over", point: 3.5, price: 1.7 },
    { name: "Over", point: 4.5, price: 2.4 }
  ] }
]);
assert.equal(result.status, "commented");
assert.equal(result.commentary.length, 35);
assert.equal(result.commentary.find(x => x.marketKey === "btts_h1").bookmakerOdds, 1.8);
assert.ok(result.commentary.find(x => x.marketKey === "btts_h1").expectedValuePercent > 0);
assert.equal(result.commentary.find(x => x.marketKey === "btts_h1").selectionValidated, true);
assert.equal(result.commentary.find(x => x.marketKey === "btts_h1").selectionAvailable, true);
assert.match(result.commentary.find(x => x.marketKey === "btts_h1").verdict, /Model lehine fiyat farkı/);
assert.equal(result.commentary.find(x => x.marketKey === "total_corners_9_plus").selectionAvailable, true);
assert.equal(result.commentary.find(x => x.marketKey === "total_corners_10_plus").selectionValidated, false);
assert.equal(result.commentary.find(x => x.marketKey === "total_shots_20_plus").selectionValidated, true);
assert.equal(result.commentary.find(x => x.marketKey === "total_yellow_cards_4_plus").selectionAvailable, true);
assert.equal(result.commentary.find(x => x.marketKey === "total_corners_h1_5_plus").selectionValidated, false);
assert.equal(result.commentary.find(x => x.marketKey === "total_corners_h2_5_plus").selectionAvailable, false);
assert.equal(result.commentary.find(x => x.marketKey === "total_corners_h2_7_plus").validationSamples, 590);
assert.equal(result.commentary.find(x => x.marketKey === "total_corners_h2_7_plus").selectionValidated, false);
assert.equal(Commentary.isSelectionValidated("total_corners_h2_7_plus"), false,
  "Pozitif Brier skill tek başına yeterli değil; 590 örnek minimum 1000 sınırının altında.");
assert.equal(result.commentary.find(x => x.marketKey === "total_corners_12_plus").selectionValidated, false);
assert.equal(result.commentary.find(x => x.marketKey === "total_red_cards_1_plus").selectionAvailable, false);
assert.equal(result.commentary.find(x => x.marketKey === "total_fouls_25_plus").selectionValidated, true);
assert.equal(result.commentary.find(x => x.marketKey === "total_goals_h1_1_plus").selectionValidated, false);
assert.equal(result.commentary.find(x => x.marketKey === "total_goals_h1_3_plus").selectionValidated, false);
assert.equal(result.commentary.find(x => x.marketKey === "total_goals_h2_3_plus").selectionValidated, false);
assert.equal(result.commentary.find(x => x.marketKey === "home_scores_h2").selectionValidated, false);
assert.equal(result.commentary.find(x => x.marketKey === "away_scores_h2").selectionValidated, false);
assert.equal(result.commentary.find(x => x.marketKey === "total_offsides_3_plus").selectionValidated, false);
assert.equal(result.commentary.find(x => x.marketKey === "btts_h2").bookmakerOdds, null);
assert.equal(result.commentary.find(x => x.marketKey === "total_goals_6_plus").bookmakerOdds, 9);
assert.equal(result.commentary.find(x => x.marketKey === "total_corners_9_plus").bookmakerOdds, 1.8);
assert.equal(result.commentary.find(x => x.marketKey === "total_corners_10_plus").bookmakerOdds, 2.2);
assert.equal(result.commentary.find(x => x.marketKey === "total_yellow_cards_4_plus").bookmakerOdds, 1.7);
assert.equal(result.commentary.find(x => x.marketKey === "total_yellow_cards_5_plus").bookmakerOdds, 2.4);
assert.equal(result.commentary.find(x => x.marketKey === "total_shots_20_plus").bookmakerOdds, null);
assert.equal(result.commentary.find(x => x.marketKey === "total_offsides_3_plus").bookmakerOdds, null);
assert.equal(result.commentary.find(x => x.marketKey === "total_throw_ins_35_plus").bookmakerOdds, null);
assert.equal(result.commentary.find(x => x.marketKey === "total_goal_kicks_20_plus").bookmakerOdds, null);
assert.equal(result.commentary.find(x => x.marketKey === "total_goals_h1_2_plus").bookmakerOdds, null);
assert.equal(result.commentary.find(x => x.marketKey === "total_corners_h1_5_plus").bookmakerOdds, null);
assert.equal(Commentary.explainMatch({ status: "insufficient_data" }).status, "insufficient_data");
console.log("BAŞARILI: gelecek maç pazar açıklamaları, oran eşleştirme ve eksik veri testleri geçti.");
