"use strict";

// Replays the independent prediction engine against historical matches.
// Every feature is rebuilt with build-match-features.js, which filters history
// strictly before the target kickoff. This is a genuine walk-forward replay.
const fs = require("node:fs");
const path = require("node:path");
const { buildFeatures, dateValue, normalizeTeam, loadMatchPoolRows } = require("./build-match-features.js");
const { predictMarkets, MARKET_DEFINITIONS, MODEL_VERSION } = require("./independent-prediction-engine.js");
const { evaluate } = require("./independent-backtest.js");

const DATA_DIR = path.join(process.cwd(), "data");

function numeric(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}
function fixtureKey(league, date, home, away) {
  const timestamp = dateValue(date);
  if (!Number.isFinite(timestamp)) return null;
  return [
    String(league || "archive"),
    new Date(timestamp).toISOString().slice(0, 10),
    normalizeTeam(home),
    normalizeTeam(away)
  ].join("|");
}
function historicalDataset(latest = {}, archive = { matches: [] }) {
  const byKey = new Map();
  const add = (row, leagueSlug, source) => {
    if (!row || !row.home || !row.away) return;
    const date = row.date;
    const homeGoals = numeric(row.ft_home ?? row.homeScore);
    const awayGoals = numeric(row.ft_away ?? row.awayScore);
    if (homeGoals === null || awayGoals === null) return;
    const key = fixtureKey(leagueSlug, date, row.home, row.away);
    if (!key) return;
    const htHome = numeric(row.ht_home ?? row.halfTimeHomeScore ?? row.htHomeScore);
    const htAway = numeric(row.ht_away ?? row.halfTimeAwayScore ?? row.htAwayScore);
    const teams = row.statistics?.teamStatistics || [];
    const homeStats = teams.find(team => normalizeTeam(team.team) === normalizeTeam(row.home));
    const awayStats = teams.find(team => normalizeTeam(team.team) === normalizeTeam(row.away));
    const statValue = (team, name) => {
      const item = (team?.statistics || []).find(value => value.name === name);
      return numeric(item?.displayValue ?? item?.value);
    };
    const stats = {
      homeCorners: numeric(row.home_corners) ?? statValue(homeStats, "wonCorners"),
      awayCorners: numeric(row.away_corners) ?? statValue(awayStats, "wonCorners"),
      homeCorners1H: numeric(row.home_corners_1h),
      awayCorners1H: numeric(row.away_corners_1h),
      homeCorners2H: numeric(row.home_corners_2h),
      awayCorners2H: numeric(row.away_corners_2h),
      homeShots: numeric(row.home_shots) ?? statValue(homeStats, "totalShots"),
      awayShots: numeric(row.away_shots) ?? statValue(awayStats, "totalShots"),
      homeTarget: numeric(row.home_target) ?? statValue(homeStats, "shotsOnTarget"),
      awayTarget: numeric(row.away_target) ?? statValue(awayStats, "shotsOnTarget"),
      homeFouls: numeric(row.home_fouls) ?? statValue(homeStats, "foulsCommitted"),
      awayFouls: numeric(row.away_fouls) ?? statValue(awayStats, "foulsCommitted"),
      homeYellow: numeric(row.home_yellow) ?? statValue(homeStats, "yellowCards"),
      awayYellow: numeric(row.away_yellow) ?? statValue(awayStats, "yellowCards"),
      homeRed: numeric(row.home_red) ?? statValue(homeStats, "redCards"),
      awayRed: numeric(row.away_red) ?? statValue(awayStats, "redCards"),
      homeOffsides: numeric(row.home_offsides) ?? statValue(homeStats, "offsides"),
      awayOffsides: numeric(row.away_offsides) ?? statValue(awayStats, "offsides"),
      homeSaves: numeric(row.home_saves) ?? statValue(homeStats, "saves"),
      awaySaves: numeric(row.away_saves) ?? statValue(awayStats, "saves"),
      homeThrowIns: numeric(row.home_throwins) ?? statValue(homeStats, "throwIns"),
      awayThrowIns: numeric(row.away_throwins) ?? statValue(awayStats, "throwIns")
    };
    const candidate = {
      key, leagueSlug: String(leagueSlug || "archive"),
      date: new Date(dateValue(date)).toISOString(),
      home: row.home, away: row.away, homeGoals, awayGoals,
      htHomeGoals: htHome, htAwayGoals: htAway, ...stats, source
    };
    const old = byKey.get(key);
    const quality = item => Number(item.htHomeGoals !== null) + Number(item.htAwayGoals !== null);
    if (!old) {
      byKey.set(key, candidate);
    } else {
      const preferred = quality(candidate) > quality(old) ? candidate : old;
      const fallback = preferred === candidate ? old : candidate;
      const statFields = [
        "homeCorners","awayCorners","homeCorners1H","awayCorners1H","homeCorners2H","awayCorners2H",
        "homeShots","awayShots","homeTarget","awayTarget",
        "homeFouls","awayFouls","homeYellow","awayYellow","homeRed","awayRed",
        "homeOffsides","awayOffsides","homeSaves","awaySaves","homeThrowIns","awayThrowIns"
      ];
      for (const field of statFields) {
        if (preferred[field] === null || preferred[field] === undefined) {
          preferred[field] = fallback[field] ?? null;
        }
      }
      byKey.set(key, preferred);
    }
  };

  for (const [leagueSlug, rows] of Object.entries(latest.stats_history || {})) {
    for (const row of Array.isArray(rows) ? rows : []) add(row, leagueSlug, "stats_history");
  }
  for (const row of archive.matches || []) {
    if (row.completed === false) continue;
    add(row, row.leagueSlug || "archive", "archive");
  }

  const fixtures = [...byKey.values()].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const matchFixtures = fixtures.map((row, index) => ({
    id: `hist-${index}-${row.key}`,
    leagueSlug: row.leagueSlug,
    date: row.date,
    home: row.home,
    away: row.away,
    completed: false
  }));
  const results = fixtures.map((row, index) => ({
    matchId: `hist-${index}-${row.key}`,
    status: "finished",
    kickoff: row.date,
    homeGoals: row.homeGoals,
    awayGoals: row.awayGoals,
    htHomeGoals: row.htHomeGoals,
    htAwayGoals: row.htAwayGoals,
    homeCorners: row.homeCorners, awayCorners: row.awayCorners,
    homeCorners1H: row.homeCorners1H, awayCorners1H: row.awayCorners1H,
    homeCorners2H: row.homeCorners2H, awayCorners2H: row.awayCorners2H,
    homeShots: row.homeShots, awayShots: row.awayShots,
    homeTarget: row.homeTarget, awayTarget: row.awayTarget,
    homeFouls: row.homeFouls, awayFouls: row.awayFouls,
    homeYellow: row.homeYellow, awayYellow: row.awayYellow,
    homeRed: row.homeRed, awayRed: row.awayRed,
    homeOffsides: row.homeOffsides, awayOffsides: row.awayOffsides,
    homeSaves: row.homeSaves, awaySaves: row.awaySaves,
    homeThrowIns: row.homeThrowIns, awayThrowIns: row.awayThrowIns,
    leagueSlug: row.leagueSlug
  }));
  return { fixtures, matchFixtures, results };
}

function eventActual(marketKey, result) {
  const htHome = result.htHomeGoals;
  const htAway = result.htAwayGoals;
  const hasHalfTimeScore = Number.isInteger(htHome) && Number.isInteger(htAway);
  const secondHome = hasHalfTimeScore ? result.homeGoals - htHome : null;
  const secondAway = hasHalfTimeScore ? result.awayGoals - htAway : null;
  const total = (a, b) => a === null || b === null ? null : a + b;
  const corners = total(result.homeCorners, result.awayCorners);
  const corners1H = total(result.homeCorners1H, result.awayCorners1H);
  const corners2H = total(result.homeCorners2H, result.awayCorners2H);
  const shots = total(result.homeShots, result.awayShots);
  const target = total(result.homeTarget, result.awayTarget);
  const fouls = total(result.homeFouls, result.awayFouls);
  const yellows = total(result.homeYellow, result.awayYellow);
  const reds = total(result.homeRed, result.awayRed);
  const cards = total(yellows, reds);
  const offsides = total(result.homeOffsides, result.awayOffsides);
  const saves = total(result.homeSaves, result.awaySaves);
  const throwIns = total(result.homeThrowIns, result.awayThrowIns);
  const totalGoals = result.homeGoals + result.awayGoals;
  const hasHalfTimeScore = Number.isInteger(result.htHomeGoals) && Number.isInteger(result.htAwayGoals);
  const firstHalfGoals = hasHalfTimeScore ? result.htHomeGoals + result.htAwayGoals : null;
  const secondHalfGoals = hasHalfTimeScore ? totalGoals - firstHalfGoals : null;
  const lines = {
    total_goals_over_15: [totalGoals, 1.5], total_goals_over_25: [totalGoals, 2.5],
    total_goals_over_35: [totalGoals, 3.5], total_goals_over_45: [totalGoals, 4.5],
    total_goals_over_55: [totalGoals, 5.5],
    first_half_total_goals_over_05: [firstHalfGoals, 0.5], first_half_total_goals_over_15: [firstHalfGoals, 1.5],
    first_half_total_goals_over_25: [firstHalfGoals, 2.5],
    second_half_total_goals_over_05: [secondHalfGoals, 0.5], second_half_total_goals_over_15: [secondHalfGoals, 1.5],
    second_half_total_goals_over_25: [secondHalfGoals, 2.5],
    corners_over_75: [corners, 7.5], corners_over_85: [corners, 8.5],
    corners_over_95: [corners, 9.5], corners_over_105: [corners, 10.5],
    first_half_corners_over_45: [corners1H, 4.5], first_half_corners_over_55: [corners1H, 5.5],
    first_half_corners_over_65: [corners1H, 6.5],
    second_half_corners_over_45: [corners2H, 4.5], second_half_corners_over_55: [corners2H, 5.5],
    second_half_corners_over_65: [corners2H, 6.5],
    home_corners_over_25: [result.homeCorners, 2.5], home_corners_over_35: [result.homeCorners, 3.5],
    home_corners_over_45: [result.homeCorners, 4.5], away_corners_over_25: [result.awayCorners, 2.5],
    away_corners_over_35: [result.awayCorners, 3.5], away_corners_over_45: [result.awayCorners, 4.5],
    shots_over_215: [shots, 21.5], shots_over_235: [shots, 23.5], shots_over_255: [shots, 25.5],
    home_shots_over_85: [result.homeShots, 8.5], home_shots_over_105: [result.homeShots, 10.5],
    home_shots_over_125: [result.homeShots, 12.5], away_shots_over_85: [result.awayShots, 8.5],
    away_shots_over_105: [result.awayShots, 10.5], away_shots_over_125: [result.awayShots, 12.5],
    shots_on_target_over_75: [target, 7.5], shots_on_target_over_85: [target, 8.5],
    shots_on_target_over_95: [target, 9.5],
    home_shots_on_target_over_25: [result.homeTarget, 2.5],
    home_shots_on_target_over_35: [result.homeTarget, 3.5],
    home_shots_on_target_over_45: [result.homeTarget, 4.5],
    away_shots_on_target_over_25: [result.awayTarget, 2.5],
    away_shots_on_target_over_35: [result.awayTarget, 3.5],
    away_shots_on_target_over_45: [result.awayTarget, 4.5],
    fouls_over_215: [fouls, 21.5], fouls_over_235: [fouls, 23.5], fouls_over_255: [fouls, 25.5],
    home_fouls_over_85: [result.homeFouls, 8.5], home_fouls_over_105: [result.homeFouls, 10.5],
    home_fouls_over_125: [result.homeFouls, 12.5], away_fouls_over_85: [result.awayFouls, 8.5],
    away_fouls_over_105: [result.awayFouls, 10.5], away_fouls_over_125: [result.awayFouls, 12.5],
    cards_over_25: [cards, 2.5], cards_over_35: [cards, 3.5], cards_over_45: [cards, 4.5],
    yellow_cards_over_25: [yellows, 2.5], yellow_cards_over_35: [yellows, 3.5],
    yellow_cards_over_45: [yellows, 4.5],
    home_yellow_cards_over_05: [result.homeYellow, 0.5],
    home_yellow_cards_over_15: [result.homeYellow, 1.5],
    home_yellow_cards_over_25: [result.homeYellow, 2.5],
    away_yellow_cards_over_05: [result.awayYellow, 0.5],
    away_yellow_cards_over_15: [result.awayYellow, 1.5],
    away_yellow_cards_over_25: [result.awayYellow, 2.5],
    home_cards_over_05: [result.homeYellow !== null && result.homeRed !== null ? result.homeYellow + result.homeRed : null, 0.5],
    home_cards_over_15: [result.homeYellow !== null && result.homeRed !== null ? result.homeYellow + result.homeRed : null, 1.5],
    home_cards_over_25: [result.homeYellow !== null && result.homeRed !== null ? result.homeYellow + result.homeRed : null, 2.5],
    away_cards_over_05: [result.awayYellow !== null && result.awayRed !== null ? result.awayYellow + result.awayRed : null, 0.5],
    away_cards_over_15: [result.awayYellow !== null && result.awayRed !== null ? result.awayYellow + result.awayRed : null, 1.5],
    away_cards_over_25: [result.awayYellow !== null && result.awayRed !== null ? result.awayYellow + result.awayRed : null, 2.5],
    offsides_over_15: [offsides, 1.5], offsides_over_25: [offsides, 2.5],
    offsides_over_35: [offsides, 3.5],
    home_offsides_over_05: [result.homeOffsides, 0.5], home_offsides_over_15: [result.homeOffsides, 1.5],
    home_offsides_over_25: [result.homeOffsides, 2.5], away_offsides_over_05: [result.awayOffsides, 0.5],
    away_offsides_over_15: [result.awayOffsides, 1.5], away_offsides_over_25: [result.awayOffsides, 2.5],
    home_saves_over_15: [result.homeSaves, 1.5], home_saves_over_25: [result.homeSaves, 2.5],
    home_saves_over_35: [result.homeSaves, 3.5], away_saves_over_15: [result.awaySaves, 1.5],
    away_saves_over_25: [result.awaySaves, 2.5], away_saves_over_35: [result.awaySaves, 3.5],
    saves_over_45: [saves, 4.5], saves_over_55: [saves, 5.5], saves_over_65: [saves, 6.5],
    throw_ins_over_255: [throwIns, 25.5], throw_ins_over_295: [throwIns, 29.5],
    home_throw_ins_over_125: [result.homeThrowIns, 12.5],
    home_throw_ins_over_145: [result.homeThrowIns, 14.5],
    home_throw_ins_over_165: [result.homeThrowIns, 16.5],
    away_throw_ins_over_125: [result.awayThrowIns, 12.5],
    away_throw_ins_over_145: [result.awayThrowIns, 14.5],
    away_throw_ins_over_165: [result.awayThrowIns, 16.5],
  };
  if (["btts_h1","btts_h2","both_halves_btts","first_half_home_goal","first_half_away_goal"].includes(marketKey) &&
      (htHome === null || htAway === null)) return null;
  switch (marketKey) {
    case "btts": return result.homeGoals > 0 && result.awayGoals > 0;
    case "btts_h1": return hasHalfTimeScore ? htHome > 0 && htAway > 0 : null;
    case "btts_h2": return hasHalfTimeScore ? secondHome > 0 && secondAway > 0 : null;
    case "both_halves_btts":
      return hasHalfTimeScore ? htHome > 0 && htAway > 0 && secondHome > 0 && secondAway > 0 : null;
    case "first_half_home_goal": return hasHalfTimeScore ? htHome > 0 : null;
    case "first_half_away_goal": return hasHalfTimeScore ? htAway > 0 : null;
    case "six_plus_goals": return result.homeGoals + result.awayGoals >= 6;
    case "red_card_yes": return reds === null ? null : reds > 0;
    default: {
      const line = lines[marketKey];
      return line && line[0] !== null ? line[0] > line[1] : null;
    }
  }
}

function validatePositiveSelection(candidates, dataset, trainingShare = 0.7) {
  const splitCandidate = Math.max(1, Math.min(dataset.fixtures.length - 1,
    Math.floor(dataset.fixtures.length * trainingShare)));
  const holdoutDay = String(dataset.fixtures[splitCandidate]?.date || "").slice(0, 10);
  const splitIndex = Math.max(1, dataset.fixtures.findIndex(row =>
    String(row.date || "").slice(0, 10) >= holdoutDay
  ));
  const trainingIds = new Set(dataset.fixtures.slice(0, splitIndex).map(row => row.key));
  const holdoutIds = new Set(dataset.fixtures.slice(splitIndex).map(row => row.key));
  const trainingEnd = dataset.fixtures[splitIndex - 1]?.date || null;
  const markets = {};
  const quantiles = [5, 10, 20];
  const fixtureDateByKey = new Map(dataset.fixtures.map(row => [
    row.key, String(row.date || "").slice(0, 10)
  ]));
  const uniqueDays = [...new Set(dataset.fixtures.map(row =>
    String(row.date || "").slice(0, 10)
  ))].filter(Boolean).sort();
  for (const marketKey of [...new Set(candidates.map(row => row.marketKey))]) {
    const train = candidates.filter(row => row.marketKey === marketKey && trainingIds.has(row.fixtureKey));
    const holdout = candidates.filter(row => row.marketKey === marketKey && holdoutIds.has(row.fixtureKey));
    const eventRate = rows => rows.length
      ? rows.filter(row => row.actual).length / rows.length : null;
    const evaluateAt = (rows, threshold) => {
      const selected = rows.filter(row => row.probability >= threshold);
      const hits = selected.filter(row => row.actual).length;
      const totalPositive = rows.filter(row => row.actual).length;
      return {
        threshold: Number((threshold * 100).toFixed(2)),
        predictions: selected.length,
        correctPositive: hits,
        precision: selected.length ? Number((hits / selected.length * 100).toFixed(2)) : null,
        recall: totalPositive ? Number((hits / totalPositive * 100).toFixed(2)) : null,
        baseRate: rows.length ? Number((eventRate(rows) * 100).toFixed(2)) : null,
        lift: selected.length && rows.length
          ? Number(((hits / selected.length) / eventRate(rows)).toFixed(2)) : null
      };
    };
    const thresholds = {};
    for (const topPercent of quantiles) {
      if (!train.length) continue;
      const sorted = train.map(row => row.probability).sort((a, b) => a - b);
      const index = Math.max(0, Math.min(sorted.length - 1,
        Math.floor((1 - topPercent / 100) * sorted.length)));
      const threshold = sorted[index];
      thresholds[String(topPercent)] = {
        training: evaluateAt(train, threshold),
        holdout: evaluateAt(holdout, threshold)
      };
    }
    const walkForwardFolds = [];
    const foldShares = [0.5, 0.6, 0.7, 0.8, 0.9];
    for (const share of foldShares) {
      const trainEndDay = Math.max(1, Math.floor(uniqueDays.length * share));
      const holdoutEndDay = Math.min(uniqueDays.length,
        trainEndDay + Math.max(1, Math.ceil(uniqueDays.length * 0.1)));
      const trainDays = new Set(uniqueDays.slice(0, trainEndDay));
      const holdoutDays = new Set(uniqueDays.slice(trainEndDay, holdoutEndDay));
      const foldTrain = candidates.filter(row => row.marketKey === marketKey &&
        trainDays.has(fixtureDateByKey.get(row.fixtureKey)));
      const foldHoldout = candidates.filter(row => row.marketKey === marketKey &&
        holdoutDays.has(fixtureDateByKey.get(row.fixtureKey)));
      if (foldTrain.length < 30 || foldHoldout.length < 20) continue;
      const sorted = foldTrain.map(row => row.probability).sort((a, b) => a - b);
      const thresholdIndex = Math.max(0, Math.min(sorted.length - 1, Math.floor(0.9 * sorted.length)));
      const threshold = sorted[thresholdIndex];
      const selected = foldHoldout.filter(row => row.probability >= threshold);
      const hits = selected.filter(row => row.actual).length;
      const precision = selected.length ? hits / selected.length : null;
      const baseRate = eventRate(foldHoldout);
      walkForwardFolds.push({
        trainingShare: share,
        trainingCandidates: foldTrain.length,
        holdoutCandidates: foldHoldout.length,
        selected: selected.length,
        correctPositive: hits,
        holdoutPositive: foldHoldout.filter(row => row.actual).length,
        threshold: Number((threshold * 100).toFixed(2)),
        precision: precision === null ? null : Number((precision * 100).toFixed(2)),
        baseRate: baseRate === null ? null : Number((baseRate * 100).toFixed(2)),
        lift: precision !== null && baseRate > 0 ? Number((precision / baseRate).toFixed(2)) : null,
        beatsBaseline: precision !== null && baseRate !== null && precision > baseRate
      });
    }
    const selectedTotal = walkForwardFolds.reduce((sum, row) => sum + row.selected, 0);
    const hitTotal = walkForwardFolds.reduce((sum, row) => sum + row.correctPositive, 0);
    const holdoutTotal = walkForwardFolds.reduce((sum, row) => sum + row.holdoutCandidates, 0);
    const positiveTotal = walkForwardFolds.reduce((sum, row) => sum + row.holdoutPositive, 0);
    const walkForwardSummary = {
      method: "expanding chronological folds; top 10% threshold fitted on each training window only",
      evaluatedFolds: walkForwardFolds.length,
      foldsBeatingBaseline: walkForwardFolds.filter(row => row.beatsBaseline).length,
      selected: selectedTotal,
      precision: selectedTotal ? Number((hitTotal / selectedTotal * 100).toFixed(2)) : null,
      baseRate: holdoutTotal ? Number((positiveTotal / holdoutTotal * 100).toFixed(2)) : null,
      lift: selectedTotal && holdoutTotal && positiveTotal
        ? Number(((hitTotal / selectedTotal) / (positiveTotal / holdoutTotal)).toFixed(2)) : null,
      folds: walkForwardFolds
    };
    markets[marketKey] = {
      trainingCandidates: train.length,
      holdoutCandidates: holdout.length,
      trainingPositiveRate: train.length ? Number((eventRate(train) * 100).toFixed(2)) : null,
      holdoutPositiveRate: holdout.length ? Number((eventRate(holdout) * 100).toFixed(2)) : null,
      thresholds,
      walkForward: walkForwardSummary
    };
  }
  return {
    method: "whole-day chronological holdout; thresholds fitted on first 70% only and evaluated on final 30%",
    trainingShare: trainingShare,
    trainingEnd,
    holdoutStart: dataset.fixtures[splitIndex]?.date || null,
    markets
  };
}


function validateProbabilityCalibration(candidates, dataset, trainingShare = 0.7) {
  const splitCandidate = Math.max(1, Math.min(dataset.fixtures.length - 1,
    Math.floor(dataset.fixtures.length * trainingShare)));
  const holdoutDay = String(dataset.fixtures[splitCandidate]?.date || "").slice(0, 10);
  const splitIndex = Math.max(1, dataset.fixtures.findIndex(row =>
    String(row.date || "").slice(0, 10) >= holdoutDay
  ));
  const trainingIds = new Set(dataset.fixtures.slice(0, splitIndex).map(row => row.key));
  const holdoutIds = new Set(dataset.fixtures.slice(splitIndex).map(row => row.key));
  const brier = rows => rows.length
    ? rows.reduce((sum, row) => sum + Math.pow(row.probability - Number(row.actual), 2), 0) / rows.length
    : null;
  const clamp = value => Math.max(0, Math.min(1, value));
  const markets = {};
  const solve3 = matrix => {
    const a = matrix.map(row => row.slice());
    for (let col = 0; col < 3; col++) {
      let pivot = col;
      for (let row = col + 1; row < 3; row++) {
        if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
      }
      if (Math.abs(a[pivot][col]) < 1e-10) return null;
      [a[col], a[pivot]] = [a[pivot], a[col]];
      const divisor = a[col][col];
      for (let k = col; k < 4; k++) a[col][k] /= divisor;
      for (let row = 0; row < 3; row++) {
        if (row === col) continue;
        const factor = a[row][col];
        for (let k = col; k < 4; k++) a[row][k] -= factor * a[col][k];
      }
    }
    return a.map(row => row[3]);
  };
  for (const marketKey of [...new Set(candidates.map(row => row.marketKey))]) {
    const train = candidates.filter(row => row.marketKey === marketKey && trainingIds.has(row.fixtureKey));
    const holdout = candidates.filter(row => row.marketKey === marketKey && holdoutIds.has(row.fixtureKey));
    if (train.length < 30 || holdout.length < 30) {
      markets[marketKey] = { trainingCandidates: train.length, holdoutCandidates: holdout.length, status: "insufficient_sample" };
      continue;
    }
    const meanP = train.reduce((sum, row) => sum + row.probability, 0) / train.length;
    const meanY = train.reduce((sum, row) => sum + Number(row.actual), 0) / train.length;
    const variance = train.reduce((sum, row) => sum + Math.pow(row.probability - meanP, 2), 0);
    const covariance = train.reduce((sum, row) =>
      sum + (row.probability - meanP) * (Number(row.actual) - meanY), 0);
    const slope = variance > 1e-9 ? Math.max(0.05, Math.min(3, covariance / variance)) : 1;
    const intercept = meanY - slope * meanP;
    const calibrated = holdout.map(row => ({
      ...row,
      probability: clamp(intercept + slope * row.probability)
    }));
    const trainingBaseRate = meanY;
    const holdoutBaseRate = holdout.reduce((sum, row) => sum + Number(row.actual), 0) / holdout.length;
    const baselineBrier = holdout.reduce((sum, row) =>
      sum + Math.pow(trainingBaseRate - Number(row.actual), 2), 0) / holdout.length;
    const rawBrier = brier(holdout);
    const calibratedBrier = brier(calibrated);
    let eloAware = null;
    let matchupAware = null;
    if (train.some(row => Number.isFinite(row.matchupSignal)) &&
        holdout.some(row => Number.isFinite(row.matchupSignal))) {
      const matchupTrain = train.filter(row => Number.isFinite(row.matchupSignal));
      const matchupHoldout = holdout.filter(row => Number.isFinite(row.matchupSignal));
      if (matchupTrain.length >= 30 && matchupHoldout.length >= 30) {
        const sums = Array.from({ length: 3 }, () => Array(4).fill(0));
        for (const row of matchupTrain) {
          const x = [1, row.probability, row.matchupSignal];
          const y = Number(row.actual);
          for (let r = 0; r < 3; r++) {
            for (let col = 0; col < 3; col++) sums[r][col] += x[r] * x[col];
            sums[r][3] += x[r] * y;
          }
        }
        const coefficients = solve3(sums);
        if (coefficients) {
          const scored = matchupHoldout.map(row => ({
            ...row,
            probability: clamp(coefficients[0] + coefficients[1] * row.probability +
              coefficients[2] * row.matchupSignal)
          }));
          const matchupBrier = brier(scored);
          matchupAware = {
            trainingCandidates: matchupTrain.length,
            holdoutCandidates: matchupHoldout.length,
            coefficients: coefficients.map(value => Number(value.toFixed(4))),
            baseOnlyHoldoutBrier: Number(brier(matchupHoldout.map(row => ({
              ...row, probability: row.baseProbability
            }))).toFixed(5)),
            fixedBlendHoldoutBrier: Number(brier(matchupHoldout).toFixed(5)),
            holdoutBrier: Number(matchupBrier.toFixed(5)),
            improvementVsRaw: Number((rawBrier - matchupBrier).toFixed(5)),
            improvementVsCalibrated: Number((calibratedBrier - matchupBrier).toFixed(5)),
            improvementVsBaseline: Number((baselineBrier - matchupBrier).toFixed(5)),
            beatsBaseline: matchupBrier < baselineBrier
          };
        }
      }
    }
    if (["first_half_home_goal", "first_half_away_goal", "btts_h1", "btts_h2", "both_halves_btts"].includes(marketKey)) {
      const sums = Array.from({ length: 3 }, () => Array(4).fill(0));
      for (const row of train) {
        const x = [1, row.probability, Number(row.eloSignal || 0)];
        const y = Number(row.actual);
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) sums[r][c] += x[r] * x[c];
          sums[r][3] += x[r] * y;
        }
      }
      const coefficients = solve3(sums);
      if (coefficients) {
        const scored = holdout.map(row => ({
          ...row,
          probability: clamp(coefficients[0] + coefficients[1] * row.probability +
            coefficients[2] * Number(row.eloSignal || 0))
        }));
        const eloBrier = brier(scored);
        eloAware = {
          coefficients: coefficients.map(value => Number(value.toFixed(4))),
          holdoutBrier: Number(eloBrier.toFixed(5)),
          improvementVsRaw: Number((rawBrier - eloBrier).toFixed(5)),
          improvementVsCalibrated: Number((calibratedBrier - eloBrier).toFixed(5)),
          improvementVsBaseline: Number((baselineBrier - eloBrier).toFixed(5)),
          beatsBaseline: eloBrier < baselineBrier
        };
      }
    }
    markets[marketKey] = {
      trainingCandidates: train.length,
      holdoutCandidates: holdout.length,
      trainingBaseRate: Number((trainingBaseRate * 100).toFixed(2)),
      holdoutBaseRate: Number((holdoutBaseRate * 100).toFixed(2)),
      calibration: { intercept: Number(intercept.toFixed(4)), slope: Number(slope.toFixed(4)) },
      rawHoldoutBrier: Number(rawBrier.toFixed(5)),
      calibratedHoldoutBrier: Number(calibratedBrier.toFixed(5)),
      trainingRateBaselineBrier: Number(baselineBrier.toFixed(5)),
      eloAware,
      matchupAware,
      improvementVsRaw: Number((rawBrier - calibratedBrier).toFixed(5)),
      improvementVsBaseline: Number((baselineBrier - calibratedBrier).toFixed(5)),
      status: calibratedBrier < rawBrier && calibratedBrier < baselineBrier
        ? "calibration_improves_holdout" : "not_yet_better_than_baseline"
    };
  }
  const eloWalkForwardValidation = {};
  for (const marketKey of ["first_half_home_goal", "first_half_away_goal"]) {
    const folds = [];
    for (const [foldIndex, trainShare] of [0.5, 0.6, 0.7, 0.8, 0.9].entries()) {
      const trainBoundaryIndex = Math.max(1, Math.min(dataset.fixtures.length - 1,
        Math.floor(dataset.fixtures.length * trainShare)));
      const trainBoundaryDay = String(dataset.fixtures[trainBoundaryIndex]?.date || "").slice(0, 10);
      const trainEndIndex = Math.max(1, dataset.fixtures.findIndex(row =>
        String(row.date || "").slice(0, 10) >= trainBoundaryDay
      ));
      const nextShare = trainShare + 0.1;
      const testBoundaryIndex = Math.min(dataset.fixtures.length - 1,
        Math.floor(dataset.fixtures.length * nextShare));
      const testBoundaryDay = String(dataset.fixtures[testBoundaryIndex]?.date || "").slice(0, 10);
      const testEndIndex = foldIndex === 4 ? dataset.fixtures.length :
        Math.max(trainEndIndex + 1, dataset.fixtures.findIndex(row =>
          String(row.date || "").slice(0, 10) >= testBoundaryDay
        ));
      const trainingIds = new Set(dataset.fixtures.slice(0, trainEndIndex).map(row => row.key));
      const holdoutIds = new Set(dataset.fixtures.slice(trainEndIndex, testEndIndex).map(row => row.key));
      const train = candidates.filter(row => row.marketKey === marketKey && trainingIds.has(row.fixtureKey));
      const holdout = candidates.filter(row => row.marketKey === marketKey && holdoutIds.has(row.fixtureKey));
      if (train.length < 50 || holdout.length < 30) {
        folds.push({ fold: foldIndex + 1, trainingCandidates: train.length, holdoutCandidates: holdout.length, status: "insufficient_sample" });
        continue;
      }
      const sums = Array.from({ length: 3 }, () => Array(4).fill(0));
      for (const row of train) {
        const x = [1, row.probability, Number(row.eloSignal || 0)];
        const y = Number(row.actual);
        for (let r = 0; r < 3; r++) {
          for (let col = 0; col < 3; col++) sums[r][col] += x[r] * x[col];
          sums[r][3] += x[r] * y;
        }
      }
      const coefficients = solve3(sums);
      if (!coefficients) {
        folds.push({ fold: foldIndex + 1, trainingCandidates: train.length, holdoutCandidates: holdout.length, status: "singular_model" });
        continue;
      }
      const meanTrain = train.reduce((sum, row) => sum + Number(row.actual), 0) / train.length;
      const raw = brier(holdout);
      const scored = holdout.map(row => ({
        ...row,
        probability: clamp(coefficients[0] + coefficients[1] * row.probability +
          coefficients[2] * Number(row.eloSignal || 0))
      }));
      const elo = brier(scored);
      const baseline = holdout.reduce((sum, row) =>
        sum + Math.pow(meanTrain - Number(row.actual), 2), 0) / holdout.length;
      folds.push({
        fold: foldIndex + 1,
        trainingCandidates: train.length,
        holdoutCandidates: holdout.length,
        trainThrough: dataset.fixtures[trainEndIndex - 1]?.date || null,
        holdoutThrough: dataset.fixtures[testEndIndex - 1]?.date || null,
        rawBrier: Number(raw.toFixed(5)),
        eloBrier: Number(elo.toFixed(5)),
        baselineBrier: Number(baseline.toFixed(5)),
        improvementVsRaw: Number((raw - elo).toFixed(5)),
        improvementVsBaseline: Number((baseline - elo).toFixed(5)),
        beatsRaw: elo < raw,
        beatsBaseline: elo < baseline,
        status: "evaluated"
      });
    }
    const evaluated = folds.filter(row => row.status === "evaluated");
    const total = evaluated.reduce((sum, row) => sum + row.holdoutCandidates, 0);
    const weighted = key => total ? evaluated.reduce((sum, row) =>
      sum + row[key] * row.holdoutCandidates, 0) / total : null;
    eloWalkForwardValidation[marketKey] = {
      folds,
      evaluatedFolds: evaluated.length,
      foldsBeatingRaw: evaluated.filter(row => row.beatsRaw).length,
      foldsBeatingBaseline: evaluated.filter(row => row.beatsBaseline).length,
      holdoutCandidates: total,
      weightedRawBrier: weighted("rawBrier") === null ? null : Number(weighted("rawBrier").toFixed(5)),
      weightedEloBrier: weighted("eloBrier") === null ? null : Number(weighted("eloBrier").toFixed(5)),
      weightedBaselineBrier: weighted("baselineBrier") === null ? null : Number(weighted("baselineBrier").toFixed(5))
    };
  }
  const matchupWalkForwardValidation = {};
  for (const marketKey of ["first_half_home_goal", "first_half_away_goal", "btts_h1", "btts_h2", "both_halves_btts", "six_plus_goals"]) {
    const folds = [];
    for (const [foldIndex, trainShare] of [0.5, 0.6, 0.7, 0.8, 0.9].entries()) {
      const trainBoundaryIndex = Math.max(1, Math.min(dataset.fixtures.length - 1, Math.floor(dataset.fixtures.length * trainShare)));
      const trainDay = String(dataset.fixtures[trainBoundaryIndex]?.date || "").slice(0, 10);
      const trainEnd = Math.max(1, dataset.fixtures.findIndex(row => String(row.date || "").slice(0, 10) >= trainDay));
      const testBoundaryIndex = Math.min(dataset.fixtures.length - 1, Math.floor(dataset.fixtures.length * (trainShare + 0.1)));
      const testDay = String(dataset.fixtures[testBoundaryIndex]?.date || "").slice(0, 10);
      const testEnd = foldIndex === 4 ? dataset.fixtures.length :
        Math.max(trainEnd + 1, dataset.fixtures.findIndex(row => String(row.date || "").slice(0, 10) >= testDay));
      const trainIds = new Set(dataset.fixtures.slice(0, trainEnd).map(row => row.key));
      const testIds = new Set(dataset.fixtures.slice(trainEnd, testEnd).map(row => row.key));
      const train = candidates.filter(row => row.marketKey === marketKey && trainIds.has(row.fixtureKey) && Number.isFinite(row.matchupSignal));
      const holdout = candidates.filter(row => row.marketKey === marketKey && testIds.has(row.fixtureKey) && Number.isFinite(row.matchupSignal));
      if (train.length < 50 || holdout.length < 30) {
        folds.push({ fold: foldIndex + 1, trainingCandidates: train.length, holdoutCandidates: holdout.length, status: "insufficient_sample" });
        continue;
      }
      const sums = Array.from({ length: 3 }, () => Array(4).fill(0));
      for (const row of train) {
        const x = [1, row.probability, row.matchupSignal], y = Number(row.actual);
        for (let r = 0; r < 3; r++) {
          for (let col = 0; col < 3; col++) sums[r][col] += x[r] * x[col];
          sums[r][3] += x[r] * y;
        }
      }
      const coefficients = solve3(sums);
      if (!coefficients) {
        folds.push({ fold: foldIndex + 1, trainingCandidates: train.length, holdoutCandidates: holdout.length, status: "singular_model" });
        continue;
      }
      const meanTrain = train.reduce((sum, row) => sum + Number(row.actual), 0) / train.length;
      const baseOnly = brier(holdout.map(row => ({ ...row, probability: row.baseProbability })));
      const production = brier(holdout);
      const scored = holdout.map(row => ({ ...row, probability: clamp(coefficients[0] + coefficients[1] * row.probability + coefficients[2] * row.matchupSignal) }));
      const regression = brier(scored);
      const baseline = holdout.reduce((sum, row) => sum + Math.pow(meanTrain - Number(row.actual), 2), 0) / holdout.length;
      const weightGrid = Array.from({ length: 11 }, (_, index) => index / 20);
      const trainingWeightScores = weightGrid.map(weight => ({
        weight,
        brier: brier(train.map(row => ({
          ...row,
          probability: clamp(row.baseProbability * (1 - weight) +
            (row.baseProbability + row.matchupSignal) * weight)
        })))
      }));
      const selectedWeight = trainingWeightScores.reduce((best, current) =>
        current.brier < best.brier ? current : best, trainingWeightScores[0]);
      const selectedWeightBrier = brier(holdout.map(row => ({
        ...row,
        probability: clamp(row.baseProbability * (1 - selectedWeight.weight) +
          (row.baseProbability + row.matchupSignal) * selectedWeight.weight)
      })));
      folds.push({
        fold: foldIndex + 1, trainingCandidates: train.length, holdoutCandidates: holdout.length,
        trainThrough: dataset.fixtures[trainEnd - 1]?.date || null,
        holdoutThrough: dataset.fixtures[testEnd - 1]?.date || null,
        baseOnlyBrier: Number(baseOnly.toFixed(5)),
        productionBrier: Number(production.toFixed(5)),
        regressionBrier: Number(regression.toFixed(5)),
        trainingSelectedWeight: selectedWeight.weight,
        trainingSelectedWeightBrier: Number(selectedWeight.brier.toFixed(5)),
        selectedWeightHoldoutBrier: Number(selectedWeightBrier.toFixed(5)),
        selectedWeightBeatsBase: selectedWeightBrier < baseOnly,
        selectedWeightBeatsBaseline: selectedWeightBrier < baseline,
        baselineBrier: Number(baseline.toFixed(5)),
        productionImprovementVsBase: Number((baseOnly - production).toFixed(5)),
        regressionImprovementVsProduction: Number((production - regression).toFixed(5)),
        productionBeatsBase: production < baseOnly,
        productionBeatsBaseline: production < baseline,
        regressionBeatsBaseline: regression < baseline,
        status: "evaluated"
      });
    }
    const evaluated = folds.filter(row => row.status === "evaluated");
    const total = evaluated.reduce((sum, row) => sum + row.holdoutCandidates, 0);
    const weighted = key => total ? evaluated.reduce((sum, row) => sum + row[key] * row.holdoutCandidates, 0) / total : null;
    matchupWalkForwardValidation[marketKey] = {
      folds, evaluatedFolds: evaluated.length,
      foldsProductionBeatingBase: evaluated.filter(row => row.productionBeatsBase).length,
      foldsProductionBeatingBaseline: evaluated.filter(row => row.productionBeatsBaseline).length,
      foldsRegressionBeatingBaseline: evaluated.filter(row => row.regressionBeatsBaseline).length,
      foldsSelectedWeightBeatingBase: evaluated.filter(row => row.selectedWeightBeatsBase).length,
      foldsSelectedWeightBeatingBaseline: evaluated.filter(row => row.selectedWeightBeatsBaseline).length,
      weightedSelectedWeightHoldoutBrier: total ? Number((evaluated.reduce((sum, row) => sum + row.selectedWeightHoldoutBrier * row.holdoutCandidates, 0) / total).toFixed(5)) : null,
      selectedWeights: evaluated.map(row => row.trainingSelectedWeight),
      holdoutCandidates: total,
      weightedBaseOnlyBrier: weighted("baseOnlyBrier") === null ? null : Number(weighted("baseOnlyBrier").toFixed(5)),
      weightedProductionBrier: weighted("productionBrier") === null ? null : Number(weighted("productionBrier").toFixed(5)),
      weightedRegressionBrier: weighted("regressionBrier") === null ? null : Number(weighted("regressionBrier").toFixed(5)),
      weightedBaselineBrier: weighted("baselineBrier") === null ? null : Number(weighted("baselineBrier").toFixed(5))
    };
  }
  return {
    method: "linear probability calibration fitted on first 70% chronological training set; evaluated on final 30% holdout",
    trainingShare,
    eloWalkForwardValidation,
    matchupWalkForwardValidation,
    trainingEnd: dataset.fixtures[splitIndex - 1]?.date || null,
    holdoutStart: dataset.fixtures[splitIndex]?.date || null,
    markets
  };
}

function evaluateScenario(dataset, featureDocument, minSamplesPerSignal, minLeaguePriorSamples) {
  const resultById = new Map(dataset.results.map(row => [row.matchId, row]));
  const forecasts = [];
  const positiveCandidates = [];
  const rejected = {
    missingFeature: 0,
    missingHalfTimeResult: 0,
    invalidPrediction: 0,
    insufficientSamples: 0,
    neutralProbability: 0
  };

  for (const fixture of dataset.matchFixtures) {
    const feature = featureDocument.features[String(fixture.id)];
    const result = resultById.get(String(fixture.id));
    if (!feature || !result) {
      rejected.missingFeature++;
      continue;
    }
    const prediction = predictMarkets(feature, { minSamplesPerSignal, minLeaguePriorSamples });
    if (prediction.status !== "ready") {
      rejected.invalidPrediction++;
      continue;
    }
    for (const market of prediction.markets) {
      if (!market.eligible || market.probability === null) {
        rejected.insufficientSamples++;
        continue;
      }
      if (Math.abs(market.probability - 50) < 0.000001) {
        rejected.neutralProbability++;
        continue;
      }
      const positiveActual = eventActual(market.marketKey, result);
      if (typeof positiveActual === "boolean") {
        positiveCandidates.push({
          fixtureKey: fixtureKey(fixture.leagueSlug, fixture.date, fixture.home, fixture.away),
          marketKey: market.marketKey,
          probability: market.probability / 100,
          baseProbability: market.modelComponents &&
            Number.isFinite(Number(market.modelComponents.teamFormProbability))
            ? Number(market.modelComponents.teamFormProbability) / 100
            : market.probability / 100,
          eloSignal: (() => {
            const expected = Number(feature.elo?.expectedHomeScore);
            if (!Number.isFinite(expected)) return 0;
            const edge = (expected - 0.5) * 2;
            if (market.marketKey === "first_half_home_goal") return edge;
            if (market.marketKey === "first_half_away_goal") return -edge;
            if (["btts_h1", "btts_h2", "both_halves_btts"].includes(market.marketKey)) return -Math.abs(edge);
            return 0;
          })(),
          matchupSignal: market.modelComponents &&
            Number.isFinite(Number(market.modelComponents.attackVsDefenseProbability)) &&
            Number.isFinite(Number(market.modelComponents.teamFormProbability))
            ? (Number(market.modelComponents.attackVsDefenseProbability) -
              Number(market.modelComponents.teamFormProbability)) / 100
            : null,
          actual: positiveActual
        });
      }
      const isYes = market.probability > 50;
      const isSixPlus = market.marketKey === "six_plus_goals";
      const isOverMarket = /(?:^|_)(?:goals|corners|shots|fouls|cards|yellow_cards|offsides|saves|throw_ins)_/.test(market.marketKey);
      forecasts.push({
        matchId: String(fixture.id),
        home: feature.homeTeam,
        away: feature.awayTeam,
        kickoff: feature.kickoff,
        leagueSlug: feature.leagueSlug,
        market_key: market.marketKey,
        market: market.market,
        selection: isSixPlus ? (isYes ? "6+" : "Alt 5.5") :
          isOverMarket ? (isYes ? "Üst" : "Alt") : (isYes ? "Var" : "Yok"),
        probability: Number(((isYes ? market.probability : 100 - market.probability) / 100).toFixed(4)),
        modelProbability: Number((market.probability / 100).toFixed(4)),
        confidence: market.confidence,
        createdAt: feature.dataCutoff,
        modelVersion: MODEL_VERSION
      });
    }
  }

  const overall = evaluate(forecasts, dataset.results);
  const leagues = [...new Set(dataset.results.map(row => row.leagueSlug))];
  const byLeague = {};
  for (const league of leagues) {
    byLeague[league] = evaluate(
      forecasts.filter(row => row.leagueSlug === league),
      dataset.results.filter(row => row.leagueSlug === league)
    );
  }
  const postKickoffForecasts = forecasts.filter(row =>
    Date.parse(row.createdAt) >= Date.parse(row.kickoff)
  ).length;
  return {
    configuration: { minSamplesPerSignal, minLeaguePriorSamples },
    coverage: { forecasts: forecasts.length, leagues: leagues.length },
    rejected,
    audit: {
      forecastsCreatedBeforeKickoff: forecasts.length - postKickoffForecasts,
      postKickoffForecasts
    },
    overall,
    byLeague,
    positiveSelectionValidation: validatePositiveSelection(positiveCandidates, dataset),
    probabilityCalibrationValidation: validateProbabilityCalibration(positiveCandidates, dataset)
  };
}

function runHistoricalBacktest(options = {}) {
  const latest = options.latest || readJson("latest.json", { stats_history: {} });
  const archive = options.archive || readJson("match-archive.json", { matches: [] });
  const matchPoolRows = Array.isArray(options.matchPoolRows)
    ? options.matchPoolRows
    : options.latest ? [] : loadMatchPoolRows();
  const expandedArchive = {
    ...archive,
    matches: [...(archive.matches || []), ...matchPoolRows]
  };
  const dataset = historicalDataset(latest, expandedArchive);
  const featureDocument = buildFeatures({
    stats_history: latest.stats_history || {},
    matches: dataset.matchFixtures
  }, expandedArchive, []);
  const minLeaguePriorSamples = options.minLeaguePriorSamples ?? 20;
  const sampleScenarios = options.sampleScenarios ||
    (options.minSamplesPerSignal !== undefined ? [options.minSamplesPerSignal] : [3, 5, 10]);
  const scenarios = {};
  for (const minSamplesPerSignal of sampleScenarios) {
    scenarios[String(minSamplesPerSignal)] = evaluateScenario(
      dataset, featureDocument, minSamplesPerSignal, minLeaguePriorSamples
    );
  }
  const primaryKey = String(options.minSamplesPerSignal ?? sampleScenarios[0] ?? 3);
  const primary = scenarios[primaryKey] || Object.values(scenarios)[0];
  const leagues = [...new Set(dataset.results.map(row => row.leagueSlug))];
  const minimumForecastsForActive = 50;
  const marketCoverage = MARKET_DEFINITIONS.map(definition => {
    const market = primary?.overall?.markets?.[definition.key] || null;
    const forecastCount = market?.predictions || 0;
    return {
      marketKey: definition.key,
      forecastCount,
      minimumForecastsForActive,
      status: forecastCount >= minimumForecastsForActive
        ? "active"
        : forecastCount > 0 ? "low_historical_coverage" : "no_eligible_historical_samples"
    };
  });
  return {
    generatedAt: new Date().toISOString(),
    modelVersion: MODEL_VERSION,
    methodology: "Exact independent prediction engine replay; each historical fixture receives only strictly earlier same-league history; no odds or post-kickoff data.",
    configuration: { primaryMinSamplesPerSignal: Number(primaryKey), minLeaguePriorSamples, sampleScenarios },
    coverage: {
      historicalMatches: dataset.fixtures.length,
      fixturesWithFeatures: Object.keys(featureDocument.features).length,
      forecasts: primary?.coverage.forecasts || 0,
      leagues: leagues.length
    },
    rejected: primary?.rejected || {},
    audit: primary?.audit || { forecastsCreatedBeforeKickoff: 0, postKickoffForecasts: 0 },
    overall: primary?.overall || evaluate([], []),
    marketCoverage,
    byLeague: primary?.byLeague || {},
    positiveSelectionValidation: primary?.positiveSelectionValidation || null,
    probabilityCalibrationValidation: primary?.probabilityCalibrationValidation || null,
    scenarios
  };
}
function readJson(file, fallback) {
  const fullPath = path.join(DATA_DIR, file);
  return fs.existsSync(fullPath) ? JSON.parse(fs.readFileSync(fullPath, "utf8")) : fallback;
}
function run() {
  const report = runHistoricalBacktest();
  const outputPath = path.join(DATA_DIR, "independent-bot-backtest-report.json");
  fs.writeFileSync(outputPath, JSON.stringify(report, null, 2), "utf8");
  console.log("TAHMİNSEL GERÇEK MOTOR WALK-FORWARD TESTİ");
  console.log(JSON.stringify({
    modelVersion: report.modelVersion,
    coverage: report.coverage,
    rejected: report.rejected,
    totals: report.overall.totals,
    markets: report.overall.markets,
    marketCoverage: report.marketCoverage,
    positiveSelectionValidation: report.positiveSelectionValidation,
    probabilityCalibrationValidation: report.probabilityCalibrationValidation,
    output: "data/independent-bot-backtest-report.json"
  }, null, 2));
  return report;
}

if (require.main === module) run();

module.exports = { fixtureKey, historicalDataset, runHistoricalBacktest };
