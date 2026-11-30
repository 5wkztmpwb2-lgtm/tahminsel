"use strict";

const assert = require("node:assert/strict");
const { dateValue, normalizeTeam, metricRow, toTeamRecord, summarize, buildFeatures } = require("./build-match-features.js");

assert.equal(normalizeTeam("Manchester United"), "manchesterunited");
assert.ok(Number.isFinite(dateValue("2026-11-29T18:00:00Z")));
assert.ok(Number.isFinite(dateValue("29/11/26")));

const raw = {
  date: "2026-11-01",
  home: "Home FC",
  away: "Away FC",
  ft_home: 3,
  ft_away: 1,
  ht_home: 1,
  ht_away: 0,
  home_corners: 7,
  away_corners: 4,
  home_corners_1h: 3,
  away_corners_1h: 1,
  home_corners_2h: 4,
  away_corners_2h: 3
};
const row = metricRow(raw);
const homeRecord = toTeamRecord(row, true);
const awayRecord = toTeamRecord(row, false);
assert.equal(homeRecord.secondFor, 2);
assert.equal(homeRecord.btts, true);
assert.equal(homeRecord.btts1H, false);
assert.equal(homeRecord.btts2H, true);
assert.equal(homeRecord.cornersFor, 7);
assert.equal(homeRecord.scored, true);
assert.equal(homeRecord.cleanSheet, false);
assert.equal(homeRecord.firstHalfOver05, true);
assert.equal(homeRecord.secondHalfOver05, true);
assert.equal(homeRecord.cornersOver75, true);
assert.equal(awayRecord.gf, 1);
assert.equal(awayRecord.cornersAgainst, 7);

const summary = summarize([homeRecord, awayRecord], 5);
assert.equal(summary.matches, 2);
assert.equal(summary.averages.gf, 2);
assert.equal(summary.rates.btts, 100);

const latest = {
  stats_history: {
    "league-a": [
      raw,
      { ...raw, date: "2026-11-10", home: "Away FC", away: "Other FC", ft_home: 2, ft_away: 2, ht_home: 1, ht_away: 1 }
    ]
  },
  matches: [{
    id: "fixture-1", leagueSlug: "league-a", date: "2026-11-20T18:00:00Z",
    home: "Home FC", away: "Away FC", completed: false
  }]
};
const features = buildFeatures(latest, { matches: [] });
const fixture = features.features["fixture-1"];
assert.ok(fixture);
assert.equal(fixture.home.last5.matches, 1);
assert.equal(fixture.away.last5.matches, 2);
assert.equal(fixture.dataQuality.historicalDataAvailable, true);
assert.equal(fixture.dataCutoff, "2026-11-20T18:00:00.000Z");
assert.equal(features.fixtureCount, 1);

console.log("BAŞARILI: özellik motoru, yarı istatistikleri ve maç öncesi veri kesimi testleri geçti.");
