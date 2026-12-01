"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { dateValue, normalizeTeam, metricRow, toTeamRecord, summarize, buildLeagueBaseline, buildEloRating, buildFeatures, loadMatchPoolRows } = require("./build-match-features.js");

assert.equal(normalizeTeam("Manchester United"), "manchesterunited");
assert.equal(normalizeTeam("Liverpool FC"), "liverpool");
assert.equal(normalizeTeam("Dundee FC"), "dundee");
assert.equal(normalizeTeam("St.Louis City"), "stlouiscitysc");
assert.equal(normalizeTeam("Red Bull Salzburg"), "fcredbullsalzburg");
assert.ok(Number.isFinite(dateValue("2026-11-29T18:00:00Z")));
assert.ok(Number.isFinite(dateValue("29/11/26")));

const poolDir = fs.mkdtempSync(path.join(os.tmpdir(), "tahminsel-pool-"));
fs.mkdirSync(path.join(poolDir, "eng.1"));
fs.writeFileSync(path.join(poolDir, "eng.1", "finished.json"), JSON.stringify({
  completed: true, date: "2026-11-28T17:30:00Z", leagueSlug: "eng.1",
  home: "Pool Home", away: "Pool Away", homeScore: 2, awayScore: 1,
  statistics: { available: true }
}));
fs.writeFileSync(path.join(poolDir, "eng.1", "upcoming.json"), JSON.stringify({
  completed: false, date: "2026-12-05T17:30:00Z",
  home: "Future Home", away: "Future Away"
}));
assert.equal(loadMatchPoolRows(poolDir).length, 1);
fs.rmSync(poolDir, { recursive: true, force: true });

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
  home_corners_1h: 4,
  away_corners_1h: 2,
  home_corners_2h: 3,
  away_corners_2h: 3,
  home_shots: 20, away_shots: 12,
  home_target: 6, away_target: 3,
  home_fouls: 10, away_fouls: 14,
  home_yellow: 2, away_yellow: 2,
  home_red: 0, away_red: 0,
  home_offsides: 2, away_offsides: 1,
  home_saves: 4, away_saves: 3,
  home_throwins: 15, away_throwins: 16
};
const row = metricRow(raw);
const homeRecord = toTeamRecord(row, true);
const awayRecord = toTeamRecord(row, false);
assert.equal(homeRecord.secondFor, 2);
assert.equal(homeRecord.btts, true);
assert.equal(homeRecord.btts1H, false);
assert.equal(homeRecord.btts2H, true);
assert.equal(homeRecord.bothHalvesBtts, false);
assert.equal(homeRecord.firstHalfScored, true);
assert.equal(homeRecord.firstHalfConceded, false);
assert.equal(homeRecord.secondHalfScored, true);
assert.equal(homeRecord.secondHalfConceded, true);
assert.equal(homeRecord.sixPlusGoals, false);
assert.equal(homeRecord.cornersFor, 7);
assert.equal(homeRecord.scored, true);
assert.equal(homeRecord.cleanSheet, false);
assert.equal(homeRecord.firstHalfOver05, true);
assert.equal(homeRecord.secondHalfOver05, true);
assert.equal(homeRecord.cornersOver75, true);
assert.equal(homeRecord.cornersOver105, true);
assert.equal(homeRecord.corners1Over45, true);
assert.equal(homeRecord.corners1Over55, true);
assert.equal(homeRecord.corners1Over65, false);
assert.equal(homeRecord.corners2Over55, true);
assert.equal(homeRecord.shotsOver255, true);
assert.equal(homeRecord.targetOver85, true);
assert.equal(homeRecord.foulsOver215, true);
assert.equal(homeRecord.cardsOver35, true);
assert.equal(homeRecord.yellowForOver15, true);
assert.equal(homeRecord.yellowForOver25, false);
assert.equal(awayRecord.yellowForOver15, true);
assert.equal(homeRecord.redCard, false);
assert.equal(homeRecord.offsidesOver25, true);
assert.equal(homeRecord.savesOver65, true);
assert.equal(homeRecord.throwInsOver295, true);
assert.equal(homeRecord.cornersForOver45, true);
assert.equal(awayRecord.cornersAgainstOver45, true);
assert.equal(awayRecord.gf, 1);
assert.equal(awayRecord.cornersAgainst, 7);

const summary = summarize([homeRecord, awayRecord], 5);
assert.equal(summary.matches, 2);
assert.equal(summary.goalCoverage, 1);
assert.equal(summary.averages.gf, 2);
assert.equal(summary.rates.btts, 100);
assert.equal(summary.rateSamples.btts, 2);
assert.equal(summary.rateSamples.bothHalvesBtts, 2);

const latest = {
  stats_history: {
    "league-a": [
      raw,
      { ...raw, date: "2026-11-10", home: "Away FC", away: "Other FC", ft_home: 2, ft_away: 2, ht_home: 1, ht_away: 1 },
      { ...raw, date: "2026-11-20T18:00:00Z", home: "Home FC", away: "Same-Time FC", ft_home: 9, ft_away: 9, ht_home: 4, ht_away: 4 },
      { ...raw, date: "2026-11-21T18:00:00Z", home: "Home FC", away: "Future FC", ft_home: 8, ft_away: 7, ht_home: 4, ht_away: 3 }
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
          { name: "shotsOnTarget", value: 5 }
        ]},
        { team: "Archive FC", statistics: [
          { name: "wonCorners", value: 2 },
          { name: "totalShots", value: 4 },
          { name: "shotsOnTarget", value: 1 }
        ]}
      ]
    }
  }]
};
const baseline = buildLeagueBaseline(latest.stats_history["league-a"], dateValue("2026-11-20"));
assert.equal(baseline.matches, 2);
assert.equal(baseline.averages.totalGoals, 4);
assert.equal(baseline.rates.btts, 100);
assert.equal(baseline.rateSamples.bothHalvesBtts, 2);
assert.equal(baseline.rates.bothHalvesBtts, 50);
assert.equal(baseline.rates.over55, 0);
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
assert.equal(fixture.away.last5.matches, 2);
assert.equal(fixture.dataQuality.historicalDataAvailable, true);
// Same-kickoff and future results must never enter historical features.
assert.equal(fixture.home.last5.matches, 2);
assert.equal(fixture.leagueBaseline.matches, 3);
assert.equal(fixture.elo.historicalMatches, 3);
assert.equal(fixture.home.last5.averages.gf, 2.5);
assert.equal(fixture.home.last5.rates.btts, 50);
assert.ok(fixture.home.last5.rates.yellowForOver15 !== undefined);
assert.equal(fixture.kickoff, "2026-11-20T18:00:00.000Z");
assert.equal(fixture.dataCutoff, "2026-11-20T17:59:59.999Z");
assert.ok(Date.parse(fixture.dataCutoff) < Date.parse(fixture.kickoff));
assert.equal(features.fixtureCount, 1);

console.log("BAŞARILI: özellik motoru, yarı istatistikleri ve maç öncesi veri kesimi testleri geçti.");
