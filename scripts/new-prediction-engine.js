"use strict";

// Tahminsel bağımsız çoklu-pazar olasılık motoru.
// Salt-okunur girdi: data/match-features.json. Mevcut bot/veri hatlarına bağlanmaz.

const VERSION = "0.1.0-shadow";
const MARKETS = [
  "btts_h1",
  "btts_h2",
  "both_halves_btts",
  "home_scores_h1",
  "away_scores_h1",
  "total_goals_6_plus",
  "total_goals_h1_1_plus",
  "total_goals_h1_2_plus",
  "total_goals_h1_3_plus",
  "total_goals_h2_1_plus",
  "total_goals_h2_2_plus",
  "total_goals_h2_3_plus",
  "home_scores_h2",
  "away_scores_h2",
  "total_corners_9_plus",
  "total_corners_10_plus",
  "total_corners_12_plus",
  "total_corners_h1_5_plus",
  "total_corners_h1_7_plus",
  "total_corners_h2_5_plus",
  "total_corners_h2_7_plus",
  "total_yellow_cards_4_plus",
  "total_yellow_cards_5_plus",
  "total_red_cards_1_plus",
  "total_shots_20_plus",
  "total_shots_22_plus",
  "total_shots_on_target_8_plus",
  "total_fouls_23_plus",
  "total_fouls_25_plus",
  "total_offsides_3_plus",
  "total_offsides_4_plus",
  "total_throw_ins_35_plus",
  "total_throw_ins_40_plus",
  "total_goal_kicks_20_plus",
  "total_goal_kicks_22_plus"
];

function finite(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function mean(values) {
  const valid = values.map(finite).filter(value => value !== null);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
}

function profileValue(profile, field) {
  return finite(profile?.averages?.[field]);
}

function sampleCount(profile) {
  return Number.isFinite(profile?.matches) ? profile.matches : 0;
}

function fieldSampleCount(profile, field) {
  const coverage = finite(profile?.coverage?.[field]);
  return coverage === null ? sampleCount(profile) : coverage;
}

function metricObservation(team, venue, field) {
  const specific = team?.venueLast10;
  const general = team?.last10;
  const specificSamples = fieldSampleCount(specific, field);
  const generalSamples = fieldSampleCount(general, field);
  const specificValue = profileValue(specific, field);
  const generalValue = profileValue(general, field);
  let selected;
  if (specificSamples >= 3 && specificValue !== null) selected = specific;
  else if (generalSamples >= 3 && generalValue !== null) selected = general;
  else if (specificValue !== null && (generalValue === null || specificSamples >= generalSamples)) selected = specific;
  else selected = general;
  return {
    value: profileValue(selected, field),
    samples: fieldSampleCount(selected, field),
    source: selected === specific ? venue : "overall"
  };
}

function poisson(lambda, maxGoals = 10) {
  if (!Number.isFinite(lambda) || lambda < 0) throw new Error("Geçersiz gol beklentisi");
  const values = [Math.exp(-lambda)];
  for (let k = 1; k <= maxGoals; k++) values[k] = values[k - 1] * lambda / k;
  const total = values.reduce((sum, value) => sum + value, 0);
  return values.map(value => value / total);
}

function jointMatrix(homeLambda, awayLambda, maxGoals = 10) {
  const home = poisson(homeLambda, maxGoals);
  const away = poisson(awayLambda, maxGoals);
  return home.map((pHome, h) => away.map((pAway, a) => pHome * pAway));
}

function sumWhere(matrix, predicate) {
  let total = 0;
  for (let h = 0; h < matrix.length; h++) {
    for (let a = 0; a < matrix[h].length; a++) {
      if (predicate(h, a)) total += matrix[h][a];
    }
  }
  return total;
}

function blendObserved(observed, baseline, samples, priorWeight = 5) {
  if (observed === null && baseline === null) return null;
  if (observed === null) return baseline;
  if (baseline === null) return observed;
  const n = Math.max(0, samples);
  return (observed * n + baseline * priorWeight) / (n + priorWeight);
}

function teamVenueProfile(team, venue) {
  const specific = team?.venueLast10;
  const general = team?.last10;
  if (sampleCount(specific) >= 3) return specific;
  return general || specific || null;
}

function expectedRate(forRate, againstRate, baseline, forSamples, againstSamples, maxRate = 4.5) {
  const attack = blendObserved(forRate, baseline, forSamples);
  const defense = blendObserved(againstRate, baseline, againstSamples);
  if (attack === null && defense === null) return null;
  if (attack === null) return defense;
  if (defense === null) return attack;
  // Baseline çevresindeki hücum ve savunma güçlerini birleştir.
  if (baseline !== null && baseline > 0) {
    return clamp(Math.sqrt(attack * defense), 0.03, maxRate);
  }
  return clamp((attack + defense) / 2, 0.03, maxRate);
}

function estimateMatch(features) {
  const homeTeam = features?.homeTeam;
  const awayTeam = features?.awayTeam;
  const baseline = features?.leagueBaseline;
  if (!homeTeam || !awayTeam || !baseline) {
    return { status: "insufficient_data", reason: "Takım veya lig verisi eksik", markets: {} };
  }

  const homeVenue = teamVenueProfile(features.home, "home");
  const awayVenue = teamVenueProfile(features.away, "away");
  const homeAll = features.home?.last10;
  const awayAll = features.away?.last10;
  const league = baseline.averages || {};

  const leagueHome = finite(league.homeGoals);
  const leagueAway = finite(league.awayGoals);
  const leagueFirst = finite(league.firstHalfGoals);
  const leagueSecond = finite(league.secondHalfGoals);

  // Each statistic carries its own effective sample count. A team may have
  // ten completed matches but only two usable half-time records.
  const homeGF = metricObservation(features.home, "home", "gf");
  const awayGA = metricObservation(features.away, "away", "ga");
  const awayGF = metricObservation(features.away, "away", "gf");
  const homeGA = metricObservation(features.home, "home", "ga");
  const homeHTFor = metricObservation(features.home, "home", "htFor");
  const awayHTAgainst = metricObservation(features.away, "away", "htAgainst");
  const awayHTFor = metricObservation(features.away, "away", "htFor");
  const homeHTAgainst = metricObservation(features.home, "home", "htAgainst");
  const homeSecondFor = metricObservation(features.home, "home", "secondFor");
  const awaySecondAgainst = metricObservation(features.away, "away", "secondAgainst");
  const awaySecondFor = metricObservation(features.away, "away", "secondFor");
  const homeSecondAgainst = metricObservation(features.home, "home", "secondAgainst");

  const homeFull = expectedRate(
    homeGF.value, awayGA.value, leagueHome, homeGF.samples, awayGA.samples
  );
  const awayFull = expectedRate(
    awayGF.value, homeGA.value, leagueAway, awayGF.samples, homeGA.samples
  );

  const halfBaseline = leagueFirst === null ? null : leagueFirst / 2;
  const secondBaseline = leagueSecond === null ? null : leagueSecond / 2;

  const homeFirst = expectedRate(
    homeHTFor.value, awayHTAgainst.value, halfBaseline,
    homeHTFor.samples, awayHTAgainst.samples
  );
  const awayFirst = expectedRate(
    awayHTFor.value, homeHTAgainst.value, halfBaseline,
    awayHTFor.samples, homeHTAgainst.samples
  );
  const homeSecond = expectedRate(
    homeSecondFor.value, awaySecondAgainst.value, secondBaseline,
    homeSecondFor.samples, awaySecondAgainst.samples
  );
  const awaySecond = expectedRate(
    awaySecondFor.value, homeSecondAgainst.value, secondBaseline,
    awaySecondFor.samples, homeSecondAgainst.samples
  );

  const observations = [
    homeGF, awayGA, awayGF, homeGA,
    homeHTFor, awayHTAgainst, awayHTFor, homeHTAgainst,
    homeSecondFor, awaySecondAgainst, awaySecondFor, homeSecondAgainst
  ];
  const required = [homeFull, awayFull, homeFirst, awayFirst, homeSecond, awaySecond];
  const minSamples = Math.min(
    sampleCount(homeAll),
    sampleCount(awayAll),
    sampleCount(homeVenue),
    sampleCount(awayVenue)
  );
  const goalReady = !required.some(value => value === null) &&
    !observations.some(item => item.value === null || item.samples < 3) &&
    Number.isFinite(minSamples) && minSamples >= 5;

  const markets = {};
  let expectedGoals = null;
  let expectedStats = {};
  if (goalReady) {
    const fullMatrix = jointMatrix(homeFull, awayFull, 12);
    const firstMatrix = jointMatrix(homeFirst, awayFirst, 8);
    const secondMatrix = jointMatrix(homeSecond, awaySecond, 8);
    const pHomeFirst = sumWhere(firstMatrix, h => h > 0);
    const pAwayFirst = sumWhere(firstMatrix, (_, a) => a > 0);
    const pBttsFirst = sumWhere(firstMatrix, (h, a) => h > 0 && a > 0);
    const pBttsSecond = sumWhere(secondMatrix, (h, a) => h > 0 && a > 0);
    markets.total_goals_h1_1_plus = sumWhere(firstMatrix, (h, a) => h + a >= 1);
    markets.total_goals_h1_2_plus = sumWhere(firstMatrix, (h, a) => h + a >= 2);
    markets.total_goals_h1_3_plus = sumWhere(firstMatrix, (h, a) => h + a >= 3);
    markets.total_goals_h2_1_plus = sumWhere(secondMatrix, (h, a) => h + a >= 1);
    markets.total_goals_h2_2_plus = sumWhere(secondMatrix, (h, a) => h + a >= 2);
    markets.total_goals_h2_3_plus = sumWhere(secondMatrix, (h, a) => h + a >= 3);
    markets.home_scores_h2 = sumWhere(secondMatrix, h => h > 0);
    markets.away_scores_h2 = sumWhere(secondMatrix, (_, a) => a > 0);
    markets.btts_h1 = pBttsFirst;
    markets.btts_h2 = pBttsSecond;
    markets.both_halves_btts = pBttsFirst * pBttsSecond;
    markets.home_scores_h1 = pHomeFirst;
    markets.away_scores_h1 = pAwayFirst;
    markets.total_goals_6_plus = sumWhere(fullMatrix, (h, a) => h + a >= 6);
    expectedGoals = {
      home: Number(homeFull.toFixed(4)),
      away: Number(awayFull.toFixed(4)),
      firstHalfHome: Number(homeFirst.toFixed(4)),
      firstHalfAway: Number(awayFirst.toFixed(4)),
      secondHalfHome: Number(homeSecond.toFixed(4)),
      secondHalfAway: Number(awaySecond.toFixed(4))
    };
  }

  function expectedCountPair(homeField, awayAgainstField, awayField, homeAgainstField, leagueTotal) {
    const homeFor = metricObservation(features.home, "home", homeField);
    const awayAgainst = metricObservation(features.away, "away", awayAgainstField);
    const awayFor = metricObservation(features.away, "away", awayField);
    const homeAgainst = metricObservation(features.home, "home", homeAgainstField);
    const evidence = [homeFor, awayAgainst, awayFor, homeAgainst];
    if (evidence.some(item => item.value === null || item.samples < 3)) return null;
    const perTeamBaseline = finite(leagueTotal) === null ? null : finite(leagueTotal) / 2;
    const homeExpected = expectedRate(
      homeFor.value, awayAgainst.value, perTeamBaseline,
      homeFor.samples, awayAgainst.samples, 50
    );
    const awayExpected = expectedRate(
      awayFor.value, homeAgainst.value, perTeamBaseline,
      awayFor.samples, homeAgainst.samples, 50
    );
    return homeExpected === null || awayExpected === null
      ? null
      : { home: homeExpected, away: awayExpected, coverage: evidence.map(item => item.samples) };
  }

  const countMarkets = [
    {
      fields: ["cornersFor", "cornersAgainst", "cornersFor", "cornersAgainst"],
      baseline: league.totalCorners,
      outputs: [["total_corners_9_plus", 9], ["total_corners_10_plus", 10], ["total_corners_12_plus", 12]],
      stat: "corners"
    },
    {
      fields: ["corners1For", "corners1Against", "corners1For", "corners1Against"],
      baseline: league.totalCornersFirstHalf,
      outputs: [["total_corners_h1_5_plus", 5], ["total_corners_h1_7_plus", 7]],
      stat: "firstHalfCorners"
    },
    {
      fields: ["corners2For", "corners2Against", "corners2For", "corners2Against"],
      baseline: league.totalCornersSecondHalf,
      outputs: [["total_corners_h2_5_plus", 5], ["total_corners_h2_7_plus", 7]],
      stat: "secondHalfCorners"
    },
    {
      fields: ["yellow", "yellowAgainst", "yellow", "yellowAgainst"],
      baseline: league.totalYellowCards,
      outputs: [["total_yellow_cards_4_plus", 4], ["total_yellow_cards_5_plus", 5]],
      stat: "yellowCards"
    },
    {
      fields: ["red", "redAgainst", "red", "redAgainst"],
      baseline: league.totalRedCards,
      outputs: [["total_red_cards_1_plus", 1]],
      stat: "redCards"
    },
    {
      fields: ["shotsFor", "shotsAgainst", "shotsFor", "shotsAgainst"],
      baseline: league.totalShots,
      outputs: [["total_shots_20_plus", 20], ["total_shots_22_plus", 22]],
      stat: "shots"
    },
    {
      fields: ["targetFor", "targetAgainst", "targetFor", "targetAgainst"],
      baseline: league.totalShotsOnTarget,
      outputs: [["total_shots_on_target_8_plus", 8]],
      stat: "shotsOnTarget"
    },
    {
      fields: ["foulsFor", "foulsAgainst", "foulsFor", "foulsAgainst"],
      baseline: league.totalFouls,
      outputs: [["total_fouls_23_plus", 23], ["total_fouls_25_plus", 25]],
      stat: "fouls"
    },
    {
      fields: ["offsidesFor", "offsidesAgainst", "offsidesFor", "offsidesAgainst"],
      baseline: league.totalOffsides,
      outputs: [["total_offsides_3_plus", 3], ["total_offsides_4_plus", 4]],
      stat: "offsides"
    },
    {
      fields: ["throwInsFor", "throwInsAgainst", "throwInsFor", "throwInsAgainst"],
      baseline: league.totalThrowIns,
      outputs: [["total_throw_ins_35_plus", 35], ["total_throw_ins_40_plus", 40]],
      stat: "throwIns"
    },
    {
      fields: ["goalKicksFor", "goalKicksAgainst", "goalKicksFor", "goalKicksAgainst"],
      baseline: league.totalGoalKicks,
      outputs: [["total_goal_kicks_20_plus", 20], ["total_goal_kicks_22_plus", 22]],
      stat: "goalKicks"
    }
  ];
  for (const definition of countMarkets) {
    const pair = expectedCountPair(...definition.fields, definition.baseline);
    if (!pair) continue;
    const matrix = jointMatrix(pair.home, pair.away, 50);
    expectedStats[definition.stat] = {
      home: Number(pair.home.toFixed(3)),
      away: Number(pair.away.toFixed(3)),
      coverage: pair.coverage
    };
    for (const [key, threshold] of definition.outputs) {
      markets[key] = sumWhere(matrix, (homeCount, awayCount) =>
        homeCount + awayCount >= threshold
      );
    }
  }

  if (!Object.keys(markets).length) {
    return {
      status: "insufficient_data",
      reason: "Tahmin üretilebilecek pazar için yeterli ve doğrulanmış geçmiş istatistik yok",
      sampleCounts: {
        homeLast10: sampleCount(homeAll),
        awayLast10: sampleCount(awayAll),
        homeVenue: sampleCount(homeVenue),
        awayVenue: sampleCount(awayVenue)
      },
      markets: {}
    };
  }

  return {
    status: "estimated",
    matchId: features.matchId,
    leagueSlug: features.leagueSlug,
    kickoff: features.kickoff,
    homeTeam,
    awayTeam,
    dataCutoff: features.dataCutoff,
    sampleCounts: {
      homeLast10: sampleCount(homeAll),
      awayLast10: sampleCount(awayAll),
      homeVenue: sampleCount(homeVenue),
      awayVenue: sampleCount(awayVenue),
      league: Number.isFinite(baseline.matches) ? baseline.matches : 0
    },
    metricCoverage: {
      homeGoalsFor: homeGF.samples,
      homeGoalsAgainst: homeGA.samples,
      awayGoalsFor: awayGF.samples,
      awayGoalsAgainst: awayGA.samples,
      homeFirstHalfFor: homeHTFor.samples,
      homeFirstHalfAgainst: homeHTAgainst.samples,
      awayFirstHalfFor: awayHTFor.samples,
      awayFirstHalfAgainst: awayHTAgainst.samples,
      homeSecondHalfFor: homeSecondFor.samples,
      homeSecondHalfAgainst: homeSecondAgainst.samples,
      awaySecondHalfFor: awaySecondFor.samples,
      awaySecondHalfAgainst: awaySecondAgainst.samples
    },
    expectedGoals,
    expectedStats,
    markets: Object.fromEntries(Object.entries(markets).map(([key, value]) => [
      key, Number((clamp(value, 0, 1) * 100).toFixed(2))
    ])),
    note: "Model olasılıklarıdır; kalibrasyon ve geriye dönük test tamamlanmadan bahis seçimi değildir."
  };
}

function run(featuresDocument) {
  const features = featuresDocument?.features || {};
  const predictions = {};
  let estimated = 0;
  for (const [matchId, feature] of Object.entries(features)) {
    const result = estimateMatch({ ...feature, matchId: feature.matchId || matchId });
    predictions[matchId] = result;
    if (result.status === "estimated") estimated++;
  }
  return {
    engine: "Tahminsel Independent Multi-Market Engine",
    version: VERSION,
    generatedAt: new Date().toISOString(),
    sourceFeatureGeneratedAt: featuresDocument?.generatedAt || null,
    fixtureCount: Object.keys(features).length,
    estimatedCount: estimated,
    predictions
  };
}

const api = {
  VERSION,
  MARKETS,
  poisson,
  jointMatrix,
  sumWhere,
  blendObserved,
  estimateMatch,
  run
};

if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof globalThis !== "undefined") globalThis.TahminselPredictionEngine = api;
