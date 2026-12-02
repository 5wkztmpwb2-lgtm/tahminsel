"use strict";

const assert = require("node:assert/strict");
const Engine = require("./new-prediction-engine.js");

const p = Engine.poisson(1.5, 12);
assert.ok(Math.abs(p.reduce((a, b) => a + b, 0) - 1) < 1e-10);
assert.ok(p.every(value => value >= 0 && Number.isFinite(value)));
assert.throws(() => Engine.poisson(-1), /Geçersiz/);

const matrix = Engine.jointMatrix(1.2, 0.9, 10);
assert.ok(Math.abs(matrix.flat().reduce((a, b) => a + b, 0) - 1) < 1e-10);
assert.ok(Engine.sumWhere(matrix, (h, a) => h > 0 && a > 0) > 0);

const fixture = {
  matchId: "test-1",
  leagueSlug: "eng.1",
  kickoff: "2026-12-10T18:00:00Z",
  dataCutoff: "2026-12-10T18:00:00.000Z",
  homeTeam: "Home FC",
  awayTeam: "Away FC",
  leagueBaseline: {
    matches: 120,
    averages: {
      homeGoals: 1.55, awayGoals: 1.2, firstHalfGoals: 1.15, secondHalfGoals: 1.6,
      totalCorners: 10, totalCornersFirstHalf: 5, totalCornersSecondHalf: 5,
      totalYellowCards: 4, totalRedCards: 0.2,
      totalShots: 24, totalShotsOnTarget: 9, totalFouls: 25,
      totalOffsides: 3, totalThrowIns: 38, totalGoalKicks: 21
    }
  },
  home: {
    last10: { matches: 10, averages: { gf: 1.9, ga: 0.8, htFor: 0.9, htAgainst: 0.3, secondFor: 1.0, secondAgainst: 0.5,
      cornersFor: 6, cornersAgainst: 4, corners1For: 3, corners1Against: 2,
      corners2For: 3, corners2Against: 2, shotsFor: 13, shotsAgainst: 11,
      targetFor: 5, targetAgainst: 4, foulsFor: 12, foulsAgainst: 11,
      yellow: 2, yellowAgainst: 2, red: 0, redAgainst: 0,
      offsidesFor: 2, offsidesAgainst: 1, throwInsFor: 20, throwInsAgainst: 18,
      goalKicksFor: 10, goalKicksAgainst: 11 } },
    venueLast10: { matches: 8, averages: { gf: 1.9, ga: 0.8, htFor: 0.9, htAgainst: 0.3, secondFor: 1.0, secondAgainst: 0.5 } }
  },
  away: {
    last10: { matches: 10, averages: { gf: 1.4, ga: 1.5, htFor: 0.5, htAgainst: 0.7, secondFor: 0.9, secondAgainst: 0.8,
      cornersFor: 5, cornersAgainst: 5, corners1For: 2, corners1Against: 3,
      corners2For: 3, corners2Against: 2, shotsFor: 11, shotsAgainst: 13,
      targetFor: 4, targetAgainst: 5, foulsFor: 13, foulsAgainst: 12,
      yellow: 2, yellowAgainst: 2, red: 0, redAgainst: 0,
      offsidesFor: 1, offsidesAgainst: 2, throwInsFor: 18, throwInsAgainst: 20,
      goalKicksFor: 11, goalKicksAgainst: 10 } },
    venueLast10: { matches: 7, averages: { gf: 1.4, ga: 1.5, htFor: 0.5, htAgainst: 0.7, secondFor: 0.9, secondAgainst: 0.8 } }
  }
};

const result = Engine.estimateMatch(fixture);
assert.equal(result.status, "estimated");
assert.equal(result.homeTeam, "Home FC");
assert.equal(result.awayTeam, "Away FC");
assert.ok(result.expectedGoals.home > result.expectedGoals.away);
for (const key of Engine.MARKETS) {
  assert.ok(result.markets[key] >= 0 && result.markets[key] <= 100, key + " yüzde aralığında olmalı");
}
assert.ok(result.markets.btts_h1 < 100);
assert.ok(result.markets.total_goals_6_plus > 0);
for (const key of [
  "total_corners_9_plus", "total_corners_10_plus", "total_corners_12_plus",
  "total_corners_h1_5_plus", "total_corners_h1_7_plus",
  "total_corners_h2_5_plus", "total_corners_h2_7_plus",
  "total_yellow_cards_4_plus", "total_yellow_cards_5_plus",
  "total_red_cards_1_plus", "total_shots_20_plus", "total_shots_22_plus",
  "total_shots_on_target_8_plus", "total_fouls_23_plus", "total_fouls_25_plus",
  "total_offsides_3_plus", "total_offsides_4_plus",
  "total_throw_ins_35_plus", "total_throw_ins_40_plus",
  "total_goal_kicks_20_plus", "total_goal_kicks_22_plus",
  "total_goals_h1_1_plus", "total_goals_h1_2_plus", "total_goals_h1_3_plus",
  "total_goals_h2_1_plus", "total_goals_h2_2_plus", "total_goals_h2_3_plus",
  "home_scores_h2", "away_scores_h2",
  "total_corners_12_plus", "total_corners_h1_5_plus", "total_corners_h1_7_plus",
  "total_corners_h2_5_plus", "total_corners_h2_7_plus"
]) {
  assert.ok(result.markets[key] >= 0 && result.markets[key] <= 100, key + " yüzde aralığında olmalı");
}
assert.ok(result.expectedStats.corners.home > 0);
assert.ok(result.expectedStats.shotsOnTarget.away > 0);
assert.ok(result.expectedStats.offsides.home > 0);
assert.ok(result.expectedStats.throwIns.away > 0);
assert.ok(result.expectedStats.goalKicks.home > 0);
assert.ok(result.expectedStats.firstHalfCorners.home > 0);
assert.ok(result.expectedStats.secondHalfCorners.away > 0);
assert.ok(result.markets.total_goals_h1_2_plus > 0);
assert.ok(result.markets.home_scores_h2 > 0);
assert.ok(Math.abs(result.markets.both_halves_btts -
  (result.markets.btts_h1 * result.markets.btts_h2 / 100)) < 0.02);

// Venue sample is too small, so the engine must fall back to the team's overall last-10 profile.
const venueFallback = Engine.estimateMatch({
  ...fixture,
  home: { ...fixture.home, venueLast10: { ...fixture.home.venueLast10, matches: 2 } }
});
assert.equal(venueFallback.status, "estimated");
assert.equal(venueFallback.sampleCounts.homeVenue, 10);

// When both venue and overall samples are too small, no estimate is allowed.
const lowSample = Engine.estimateMatch({
  ...fixture,
  home: {
    last10: { ...fixture.home.last10, matches: 2 },
    venueLast10: { ...fixture.home.venueLast10, matches: 2 }
  }
});
assert.equal(lowSample.status, "insufficient_data");
assert.deepEqual(lowSample.markets, {});

// Ten completed matches are not ten usable half-time samples.
// The engine must reject a profile with only one recorded half-time result.
const sparseHalfCoverage = { gf: 10, ga: 10, htFor: 1, htAgainst: 1, secondFor: 1, secondAgainst: 1 };
const sparseCoverageFixture = {
  ...fixture,
  home: {
    ...fixture.home,
    last10: { ...fixture.home.last10, coverage: sparseHalfCoverage },
    venueLast10: { ...fixture.home.venueLast10, coverage: sparseHalfCoverage }
  },
  away: {
    ...fixture.away,
    last10: { ...fixture.away.last10, coverage: sparseHalfCoverage },
    venueLast10: { ...fixture.away.venueLast10, coverage: sparseHalfCoverage }
  }
};
const sparseCoverage = Engine.estimateMatch(sparseCoverageFixture);
assert.equal(sparseCoverage.status, "estimated");
assert.equal(sparseCoverage.metricCoverage.homeFirstHalfFor, 1);
assert.equal(sparseCoverage.markets.btts_h1, undefined);
assert.ok(sparseCoverage.markets.total_corners_9_plus !== undefined,
  "Devre verisi eksik olsa da bağımsız korner pazarı tahmin edilebilmeli.");

// A thin venue sample may fall back to a sufficiently covered overall profile.
const coveredOverall = { gf: 10, ga: 10, htFor: 8, htAgainst: 8, secondFor: 8, secondAgainst: 8 };
const thinVenue = { gf: 2, ga: 2, htFor: 2, htAgainst: 2, secondFor: 2, secondAgainst: 2 };
const coverageFallback = Engine.estimateMatch({
  ...fixture,
  home: {
    ...fixture.home,
    last10: { ...fixture.home.last10, coverage: coveredOverall },
    venueLast10: { ...fixture.home.venueLast10, coverage: thinVenue }
  },
  away: {
    ...fixture.away,
    last10: { ...fixture.away.last10, coverage: coveredOverall },
    venueLast10: { ...fixture.away.venueLast10, coverage: thinVenue }
  }
});
assert.equal(coverageFallback.status, "estimated");
assert.equal(coverageFallback.metricCoverage.homeFirstHalfFor, 8);

const noData = Engine.estimateMatch({ homeTeam: "A", awayTeam: "B" });
assert.equal(noData.status, "insufficient_data");

const document = Engine.run({ generatedAt: "2026-12-02T00:00:00Z", features: { "test-1": fixture } });
assert.equal(document.fixtureCount, 1);
assert.equal(document.estimatedCount, 1);
assert.equal(document.predictions["test-1"].status, "estimated");

console.log("BAŞARILI: bağımsız gol olasılığı motoru testleri geçti.");
