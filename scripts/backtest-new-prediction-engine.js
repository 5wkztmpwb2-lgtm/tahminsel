"use strict";

// Walk-forward backtest: every fixture is scored only with rows dated before kickoff.
const fs = require("node:fs");
const path = require("node:path");
const Engine = require("./new-prediction-engine.js");
const Features = require("./build-match-features.js");

const root = path.resolve(__dirname, "..");
const input = path.join(root, "data", "latest.json");
const archiveInput = path.join(root, "data", "match-archive.json");
const output = path.join(root, "data", "prediction-engine-backtest.json");

function outcome(row, market) {
  const h1 = row.homeHT;
  const a1 = row.awayHT;
  if (market === "total_goals_6_plus") {
    return row.homeGoals === null || row.awayGoals === null
      ? null : row.homeGoals + row.awayGoals >= 6;
  }
  if (market === "total_corners_9_plus" || market === "total_corners_10_plus" || market === "total_corners_12_plus") {
    if (!Number.isFinite(row.homeCorners) || !Number.isFinite(row.awayCorners)) return null;
    const threshold = market === "total_corners_9_plus" ? 9 :
      market === "total_corners_10_plus" ? 10 : 12;
    return row.homeCorners + row.awayCorners >= threshold;
  }
  if (market === "total_corners_h1_5_plus" || market === "total_corners_h1_7_plus") {
    if (!Number.isFinite(row.homeCorners1H) || !Number.isFinite(row.awayCorners1H)) return null;
    const threshold = market === "total_corners_h1_5_plus" ? 5 : 7;
    return row.homeCorners1H + row.awayCorners1H >= threshold;
  }
  if (market === "total_corners_h2_5_plus" || market === "total_corners_h2_7_plus") {
    if (!Number.isFinite(row.homeCorners2H) || !Number.isFinite(row.awayCorners2H)) return null;
    const threshold = market === "total_corners_h2_5_plus" ? 5 : 7;
    return row.homeCorners2H + row.awayCorners2H >= threshold;
  }
  if (market === "total_yellow_cards_4_plus" || market === "total_yellow_cards_5_plus") {
    if (!Number.isFinite(row.homeYellow) || !Number.isFinite(row.awayYellow)) return null;
    const threshold = market === "total_yellow_cards_4_plus" ? 4 : 5;
    return row.homeYellow + row.awayYellow >= threshold;
  }
  if (market === "total_red_cards_1_plus") {
    if (!Number.isFinite(row.homeRed) || !Number.isFinite(row.awayRed)) return null;
    return row.homeRed + row.awayRed >= 1;
  }
  if (market === "total_shots_20_plus" || market === "total_shots_22_plus") {
    if (!Number.isFinite(row.homeShots) || !Number.isFinite(row.awayShots)) return null;
    const threshold = market === "total_shots_20_plus" ? 20 : 22;
    return row.homeShots + row.awayShots >= threshold;
  }
  if (market === "total_shots_on_target_8_plus") {
    if (!Number.isFinite(row.homeTarget) || !Number.isFinite(row.awayTarget)) return null;
    return row.homeTarget + row.awayTarget >= 8;
  }
  if (market === "total_fouls_23_plus" || market === "total_fouls_25_plus") {
    if (!Number.isFinite(row.homeFouls) || !Number.isFinite(row.awayFouls)) return null;
    const threshold = market === "total_fouls_23_plus" ? 23 : 25;
    return row.homeFouls + row.awayFouls >= threshold;
  }
  if (market === "total_offsides_3_plus" || market === "total_offsides_4_plus") {
    if (!Number.isFinite(row.homeOffsides) || !Number.isFinite(row.awayOffsides)) return null;
    const threshold = market === "total_offsides_3_plus" ? 3 : 4;
    return row.homeOffsides + row.awayOffsides >= threshold;
  }
  if (market === "total_throw_ins_35_plus" || market === "total_throw_ins_40_plus") {
    if (!Number.isFinite(row.homeThrowIns) || !Number.isFinite(row.awayThrowIns)) return null;
    const threshold = market === "total_throw_ins_35_plus" ? 35 : 40;
    return row.homeThrowIns + row.awayThrowIns >= threshold;
  }
  if (market === "total_goal_kicks_20_plus" || market === "total_goal_kicks_22_plus") {
    if (!Number.isFinite(row.homeGoalKicks) || !Number.isFinite(row.awayGoalKicks)) return null;
    const threshold = market === "total_goal_kicks_20_plus" ? 20 : 22;
    return row.homeGoalKicks + row.awayGoalKicks >= threshold;
  }
  if (h1 === null || a1 === null) return null;
  const h2 = row.homeGoals === null ? null : row.homeGoals - h1;
  const a2 = row.awayGoals === null ? null : row.awayGoals - a1;
  if (market === "total_goals_h1_1_plus") return h1 + a1 >= 1;
  if (market === "total_goals_h1_2_plus") return h1 + a1 >= 2;
  if (market === "total_goals_h1_3_plus") return h1 + a1 >= 3;
  if (market === "total_goals_h2_1_plus") return h2 > 0 || a2 > 0;
  if (market === "total_goals_h2_2_plus") return h2 + a2 >= 2;
  if (market === "total_goals_h2_3_plus") return h2 + a2 >= 3;
  if (market === "home_scores_h2") return h2 > 0;
  if (market === "away_scores_h2") return a2 > 0;
  if (market === "btts_h1") return h1 > 0 && a1 > 0;
  if (market === "btts_h2") return h2 > 0 && a2 > 0;
  if (market === "both_halves_btts") return h1 > 0 && a1 > 0 && h2 > 0 && a2 > 0;
  if (market === "home_scores_h1") return h1 > 0;
  if (market === "away_scores_h1") return a1 > 0;
  return null;
}

function scoreAccumulator() {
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

function addScore(acc, probability, actual, baselineProbability) {
  const p = Math.max(0.000001, Math.min(0.999999, probability));
  const y = actual ? 1 : 0;
  const predicted = p >= 0.5;
  acc.n++;
  acc.brier += (p - y) ** 2;
  acc.logLoss += -(y * Math.log(p) + (1 - y) * Math.log(1 - p));
  acc.probabilitySum += p;
  if (actual) acc.positives++;
  if (predicted && actual) acc.truePositives++;
  if (predicted && !actual) acc.falsePositives++;
  if (!predicted && actual) acc.falseNegatives++;
  if (predicted === actual) acc.correct++;

  const binIndex = Math.min(9, Math.floor(p * 10));
  const bin = acc.calibration[binIndex];
  bin.samples++;
  bin.probabilitySum += p;
  bin.positives += y;

  if (Number.isFinite(baselineProbability)) {
    const bp = Math.max(0.000001, Math.min(0.999999, baselineProbability));
    acc.baselineBrier += (bp - y) ** 2;
    acc.baselineProbabilitySum += bp;
    acc.baselineN++;
  }
}

function summarizeScores(acc) {
  if (!acc.n) return { samples: 0 };
  const precisionDenominator = acc.truePositives + acc.falsePositives;
  const recallDenominator = acc.truePositives + acc.falseNegatives;
  const modelBrier = acc.brier / acc.n;
  const baselineBrier = acc.baselineN ? acc.baselineBrier / acc.baselineN : null;
  return {
    samples: acc.n,
    observedEventRate: Number((100 * acc.positives / acc.n).toFixed(2)),
    meanModelProbability: Number((100 * acc.probabilitySum / acc.n).toFixed(2)),
    meanLeagueBaselineProbability: acc.baselineN
      ? Number((100 * acc.baselineProbabilitySum / acc.baselineN).toFixed(2)) : null,
    brierScore: Number(modelBrier.toFixed(4)),
    logLoss: Number((acc.logLoss / acc.n).toFixed(4)),
    brierSkillVsLeagueBaseline: baselineBrier !== null && baselineBrier > 0
      ? Number((1 - modelBrier / baselineBrier).toFixed(4)) : null,
    accuracyAt50Percent: Number((100 * acc.correct / acc.n).toFixed(2)),
    precisionAt50Percent: precisionDenominator
      ? Number((100 * acc.truePositives / precisionDenominator).toFixed(2)) : null,
    recallAt50Percent: recallDenominator
      ? Number((100 * acc.truePositives / recallDenominator).toFixed(2)) : null,
    calibrationBins: acc.calibration.filter(bin => bin.samples > 0).map(bin => ({
      range: (bin.lower * 100) + "-" + (bin.upper * 100) + "%",
      samples: bin.samples,
      meanPredictedProbability: Number((100 * bin.probabilitySum / bin.samples).toFixed(2)),
      observedEventRate: Number((100 * bin.positives / bin.samples).toFixed(2))
    })),
    leagueBaselineBrier: baselineBrier === null ? null : Number(baselineBrier.toFixed(4)),
    baselineSamples: acc.baselineN
  };
}

function sigmoid(value) {
  if (value >= 0) {
    const z = Math.exp(-value);
    return 1 / (1 + z);
  }
  const z = Math.exp(value);
  return z / (1 + z);
}

function probabilityLogit(value) {
  const p = Math.max(0.0001, Math.min(0.9999, value));
  return Math.log(p / (1 - p));
}

// Fit only on the earlier chronological slice; the later slice remains untouched.
function fitPlatt(rows, market) {
  const usable = rows.filter(row =>
    Number.isFinite(row.markets?.[market]) &&
    typeof row.actuals?.[market] === "boolean"
  );
  if (usable.length < 100) {
    return { slope: 1, intercept: 0, samples: usable.length, fitted: false };
  }
  let slope = 1;
  let intercept = 0;
  for (let iteration = 0; iteration < 1200; iteration++) {
    let gradientSlope = 0;
    let gradientIntercept = 0;
    for (const row of usable) {
      const x = probabilityLogit(row.markets[market] / 100);
      const y = row.actuals[market] ? 1 : 0;
      const error = sigmoid(slope * x + intercept) - y;
      gradientSlope += error * x;
      gradientIntercept += error;
    }
    gradientSlope = gradientSlope / usable.length + 0.02 * (slope - 1);
    gradientIntercept /= usable.length;
    slope = Math.max(0, Math.min(3, slope - 0.04 * gradientSlope));
    intercept = Math.max(-4, Math.min(4, intercept - 0.04 * gradientIntercept));
  }
  return {
    slope: Number(slope.toFixed(5)),
    intercept: Number(intercept.toFixed(5)),
    samples: usable.length,
    fitted: true
  };
}

function evaluateCalibrated(rows, market, calibration) {
  const usable = rows.filter(row =>
    Number.isFinite(row.markets?.[market]) &&
    typeof row.actuals?.[market] === "boolean"
  );
  if (!usable.length) return { samples: 0 };
  let brier = 0;
  let logLoss = 0;
  let probabilitySum = 0;
  let positives = 0;
  let baselineBrier = 0;
  let baselineN = 0;
  const bins = Array.from({ length: 10 }, (_, index) => ({
    lower: index / 10, upper: (index + 1) / 10,
    samples: 0, probabilitySum: 0, positives: 0
  }));
  for (const row of usable) {
    const raw = Math.max(0.000001, Math.min(0.999999, row.markets[market] / 100));
    const p = Math.max(0.000001, Math.min(0.999999,
      sigmoid(calibration.slope * probabilityLogit(raw) + calibration.intercept)));
    const y = row.actuals[market] ? 1 : 0;
    brier += (p - y) ** 2;
    logLoss += -(y * Math.log(p) + (1 - y) * Math.log(1 - p));
    probabilitySum += p;
    if (y) positives++;
    const bin = bins[Math.min(9, Math.floor(p * 10))];
    bin.samples++;
    bin.probabilitySum += p;
    bin.positives += y;
    const baseline = row.baselineProbabilities?.[market];
    if (Number.isFinite(baseline)) {
      baselineBrier += (Math.max(0.000001, Math.min(0.999999, baseline)) - y) ** 2;
      baselineN++;
    }
  }
  const meanBrier = brier / usable.length;
  const baselineMean = baselineN ? baselineBrier / baselineN : null;
  return {
    samples: usable.length,
    observedEventRate: Number((100 * positives / usable.length).toFixed(2)),
    meanCalibratedProbability: Number((100 * probabilitySum / usable.length).toFixed(2)),
    brierScore: Number(meanBrier.toFixed(4)),
    logLoss: Number((logLoss / usable.length).toFixed(4)),
    leagueBaselineBrier: baselineMean === null ? null : Number(baselineMean.toFixed(4)),
    brierSkillVsLeagueBaseline: baselineMean !== null && baselineMean > 0
      ? Number((1 - meanBrier / baselineMean).toFixed(4)) : null,
    calibrationBins: bins.filter(bin => bin.samples > 0).map(bin => ({
      range: (bin.lower * 100) + "-" + (bin.upper * 100) + "%",
      samples: bin.samples,
      meanPredictedProbability: Number((100 * bin.probabilitySum / bin.samples).toFixed(2)),
      observedEventRate: Number((100 * bin.positives / bin.samples).toFixed(2))
    }))
  };
}

function temporalValidation(predictions, markets) {
  const ordered = predictions.slice().sort((a, b) =>
    Date.parse(a.kickoff) - Date.parse(b.kickoff)
  );
  // Keep every fixture from the same calendar day on the same side of the
  // calibration boundary; splitting individual matches can leak same-day results.
  const days = [...new Set(ordered.map(row => String(row.kickoff || "").slice(0, 10)))]
    .filter(day => /^\d{4}-\d{2}-\d{2}$/.test(day))
    .sort();
  const splitDayIndex = Math.max(1, Math.min(days.length - 1, Math.floor(days.length * 0.7)));
  const validationStartDay = days[splitDayIndex] || null;
  const training = validationStartDay
    ? ordered.filter(row => String(row.kickoff || "").slice(0, 10) < validationStartDay)
    : [];
  const validation = validationStartDay
    ? ordered.filter(row => String(row.kickoff || "").slice(0, 10) >= validationStartDay)
    : [];
  const results = {};
  for (const market of markets) {
    const calibration = fitPlatt(training, market);
    results[market] = {
      calibration,
      raw: evaluateCalibrated(validation, market, { slope: 1, intercept: 0 }),
      calibrated: evaluateCalibrated(validation, market, calibration)
    };
  }
  return {
    method: "Chronological 70/30 split; Platt calibration is fit only on the first 70%",
    trainingDays: training.length ? new Set(training.map(row => String(row.kickoff).slice(0, 10))).size : 0,
    validationDays: validation.length ? new Set(validation.map(row => String(row.kickoff).slice(0, 10))).size : 0,
    trainingFixtures: training.length,
    validationFixtures: validation.length,
    trainingEnd: training.length ? training[training.length - 1].kickoff : null,
    validationStart: validation.length ? validation[0].kickoff : null,
    markets: results
  };
}

function leagueBreakdown(predictions, markets) {
  const leagues = [...new Set(predictions.map(row => row.leagueSlug))].sort();
  return Object.fromEntries(leagues.map(league => {
    const rows = predictions.filter(row => row.leagueSlug === league);
    const marketSummary = {};
    for (const market of markets) {
      const acc = scoreAccumulator();
      for (const row of rows) {
        if (typeof row.actuals?.[market] !== "boolean" ||
            !Number.isFinite(row.markets?.[market])) continue;
        addScore(acc, row.markets[market] / 100, row.actuals[market],
          row.baselineProbabilities?.[market]);
      }
      marketSummary[market] = summarizeScores(acc);
    }
    return [league, { fixtures: rows.length, markets: marketSummary }];
  }));
}


function archiveRowsByLeague(archive) {
  const grouped = {};
  for (const item of archive?.matches || []) {
    const status = String(item.status || "").toLowerCase();
    if (!item.completed || status.includes("postponed") || status.includes("cancelled") ||
        status.includes("canceled") || status.includes("abandoned") ||
        !item.leagueSlug || !item.home || !item.away ||
        item.homeScore === null || item.homeScore === undefined ||
        item.awayScore === null || item.awayScore === undefined) continue;
    const teams = item.statistics?.teamStatistics || [];
    const homeStats = teams.find(team => Features.normalizeTeam(team.team) === Features.normalizeTeam(item.home));
    const awayStats = teams.find(team => Features.normalizeTeam(team.team) === Features.normalizeTeam(item.away));
    const statValue = (team, ...names) => {
      const stat = (team?.statistics || []).find(value => names.includes(value.name));
      return stat ? Number(String(stat.displayValue ?? stat.value ?? "").replace(",", ".")) : null;
    };
    const row = {
      date: item.date, home: item.home, away: item.away,
      ft_home: item.homeScore, ft_away: item.awayScore,
      ht_home: item.halfTimeHomeScore ?? item.htHomeScore ?? null,
      ht_away: item.halfTimeAwayScore ?? item.htAwayScore ?? null,
      home_shots: statValue(homeStats, "totalShots"), away_shots: statValue(awayStats, "totalShots"),
      home_target: statValue(homeStats, "shotsOnTarget"), away_target: statValue(awayStats, "shotsOnTarget"),
      home_fouls: statValue(homeStats, "foulsCommitted"), away_fouls: statValue(awayStats, "foulsCommitted"),
      home_corners: statValue(homeStats, "wonCorners"), away_corners: statValue(awayStats, "wonCorners"),
      home_yellow: statValue(homeStats, "yellowCards"), away_yellow: statValue(awayStats, "yellowCards"),
      home_red: statValue(homeStats, "redCards"), away_red: statValue(awayStats, "redCards"),
      home_offsides: statValue(homeStats, "offsides", "totalOffsides"),
      away_offsides: statValue(awayStats, "offsides", "totalOffsides"),
      home_throw_ins: statValue(homeStats, "throwIns", "totalThrowIns"),
      away_throw_ins: statValue(awayStats, "throwIns", "totalThrowIns"),
      home_goal_kicks: statValue(homeStats, "goalKicks", "totalGoalKicks"),
      away_goal_kicks: statValue(awayStats, "goalKicks", "totalGoalKicks")
    };
    (grouped[item.leagueSlug] ||= []).push(row);
  }
  return grouped;
}

function mergeHistoryRows(history, archive) {
  const merged = {};
  const archived = archiveRowsByLeague(archive);
  const leagues = new Set([...Object.keys(history || {}), ...Object.keys(archived)]);
  for (const league of leagues) {
    const rows = [...(Array.isArray(history?.[league]) ? history[league] : []),
      ...(archived[league] || [])];
    const deduped = new Map();
    for (const row of rows) {
      const date = String(row.date || "").slice(0, 10);
      const key = [date, Features.normalizeTeam(row.home), Features.normalizeTeam(row.away)].join("|");
      if (!date || !row.home || !row.away) continue;
      const quality = value => Object.values(Features.metricRow(value))
        .filter(item => item !== null && item !== undefined && Number.isFinite(item)).length;
      const old = deduped.get(key);
      if (!old || quality(row) > quality(old)) deduped.set(key, row);
    }
    merged[league] = [...deduped.values()];
  }
  return merged;
}

function run() {
  if (!fs.existsSync(input)) {
    throw new Error("Girdi bulunamadı: data/latest.json");
  }
  const latest = JSON.parse(fs.readFileSync(input, "utf8"));
  const archive = fs.existsSync(archiveInput)
    ? JSON.parse(fs.readFileSync(archiveInput, "utf8")) : { matches: [] };
  const historyByLeague = mergeHistoryRows(latest.stats_history || {}, archive);
  const accumulators = Object.fromEntries(Engine.MARKETS.map(key => [key, scoreAccumulator()]));
  const evaluated = [];
  let targetCount = 0;
  let estimatedCount = 0;

  for (const [leagueSlug, sourceRows] of Object.entries(historyByLeague)) {
    if (!Array.isArray(sourceRows) || sourceRows.length < 2) continue;
    const rows = sourceRows.map(Features.metricRow)
      .filter(row => Number.isFinite(row.dateMs) && row.home && row.away &&
        row.homeGoals !== null && row.awayGoals !== null)
      .sort((a, b) => a.dateMs - b.dateMs);
    if (rows.length < 2) continue;

    const index = Features.buildTeamIndex(sourceRows);
    for (const target of rows) {
      targetCount++;
      const home = Features.teamProfile(index, target.homeName, target.dateMs, "home");
      const away = Features.teamProfile(index, target.awayName, target.dateMs, "away");
      const priorRows = rows.filter(row => row.dateMs < target.dateMs);
      const leagueBaseline = Features.buildLeagueBaseline(sourceRows, target.dateMs);
      const feature = {
        matchId: leagueSlug + ":" + target.dateMs + ":" + target.home + ":" + target.away,
        leagueSlug,
        kickoff: new Date(target.dateMs).toISOString(),
        dataCutoff: new Date(target.dateMs).toISOString(),
        homeTeam: target.homeName,
        awayTeam: target.awayName,
        home,
        away,
        leagueBaseline
      };
      const prediction = Engine.estimateMatch(feature);
      if (prediction.status !== "estimated") continue;
      estimatedCount++;

      const actuals = {};
      const baselineProbabilities = {};
      for (const market of Engine.MARKETS) {
        const actual = outcome(target, market);
        if (actual === null || !Number.isFinite(prediction.markets[market])) continue;
        const priorOutcomes = priorRows.map(row => outcome(row, market))
          .filter(value => typeof value === "boolean");
        const baselineProbability = priorOutcomes.length
          ? priorOutcomes.filter(Boolean).length / priorOutcomes.length : null;
        addScore(
          accumulators[market],
          prediction.markets[market] / 100,
          actual,
          baselineProbability
        );
        actuals[market] = actual;
        baselineProbabilities[market] = baselineProbability;
      }
      evaluated.push({
        leagueSlug,
        kickoff: new Date(target.dateMs).toISOString(),
        homeTeam: target.homeName,
        awayTeam: target.awayName,
        markets: prediction.markets,
        actuals,
        baselineProbabilities
      });
    }
  }

  const summary = Object.fromEntries(
    Engine.MARKETS.map(key => [key, summarizeScores(accumulators[key])])
  );
  const result = {
    engine: "Tahminsel Independent Goal Engine",
    version: Engine.VERSION,
    method: "Chronological walk-forward; only records strictly earlier than kickoff are used",
    source: "latest.stats_history + completed match-archive (deduplicated)",
    archiveMatchesIncluded: Object.values(archiveRowsByLeague(archive)).reduce((sum, rows) => sum + rows.length, 0),
    targetMatches: targetCount,
    estimatedMatches: estimatedCount,
    evaluatedPredictions: evaluated.length,
    markets: summary,
    temporalValidation: temporalValidation(evaluated, Engine.MARKETS),
    leagueBreakdown: leagueBreakdown(evaluated, Engine.MARKETS),
    predictions: evaluated
  };
  fs.writeFileSync(output, JSON.stringify(result, null, 2), "utf8");
  console.log("TAHMİNSEL BAĞIMSIZ MOTOR — GERİYE DÖNÜK TEST");
  console.log(JSON.stringify({
    version: result.version,
    targetMatches: targetCount,
    estimatedMatches: estimatedCount,
    markets: summary,
    temporalValidation: result.temporalValidation,
    leagueCount: Object.keys(result.leagueBreakdown).length,
    output
  }, null, 2));
  return result;
}

if (require.main === module) run();

module.exports = {
  outcome,
  addScore,
  summarizeScores,
  fitPlatt,
  evaluateCalibrated,
  temporalValidation,
  leagueBreakdown,
  archiveRowsByLeague,
  mergeHistoryRows,
  run
};
