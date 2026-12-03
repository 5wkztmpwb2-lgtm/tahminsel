"use strict";

const fs = require("node:fs");
const path = require("node:path");
const Engine = require("./prediction-engine-v3.js");

const DATA_PATH = path.join(process.cwd(), "data", "latest.json");
const source = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
const leagueHistory = source.stats_history || {};

function hasNumericFields(row, fields) {
  return fields.every(field => row[field] !== null && row[field] !== undefined &&
    row[field] !== "" && Number.isFinite(Number(row[field])));
}

// Null and empty strings are missing observations, not numeric zero.
// Keep this guard close to the backtest so every market uses the same rule.
const assert = require("node:assert/strict");
assert.equal(hasNumericFields({ a: null }, ["a"]), false);
assert.equal(hasNumericFields({ a: "" }, ["a"]), false);
assert.equal(hasNumericFields({ a: 0 }, ["a"]), true);

const definitions = [
  {
    key: "full_time_over_2_5",
    market: { name: "Toplam Gol", market_key: "totals", point: 2.5, outcomes: [{ name: "Üst 2.5" }, { name: "Alt 2.5" }] },
    outcomes: ["Üst 2.5", "Alt 2.5"],
    truth: r => Number(r.ft_home) + Number(r.ft_away) > 2.5,
    valid: r => hasNumericFields(r, ["ft_home", "ft_away"])
  },
  {
    key: "btts",
    market: { name: "Karşılıklı Gol", market_key: "btts", outcomes: [{ name: "Var" }, { name: "Yok" }] },
    outcomes: ["Var", "Yok"],
    truth: r => Number(r.ft_home) > 0 && Number(r.ft_away) > 0,
    valid: r => hasNumericFields(r, ["ft_home", "ft_away"])
  },
  {
    key: "first_half_btts",
    market: { name: "İlk Yarı Karşılıklı Gol", market_key: "btts_h1", outcomes: [{ name: "Var" }, { name: "Yok" }] },
    outcomes: ["Var", "Yok"],
    truth: r => Number(r.ht_home) > 0 && Number(r.ht_away) > 0,
    valid: r => hasNumericFields(r, ["ht_home", "ht_away"])
  },
  {
    key: "both_halves_btts",
    market: { name: "Her İki Yarı Karşılıklı Gol", market_key: "both_halves_btts", outcomes: [{ name: "Var/Var" }, { name: "Var/Yok" }, { name: "Yok/Var" }, { name: "Yok/Yok" }] },
    outcomes: ["Var/Var", "Var/Yok", "Yok/Var", "Yok/Yok"],
    truth: r => {
      const first = Number(r.ht_home) > 0 && Number(r.ht_away) > 0;
      const second = Number(r.ft_home) - Number(r.ht_home) > 0 && Number(r.ft_away) - Number(r.ht_away) > 0;
      return first ? (second ? 0 : 1) : (second ? 2 : 3);
    },
    valid: r => hasNumericFields(r, ["ft_home", "ft_away", "ht_home", "ht_away"])
  },
  {
    key: "six_plus_goals",
    market: { name: "6+ Gol", market_key: "total_goals_6_plus", outcomes: [{ name: "6+" }] },
    outcomes: ["6+"],
    truth: r => Number(r.ft_home) + Number(r.ft_away) >= 6 ? 1 : 0,
    valid: r => hasNumericFields(r, ["ft_home", "ft_away"])
  },
  {
    key: "first_half_home_goal",
    market: { name: "İlk Yarı Ev Sahibi Gol", market_key: "first_half_home_goal", outcomes: [{ name: "Var" }, { name: "Yok" }] },
    outcomes: ["Var", "Yok"],
    truth: r => Number(r.ht_home) > 0,
    valid: r => hasNumericFields(r, ["ht_home"])
  },
  {
    key: "first_half_away_goal",
    market: { name: "İlk Yarı Deplasman Gol", market_key: "first_half_away_goal", outcomes: [{ name: "Var" }, { name: "Yok" }] },
    outcomes: ["Var", "Yok"],
    truth: r => Number(r.ht_away) > 0,
    valid: r => hasNumericFields(r, ["ht_away"])
  },
  {
    key: "first_half_other_score",
    market: {
      name: "İlk Yarı Doğru Skor", market_key: "correct_score_h1",
      outcomes: [{ name: "1-0" }, { name: "0-0" }, { name: "Diğer" }]
    },
    outcomes: ["1-0", "0-0", "Diğer"],
    truth: r => Number(r.ht_home) === 1 && Number(r.ht_away) === 0 ? 0 :
      Number(r.ht_home) === 0 && Number(r.ht_away) === 0 ? 1 : 2,
    valid: r => hasNumericFields(r, ["ht_home", "ht_away"])
  },
  {
    key: "half_time_full_time",
    market: {
      name: "İlk Yarı / Maç Sonucu", market_key: "halftime_fulltime",
      outcomes: ["1/1", "1/X", "1/2", "X/1", "X/X", "X/2", "2/1", "2/X", "2/2"].map(name => ({ name }))
    },
    outcomes: ["1/1", "1/X", "1/2", "X/1", "X/X", "X/2", "2/1", "2/X", "2/2"],
    truth: r => {
      const side = (h, a) => h > a ? "1" : h < a ? "2" : "X";
      return ["1/1", "1/X", "1/2", "X/1", "X/X", "X/2", "2/1", "2/X", "2/2"].indexOf(
        side(Number(r.ht_home), Number(r.ht_away)) + "/" + side(Number(r.ft_home), Number(r.ft_away))
      );
    },
    valid: r => hasNumericFields(r, ["ft_home", "ft_away", "ht_home", "ht_away"])
  },
  {
    key: "corners_over_9_5",
    market: { name: "Toplam Korner", market_key: "alternate_totals_corners", point: 9.5, outcomes: [{ name: "Üst 9.5" }, { name: "Alt 9.5" }] },
    outcomes: ["Üst 9.5", "Alt 9.5"],
    truth: r => Number(r.home_corners) + Number(r.away_corners) > 9.5,
    valid: r => hasNumericFields(r, ["home_corners", "away_corners"])
  },
  {
    key: "yellow_cards_over_3_5",
    market: { name: "Toplam Sarı Kart", market_key: "alternate_totals_yellow_cards", point: 3.5, outcomes: [{ name: "Üst 3.5" }, { name: "Alt 3.5" }] },
    outcomes: ["Üst 3.5", "Alt 3.5"],
    truth: r => Number(r.home_yellow) + Number(r.away_yellow) > 3.5,
    valid: r => hasNumericFields(r, ["home_yellow", "away_yellow"])
  },
  {
    key: "shots_over_20_5",
    market: { name: "Toplam Şut", market_key: "alternate_totals_shots", point: 20.5, outcomes: [{ name: "Üst 20.5" }, { name: "Alt 20.5" }] },
    outcomes: ["Üst 20.5", "Alt 20.5"],
    truth: r => Number(r.home_shots) + Number(r.away_shots) > 20.5,
    valid: r => hasNumericFields(r, ["home_shots", "away_shots"])
  },
  {
    key: "shots_on_target_over_7_5",
    market: { name: "İsabetli Şut", market_key: "alternate_totals_shots_on_target", point: 7.5, outcomes: [{ name: "Üst 7.5" }, { name: "Alt 7.5" }] },
    outcomes: ["Üst 7.5", "Alt 7.5"],
    truth: r => Number(r.home_target) + Number(r.away_target) > 7.5,
    valid: r => hasNumericFields(r, ["home_target", "away_target"])
  },
  {
    key: "fouls_over_24_5",
    market: { name: "Toplam Faul", market_key: "alternate_totals_fouls", point: 24.5, outcomes: [{ name: "Üst 24.5" }, { name: "Alt 24.5" }] },
    outcomes: ["Üst 24.5", "Alt 24.5"],
    truth: r => Number(r.home_fouls) + Number(r.away_fouls) > 24.5,
    valid: r => hasNumericFields(r, ["home_fouls", "away_fouls"])
  },
  {
    key: "first_half_corners_over_2_5",
    market: { name: "İlk Yarı Korner", market_key: "first_half_corners", point: 2.5, outcomes: [{ name: "Üst 2.5" }, { name: "Alt 2.5" }] },
    outcomes: ["Üst 2.5", "Alt 2.5"],
    truth: r => Number(r.home_corners_1h) + Number(r.away_corners_1h) > 2.5,
    valid: r => hasNumericFields(r, ["home_corners_1h", "away_corners_1h"])
  },
  {
    key: "second_half_corners_over_6_5",
    market: { name: "İkinci Yarı Korner", market_key: "second_half_corners", point: 6.5, outcomes: [{ name: "Üst 6.5" }, { name: "Alt 6.5" }] },
    outcomes: ["Üst 6.5", "Alt 6.5"],
    truth: r => Number(r.home_corners_2h) + Number(r.away_corners_2h) > 6.5,
    valid: r => hasNumericFields(r, ["home_corners_2h", "away_corners_2h"])
  },
  {
    key: "offsides_over_3_5",
    market: { name: "Toplam Ofsayt", market_key: "alternate_totals_offsides", point: 3.5, outcomes: [{ name: "Üst 3.5" }, { name: "Alt 3.5" }] },
    outcomes: ["Üst 3.5", "Alt 3.5"],
    truth: r => Number(r.home_offsides) + Number(r.away_offsides) > 3.5,
    valid: r => hasNumericFields(r, ["home_offsides", "away_offsides"])
  },
  {
    key: "red_cards_over_0_5",
    market: { name: "Toplam Kırmızı Kart", market_key: "alternate_totals_red_cards", point: 0.5, outcomes: [{ name: "Üst 0.5" }, { name: "Alt 0.5" }] },
    outcomes: ["Üst 0.5", "Alt 0.5"],
    truth: r => Number(r.home_red) + Number(r.away_red) > 0.5,
    valid: r => hasNumericFields(r, ["home_red", "away_red"])
  }
];

function dateOf(row) { return String(row.date || "").slice(0, 10); }
function cleanRows(rows) {
  // Keep stat-only rows as well as scored matches. Each market's valid() guard
  // decides whether its own target observation is complete.
  return rows.filter(row => row && row.home && row.away && dateOf(row) &&
    Number.isFinite(Date.parse(dateOf(row))));
}
function baseline(rows, def) {
  const eligible = rows.filter(def.valid);
  if (!eligible.length) return null;
  if (def.outcomes.length === 1) {
    return [eligible.filter(row => Number(def.truth(row)) === 1).length / eligible.length];
  }
  if (def.outcomes.length === 2) {
    // Binary targets may be represented as booleans or numeric 0/1.
    const yes = eligible.filter(row => def.truth(row) === true || Number(def.truth(row)) === 1).length / eligible.length;
    return [yes, 1 - yes];
  }
  const counts = Array(def.outcomes.length).fill(0);
  eligible.forEach(row => { const value = def.truth(row); if (Number.isInteger(value) && value >= 0 && value < counts.length) counts[value]++; });
  const total = counts.reduce((a, b) => a + b, 0);
  return total ? counts.map(v => v / total) : null;
}
function brier(probabilities, truth) {
  if (!probabilities || probabilities.some(p => !Number.isFinite(p))) return null;
  if (probabilities.length === 1) return (probabilities[0] - Number(truth)) ** 2;
  const observedIndex = probabilities.length === 2
    ? ((truth === true || Number(truth) === 1) ? 0 : 1)
    : truth;
  return probabilities.reduce((sum, p, i) => sum + (p - (i === observedIndex ? 1 : 0)) ** 2, 0);
}
assert.deepEqual(
  baseline([{ result: 1 }, { result: 0 }, { result: 1 }, { result: 0 }], {
    outcomes: ["Var", "Yok"], valid: () => true, truth: row => row.result
  }),
  [0.5, 0.5],
  "Binary numeric 0/1 outcomes must be counted by the league baseline."
);
assert.ok(Math.abs(brier([0.8, 0.2], 1) - 0.08) < 1e-12,
  "Two-outcome Brier score must include both outcome probabilities.");

function readProbabilities(result, def) {
  const market = result.tabs.flatMap(tab => tab.markets).find(item => item.marketKey === def.market.market_key);
  if (!market) return null;
  const values = def.outcomes.map(name => {
    const item = market.outcomes.find(outcome => outcome.selection === name);
    return item && item.probability !== null ? item.probability / 100 : null;
  });
  if (values.some(value => value === null)) return null;
  // V3 marks a market incomplete when its outcome probabilities do not form
  // a coherent distribution. Never score those raw partial probabilities.
  const total = values.reduce((sum, value) => sum + value, 0);
  if (values.length > 1 && (total < 0.98 || total > 1.02)) return null;
  if (values.some(value => value < 0 || value > 1)) return null;
  return values;
}

const aggregate = Object.fromEntries(definitions.map(def => [def.key, {
  samples: 0, skipped: 0, brierSum: 0, baselineBrierSum: 0,
  observed: 0, predicted: 0, modelSamples: 0, leagueBaselineSamples: 0,
  calibration: Array.from({ length: 10 }, () => ({ samples: 0, predicted: 0, observed: 0 })),
  outcomeCalibration: def.outcomes.map(() =>
    Array.from({ length: 10 }, () => ({ samples: 0, predicted: 0, observed: 0 }))
  ),
  shrinkageBrierSums: { "0.25": 0, "0.5": 0, "0.75": 0, "0.85": 0, "0.9": 0, "0.95": 0 }
}]));
let targetMatches = 0;
let evaluatedMatches = 0;
const leagueSummaries = {};

for (const [league, rawRows] of Object.entries(leagueHistory)) {
  const rows = cleanRows(rawRows).sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  if (rows.length < 10) continue;
  leagueSummaries[league] = {
    historicalRows: rows.length,
    evaluatedTargets: 0,
    markets: Object.fromEntries(definitions.map(def => [def.key, {
      samples: 0, skipped: 0, modelBrierSum: 0, baselineBrierSum: 0
    }]))
  };
  for (const target of rows) {
    targetMatches++;
    const targetDate = dateOf(target);
    const prior = rows.filter(row => dateOf(row) < targetDate);
    if (prior.length < 4) continue;
    const match = { id: league + ":" + targetDate + ":" + target.home + ":" + target.away, home: target.home, away: target.away, date: targetDate };
    const markets = definitions.map(def => def.market);
    const result = Engine.analyze(match, prior, markets, Date.parse(targetDate + "T23:59:59Z"));
    evaluatedMatches++;
    leagueSummaries[league].evaluatedTargets++;
    for (const def of definitions) {
      const stat = aggregate[def.key];
      const leagueStat = leagueSummaries[league].markets[def.key];
      if (!def.valid(target)) { stat.skipped++; leagueStat.skipped++; continue; }
      const probabilities = readProbabilities(result, def);
      const truth = def.truth(target);
      if (!probabilities || (probabilities.length > 2 && (!Number.isInteger(truth) || truth < 0))) {
        stat.skipped++;
        leagueStat.skipped++;
        continue;
      }
      const modelScore = brier(probabilities, truth);
      const base = baseline(prior, def);
      const baseScore = base ? brier(base, truth) : null;
      if (modelScore === null || baseScore === null) {
        stat.skipped++; leagueStat.skipped++; continue;
      }
      // Compare shrinkage weights on exactly the same scored targets as the
      // model and league baseline. This avoids denominator drift from skipped rows.
      for (const weight of [0.25, 0.5, 0.75, 0.85, 0.9, 0.95]) {
        const blended = probabilities.map((p, index) => p * (1 - weight) + base[index] * weight);
        const blendedScore = brier(blended, truth);
        if (blendedScore !== null) stat.shrinkageBrierSums[String(weight)] += blendedScore;
      }
      leagueStat.samples++;
      leagueStat.modelBrierSum += modelScore;
      leagueStat.baselineBrierSum += baseScore;
      stat.samples++;
      stat.brierSum += modelScore;
      stat.baselineBrierSum += baseScore;
      stat.observed += def.outcomes.length === 1 ? truth : (def.outcomes.length === 2 ? Number(truth) : 0);
      stat.predicted += def.outcomes.length === 1 ? probabilities[0] : (def.outcomes.length === 2 ? probabilities[0] : 0);
      stat.modelSamples += result.historyMatches;
      stat.leagueBaselineSamples += prior.length;
      const firstOutcomeObserved = def.outcomes.length === 1
        ? Number(truth)
        : def.outcomes.length === 2
          ? Number(truth === true || Number(truth) === 1)
          : Number(truth === 0);
      const firstOutcomeProbability = probabilities[0];
      const calibrationIndex = Math.min(9, Math.floor(firstOutcomeProbability * 10));
      const calibrationBin = stat.calibration[calibrationIndex];
      calibrationBin.samples++;
      calibrationBin.predicted += firstOutcomeProbability;
      calibrationBin.observed += firstOutcomeObserved;
      def.outcomes.forEach((_, outcomeIndex) => {
        const probability = probabilities[outcomeIndex];
        const isPositive = truth === true || Number(truth) === 1;
        const observed = def.outcomes.length === 1
          ? Number(Boolean(truth))
          : def.outcomes.length === 2
            ? Number(outcomeIndex === 0 ? isPositive : !isPositive)
            : Number(truth === outcomeIndex);
        const binIndex = Math.min(9, Math.floor(probability * 10));
        const bin = stat.outcomeCalibration[outcomeIndex][binIndex];
        bin.samples++;
        bin.predicted += probability;
        bin.observed += observed;
      });
    }
  }
}
const markets = Object.fromEntries(Object.entries(aggregate).map(([key, s]) => {
  const modelBrier = s.samples ? s.brierSum / s.samples : null;
  const baselineBrier = s.samples ? s.baselineBrierSum / s.samples : null;
  return [key, {
    samples: s.samples,
    skipped: s.skipped,
    modelBrier: modelBrier === null ? null : Number(modelBrier.toFixed(5)),
    leagueBaselineBrier: baselineBrier === null ? null : Number(baselineBrier.toFixed(5)),
    brierSkill: modelBrier !== null && baselineBrier > 0 ? Number((1 - modelBrier / baselineBrier).toFixed(5)) : null,
    observedRate: s.samples && definitions.find(d => d.key === key).outcomes.length <= 2
      ? Number((s.observed / s.samples).toFixed(4)) : null,
    averagePredictedRate: s.samples && definitions.find(d => d.key === key).outcomes.length <= 2
      ? Number((s.predicted / s.samples).toFixed(4)) : null,
    averageModelHistory: s.samples ? Number((s.modelSamples / s.samples).toFixed(1)) : null,
    averageLeagueBaselineHistory: s.samples ? Number((s.leagueBaselineSamples / s.samples).toFixed(1)) : null,
    firstOutcomeCalibration: s.calibration.map((bin, index) => ({
      range: `${(index / 10).toFixed(1)}-${((index + 1) / 10).toFixed(1)}`,
      samples: bin.samples,
      averagePredicted: bin.samples ? Number((bin.predicted / bin.samples).toFixed(4)) : null,
      observedFrequency: bin.samples ? Number((bin.observed / bin.samples).toFixed(4)) : null
    })).filter(bin => bin.samples > 0),
    outcomeCalibration: s.outcomeCalibration.map((bins, outcomeIndex) => ({
      outcome: definitions.find(def => def.key === key).outcomes[outcomeIndex],
      bins: bins.map((bin, index) => ({
        range: `${(index / 10).toFixed(1)}-${((index + 1) / 10).toFixed(1)}`,
        samples: bin.samples,
        averagePredicted: bin.samples ? Number((bin.predicted / bin.samples).toFixed(4)) : null,
        observedFrequency: bin.samples ? Number((bin.observed / bin.samples).toFixed(4)) : null
      })).filter(bin => bin.samples > 0)
    })),
    shrinkageBrier: Object.fromEntries(Object.entries(s.shrinkageBrierSums).map(([weight, sum]) => [
      weight, s.samples ? Number((sum / s.samples).toFixed(5)) : null
    ]))
  }];
}));
for (const summary of Object.values(leagueSummaries)) {
  summary.markets = Object.fromEntries(Object.entries(summary.markets).map(([key, s]) => {
    const modelBrier = s.samples ? s.modelBrierSum / s.samples : null;
    const baselineBrier = s.samples ? s.baselineBrierSum / s.samples : null;
    return [key, {
      samples: s.samples,
      skipped: s.skipped,
      modelBrier: modelBrier === null ? null : Number(modelBrier.toFixed(5)),
      leagueBaselineBrier: baselineBrier === null ? null : Number(baselineBrier.toFixed(5)),
      brierSkill: modelBrier !== null && baselineBrier > 0
        ? Number((1 - modelBrier / baselineBrier).toFixed(5)) : null
    }];
  }));
}
const report = {
  engine: "Tahminsel Prediction Engine V3",
  engineVersion: Engine.VERSION,
  generatedAt: new Date().toISOString(),
  source: "data/latest.json -> stats_history",
  methodology: "Chronological walk-forward. For each target match, only earlier calendar dates in the same league are passed to V3. Same-day and future rows are excluded because the source has date-only timestamps. Includes outcome-level probability calibration bins for every market outcome.",
  sourceLeagues: Object.keys(leagueHistory).length,
  sourceRows: Object.values(leagueHistory).reduce((sum, rows) => sum + rows.length, 0),
  dataQuality: (() => {
    const allRows = Object.values(leagueHistory).flat();
    const statFields = ["home_corners", "away_corners", "home_shots", "away_shots",
      "home_target", "away_target", "home_fouls", "away_fouls", "home_yellow",
      "away_yellow", "home_red", "away_red", "home_offsides", "away_offsides"];
    return {
      scoredRows: allRows.filter(row => hasNumericFields(row, ["ft_home", "ft_away"])).length,
      statOnlyRows: allRows.filter(row =>
        !hasNumericFields(row, ["ft_home", "ft_away"]) && hasNumericFields(row, statFields)
      ).length,
      eligibleTargetsByMarket: Object.fromEntries(definitions.map(def => [
        def.key, allRows.filter(def.valid).length
      ]))
    };
  })(),
  targetMatches,
  evaluatedMatches,
  markets,
  leagues: leagueSummaries
};
console.log(JSON.stringify(report, null, 2));
