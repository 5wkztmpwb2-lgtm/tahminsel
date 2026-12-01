"use strict";

// Isolated, read-only walk-forward backtest for Tahminsel's goal markets.
// It never writes to production data files and never uses odds as model inputs.
const fs = require("node:fs");
const path = require("node:path");

const DATA_DIR = path.join(process.cwd(), "data");
const DEFAULT_MIN_SAMPLES = [1, 5];
const MARKETS = [
  { key: "btts_first_half", label: "İlk Yarı KG", fields: ["ht_home", "ht_away"] },
  { key: "btts_second_half", label: "İkinci Yarı KG", fields: ["sh_home", "sh_away"] },
  { key: "btts_full_time", label: "Maç Sonu KG", fields: ["ft_home", "ft_away"] }
];

function readJson(file, fallback) {
  const fullPath = path.join(DATA_DIR, file);
  return fs.existsSync(fullPath) ? JSON.parse(fs.readFileSync(fullPath, "utf8")) : fallback;
}
function number(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}
function dateMs(value) {
  if (!value) return NaN;
  const raw = String(value).trim();
  const dmy = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
  if (dmy) {
    let year = Number(dmy[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    return Date.UTC(year, Number(dmy[2]) - 1, Number(dmy[1]), 12);
  }
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : NaN;
}
function normalizeTeam(value) {
  return String(value || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");
}
function archiveRow(match) {
  const home = number(match.homeScore);
  const away = number(match.awayScore);
  const htHome = number(match.halfTimeHomeScore ?? match.htHomeScore);
  const htAway = number(match.halfTimeAwayScore ?? match.htAwayScore);
  if (home === null || away === null) return null;
  return {
    date: match.date, leagueSlug: match.leagueSlug || "archive",
    home: match.home, away: match.away,
    ft_home: home, ft_away: away, ht_home: htHome, ht_away: htAway,
    sh_home: htHome === null ? null : home - htHome,
    sh_away: htAway === null ? null : away - htAway
  };
}
function normalizeRow(row) {
  if (!row) return null;
  const ftHome = number(row.ft_home);
  const ftAway = number(row.ft_away);
  const htHome = number(row.ht_home);
  const htAway = number(row.ht_away);
  if (ftHome === null || ftAway === null || !row.home || !row.away) return null;
  return {
    ...row, dateMs: dateMs(row.date),
    ft_home: ftHome, ft_away: ftAway, ht_home: htHome, ht_away: htAway,
    sh_home: htHome === null ? null : ftHome - htHome,
    sh_away: htAway === null ? null : ftAway - htAway
  };
}
function dedupeRows(rows) {
  const map = new Map();
  for (const row of rows.filter(Boolean).filter(r => Number.isFinite(r.dateMs))) {
    const key = [row.dateMs, normalizeTeam(row.home), normalizeTeam(row.away)].join("|");
    const old = map.get(key);
    const quality = r => [r.ht_home, r.ht_away].every(v => v !== null) ? 1 : 0;
    if (!old || quality(row) > quality(old)) map.set(key, row);
  }
  return [...map.values()].sort((a, b) => a.dateMs - b.dateMs);
}
function weighted(values) {
  const valid = values.filter(Number.isFinite);
  if (!valid.length) return null;
  let total = 0, weightTotal = 0;
  valid.forEach((value, index) => {
    const weight = 1 + index / Math.max(1, valid.length - 1) * 0.75;
    total += value * weight;
    weightTotal += weight;
  });
  return total / weightTotal;
}
function average(values) {
  const valid = values.filter(Number.isFinite);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
}
function estimate(match, history, homeField, awayField) {
  const teamSide = (team, venue, forField, againstField) => {
    const games = history.filter(row =>
      venue === "home"
        ? normalizeTeam(row.home) === normalizeTeam(team)
        : normalizeTeam(row.away) === normalizeTeam(team)
    );
    const scored = games.map(row => row[forField]).filter(Number.isFinite);
    const conceded = games.map(row => row[againstField]).filter(Number.isFinite);
    return {
      scored: weighted(scored), conceded: weighted(conceded),
      samples: Math.min(scored.length, conceded.length)
    };
  };
  const home = teamSide(match.home, "home", homeField, awayField);
  const away = teamSide(match.away, "away", awayField, homeField);
  if (!home.samples || !away.samples ||
      home.scored === null || home.conceded === null ||
      away.scored === null || away.conceded === null) return null;
  const leagueHome = average(history.map(row => row[homeField]));
  const leagueAway = average(history.map(row => row[awayField]));
  if (leagueHome === null || leagueAway === null) return null;
  const shrink = (value, count, baseline) => (value * count + baseline * 5) / (count + 5);
  const homeAttack = shrink(home.scored, home.samples, leagueHome);
  const homeDefence = shrink(home.conceded, home.samples, leagueAway);
  const awayAttack = shrink(away.scored, away.samples, leagueAway);
  const awayDefence = shrink(away.conceded, away.samples, leagueHome);
  return {
    home: Math.max(0.01, (homeAttack + awayDefence) / 2),
    away: Math.max(0.01, (awayAttack + homeDefence) / 2),
    samples: Math.min(home.samples, away.samples)
  };
}
function bttsProbability(lambdaHome, lambdaAway) {
  return (1 - Math.exp(-lambdaHome)) * (1 - Math.exp(-lambdaAway));
}
function score(predictions) {
  if (!predictions.length) return {
    count: 0, accuracy: null, balancedAccuracy: null, precision: null,
    recall: null, specificity: null, positiveRate: null, predictedPositiveRate: null,
    brier: null, logLoss: null, alwaysNoAccuracy: null, baselineBrier: null
  };
  let tp = 0, tn = 0, fp = 0, fn = 0, brier = 0, logLoss = 0;
  for (const item of predictions) {
    const p = Math.max(1e-9, Math.min(1 - 1e-9, item.probability));
    const actual = item.actual ? 1 : 0;
    const selected = p >= 0.5;
    if (selected && actual) tp++;
    else if (selected && !actual) fp++;
    else if (!selected && actual) fn++;
    else tn++;
    brier += (p - actual) ** 2;
    logLoss -= actual ? Math.log(p) : Math.log(1 - p);
  }
  const count = predictions.length;
  const positives = tp + fn;
  const negatives = tn + fp;
  const recall = positives ? tp / positives : null;
  const specificity = negatives ? tn / negatives : null;
  const accuracy = (tp + tn) / count;
  const positiveRate = positives / count;
  return {
    count,
    accuracy: +(100 * accuracy).toFixed(2),
    balancedAccuracy: recall === null || specificity === null ? null :
      +(50 * (recall + specificity)).toFixed(2),
    precision: tp + fp ? +(100 * tp / (tp + fp)).toFixed(2) : null,
    recall: recall === null ? null : +(100 * recall).toFixed(2),
    specificity: specificity === null ? null : +(100 * specificity).toFixed(2),
    positiveRate: +(100 * positiveRate).toFixed(2),
    predictedPositiveRate: +(100 * (tp + fp) / count).toFixed(2),
    brier: +(brier / count).toFixed(5),
    logLoss: +(logLoss / count).toFixed(5),
    alwaysNoAccuracy: +(100 * negatives / count).toFixed(2),
    baselineBrier: +(positiveRate * (1 - positiveRate)).toFixed(5)
  };
}
function runBacktest(options = {}) {
  const latest = options.latest || readJson("latest.json", { stats_history: {} });
  const archive = options.archive || readJson("match-archive.json", { matches: [] });
  const minSamplesList = options.minSamplesList || DEFAULT_MIN_SAMPLES;
  const histories = new Map();
  for (const [leagueSlug, rows] of Object.entries(latest.stats_history || {})) {
    histories.set(leagueSlug, dedupeRows((Array.isArray(rows) ? rows : []).map(normalizeRow)));
  }
  for (const match of archive.matches || []) {
    const row = normalizeRow(archiveRow(match));
    if (!row) continue;
    const slug = row.leagueSlug;
    if (!histories.has(slug)) histories.set(slug, []);
    histories.get(slug).push(row);
  }
  for (const [slug, rows] of histories) histories.set(slug, dedupeRows(rows));

  const results = {};
  const coverage = { leagues: histories.size, historicalMatches: 0, duplicateSafe: true };
  for (const rows of histories.values()) coverage.historicalMatches += rows.length;

  for (const minSamples of minSamplesList) {
    const marketPredictions = Object.fromEntries(MARKETS.map(m => [m.key, []]));
    const leagueCounts = {};
    for (const [leagueSlug, rows] of histories) {
      leagueCounts[leagueSlug] = 0;
      for (let index = 0; index < rows.length; index++) {
        const match = rows[index];
        const prior = rows.slice(0, index).filter(row => row.dateMs < match.dateMs);
        if (!prior.length) continue;
        const kickoff = match.dateMs;
        // Same-day fixtures are excluded from each other's training history.
        const strictlyPrior = prior.filter(row => row.dateMs < kickoff);
        if (!strictlyPrior.length) continue;
        const full = estimate(match, strictlyPrior, "ft_home", "ft_away");
        const first = estimate(match, strictlyPrior, "ht_home", "ht_away");
        const secondRows = strictlyPrior.filter(row => row.sh_home !== null && row.sh_away !== null);
        const second = estimate(match, secondRows, "sh_home", "sh_away");
        const candidates = [
          { key: "btts_full_time", model: full, fields: ["ft_home", "ft_away"] },
          { key: "btts_first_half", model: first, fields: ["ht_home", "ht_away"] },
          { key: "btts_second_half", model: second, fields: ["sh_home", "sh_away"] }
        ];
        let used = false;
        for (const candidate of candidates) {
          const [homeField, awayField] = candidate.fields;
          if (!candidate.model || candidate.model.samples < minSamples) continue;
          const homeGoals = match[homeField], awayGoals = match[awayField];
          if (!Number.isFinite(homeGoals) || !Number.isFinite(awayGoals)) continue;
          marketPredictions[candidate.key].push({
            probability: bttsProbability(candidate.model.home, candidate.model.away),
            actual: homeGoals > 0 && awayGoals > 0,
            league: leagueSlug, date: match.date,
            home: match.home, away: match.away
          });
          used = true;
        }
        if (used) leagueCounts[leagueSlug]++;
      }
    }
    results[String(minSamples)] = {
      minSamples,
      markets: Object.fromEntries(MARKETS.map(m => [
        m.key, { label: m.label, ...score(marketPredictions[m.key]) }
      ])),
      leaguesWithTestedMatches: Object.values(leagueCounts).filter(Boolean).length
    };
  }
  return {
    generatedAt: new Date().toISOString(),
    method: "chronological walk-forward; strictly earlier matches only; no odds inputs",
    minSamplesScenarios: results,
    coverage
  };
}
function run() {
  const report = runBacktest();
  const outputPath = path.join(DATA_DIR, "backtest-report.json");
  fs.writeFileSync(outputPath, JSON.stringify(report, null, 2), "utf8");
  console.log("TAHMİNSEL BAĞIMSIZ GERİYE DÖNÜK TEST");
  console.log(JSON.stringify(report, null, 2));
  console.log("Rapor: data/backtest-report.json");
  return report;
}
if (require.main === module) run();
module.exports = { dateMs, normalizeTeam, dedupeRows, estimate, bttsProbability, score, runBacktest };
