"use strict";

// Walk-forward backtest: every fixture is scored only with rows dated before kickoff.
const fs = require("node:fs");
const path = require("node:path");
const Engine = require("./new-prediction-engine.js");
const Features = require("./build-match-features.js");

const root = path.resolve(__dirname, "..");
const input = path.join(root, "data", "latest.json");
const output = path.join(root, "data", "prediction-engine-backtest.json");

function outcome(row, market) {
  const h1 = row.homeHT;
  const a1 = row.awayHT;
  if (market === "total_goals_6_plus") {
    return row.homeGoals === null || row.awayGoals === null
      ? null : row.homeGoals + row.awayGoals >= 6;
  }
  if (h1 === null || a1 === null) return null;
  const h2 = row.homeGoals === null ? null : row.homeGoals - h1;
  const a2 = row.awayGoals === null ? null : row.awayGoals - a1;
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

function run() {
  if (!fs.existsSync(input)) {
    throw new Error("Girdi bulunamadı: data/latest.json");
  }
  const latest = JSON.parse(fs.readFileSync(input, "utf8"));
  const historyByLeague = latest.stats_history || {};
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

      for (const market of Engine.MARKETS) {
        const actual = outcome(target, market);
        if (actual === null) continue;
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
      }
      evaluated.push({
        leagueSlug,
        kickoff: new Date(target.dateMs).toISOString(),
        homeTeam: target.homeName,
        awayTeam: target.awayName,
        markets: prediction.markets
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
    source: "latest.stats_history",
    targetMatches: targetCount,
    estimatedMatches: estimatedCount,
    evaluatedPredictions: evaluated.length,
    markets: summary,
    predictions: evaluated
  };
  fs.writeFileSync(output, JSON.stringify(result, null, 2), "utf8");
  console.log("TAHMİNSEL BAĞIMSIZ MOTOR — GERİYE DÖNÜK TEST");
  console.log(JSON.stringify({
    version: result.version,
    targetMatches: targetCount,
    estimatedMatches: estimatedCount,
    markets: summary,
    output
  }, null, 2));
  return result;
}

if (require.main === module) run();

module.exports = { outcome, addScore, summarizeScores, run };
