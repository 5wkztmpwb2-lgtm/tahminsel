"use strict";

const assert = require("node:assert/strict");
const { predictMarkets, MARKET_DEFINITIONS } = require("./independent-prediction-engine.js");

function profile(values, samples = 8) {
  const rates = {};
  const rateSamples = {};
  for (const [key, value] of Object.entries(values)) {
    rates[key] = value;
    rateSamples[key] = samples;
  }
  const window = { matches: samples, rates, rateSamples };
  return { last5: window, last10: window, last15: window, venueLast10: window, totalHistoricalMatches: samples };
}

const statMetrics = {
  btts: 55, over15: 80, over25: 65, over35: 45, over45: 30, over55: 15,
  firstHalfOver05: 75, firstHalfOver15: 55, firstHalfOver25: 25,
  secondHalfOver05: 70, secondHalfOver15: 50, secondHalfOver25: 20,
  cornersOver75: 80,
  cornersOver85: 70,
  cornersOver95: 60,
  cornersOver105: 50,
  corners1Over45: 75, corners1Over55: 60, corners1Over65: 45,
  corners2Over45: 70, corners2Over55: 55, corners2Over65: 40,
  cornersForOver25: 75,
  cornersForOver35: 60,
  cornersForOver45: 45,
  cornersAgainstOver25: 70,
  cornersAgainstOver35: 55,
  cornersAgainstOver45: 40,
  shotsOver215: 65,
  shotsOver235: 55,
  shotsOver255: 45,
  shotsForOver85: 75, shotsForOver105: 60, shotsForOver125: 45,
  targetOver75: 60,
  targetOver85: 50,
  targetOver95: 40,
  targetForOver25: 75, targetForOver35: 60, targetForOver45: 45,
  shotsForOver85: 75, shotsForOver105: 60, shotsForOver125: 45,
  foulsOver215: 65,
  foulsOver235: 55,
  foulsOver255: 45,
  foulsForOver85: 75, foulsForOver105: 60, foulsForOver125: 45,
  cardsForOver05: 85, cardsForOver15: 70, cardsForOver25: 55,
  yellowForOver05: 85, yellowForOver15: 70, yellowForOver25: 55,
  cardsOver25: 70,
  cardsOver35: 55,
  cardsOver45: 40,
  yellowOver25: 70,
  yellowOver35: 55,
  yellowOver45: 40,
  redCard: 10,
  offsidesOver15: 60,
  offsidesOver25: 45,
  offsidesOver35: 30,
  offsidesForOver05: 75, offsidesForOver15: 60, offsidesForOver25: 45,
  savesForOver15: 75, savesForOver25: 60, savesForOver35: 45,
  savesOver45: 65,
  savesOver55: 55,
  savesOver65: 45,
  throwInsOver255: 60,
  throwInsOver295: 45,
  throwInsForOver125: 75, throwInsForOver145: 60, throwInsForOver165: 45
};

function fixture(overrides = {}) {
  return {
    matchId: "fx-1",
    kickoff: "2026-12-05T18:00:00Z",
    dataCutoff: "2026-12-05T17:59:59Z",
    homeTeam: "Home FC",
    awayTeam: "Away FC",
    home: profile({
      btts1H: 62.5, btts2H: 50, bothHalvesBtts: 25,
      firstHalfScored: 75, firstHalfConceded: 37.5,
      secondHalfScored: 62.5, secondHalfConceded: 37.5, over55: 12.5,
      ...statMetrics
    }),
    away: profile({
      btts1H: 50, btts2H: 62.5, bothHalvesBtts: 25,
      firstHalfScored: 50, firstHalfConceded: 62.5,
      secondHalfScored: 62.5, secondHalfConceded: 50, over55: 25,
      ...statMetrics
    }),
    leagueBaseline: {
      rates: {
        btts1H: 45, btts2H: 40, bothHalvesBtts: 15,
        firstHalfHomeGoal: 65, firstHalfAwayGoal: 55, over55: 10,
        ...statMetrics
      },
      rateSamples: {
        btts1H: 80, btts2H: 80, bothHalvesBtts: 80,
        firstHalfHomeGoal: 80, firstHalfAwayGoal: 80, over55: 80,
        ...Object.fromEntries(Object.keys(statMetrics).map(key => [key, 80]))
      }
    },
    dataQuality: { historicalDataAvailable: true },
    ...overrides
  };
}

const result = predictMarkets(fixture(), { home: "Home FC", away: "Away FC" });
assert.equal(result.status, "ready");
assert.equal(result.markets.length, MARKET_DEFINITIONS.length);
assert.ok(result.markets.length >= 35);
assert.ok(result.markets.some(row => row.marketKey === "corners_over_85"));
for (const key of [
  "first_half_total_goals_over_05","first_half_total_goals_over_15","first_half_total_goals_over_25",
  "second_half_total_goals_over_05","second_half_total_goals_over_15","second_half_total_goals_over_25"
]) assert.ok(result.markets.some(row => row.marketKey === key));
for (const key of ["btts","total_goals_over_15","total_goals_over_25","total_goals_over_35","total_goals_over_45","total_goals_over_55"])
  assert.ok(result.markets.some(row => row.marketKey === key));
for (const key of [
  "home_fouls_over_85","home_fouls_over_105","home_fouls_over_125",
  "away_fouls_over_85","away_fouls_over_105","away_fouls_over_125"
]) assert.ok(result.markets.some(row => row.marketKey === key));
for (const key of [
  "home_shots_on_target_over_25","home_shots_on_target_over_35","home_shots_on_target_over_45",
  "away_shots_on_target_over_25","away_shots_on_target_over_35","away_shots_on_target_over_45"
]) assert.ok(result.markets.some(row => row.marketKey === key));
assert.ok(result.markets.some(row => row.marketKey === "first_half_corners_over_55"));
assert.ok(result.markets.some(row => row.marketKey === "second_half_corners_over_55"));
assert.ok(result.markets.some(row => row.marketKey === "cards_over_35"));
for (const key of [
  "home_yellow_cards_over_05","home_yellow_cards_over_15","home_yellow_cards_over_25",
  "away_yellow_cards_over_05","away_yellow_cards_over_15","away_yellow_cards_over_25"
]) assert.ok(result.markets.some(row => row.marketKey === key));
for (const key of [
  "home_cards_over_05","home_cards_over_15","home_cards_over_25",
  "away_cards_over_05","away_cards_over_15","away_cards_over_25"
]) assert.ok(result.markets.some(row => row.marketKey === key));
assert.ok(result.markets.some(row => row.marketKey === "offsides_over_25"));
for (const key of [
  "home_offsides_over_05","home_offsides_over_15","home_offsides_over_25",
  "away_offsides_over_05","away_offsides_over_15","away_offsides_over_25",
  "home_saves_over_15","home_saves_over_25","home_saves_over_35",
  "away_saves_over_15","away_saves_over_25","away_saves_over_35"
]) assert.ok(result.markets.some(row => row.marketKey === key));
assert.ok(result.markets.some(row => row.marketKey === "shots_over_235"));
for (const key of [
  "home_shots_over_85","home_shots_over_105","home_shots_over_125",
  "away_shots_over_85","away_shots_over_105","away_shots_over_125"
]) assert.ok(result.markets.some(row => row.marketKey === key));
for (const key of [
  "home_shots_over_85","home_shots_over_105","home_shots_over_125",
  "away_shots_over_85","away_shots_over_105","away_shots_over_125"
]) assert.ok(result.markets.some(row => row.marketKey === key));
assert.ok(result.markets.some(row => row.marketKey === "throw_ins_over_255"));
const missingTeamThrowMarkets = [
  "home_throw_ins_over_125","home_throw_ins_over_145","home_throw_ins_over_165",
  "away_throw_ins_over_125","away_throw_ins_over_145","away_throw_ins_over_165"
].filter(key => !result.markets.some(row => row.marketKey === key));
if (missingTeamThrowMarkets.length) console.log("MISSING_TEAM_THROW_MARKETS", missingTeamThrowMarkets);
for (const key of [
  "home_throw_ins_over_125","home_throw_ins_over_145","home_throw_ins_over_165",
  "away_throw_ins_over_125","away_throw_ins_over_145","away_throw_ins_over_165"
]) assert.ok(result.markets.some(row => row.marketKey === key));
assert.equal(result.markets.find(row => row.marketKey === "red_card_yes").probability, 19);
assert.equal(result.markets.find(row => row.marketKey === "home_shots_over_85").positiveThreshold, 93.4);
assert.equal(result.markets.find(row => row.marketKey === "away_shots_over_125").positiveThreshold, 70.0);
assert.equal(result.markets.find(row => row.marketKey === "home_shots_on_target_over_45").positiveThreshold, 66.7);
assert.equal(result.markets.find(row => row.marketKey === "away_shots_on_target_over_45").positiveThreshold, 65.7);
assert.equal(result.markets.find(row => row.marketKey === "btts").positiveThreshold, 70.3);
assert.equal(result.markets.find(row => row.marketKey === "total_goals_over_15").positiveThreshold, null);
assert.equal(result.markets.find(row => row.marketKey === "total_goals_over_25").positiveThreshold, 75.8);
assert.equal(result.markets.find(row => row.marketKey === "total_goals_over_35").positiveThreshold, 52.5);
assert.equal(result.markets.find(row => row.marketKey === "total_goals_over_45").positiveThreshold, 28.6);
assert.equal(result.markets.find(row => row.marketKey === "total_goals_over_55").positiveThreshold, 15.3);
assert.equal(result.markets.find(row => row.marketKey === "home_yellow_cards_over_15").positiveThreshold, 76.3);
assert.equal(result.markets.find(row => row.marketKey === "home_cards_over_15").positiveThreshold, 77.6);
assert.equal(result.markets.find(row => row.marketKey === "home_cards_over_25").positiveThreshold, 52.1);
assert.equal(result.markets.find(row => row.marketKey === "away_cards_over_15").positiveThreshold, 78.1);
assert.equal(result.markets.find(row => row.marketKey === "away_cards_over_25").positiveThreshold, 52.5);
assert.equal(result.markets.find(row => row.marketKey === "home_yellow_cards_over_25").positiveThreshold, 49.0);
assert.equal(result.markets.find(row => row.marketKey === "away_yellow_cards_over_15").positiveThreshold, 77.2);
assert.equal(result.markets.find(row => row.marketKey === "away_yellow_cards_over_05").positiveThreshold, null);
for (const key of [
  "fouls_over_215","cards_over_25","cards_over_35","cards_over_45",
  "yellow_cards_over_25","yellow_cards_over_35","yellow_cards_over_45"
]) assert.equal(result.markets.find(row => row.marketKey === key).positiveThreshold, null);
for (const market of result.markets) {
  assert.ok(market.probability >= 0 && market.probability <= 100);
  assert.equal(market.eligible, true);
  assert.ok(market.confidence.score >= 0 && market.confidence.score <= 100);
  assert.ok(market.positiveThreshold === null || market.positiveThreshold > 0);
}
assert.equal(result.markets.find(row => row.marketKey === "btts_h1").positiveThreshold, null);
assert.equal(result.markets.find(row => row.marketKey === "btts_h2").positiveThreshold, 42.1);
assert.equal(result.markets.find(row => row.marketKey === "both_halves_btts").positiveThreshold, 13.1);
assert.equal(result.markets.find(row => row.marketKey === "first_half_home_goal").positiveThreshold, 62.6);
assert.equal(result.markets.find(row => row.marketKey === "corners_over_85").positiveThreshold, 78.9);
assert.equal(result.markets.find(row => row.marketKey === "shots_over_235").positiveThreshold, 85.4);
assert.equal(result.markets.find(row => row.marketKey === "fouls_over_235").positiveThreshold, 78.6);
assert.equal(result.markets.find(row => row.marketKey === "cards_over_35").positiveThreshold, null);
assert.equal(result.markets.find(row => row.marketKey === "offsides_over_25").positiveThreshold, null);
assert.equal(result.markets.find(row => row.marketKey === "btts_h1").positiveEligible, false);
assert.equal(result.markets.find(row => row.marketKey === "btts_h2").positiveEligible, true);
assert.equal(result.markets.find(row => row.marketKey === "both_halves_btts").positiveEligible, true);
assert.equal(result.markets.find(row => row.marketKey === "first_half_home_goal").positiveEligible, true);
assert.equal(result.markets.find(row => row.marketKey === "first_half_away_goal").positiveEligible, false);
assert.ok(result.markets.find(row => row.marketKey === "first_half_home_goal").modelComponents);
assert.equal(result.markets.find(row => row.marketKey === "first_half_home_goal").modelComponents.defensiveMatchupWeight, 0);
assert.ok(result.markets.find(row => row.marketKey === "first_half_home_goal").modelComponents.attackVsDefenseProbability > 0);
assert.equal(result.modelVersion, "independent-multimarket-engine-1.7.1-validated-goal-thresholds");
assert.equal(result.markets.find(row => row.marketKey === "six_plus_goals").positiveEligible, false);
assert.equal(result.markets.find(row => row.marketKey === "both_halves_btts").evidence[0].metric, "bothHalvesBtts");
assert.equal(result.markets.find(row => row.marketKey === "first_half_home_goal").evidence[0].teamSide, "home");
assert.equal(result.markets.find(row => row.marketKey === "first_half_away_goal").evidence[0].teamSide, "away");

// Takım profilleri karıştırılmaz: ev/deplasman pazar yönü sabit kalır.
const reversed = predictMarkets(fixture({
  homeTeam: "Away FC", awayTeam: "Home FC"
}), { home: "Home FC", away: "Away FC" });
assert.equal(reversed.status, "rejected");
assert.match(reversed.reason, /eşleşmesi/);

// Maç başlangıcından sonraki veri kesinlikle kabul edilmez.
const leaked = predictMarkets(fixture({ dataCutoff: "2026-12-05T18:00:00Z" }));
assert.equal(leaked.status, "rejected");
assert.match(leaked.reason, /kesimi/);

// Eksik takım geçmişi sahte yüzdeye çevrilmez.
const missing = predictMarkets(fixture({ away: null }));
assert.equal(missing.markets[0].probability, null);
assert.equal(missing.markets[0].eligible, false);

// Az örnek varsa oran görünür ama bahis adayı olarak onaylanmaz.
const smallAway = profile({
  btts1H: 50, btts2H: 50, bothHalvesBtts: 20,
  firstHalfScored: 50, firstHalfConceded: 50, over55: 10
}, 2);
const lowSample = predictMarkets(fixture({ away: smallAway }));
assert.equal(lowSample.markets[0].eligible, false);
assert.match(lowSample.markets[0].reason, /örnek sayısı/);

// İnce iç saha örneği, yeterli sayıdaki genel form verisinin önüne geçmemeli.
const mixedHome = profile({
  btts1H: 62.5, btts2H: 50, bothHalvesBtts: 25,
  firstHalfScored: 75, firstHalfConceded: 37.5, over55: 12.5
}, 8);
mixedHome.venueLast10 = {
  matches: 2,
  rates: { btts1H: 10 },
  rateSamples: { btts1H: 2 }
};
const fallback = predictMarkets(fixture({ home: mixedHome }));
assert.equal(fallback.markets[0].evidence[0].observedRate, 62.5);

// Lig öncülü bulunmuyorsa model yalnızca takım geçmişine dayanır ve bunu açıkça işaretler.
const noPrior = predictMarkets(fixture({ leagueBaseline: { rates: {}, rateSamples: {} } }));
assert.equal(noPrior.markets[0].leaguePrior, null);

console.log("BAŞARILI: bağımsız gol tahmin motoru, pazar yönü, veri kesimi ve örnek sayısı kontrolleri geçti.");
