"use strict";

const assert = require("node:assert/strict");
const { dateValue, normalizeTeam, metricRow, toTeamRecord, summarize, buildLeagueBaseline, buildEloRating, buildFeatures } = require("./build-match-features.js");

assert.equal(normalizeTeam("Manchester United"), "manchesterunited");
assert.equal(normalizeTeam("Liverpool FC"), "liverpool");
assert.equal(normalizeTeam("Dundee FC"), "dundee");
assert.equal(normalizeTeam("St.Louis City"), "stlouiscitysc");
assert.equal(normalizeTeam("Red Bull Salzburg"), "fcredbullsalzburg");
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
  away_corners_2h: 3,
  home_shots: 13,
  away_shots: 9,
  home_target: 5,
  away_target: 3,
  home_fouls: 11,
  away_fouls: 14,
  home_yellow: 2,
  away_yellow: 3,
  home_red: 0,
  away_red: 1,
  home_offsides: 2,
  away_offsides: 1,
  home_throw_ins: 20,
  away_throw_ins: 18,
  home_goal_kicks: 10,
  away_goal_kicks: 11
};
const row = metricRow(raw);
const homeRecord = toTeamRecord(row, true);
const awayRecord = toTeamRecord(row, false);
assert.equal(homeRecord.secondFor, 2);
assert.equal(homeRecord.btts, true);
assert.equal(homeRecord.btts1H, false);
assert.equal(homeRecord.btts2H, true);
assert.equal(homeRecord.cornersFor, 7);
assert.equal(homeRecord.shotsFor, 13);
assert.equal(homeRecord.targetAgainst, 3);
assert.equal(homeRecord.foulsFor, 11);
assert.equal(homeRecord.yellowAgainst, 3);
assert.equal(homeRecord.redAgainst, 1);
assert.equal(homeRecord.offsidesFor, 2);
assert.equal(homeRecord.throwInsAgainst, 18);
assert.equal(homeRecord.goalKicksFor, 10);
assert.equal(homeRecord.scored, true);
assert.equal(homeRecord.cleanSheet, false);
assert.equal(homeRecord.firstHalfOver05, true);
assert.equal(homeRecord.secondHalfOver05, true);
assert.equal(homeRecord.cornersOver75, true);
assert.equal(awayRecord.gf, 1);
assert.equal(awayRecord.cornersAgainst, 7);

const summary = summarize([homeRecord, awayRecord], 5);
assert.equal(summary.matches, 2);
assert.equal(summary.coverage.gf, 2);
assert.equal(summary.coverage.htFor, 2);
assert.equal(summary.coverage.secondFor, 2);
assert.equal(summary.goalCoverage, 1);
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
const archive = {
  matches: [{
    id: "archived-1",
    leagueSlug: "league-a",
    date: "2026-11-05",
    home: "Home FC",
    away: "Archive FC",
    completed: true,
    homeScore: 2,
    awayScore: 0,
    statistics: {
      available: true,
      teamStatistics: [
        { team: "Home FC", statistics: [
          { name: "wonCorners", value: 6 },
          { name: "totalShots", value: 12 },
          { name: "shotsOnTarget", value: 5 },
          { name: "offsides", value: 2 },
          { name: "throwIns", value: 20 },
          { name: "goalKicks", value: 10 }
        ]},
        { team: "Archive FC", statistics: [
          { name: "wonCorners", value: 2 },
          { name: "totalShots", value: 4 },
          { name: "shotsOnTarget", value: 1 },
          { name: "offsides", value: 1 },
          { name: "throwIns", value: 18 },
          { name: "goalKicks", value: 11 }
        ]}
      ]
    }
  }]
};
const baseline = buildLeagueBaseline(latest.stats_history["league-a"], dateValue("2026-11-20"));
assert.equal(baseline.matches, 2);
assert.equal(baseline.averages.totalGoals, 4);
assert.equal(baseline.averages.totalCorners, 11);
assert.equal(baseline.averages.totalCornersFirstHalf, 7);
assert.equal(baseline.averages.totalCornersSecondHalf, 6);
assert.equal(baseline.averages.totalShots, 22);
assert.equal(baseline.averages.totalShotsOnTarget, 8);
assert.equal(baseline.averages.totalFouls, 25);
assert.equal(baseline.averages.totalYellowCards, 5);
assert.equal(baseline.averages.totalRedCards, 1);
assert.equal(baseline.averages.totalOffsides, 3);
assert.equal(baseline.averages.totalThrowIns, 38);
assert.equal(baseline.averages.totalGoalKicks, 21);
assert.equal(baseline.rates.btts, 100);
const elo = buildEloRating([raw], dateValue("2026-11-20"), "Home FC", "Away FC");
assert.ok(elo.homeRating > elo.awayRating);
assert.equal(elo.homeSamples, 1);
assert.equal(elo.awaySamples, 1);

const features = buildFeatures(latest, archive);
const fixture = features.features["fixture-1"];
assert.ok(fixture);
assert.equal(fixture.home.last5.matches, 2);
assert.equal(fixture.home.last5.averages.gf, 2.5);
assert.equal(fixture.home.venueLast10.averages.cornersFor, 6.5);
assert.equal(fixture.home.venueLast10.averages.offsidesFor, 2);
assert.equal(fixture.home.venueLast10.averages.throwInsFor, 20);
assert.equal(fixture.home.venueLast10.averages.goalKicksFor, 10);
assert.equal(fixture.away.last5.matches, 2);
assert.equal(fixture.dataQuality.historicalDataAvailable, true);
assert.equal(fixture.dataCutoff, "2026-11-20T18:00:00.000Z");
assert.equal(features.fixtureCount, 1);

console.log("BAŞARILI: özellik motoru, yarı istatistikleri ve maç öncesi veri kesimi testleri geçti.");
