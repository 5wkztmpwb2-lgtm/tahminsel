"use strict";

const assert = require("node:assert/strict");
const { buildForecasts, buildOutput } = require("./run-independent-predictions.js");

function profile(values, samples = 8) {
  const rates = {}, rateSamples = {};
  for (const [key, value] of Object.entries(values)) {
    rates[key] = value;
    rateSamples[key] = samples;
  }
  const window = { matches: samples, rates, rateSamples };
  return { last5: window, last10: window, last15: window, venueLast10: window };
}

const baseFeature = {
  matchId: "fixture-runner-1",
  kickoff: "2026-12-05T18:00:00Z",
  dataCutoff: "2026-12-05T17:59:00Z",
  homeTeam: "Home FC",
  awayTeam: "Away FC",
  home: profile({
    btts1H: 75, btts2H: 70, bothHalvesBtts: 60,
    firstHalfScored: 80, firstHalfConceded: 30, over55: 70
  }),
  away: profile({
    btts1H: 65, btts2H: 60, bothHalvesBtts: 55,
    firstHalfScored: 75, firstHalfConceded: 40, over55: 65
  }),
  leagueBaseline: { rates: {}, rateSamples: {} }
};

const built = buildForecasts({ "fixture-runner-1": baseFeature }, "2026-12-02T20:00:00Z");
assert.ok(built.forecasts.length > 0);
assert.ok(built.forecasts.every(row => row.createdAt === "2026-12-02T20:00:00Z"));
assert.ok(built.forecasts.every(row => row.selection === "Var" || row.selection === "6+"));
assert.ok(built.forecasts.every(row => row.probability * 100 >= row.positiveThreshold));
assert.ok(built.forecasts.some(row => row.market_key === "six_plus_goals" && row.selection === "6+"));
assert.ok(built.forecasts.some(row => row.market_key === "btts_h2" && row.selection === "Var"));
assert.ok(!built.forecasts.some(row => row.market_key === "btts_h1"));

const underFeature = {
  ...baseFeature,
  home: profile({
    btts1H: 20, btts2H: 25, bothHalvesBtts: 5,
    firstHalfScored: 20, firstHalfConceded: 30, over55: 10
  }),
  away: profile({
    btts1H: 25, btts2H: 20, bothHalvesBtts: 5,
    firstHalfScored: 25, firstHalfConceded: 20, over55: 5
  })
};
const under = buildForecasts([underFeature], "2026-12-02T20:00:00Z");
assert.equal(under.forecasts.length, 0);
assert.ok(under.rejected.belowPositiveThreshold > 0);
assert.ok(under.rejected.disabledMarket > 0);

const output = buildOutput({ features: { "fixture-runner-1": baseFeature } }, "2026-12-02T20:00:00Z");
assert.equal(output.fixtureCount, 1);
assert.equal(output.forecastCount, built.forecasts.length);
assert.equal(output.modelVersion, built.forecasts[0].modelVersion);
assert.ok(output.forecastsByMarket.btts_h2 >= 1);
assert.equal(output.forecastsByMarket.btts_h1, undefined);

console.log("BAŞARILI: bağımsız tahmin çıktısı, seçim yönü ve olasılık formatı testleri geçti.");
