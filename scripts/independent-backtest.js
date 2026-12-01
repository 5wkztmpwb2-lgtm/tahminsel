"use strict";

// Bağımsız, geçmiş maç tahminlerini geriye dönük ölçen çekirdek.
// Yalnızca tamamlanmış maç sonuçları ve maç başlamadan önce kaydedilmiş tahminleri kabul eder.
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const number = value => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
};
const normalize = value => String(value || "").trim().toLowerCase()
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i")
  .replace(/[^a-z0-9+./ -]/g, "").replace(/\s+/g, " ");

function resultFor(marketKey, selection, score) {
  const fhHome = score.htHomeGoals;
  const fhAway = score.htAwayGoals;
  const shHome = score.homeGoals - fhHome;
  const shAway = score.awayGoals - fhAway;
  const key = String(marketKey || "");
  const pick = normalize(selection);
  const yes = ["var", "yes", "evet", "over", "üst", "ust"].includes(pick);
  const no = ["yok", "no", "hayır", "hayir", "under", "alt"].includes(pick);

  if ([score.homeGoals, score.awayGoals, fhHome, fhAway].some(v => !Number.isInteger(v) || v < 0)) return null;
  if (score.homeGoals < fhHome || score.awayGoals < fhAway) return null;

  const actual = {
    btts: score.homeGoals > 0 && score.awayGoals > 0,
    btts_h1: fhHome > 0 && fhAway > 0,
    btts_h2: shHome > 0 && shAway > 0,
    both_halves_btts: fhHome > 0 && fhAway > 0 && shHome > 0 && shAway > 0,
    first_half_home_goal: fhHome > 0,
    first_half_away_goal: fhAway > 0
  };

  if (key === "both_halves_btts") {
    // Binary "Her iki yarıda KG var/yok" forecasts coexist with the
    // four-way Var/Var, Var/Yok, Yok/Var, Yok/Yok market.
    if (yes || no) return actual.both_halves_btts === yes;
    const parts = String(selection || "").trim().toLowerCase()
      .split(/\s*(?:\/|&|\+|_)\s*|\s+ve\s+/)
      .map(normalize).filter(Boolean);
    if (parts.length !== 2) return null;
    const side = value => {
      if (["var", "yes", "evet", "y"].includes(value)) return true;
      if (["yok", "no", "hayir", "n"].includes(value)) return false;
      return null;
    };
    const first = side(parts[0]);
    const second = side(parts[1]);
    if (first === null || second === null) return null;
    const firstHalfActual = fhHome > 0 && fhAway > 0;
    const secondHalfActual = shHome > 0 && shAway > 0;
    return firstHalfActual === first && secondHalfActual === second;
  }

  if (Object.prototype.hasOwnProperty.call(actual, key)) {
    if (!yes && !no) return null;
    return actual[key] === yes;
  }

  const lineMatch = pick.match(/^(over|üst|ust|under|alt)\s*(\d+(?:\.\d+)?)$/);
  if (key === "totals" || key === "alternate_totals") {
    if (!lineMatch) return null;
    const line = Number(lineMatch[2]);
    const total = score.homeGoals + score.awayGoals;
    if (total === line) return null;
    return lineMatch[1] === "over" || lineMatch[1] === "üst" || lineMatch[1] === "ust"
      ? total > line : total < line;
  }
  if (key === "six_plus_goals" || key === "total_goals_6_plus") {
    const total = score.homeGoals + score.awayGoals;
    if (["6+", "6 plus", "over 5.5", "üst 5.5", "ust 5.5"].includes(pick)) return total >= 6;
    if (["under 5.5", "alt 5.5", "5-", "0-5"].includes(pick)) return total < 6;
    return null;
  }
  return null;
}

function evaluate(forecasts, results, options = {}) {
  const resultMap = new Map((Array.isArray(results) ? results : []).map(row => [String(row.matchId), row]));
  const minProbability = number(options.minProbability) ?? 0;
  const maxProbability = number(options.maxProbability) ?? 1;
  const groups = new Map();
  const rejected = { missingResult: 0, invalidForecast: 0, invalidScore: 0, postKickoff: 0, unsupportedMarket: 0 };

  for (const forecast of Array.isArray(forecasts) ? forecasts : []) {
    if (!forecast || !forecast.matchId || !forecast.market_key || !forecast.selection) {
      rejected.invalidForecast++; continue;
    }
    const result = resultMap.get(String(forecast.matchId));
    if (!result || result.status !== "finished") { rejected.missingResult++; continue; }
    const kickoff = Date.parse(result.kickoff || "");
    const created = Date.parse(forecast.createdAt || "");
    if (!Number.isFinite(kickoff) || !Number.isFinite(created) || created >= kickoff) {
      rejected.postKickoff++; continue;
    }
    const probability = number(forecast.probability ?? forecast.modelProbability);
    if (probability === null || probability < minProbability || probability > maxProbability || probability < 0 || probability > 1) {
      rejected.invalidForecast++; continue;
    }
    const score = {
      homeGoals: number(result.homeGoals),
      awayGoals: number(result.awayGoals),
      htHomeGoals: number(result.htHomeGoals),
      htAwayGoals: number(result.htAwayGoals)
    };
    if (Object.values(score).some(v => v === null)) { rejected.invalidScore++; continue; }
    const settled = resultFor(forecast.market_key, forecast.selection, score);
    if (settled === null) {
      if (!["btts","btts_h1","btts_h2","both_halves_btts","first_half_home_goal","first_half_away_goal","totals","alternate_totals","six_plus_goals","total_goals_6_plus"].includes(forecast.market_key)) rejected.unsupportedMarket++;
      else rejected.invalidForecast++;
      continue;
    }
    const key = forecast.market_key;
    if (!groups.has(key)) groups.set(key, []);
    const positiveSelection = ["six_plus_goals", "total_goals_6_plus"].includes(key) ? "6+" : "Var";
    const positiveEvent = resultFor(key, positiveSelection, score);
    const normalizedSelection = normalize(forecast.selection);
    const selectionSide = ["var", "yes", "evet", "over", "üst", "ust", "6+", "6 plus", "over 5.5", "üst 5.5", "ust 5.5"].includes(normalizedSelection)
      ? "positive" : "negative";
    const eventProbabilityRaw = number(forecast.modelProbability);
    const eventProbability = eventProbabilityRaw === null
      ? (selectionSide === "positive" ? probability : 1 - probability)
      : clamp(eventProbabilityRaw, 0, 1);
    groups.get(key).push({
      hit: settled, probability, eventProbability, matchId: String(forecast.matchId),
      selection: String(forecast.selection), selectionSide, positiveEvent
    });
  }

  const markets = {};
  for (const [key, rows] of groups) {
    const count = rows.length;
    const hits = rows.filter(row => row.hit).length;
    const brier = rows.reduce((sum, row) => sum + Math.pow(row.probability - Number(row.hit), 2), 0) / count;
    const logLoss = rows.reduce((sum, row) => {
      const p = clamp(row.probability, 0.000001, 0.999999);
      return sum - (row.hit ? Math.log(p) : Math.log(1 - p));
    }, 0) / count;
    const positiveRate = hits / count;
    const calibrationBins = Array.from({ length: 10 }, (_, index) => {
      const lower = index / 10;
      const upper = (index + 1) / 10;
      const bin = rows.filter(row =>
        row.probability >= lower &&
        (index === 9 ? row.probability <= upper : row.probability < upper)
      );
      return {
        range: `${Math.round(lower * 100)}-${Math.round(upper * 100)}%`,
        predictions: bin.length,
        meanProbability: bin.length
          ? Number((bin.reduce((sum, row) => sum + row.probability, 0) / bin.length * 100).toFixed(2))
          : null,
        observedAccuracy: bin.length
          ? Number((bin.filter(row => row.hit).length / bin.length * 100).toFixed(2))
          : null
      };
    }).filter(bin => bin.predictions > 0);
    const selectionBreakdown = {};
    for (const side of ["positive", "negative"]) {
      const selected = rows.filter(row => row.selectionSide === side);
      if (!selected.length) continue;
      const selectedHits = selected.filter(row => row.hit).length;
      selectionBreakdown[side] = {
        selection: side === "positive"
          ? (["six_plus_goals", "total_goals_6_plus"].includes(key) ? "6+" : "Var")
          : (["six_plus_goals", "total_goals_6_plus"].includes(key) ? "Alt 5.5" : "Yok"),
        predictions: selected.length,
        correct: selectedHits,
        incorrect: selected.length - selectedHits,
        accuracy: Number((selectedHits / selected.length * 100).toFixed(2)),
        averageSelectedProbability: Number((selected.reduce((sum, row) => sum + row.probability, 0) / selected.length * 100).toFixed(2))
      };
    }
    const eventRows = rows.filter(row => typeof row.positiveEvent === "boolean");
    const positiveEvents = eventRows.filter(row => row.positiveEvent).length;
    const probabilityThresholds = [0.10, 0.15, 0.20, 0.25, 0.30, 0.35, 0.40, 0.45, 0.50].map(threshold => {
      const selected = eventRows.filter(row => row.eventProbability >= threshold);
      const selectedHits = selected.filter(row => row.positiveEvent).length;
      return {
        threshold: Number((threshold * 100).toFixed(0)),
        predictions: selected.length,
        correctPositive: selectedHits,
        precision: selected.length ? Number((selectedHits / selected.length * 100).toFixed(2)) : null,
        recall: positiveEvents ? Number((selectedHits / positiveEvents * 100).toFixed(2)) : null,
        lift: selected.length && eventRows.length
          ? Number(((selectedHits / selected.length) / (positiveEvents / eventRows.length)).toFixed(2)) : null
      };
    });
    const sortedByEventProbability = [...eventRows].sort((a, b) => b.eventProbability - a.eventProbability);
    const topProbabilityBands = [5, 10, 20, 30].map(percent => {
      const selected = sortedByEventProbability.slice(0, Math.max(1, Math.ceil(sortedByEventProbability.length * percent / 100)));
      const selectedHits = selected.filter(row => row.positiveEvent).length;
      return {
        topPercent: percent,
        predictions: selected.length,
        correctPositive: selectedHits,
        precision: selected.length ? Number((selectedHits / selected.length * 100).toFixed(2)) : null,
        recall: positiveEvents ? Number((selectedHits / positiveEvents * 100).toFixed(2)) : null,
        lift: selected.length && eventRows.length
          ? Number(((selectedHits / selected.length) / (positiveEvents / eventRows.length)).toFixed(2)) : null
      };
    });
    const eventBrier = eventRows.length
      ? eventRows.reduce((sum, row) => sum + Math.pow(row.eventProbability - Number(row.positiveEvent), 2), 0) / eventRows.length
      : null;
    markets[key] = {
      predictions: count,
      correct: hits,
      incorrect: count - hits,
      accuracy: Number((positiveRate * 100).toFixed(2)),
      positiveEventRate: eventRows.length
        ? Number((positiveEvents / eventRows.length * 100).toFixed(2)) : null,
      eventBrierScore: eventBrier === null ? null : Number(eventBrier.toFixed(5)),
      probabilityThresholds,
      topProbabilityBands,
      selectionBreakdown,
      brierScore: Number(brier.toFixed(5)),
      baselineBrier: Number((positiveRate * (1 - positiveRate)).toFixed(5)),
      logLoss: Number(logLoss.toFixed(5)),
      calibrationBins
    };
  }

  const totals = Object.values(markets).reduce((sum, row) => ({
    predictions: sum.predictions + row.predictions,
    correct: sum.correct + row.correct,
    incorrect: sum.incorrect + row.incorrect
  }), { predictions: 0, correct: 0, incorrect: 0 });
  return {
    generatedAt: new Date().toISOString(),
    methodology: "walk-forward settlement; forecast timestamp must precede kickoff; only finished matches",
    totals: {
      ...totals,
      accuracy: totals.predictions ? Number((totals.correct / totals.predictions * 100).toFixed(2)) : null
    },
    markets,
    rejected
  };
}

module.exports = { evaluate, settle: resultFor };
