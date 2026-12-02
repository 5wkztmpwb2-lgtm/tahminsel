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
  const hasHalfTimeScore = Number.isInteger(fhHome) && Number.isInteger(fhAway);
  const shHome = hasHalfTimeScore ? score.homeGoals - fhHome : null;
  const shAway = hasHalfTimeScore ? score.awayGoals - fhAway : null;
  const key = String(marketKey || "");
  const pick = normalize(selection);
  const yes = ["var", "yes", "evet", "over", "üst", "ust"].includes(pick);
  const no = ["yok", "no", "hayır", "hayir", "under", "alt"].includes(pick);

  const fullTimeGoalMarketKeys = new Set([
    "btts", "total_goals_over_15", "total_goals_over_25", "total_goals_over_35",
    "total_goals_over_45", "total_goals_over_55", "totals", "alternate_totals",
    "six_plus_goals", "total_goals_6_plus"
  ]);
  const halfTimeGoalMarketKeys = new Set([
    "btts_h1", "btts_h2", "both_halves_btts", "first_half_home_goal", "first_half_away_goal",
    "first_half_total_goals_over_05", "first_half_total_goals_over_15", "first_half_total_goals_over_25",
    "second_half_total_goals_over_05", "second_half_total_goals_over_15", "second_half_total_goals_over_25"
  ]);
  if ((fullTimeGoalMarketKeys.has(key) || halfTimeGoalMarketKeys.has(key)) &&
      (!Number.isInteger(score.homeGoals) || score.homeGoals < 0 ||
       !Number.isInteger(score.awayGoals) || score.awayGoals < 0)) return null;
  if (halfTimeGoalMarketKeys.has(key) && !hasHalfTimeScore) return null;
  if (hasHalfTimeScore && (score.homeGoals < fhHome || score.awayGoals < fhAway)) return null;

  const actual = {
    btts: score.homeGoals > 0 && score.awayGoals > 0,
    btts_h1: hasHalfTimeScore ? fhHome > 0 && fhAway > 0 : null,
    btts_h2: hasHalfTimeScore ? shHome > 0 && shAway > 0 : null,
    both_halves_btts: hasHalfTimeScore
      ? fhHome > 0 && fhAway > 0 && shHome > 0 && shAway > 0 : null,
    first_half_home_goal: hasHalfTimeScore ? fhHome > 0 : null,
    first_half_away_goal: hasHalfTimeScore ? fhAway > 0 : null
  };

  const totalCorners = score.homeCorners !== null && score.awayCorners !== null ? score.homeCorners + score.awayCorners : null;
  const totalCorners1H = score.homeCorners1H !== null && score.awayCorners1H !== null
    ? score.homeCorners1H + score.awayCorners1H : null;
  const totalCorners2H = score.homeCorners2H !== null && score.awayCorners2H !== null
    ? score.homeCorners2H + score.awayCorners2H : null;
  const totalShots = score.homeShots !== null && score.awayShots !== null ? score.homeShots + score.awayShots : null;
  const totalTarget = score.homeTarget !== null && score.awayTarget !== null ? score.homeTarget + score.awayTarget : null;
  const totalFouls = score.homeFouls !== null && score.awayFouls !== null ? score.homeFouls + score.awayFouls : null;
  const totalYellow = score.homeYellow !== null && score.awayYellow !== null ? score.homeYellow + score.awayYellow : null;
  const totalRed = score.homeRed !== null && score.awayRed !== null ? score.homeRed + score.awayRed : null;
  const totalOffsides = score.homeOffsides !== null && score.awayOffsides !== null ? score.homeOffsides + score.awayOffsides : null;
  const totalSaves = score.homeSaves !== null && score.awaySaves !== null ? score.homeSaves + score.awaySaves : null;
  const totalThrowIns = score.homeThrowIns !== null && score.awayThrowIns !== null ? score.homeThrowIns + score.awayThrowIns : null;
  const totalCards = totalYellow !== null && totalRed !== null ? totalYellow + totalRed : null;
  const totalGoals = score.homeGoals + score.awayGoals;
  const firstHalfGoals = hasHalfTimeScore ? fhHome + fhAway : null;
  const secondHalfGoals = hasHalfTimeScore ? totalGoals - firstHalfGoals : null;
  const statLines = {
    first_half_total_goals_over_05: [firstHalfGoals, 0.5], first_half_total_goals_over_15: [firstHalfGoals, 1.5],
    first_half_total_goals_over_25: [firstHalfGoals, 2.5],
    second_half_total_goals_over_05: [secondHalfGoals, 0.5], second_half_total_goals_over_15: [secondHalfGoals, 1.5],
    second_half_total_goals_over_25: [secondHalfGoals, 2.5],
    total_goals_over_15: [totalGoals, 1.5], total_goals_over_25: [totalGoals, 2.5],
    total_goals_over_35: [totalGoals, 3.5], total_goals_over_45: [totalGoals, 4.5],
    total_goals_over_55: [totalGoals, 5.5],
    corners_over_75: [totalCorners, 7.5], corners_over_85: [totalCorners, 8.5],
    corners_over_95: [totalCorners, 9.5], corners_over_105: [totalCorners, 10.5],
    first_half_corners_over_45: [totalCorners1H, 4.5], first_half_corners_over_55: [totalCorners1H, 5.5],
    first_half_corners_over_65: [totalCorners1H, 6.5],
    second_half_corners_over_45: [totalCorners2H, 4.5], second_half_corners_over_55: [totalCorners2H, 5.5],
    second_half_corners_over_65: [totalCorners2H, 6.5],
    home_corners_over_25: [score.homeCorners, 2.5], home_corners_over_35: [score.homeCorners, 3.5],
    home_corners_over_45: [score.homeCorners, 4.5], away_corners_over_25: [score.awayCorners, 2.5],
    away_corners_over_35: [score.awayCorners, 3.5], away_corners_over_45: [score.awayCorners, 4.5],
    shots_over_215: [totalShots, 21.5], shots_over_235: [totalShots, 23.5], shots_over_255: [totalShots, 25.5],
    home_shots_over_85: [score.homeShots, 8.5], home_shots_over_105: [score.homeShots, 10.5],
    home_shots_over_125: [score.homeShots, 12.5], away_shots_over_85: [score.awayShots, 8.5],
    away_shots_over_105: [score.awayShots, 10.5], away_shots_over_125: [score.awayShots, 12.5],
    shots_on_target_over_75: [totalTarget, 7.5], shots_on_target_over_85: [totalTarget, 8.5],
    shots_on_target_over_95: [totalTarget, 9.5],
    home_shots_on_target_over_25: [score.homeTarget, 2.5],
    home_shots_on_target_over_35: [score.homeTarget, 3.5],
    home_shots_on_target_over_45: [score.homeTarget, 4.5],
    away_shots_on_target_over_25: [score.awayTarget, 2.5],
    away_shots_on_target_over_35: [score.awayTarget, 3.5],
    away_shots_on_target_over_45: [score.awayTarget, 4.5],
    fouls_over_215: [totalFouls, 21.5], fouls_over_235: [totalFouls, 23.5], fouls_over_255: [totalFouls, 25.5],
    home_fouls_over_85: [score.homeFouls, 8.5], home_fouls_over_105: [score.homeFouls, 10.5],
    home_fouls_over_125: [score.homeFouls, 12.5], away_fouls_over_85: [score.awayFouls, 8.5],
    away_fouls_over_105: [score.awayFouls, 10.5], away_fouls_over_125: [score.awayFouls, 12.5],
    cards_over_25: [totalCards, 2.5], cards_over_35: [totalCards, 3.5], cards_over_45: [totalCards, 4.5],
    yellow_cards_over_25: [totalYellow, 2.5], yellow_cards_over_35: [totalYellow, 3.5],
    yellow_cards_over_45: [totalYellow, 4.5],
    home_yellow_cards_over_05: [score.homeYellow, 0.5],
    home_yellow_cards_over_15: [score.homeYellow, 1.5],
    home_yellow_cards_over_25: [score.homeYellow, 2.5],
    away_yellow_cards_over_05: [score.awayYellow, 0.5],
    away_yellow_cards_over_15: [score.awayYellow, 1.5],
    away_yellow_cards_over_25: [score.awayYellow, 2.5],
    home_cards_over_05: [score.homeYellow !== null && score.homeRed !== null ? score.homeYellow + score.homeRed : null, 0.5],
    home_cards_over_15: [score.homeYellow !== null && score.homeRed !== null ? score.homeYellow + score.homeRed : null, 1.5],
    home_cards_over_25: [score.homeYellow !== null && score.homeRed !== null ? score.homeYellow + score.homeRed : null, 2.5],
    away_cards_over_05: [score.awayYellow !== null && score.awayRed !== null ? score.awayYellow + score.awayRed : null, 0.5],
    away_cards_over_15: [score.awayYellow !== null && score.awayRed !== null ? score.awayYellow + score.awayRed : null, 1.5],
    away_cards_over_25: [score.awayYellow !== null && score.awayRed !== null ? score.awayYellow + score.awayRed : null, 2.5],
    offsides_over_15: [totalOffsides, 1.5], offsides_over_25: [totalOffsides, 2.5],
    offsides_over_35: [totalOffsides, 3.5],
    home_offsides_over_05: [score.homeOffsides, 0.5], home_offsides_over_15: [score.homeOffsides, 1.5],
    home_offsides_over_25: [score.homeOffsides, 2.5], away_offsides_over_05: [score.awayOffsides, 0.5],
    away_offsides_over_15: [score.awayOffsides, 1.5], away_offsides_over_25: [score.awayOffsides, 2.5],
    home_saves_over_15: [score.homeSaves, 1.5], home_saves_over_25: [score.homeSaves, 2.5],
    home_saves_over_35: [score.homeSaves, 3.5], away_saves_over_15: [score.awaySaves, 1.5],
    away_saves_over_25: [score.awaySaves, 2.5], away_saves_over_35: [score.awaySaves, 3.5],
    saves_over_45: [totalSaves, 4.5], saves_over_55: [totalSaves, 5.5], saves_over_65: [totalSaves, 6.5],
    throw_ins_over_255: [totalThrowIns, 25.5], throw_ins_over_295: [totalThrowIns, 29.5],
    home_throw_ins_over_125: [score.homeThrowIns, 12.5],
    home_throw_ins_over_145: [score.homeThrowIns, 14.5],
    home_throw_ins_over_165: [score.homeThrowIns, 16.5],
    away_throw_ins_over_125: [score.awayThrowIns, 12.5],
    away_throw_ins_over_145: [score.awayThrowIns, 14.5],
    away_throw_ins_over_165: [score.awayThrowIns, 16.5],
  };
  if (key === "red_card_yes") {
    if (totalRed === null || (!yes && !no)) return null;
    return (totalRed > 0) === yes;
  }
  if (Object.prototype.hasOwnProperty.call(statLines, key)) {
    const [value, line] = statLines[key];
    if (value === null || (!yes && !no)) return null;
    return (value > line) === yes;
  }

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
      htAwayGoals: number(result.htAwayGoals),
      homeCorners: number(result.homeCorners), awayCorners: number(result.awayCorners),
      homeCorners1H: number(result.homeCorners1H), awayCorners1H: number(result.awayCorners1H),
      homeCorners2H: number(result.homeCorners2H), awayCorners2H: number(result.awayCorners2H),
      homeShots: number(result.homeShots), awayShots: number(result.awayShots),
      homeTarget: number(result.homeTarget), awayTarget: number(result.awayTarget),
      homeFouls: number(result.homeFouls), awayFouls: number(result.awayFouls),
      homeYellow: number(result.homeYellow), awayYellow: number(result.awayYellow),
      homeRed: number(result.homeRed), awayRed: number(result.awayRed),
      homeOffsides: number(result.homeOffsides), awayOffsides: number(result.awayOffsides),
      homeSaves: number(result.homeSaves), awaySaves: number(result.awaySaves),
      homeThrowIns: number(result.homeThrowIns), awayThrowIns: number(result.awayThrowIns)
    };
    const goalMarket = ["btts","btts_h1","btts_h2","both_halves_btts","first_half_home_goal","first_half_away_goal","totals","alternate_totals","six_plus_goals","total_goals_6_plus"].includes(forecast.market_key);
    if (goalMarket && [score.homeGoals, score.awayGoals, score.htHomeGoals, score.htAwayGoals].some(v => v === null)) {
      rejected.invalidScore++; continue;
    }
    const settled = resultFor(forecast.market_key, forecast.selection, score);
    if (settled === null) {
      if (![
        "btts","btts_h1","btts_h2","both_halves_btts","first_half_home_goal","first_half_away_goal",
        "totals","alternate_totals","six_plus_goals","total_goals_6_plus","red_card_yes",
        "corners_over_75","corners_over_85","corners_over_95","corners_over_105",
        "first_half_corners_over_45","first_half_corners_over_55","first_half_corners_over_65",
        "second_half_corners_over_45","second_half_corners_over_55","second_half_corners_over_65",
        "home_corners_over_25","home_corners_over_35","home_corners_over_45",
        "away_corners_over_25","away_corners_over_35","away_corners_over_45",
        "shots_over_215","shots_over_235","shots_over_255",
        "shots_on_target_over_75","shots_on_target_over_85","shots_on_target_over_95",
        "fouls_over_215","fouls_over_235","fouls_over_255",
        "home_fouls_over_85","home_fouls_over_105","home_fouls_over_125",
        "away_fouls_over_85","away_fouls_over_105","away_fouls_over_125",
        "home_shots_on_target_over_25","home_shots_on_target_over_35","home_shots_on_target_over_45",
        "away_shots_on_target_over_25","away_shots_on_target_over_35","away_shots_on_target_over_45",
        "home_shots_over_85","home_shots_over_105","home_shots_over_125",
        "away_shots_over_85","away_shots_over_105","away_shots_over_125",
        "home_offsides_over_05","home_offsides_over_15","home_offsides_over_25",
        "away_offsides_over_05","away_offsides_over_15","away_offsides_over_25",
        "home_saves_over_15","home_saves_over_25","home_saves_over_35",
        "away_saves_over_15","away_saves_over_25","away_saves_over_35",
        "home_cards_over_05","home_cards_over_15","home_cards_over_25",
        "away_cards_over_05","away_cards_over_15","away_cards_over_25",
        "cards_over_25","cards_over_35","cards_over_45",
        "yellow_cards_over_25","yellow_cards_over_35","yellow_cards_over_45",
        "offsides_over_15","offsides_over_25","offsides_over_35",
        "saves_over_45","saves_over_55","saves_over_65",
        "throw_ins_over_255","throw_ins_over_295"
      ].includes(forecast.market_key)) rejected.unsupportedMarket++;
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
          ? (["six_plus_goals", "total_goals_6_plus"].includes(key) ? "6+" :
            /(?:^|_)(?:goals|corners|shots|fouls|cards|yellow_cards|offsides|saves|throw_ins)_/.test(key) ? "Üst" : "Var")
          : (["six_plus_goals", "total_goals_6_plus"].includes(key) ? "Alt 5.5" :
            /(?:^|_)(?:goals|corners|shots|fouls|cards|yellow_cards|offsides|saves|throw_ins)_/.test(key) ? "Alt" : "Yok"),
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
