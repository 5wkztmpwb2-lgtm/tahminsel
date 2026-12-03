"use strict";

(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TahminselPredictionV3 = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const VERSION = "3.0.0";
  const TABS = ["Genel", "Yeni", "Taraf", "Alt Üst", "Goller", "Korner/Kart", "Skor", "Oyuncu/Özel", "Takım"];
  const MARKET_CATALOG = (typeof globalThis !== "undefined" && globalThis.TahminselMarketCatalogV2) ||
    (typeof require === "function" ? require("./bet-market-catalog-v2.js") : null);
  const BET_RULES = (typeof globalThis !== "undefined" && globalThis.TahminselBetRules) ||
    (typeof require === "function" ? require("./bet-market-rules.js") : null);
  const DECISION_DEFAULTS = Object.freeze({
    minEdgePct: 2.5,
    minExpectedValuePct: 2,
    minOdds: 1.2,
    maxOdds: 20,
    minModelProbability: 0.03,
    maxModelProbability: 0.97,
    maxOddsAgeHours: 24,
    minSamplesForFullWeight: 80,
    maxModelWeight: 0.72,
    minConfidence: 48
  });
  const FIELDS = {
    goals: ["ft_home", "ft_away"],
    firstGoals: ["ht_home", "ht_away"],
    corners: ["home_corners", "away_corners"],
    firstCorners: ["home_corners_1h", "away_corners_1h"],
    secondCorners: ["home_corners_2h", "away_corners_2h"],
    yellow: ["home_yellow", "away_yellow"],
    red: ["home_red", "away_red"],
    shots: ["home_shots", "away_shots"],
    shotsOnTarget: ["home_target", "away_target"],
    fouls: ["home_fouls", "away_fouls"],
    offsides: ["home_offsides", "away_offsides"],
    throwIns: ["home_throw_ins", "away_throw_ins"],
    goalKicks: ["home_goal_kicks", "away_goal_kicks"]
  };

  function n(value) {
    if (value === null || value === undefined || value === "") return null;
    const v = Number(value);
    return Number.isFinite(v) ? v : null;
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function norm(v) {
    return String(v || "").toLocaleLowerCase("tr").normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i")
      .replace(/[^a-z0-9+./-]+/g, " ").trim().replace(/\s+/g, " ");
  }
  function mean(xs) {
    const a = xs.map(n).filter(v => v !== null);
    return a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
  }
  function weightedMean(xs) {
    const a = xs.map(n).filter(v => v !== null);
    if (!a.length) return null;
    let sum = 0, weights = 0;
    a.forEach((v, i) => { const w = 1 + i / Math.max(1, a.length - 1); sum += v * w; weights += w; });
    return sum / weights;
  }
  function poisson(lambda, k) {
    if (!Number.isFinite(lambda) || lambda < 0 || !Number.isInteger(k) || k < 0) return 0;
    let p = Math.exp(-lambda);
    for (let i = 1; i <= k; i++) p *= lambda / i;
    return p;
  }
  function distribution(lambda, max = 18) {
    if (!Number.isFinite(lambda) || lambda < 0) return null;
    const out = Array.from({ length: max + 1 }, (_, k) => poisson(lambda, k));
    const total = out.reduce((a, b) => a + b, 0);
    return total > 0 ? out.map(v => v / total) : null;
  }
  function matrix(homeLambda, awayLambda, max = 12) {
    const h = distribution(homeLambda, max), a = distribution(awayLambda, max);
    if (!h || !a) return null;
    return h.map((ph, hg) => a.map((pa, ag) => ph * pa));
  }
  function sumMatrix(m, test) {
    if (!m) return null;
    let sum = 0;
    m.forEach((row, h) => row.forEach((p, a) => { if (test(h, a)) sum += p; }));
    return clamp(sum, 0, 1);
  }
  function venueRows(rows, team, venue) {
    const key = norm(team).replace(/\s/g, "");
    return rows.filter(r => norm(venue === "home" ? r.home : r.away).replace(/\s/g, "") === key);
  }
  function estimatePair(rows, match, homeField, awayField) {
    const completePairs = (games, team) => {
      const key = norm(team).replace(/\s/g, "");
      return games.filter(row => {
        const isHome = norm(row.home).replace(/\s/g, "") === key;
        return n(row[isHome ? homeField : awayField]) !== null &&
          n(row[isHome ? awayField : homeField]) !== null;
      });
    };
    const homeVenueRows = completePairs(venueRows(rows, match.home, "home"), match.home);
    const awayVenueRows = completePairs(venueRows(rows, match.away, "away"), match.away);
    const teamRows = team => {
      const key = norm(team).replace(/\s/g, "");
      return completePairs(rows.filter(row =>
        norm(row.home).replace(/\s/g, "") === key ||
        norm(row.away).replace(/\s/g, "") === key
      ), team);
    };
    const summarizeTeam = (games, team) => {
      const key = norm(team).replace(/\s/g, "");
      const own = [], against = [];
      games.forEach(row => {
        const isHome = norm(row.home).replace(/\s/g, "") === key;
        own.push(n(row[isHome ? homeField : awayField]));
        against.push(n(row[isHome ? awayField : homeField]));
      });
      return { for: weightedMean(own), against: weightedMean(against), n: games.length };
    };
    // Venue preference is based on usable paired statistics, not raw fixture count.
    // If venue-specific rows lack this metric, fall back to the team's complete all-venue sample.
    const homeGames = homeVenueRows.length >= 2 ? homeVenueRows : teamRows(match.home);
    const awayGames = awayVenueRows.length >= 2 ? awayVenueRows : teamRows(match.away);
    const home = summarizeTeam(homeGames, match.home);
    const away = summarizeTeam(awayGames, match.away);
    const leagueHome = mean(rows.map(r => n(r[homeField])));
    const leagueAway = mean(rows.map(r => n(r[awayField])));
    const shrink = (v, count, base) => v === null ? null : base === null ? v : (v * count + base * 4) / (count + 4);
    if ([home.for, home.against, away.for, away.against].some(v => v === null)) return null;
    const hf = shrink(home.for, home.n, leagueHome);
    const ha = shrink(home.against, home.n, leagueAway);
    const af = shrink(away.for, away.n, leagueAway);
    const aa = shrink(away.against, away.n, leagueHome);
    // Goal lambdas are bounded for score-matrix stability. Match statistics
    // (shots, fouls, corners, cards, etc.) must retain their real scale.
    const isGoalMetric = ["ft_home", "ht_home", "sh_home"].includes(homeField);
    const upperBound = isGoalMetric ? 8 : 100;
    return {
      home: clamp((hf + aa) / 2, 0.01, upperBound),
      away: clamp((af + ha) / 2, 0.01, upperBound),
      homeSamples: home.n, awaySamples: away.n
    };
  }
  function categoryFor(market) {
    if (market?.isNew === true || market?.is_new === true) return "Yeni";
    const key = norm(market.market_key || market.marketKey || market.key);
    const name = norm(market.name || market.category);
    const source = key + " " + name;
    if (/player|oyuncu|scorer|assist|gol atan oyuncu|kart gorur/.test(source)) return "Oyuncu/Özel";
    if (/corner|korner|card|kart|booking|shot|sut|foul|faul|offside|ofsayt|throw|tac|goal kick|aut/.test(source)) return "Korner/Kart";
    if (/correct score|dogru skor|score|skor/.test(source)) return "Skor";
    if (/first half home goal|first half away goal|ilk yari ev sahibi gol|ilk yari deplasman gol/.test(source)) return "Goller";
    if (/team|takim|home team|away team|ev sahibi|deplasman/.test(source)) return "Takım";
    if (/over|under|total|totals|alt ust|alt/.test(source)) return "Alt Üst";
    if (/btts|both teams|karsilikli gol|first goal|ilk gol|goal|gol/.test(source)) return "Goller";
    if (/h2h|winner|match result|result|taraf|double chance|handicap|iy ms|halftime fulltime/.test(source)) return "Taraf";
    return "Genel";
  }
  function eventProbability(market, outcome, context) {
    const key = norm(market.market_key || market.marketKey || market.key);
    const name = norm(market.name || market.category);
    const rawPick = String(outcome.name || outcome.description || "").trim().toLocaleLowerCase("tr");
    const pick = norm(rawPick);
    const rule = BET_RULES?.identifyMarket({
      key: market.market_key || market.marketKey || market.key,
      name: market.name || market.category,
      sourceProvider: market.sourceProvider || market.provider,
      providerMarketId: market.providerMarketId,
      period: market.period ?? market.periodName ?? market.period_name
    });
    const semanticSource = norm(rule?.key || key) + " " + key + " " + name;
    const semanticPeriod = BET_RULES?.expectedPeriod?.(rule) ||
      BET_RULES?.canonicalPeriod?.(market.period ?? market.periodName ?? market.period_name) || null;
    const canonicalPick = rule
      ? BET_RULES.normalizeSelection(rawPick, rule.type, context.match)
      : null;
    // Unknown markets and unparsed selections are audit-only: never let
    // generic text heuristics manufacture a prediction for them.
    if (!rule || canonicalPick === null) return null;
    const line = n(market.point ?? market.line) ?? (pick.match(/\d+(?:[.,]\d+)?/) ? Number(pick.match(/\d+(?:[.,]\d+)?/)[0].replace(",", ".")) : null);
    const { full, first, second, stats, scoreMatrix, firstMatrix, secondMatrix } = context;
    const isYes = canonicalPick === "yes" || /^(var|yes|evet|gol atar|olur|1)$/.test(pick);
    const isNo = canonicalPick === "no" || /^(yok|no|hayir|gol atmaz|olmaz|2)$/.test(pick);
    if (/player|oyuncu|scorer|assist/.test(semanticSource)) {
      const supplied = n(outcome.model_probability ?? outcome.probability);
      if (supplied === null) return null;
      return supplied > 1 ? supplied / 100 : supplied;
    }
    const over = canonicalPick === "over" || /^(ust|over)/.test(pick), under = canonicalPick === "under" || /^(alt|under)/.test(pick);
    const totalProb = (dist, threshold, side) => {
      if (!dist || threshold === null) return null;
      let p = 0;
      dist.forEach((v, k) => { if (side === "over" ? k > threshold : k <= threshold) p += v; });
      return p;
    };
    // Half-specific 1X2 markets must use that half's score distribution.
    // If half-time history is missing, do not substitute full-time probabilities.
    if (rule?.key === "h2h_3_way_h1" || rule?.key === "h2h_3_way_h2") {
      const distribution = rule.key === "h2h_3_way_h1" ? firstMatrix : secondMatrix;
      if (!distribution) return null;
      const homeWin = sumMatrix(distribution, (home, away) => home > away);
      const draw = sumMatrix(distribution, (home, away) => home === away);
      const awayWin = sumMatrix(distribution, (home, away) => home < away);
      return canonicalPick === "1" ? homeWin :
        canonicalPick === "x" ? draw :
        canonicalPick === "2" ? awayWin : null;
    }
    if (rule?.type === "combo" || /halftime fulltime|iy ms/.test(semanticSource)) {
      if (!firstMatrix || !secondMatrix) return null;
      const aliases = { "1/1":"11", "1/x":"1x", "1/0":"1x", "1/2":"12", "x/1":"x1", "0/1":"x1", "x/x":"xx", "0/0":"xx", "x/2":"x2", "0/2":"x2", "2/1":"21", "2/x":"2x", "2/0":"2x", "2/2":"22" };
      const compactPick = rawPick.replace(/\s/g, "");
      const code = canonicalPick || aliases[compactPick] || compactPick.replace(/0/g, "x");
      // Calculate all nine HT/FT outcomes once per match context, not once per selection.
      // The same probability matrix is shared by every outcome in this market.
      if (!context.halfTimeFullTimeProbabilities) {
        const probabilities = {
          "11": 0, "1x": 0, "12": 0, "x1": 0, "xx": 0,
          "x2": 0, "21": 0, "2x": 0, "22": 0
        };
        firstMatrix.forEach((firstRow, fh) => firstRow.forEach((firstP, fa) => {
          const half = fh > fa ? "1" : fh < fa ? "2" : "x";
          secondMatrix.forEach((secondRow, sh) => secondRow.forEach((secondP, sa) => {
            const finalHome = fh + sh, finalAway = fa + sa;
            const finalSide = finalHome > finalAway ? "1" : finalHome < finalAway ? "2" : "x";
            probabilities[half + finalSide] += firstP * secondP;
          }));
        }));
        context.halfTimeFullTimeProbabilities = probabilities;
      }
      return context.halfTimeFullTimeProbabilities[code] ?? null;
    }
    if (/correct score|dogru skor/.test(semanticSource)) {
      const scoreData = semanticPeriod === "IY" ? firstMatrix : semanticPeriod === "2Y" ? secondMatrix : scoreMatrix;
      const m = rawPick.match(/(\d+)\s*[-:]\s*(\d+)/) || rawPick.match(/:(\d+)\|[^:]+:(\d+)/);
      if (!scoreData) return null;
      if (m) return scoreData[Number(m[1])]?.[Number(m[2])] ?? null;
      if (canonicalPick === "diger") {
        const marketOutcomes = Array.isArray(market.outcomes) ? market.outcomes : [];
        const otherSelections = marketOutcomes.filter(item =>
          BET_RULES.normalizeSelection(item.name || item.label || item.selection, rule.type, context.match) === "diger"
        );
        if (otherSelections.length !== 1) return null;
        let listedProbability = 0;
        for (const item of marketOutcomes) {
          const selection = BET_RULES.normalizeSelection(item.name || item.label || item.selection, rule.type, context.match);
          if (selection === "diger") continue;
          const score = String(item.name || item.label || item.selection || "").match(/(\d+)\s*[-:]\s*(\d+)/);
          if (!score) return null;
          const probability = scoreData[Number(score[1])]?.[Number(score[2])];
          if (probability === null || probability === undefined) return null;
          listedProbability += probability;
        }
        return Math.max(0, 1 - listedProbability);
      }
      return null;
    }
    if (/btts|karsilikli gol/.test(semanticSource) && rule?.type !== "firstHalfCombo" && !/first_half_result_btts|first half result/.test(semanticSource)) {
      if (rule?.type === "bothHalvesBtts" || /both halves|her iki yari/.test(semanticSource)) {
        const firstP = context.bttsFirst, secondP = context.bttsSecond;
        if (firstP === null || firstP === undefined || secondP === null || secondP === undefined) return null;
        const parts = canonicalPick ? canonicalPick.split("_") : rawPick.split(/[\/|]/);
        if (parts.length === 2) {
          const firstYes = parts[0] === "yes" || /var|yes|evet/.test(parts[0]);
          const firstNo = parts[0] === "no" || /yok|no|hayir/.test(parts[0]);
          const secondYes = parts[1] === "yes" || /var|yes|evet/.test(parts[1]);
          const secondNo = parts[1] === "no" || /yok|no|hayir/.test(parts[1]);
          if ((firstYes || firstNo) && (secondYes || secondNo)) {
            return (firstYes ? firstP : 1 - firstP) * (secondYes ? secondP : 1 - secondP);
          }
        }
        const p = context.bttsBothHalves;
        return p === null ? null : isYes ? p : isNo ? 1 - p : null;
      }
      const p = semanticPeriod === "IY" ? context.bttsFirst : semanticPeriod === "2Y" ? context.bttsSecond : context.btts;
      return p === null ? null : isYes ? p : isNo ? 1 - p : null;
    }
    if (rule?.type === "firstHalfCombo" || /first half result.*btts|first_half_result_btts|ilk yari sonucu ve karsilikli gol/.test(semanticSource)) {
      if (!firstMatrix) return null;
      const resultCode = canonicalPick?.split("_")[0] || rawPick.match(/(^|\s)(1|x|2)(\s|$)/)?.[2] || null;
      const wantsYes = canonicalPick?.endsWith("_yes") || /var|yes|evet/.test(rawPick);
      const wantsNo = canonicalPick?.endsWith("_no") || /yok|no|hayir/.test(rawPick);
      if (!resultCode || (!wantsYes && !wantsNo)) return null;
      return sumMatrix(firstMatrix, (h,a) => {
        const side = h > a ? "1" : h < a ? "2" : "x";
        const btts = h > 0 && a > 0;
        return side === resultCode && (wantsYes ? btts : !btts);
      });
    }
    if (/first half home goal|ilk yari ev sahibi gol/.test(semanticSource)) {
      const p = sumMatrix(firstMatrix, (h) => h > 0);
      return (isYes || over) ? p : (isNo || under) && p !== null ? 1 - p : null;
    }
    if (/first half away goal|ilk yari deplasman gol/.test(semanticSource)) {
      const p = sumMatrix(firstMatrix, (_,a) => a > 0);
      return isYes ? p : isNo && p !== null ? 1 - p : null;
    }
    if (/most goals half|hangi yari.*fazla gol|en cok gol atilan yari/.test(semanticSource)) {
      if (!firstMatrix || !secondMatrix) return null;
      let firstP = 0, secondP = 0, equalP = 0;
      firstMatrix.forEach((fr, fh) => fr.forEach((fp, fa) => {
        secondMatrix.forEach((sr, sh) => sr.forEach((sp, sa) => {
          const diff = fh + fa - sh - sa;
          const p = fp * sp;
          if (diff > 0) firstP += p; else if (diff < 0) secondP += p; else equalP += p;
        }));
      }));
      if (/ilk yari|first/.test(pick)) return firstP;
      if (/ikinci yari|second/.test(pick)) return secondP;
      if (/berab|esit|equal/.test(pick)) return equalP;
      return null;
    }
    if (rule?.type === "drawNoBet" || key === "draw_no_bet") {
      if (!scoreMatrix) return null;
      const homeWin = sumMatrix(scoreMatrix, (h,a) => h > a);
      const awayWin = sumMatrix(scoreMatrix, (h,a) => h < a);
      const decisive = homeWin + awayWin;
      if (decisive <= 0) return null;
      if (canonicalPick === "1") return homeWin / decisive;
      if (canonicalPick === "2") return awayWin / decisive;
      return null;
    }
    if (/h2h|match result|mac sonucu|ilk yari sonucu/.test(semanticSource)) {
      const d = semanticPeriod === "IY" ? firstMatrix : semanticPeriod === "2Y" ? secondMatrix : scoreMatrix;
      if (!d) return null;
      const p1 = sumMatrix(d, (h,a)=>h>a), px = sumMatrix(d,(h,a)=>h===a), p2 = sumMatrix(d,(h,a)=>h<a);
      if (canonicalPick === "x" || /beraberlik|draw|^x$/.test(pick)) return px;
      if (canonicalPick === "1" || /ev sahibi|home|^1$/.test(pick)) return p1;
      if (canonicalPick === "2" || /deplasman|away|^2$/.test(pick)) return p2;
      if (pick === "1x") return p1 + px;
      if (pick === "12") return p1 + p2;
      if (pick === "x2") return px + p2;
    }
    if (/corner|korner|card|kart|shot|sut|foul|faul|offside|ofsayt|throw|tac|goal kick|aut/.test(semanticSource)) {
      const metric = /corner|korner/.test(semanticSource)
        ? (/h1|first half|ilk yari/.test(semanticSource) ? stats.firstCorners :
          /h2|second half|ikinci yari/.test(semanticSource) ? stats.secondCorners : stats.corners)
        : /yellow card|sari kart/.test(semanticSource) ? stats.yellow
        : /red card|kirmizi kart/.test(semanticSource) ? stats.red
        : /card|kart/.test(semanticSource) ? stats.cards
        : /target|isabetli/.test(semanticSource) ? stats.shotsOnTarget
        : /shot|sut/.test(semanticSource) ? stats.shots :
        /foul|faul/.test(semanticSource) ? stats.fouls :
        /offside|ofsayt/.test(semanticSource) ? stats.offsides :
        /throw|tac/.test(semanticSource) ? stats.throwIns : stats.goalKicks;
      if (!metric || line === null) return null;
      const d = distribution(metric.total, 35);
      let probability = over ? totalProb(d, line, "over") : under ? totalProb(d, line, "under") : null;
      // Historical walk-forward validation found weak calibration in rare red-card
      // events and a slight overconfidence in full-match corner totals. Pull only
      // these two markets toward their same-league empirical rate; leave all other
      // statistical markets on the original team-rate model.
      const redCardMarket = /red card|kirmizi kart/.test(semanticSource) && line === 0.5;
      const fullMatchCorners = /corner|korner/.test(semanticSource) &&
        !/h1|first half|ilk yari|h2|second half|ikinci yari/.test(semanticSource) && line === 9.5;
      if (probability !== null && (redCardMarket || fullMatchCorners)) {
        const fields = redCardMarket ? ["home_red", "away_red"] : ["home_corners", "away_corners"];
        const history = context.history || [];
        const eligible = history.filter(row =>
          fields.every(field => n(row[field]) !== null)
        );
        if (redCardMarket && eligible.length < 20) return null;
        if (eligible.length >= 20) {
          const empiricalOver = eligible.filter(row =>
            n(row[fields[0]]) + n(row[fields[1]]) > line
          ).length / eligible.length;
          const empirical = over ? empiricalOver : 1 - empiricalOver;
          const historicalWeight = redCardMarket ? 1.0 : 0.5;
          probability = probability * (1 - historicalWeight) + empirical * historicalWeight;
        }
      }
      return probability;
    }
    if (/first goal|ilk gol/.test(semanticSource)) {
      if (!full) return null;
      const total = full.home + full.away;
      if (total <= 0) return null;
      const noGoal = Math.exp(-total);
      if (/gol yok|no goal|olmaz/.test(pick)) return noGoal;
      if (/ev sahibi|home|^1$/.test(pick)) return (1 - noGoal) * full.home / total;
      if (/deplasman|away|^2$/.test(pick)) return (1 - noGoal) * full.away / total;
      return null;
    }
    if (/home team|ev sahibi takim|home total|home_team/.test(semanticSource)) {
      const lambda = key.includes("h1") || name.includes("ilk yari") ? first?.home : full?.home;
      if (lambda === null || lambda === undefined || line === null) return null;
      const d = distribution(lambda, 18);
      return over ? totalProb(d, line, "over") : under ? totalProb(d, line, "under") : null;
    }
    if (/away team|deplasman takim|away total|away_team/.test(semanticSource)) {
      const lambda = key.includes("h1") || name.includes("ilk yari") ? first?.away : full?.away;
      if (lambda === null || lambda === undefined || line === null) return null;
      const d = distribution(lambda, 18);
      return over ? totalProb(d, line, "over") : under ? totalProb(d, line, "under") : null;
    }
    if (/6\s*(?:\+|plus)|\+\s*6|6 gol/.test(semanticSource)) {
      const selectedPair = semanticPeriod === "IY" ? first : semanticPeriod === "2Y" ? second : full;
      const lambda = selectedPair ? selectedPair.home + selectedPair.away : null;
      if (lambda === null) return null;
      return totalProb(distribution(lambda, 18), 5, "over");
    }
    if (/total|totals|alt ust|gol/.test(semanticSource)) {
      const selectedPair = /(^| )h1( |$)|first half|ilk yari/.test(semanticSource) ? first :
        /(^| )h2( |$)|second half|ikinci yari/.test(semanticSource) ? second : full;
      const lambda = selectedPair ? selectedPair.home + selectedPair.away : null;
      if (line === null || lambda === null) return null;
      const d = distribution(lambda, 18);
      return over ? totalProb(d, line, "over") : under ? totalProb(d, line, "under") : null;
    }
    if (/^1$|var|yes|gol atar/.test(pick) && /goal|gol|score/.test(semanticSource)) {
      const p = context.btts;
      return isYes ? p : isNo ? 1 - p : null;
    }
    return null;
  }

  function buildContext(match, rows) {
    const full = estimatePair(rows, match, "ft_home", "ft_away");
    const first = estimatePair(rows, match, "ht_home", "ht_away");
    const second = estimatePair(rows, match, "sh_home", "sh_away");
    const metric = field => estimatePair(rows, match, field[0], field[1]);
    const stats = {};
    for (const [key, fields] of Object.entries(FIELDS)) {
      if (key === "goals" || key === "firstGoals") continue;
      const value = metric(fields);
      if (value) stats[key] = { ...value, total: value.home + value.away };
    }
    if (stats.yellow && stats.red) {
      stats.cards = {
        home: stats.yellow.home + stats.red.home,
        away: stats.yellow.away + stats.red.away,
        total: stats.yellow.home + stats.red.home + stats.yellow.away + stats.red.away,
        homeSamples: Math.min(stats.yellow.homeSamples, stats.red.homeSamples),
        awaySamples: Math.min(stats.yellow.awaySamples, stats.red.awaySamples)
      };
    }
    if (full) {
      const scoreMatrix = matrix(full.home, full.away, 12);
      const firstMatrix = first ? matrix(first.home, first.away, 8) : null;
      const secondMatrix = second ? matrix(second.home, second.away, 8) : null;
      const btts = sumMatrix(scoreMatrix, (h,a)=>h>0 && a>0);
      const bttsFirst = sumMatrix(firstMatrix, (h,a)=>h>0 && a>0);
      const bttsSecond = sumMatrix(secondMatrix, (h,a)=>h>0 && a>0);
      const bttsBothHalves = bttsFirst !== null && bttsSecond !== null ? bttsFirst * bttsSecond : null;
      return { match, history: rows, full, first, second, stats, scoreMatrix, firstMatrix, secondMatrix, btts, bttsFirst, bttsSecond, bttsBothHalves };
    }
    return { match, history: rows, full, first, second, stats, scoreMatrix:null, firstMatrix:null, secondMatrix:null, btts:null, bttsFirst:null, bttsSecond:null, bttsBothHalves:null };
  }

  function sampleSizeForMarket(market, context, fallback) {
    const source = norm(market.market_key || market.marketKey || market.key) + " " + norm(market.name);
    if (/player|oyuncu|scorer|assist/.test(source)) return Number(market.samples) || 0;
    let pair = context.full;
    const isHalfTimeFullTime = /halftime_fulltime|iy ms|ilk yari \/ mac sonucu/.test(source);
    if (isHalfTimeFullTime) {
      // HT/FT is built from first-half and second-half goal distributions.
      // Confidence must reflect the weaker half-specific sample, not full-time coverage.
      if (!context.first || !context.second) return 0;
      return Math.min(context.first.homeSamples, context.first.awaySamples,
        context.second.homeSamples, context.second.awaySamples);
    }
    if (/h1|first half|ilk yari/.test(source)) pair = context.first || context.full;
    else if (/h2|second half|ikinci yari/.test(source)) pair = context.second || context.full;
    const metric = /corner|korner/.test(source)
      ? (/h1|first half|ilk yari/.test(source) ? context.stats.firstCorners :
        /h2|second half|ikinci yari/.test(source) ? context.stats.secondCorners : context.stats.corners)
      : /yellow card|sari kart/.test(source) ? context.stats.yellow
      : /red card|kirmizi kart/.test(source) ? context.stats.red
      : /card|kart/.test(source) ? context.stats.cards
      : /target|isabetli/.test(source) ? context.stats.shotsOnTarget
      : /shot|sut/.test(source) ? context.stats.shots :
      /foul|faul/.test(source) ? context.stats.fouls :
      /offside|ofsayt/.test(source) ? context.stats.offsides :
      /throw|tac/.test(source) ? context.stats.throwIns :
      /goal kick|aut/.test(source) ? context.stats.goalKicks : null;
    if (metric) return Math.min(metric.homeSamples, metric.awaySamples);
    if (pair) return Math.min(pair.homeSamples, pair.awaySamples);
    if (/h2h|btts|goal|gol|total|totals|iy ms|halftime|score|skor/.test(source)) return 0;
    return Number(market.samples) || fallback || 0;
  }

  function noVigProbabilities(market, outcomes, nowMs, config) {
    const odds = outcomes.map(outcome => n(outcome.odds ?? outcome.price));
    const ages = outcomes.map(outcome => {
      const stamp = market.updatedAt || market.updated_at || outcome.updatedAt || outcome.updated_at || null;
      const stampMs = stamp ? Date.parse(stamp) : NaN;
      return Number.isFinite(stampMs) ? (nowMs - stampMs) / 3600000 : null;
    });
    const complete = odds.length > 0 && odds.every((price, index) =>
      price !== null && price > 1 &&
      ages[index] !== null && ages[index] >= 0 && ages[index] <= config.maxOddsAgeHours
    );
    if (!complete) return { probabilities: outcomes.map(() => null), ages, odds, complete: false };
    const implied = odds.map(price => 1 / price);
    const total = implied.reduce((sum, value) => sum + value, 0);
    return {
      probabilities: total > 0 ? implied.map(value => value / total) : outcomes.map(() => null),
      ages, odds, complete: total > 0
    };
  }

  function confidenceScore(probabilityValue, edgePct, samples, ageHours, hasMarket) {
    const probabilityStrength = clamp((probabilityValue - 0.35) / 0.45, 0, 1) * 26;
    const edgeStrength = clamp((edgePct || 0) / 10, 0, 1) * 28;
    const sampleStrength = clamp(Math.log1p(samples) / Math.log1p(100), 0, 1) * 24;
    const freshnessStrength = ageHours === null
      ? (hasMarket ? 0 : 8)
      : clamp(1 - ageHours / DECISION_DEFAULTS.maxOddsAgeHours, 0, 1) * 14;
    return Math.round(clamp(probabilityStrength + edgeStrength + sampleStrength +
      freshnessStrength + (hasMarket ? 8 : 0), 0, 100));
  }

  function analyze(match, rows, markets, now, configOverrides = {}) {
    const nowMs = Number.isFinite(Number(now)) ? Number(now) : (Date.parse(now) || Date.now());
    const cutoffDate = String(match.date || match.kickoff || "").slice(0, 10);
    const cutoffMs = Date.parse(match.kickoff || match.date || "");
    const history = (Array.isArray(rows) ? rows : [])
      .filter(r => {
        // Keep stat-only archive rows: each market's estimator validates its own fields.
        // Goal/score markets naturally remain unavailable when FT/HT scores are missing.
        if (!r || !r.date || !r.home || !r.away) return false;
        const rowKickoff = r.kickoff || r.matchDateTime || r.dateTime;
        if (rowKickoff) {
          const rowMs = Date.parse(rowKickoff);
          return Number.isFinite(rowMs) && Number.isFinite(cutoffMs) && rowMs < cutoffMs;
        }
        // Date-only history has no reliable same-day ordering: exclude that day to prevent leakage.
        return String(r.date).slice(0, 10) < cutoffDate;
      })
      // weightedMean gives newer rows more weight; enforce chronological order because
      // provider/archive retrieval order is not guaranteed to be chronological.
      .sort((a, b) => {
        const dateA = Date.parse(a.kickoff || a.matchDateTime || a.dateTime || a.date);
        const dateB = Date.parse(b.kickoff || b.matchDateTime || b.dateTime || b.date);
        const chronological = (Number.isFinite(dateA) ? dateA : 0) - (Number.isFinite(dateB) ? dateB : 0);
        if (chronological !== 0) return chronological;
        return String(a.home || "").localeCompare(String(b.home || "")) ||
          String(a.away || "").localeCompare(String(b.away || ""));
      })
      .map(r => ({
        ...r,
        sh_home: n(r.sh_home) ?? (n(r.ht_home) === null ? null : n(r.ft_home) - n(r.ht_home)),
        sh_away: n(r.sh_away) ?? (n(r.ht_away) === null ? null : n(r.ft_away) - n(r.ht_away))
      }));
    const context = buildContext(match, history);
    const output = [];
    for (const market of Array.isArray(markets) ? markets : []) {
      const outcomes = Array.isArray(market.outcomes) ? market.outcomes : [];
      if (!outcomes.length) continue;
      const auditResult = BET_RULES?.auditMarkets?.([market], match);
      const auditRow = auditResult?.recognized?.[0] || null;
      const marketSemanticsValid = Boolean(auditRow?.valid);
      const config = { ...DECISION_DEFAULTS, ...(configOverrides || {}) };
      const oddsInfo = noVigProbabilities(market, outcomes, nowMs, config);
      const modelProbabilities = outcomes.map(outcome =>
        marketSemanticsValid ? eventProbability(market, outcome, context) : null
      );
      const modelTotal = modelProbabilities.reduce((sum, value) => sum + (value === null ? 0 : value), 0);
      const modelComplete = modelProbabilities.every(value => value !== null) &&
        modelTotal >= 0.98 && modelTotal <= 1.02;
      const samples = sampleSizeForMarket(market, context, history.length);
      const modelWeight = samples > 0
        ? Math.min(config.maxModelWeight,
            samples / (samples + config.minSamplesForFullWeight) * config.maxModelWeight)
        : 0;
      const rowsOut = outcomes.map((outcome, index) => {
        const p = modelProbabilities[index];
        const odds = oddsInfo.odds[index];
        const oddsAgeHours = oddsInfo.ages[index];
        const oddsFresh = oddsInfo.complete;
        const marketP = oddsInfo.probabilities[index];
        const estimatedP = p === null || !modelComplete
          ? null
          : marketP === null
            ? p
            : p * modelWeight + marketP * (1 - modelWeight);
        const edge = estimatedP !== null && marketP !== null
          ? (estimatedP - marketP) * 100 : null;
        const ev = estimatedP !== null && odds !== null && odds > 1
          ? (estimatedP * odds - 1) * 100 : null;
        const confidence = estimatedP === null ? 0 :
          confidenceScore(estimatedP, edge, samples, oddsAgeHours, oddsInfo.complete);
        const actionable = Boolean(
          oddsInfo.complete && modelComplete &&
          odds !== null && odds >= config.minOdds && odds <= config.maxOdds &&
          estimatedP !== null &&
          estimatedP >= config.minModelProbability &&
          estimatedP <= config.maxModelProbability &&
          edge !== null && edge >= config.minEdgePct &&
          ev !== null && ev >= config.minExpectedValuePct &&
          confidence >= config.minConfidence
        );
        const reasons = [];
        if (!marketSemanticsValid) {
          reasons.push(!auditRow
            ? "Pazar tanınmadı; tahmin üretilmedi."
            : auditRow.periodMismatch
              ? "Pazar dönemi seçilen bahis kuralıyla uyuşmuyor; tahmin üretilmedi."
              : auditRow.periodUnknown
                ? "Pazar dönemi doğrulanamadı; tahmin üretilmedi."
                : "Pazar seçenekleri anlamlandırma denetiminden geçmedi; tahmin üretilmedi.");
        }
        if (p === null || !modelComplete) reasons.push("Tam ve doğrulanmış model olasılık seti yok.");
        if (!oddsInfo.complete) reasons.push("Tüm seçenekler için güncel ve eşleşmiş oran yok.");
        if (samples < 10) reasons.push("Geçmiş örnek sayısı düşük.");
        if (edge === null || edge < config.minEdgePct) reasons.push("Piyasa karşısında yeterli olasılık avantajı yok.");
        if (ev === null || ev < config.minExpectedValuePct) reasons.push("Beklenen değer eşiği karşılanmıyor.");
        if (confidence < config.minConfidence) reasons.push("Güven eşiği karşılanmıyor.");
        return {
          selection: outcome.name,
          meaning: (MARKET_CATALOG && MARKET_CATALOG.getMarketById(market.market_id || market.marketId || market.id)?.meaning) || null,
          probability: p === null ? null : Number((p * 100).toFixed(2)),
          marketProbability: marketP === null ? null : Number((marketP * 100).toFixed(2)),
          estimatedProbability: estimatedP === null ? null : Number((estimatedP * 100).toFixed(2)),
          odds, oddsFresh,
          oddsAgeHours: oddsAgeHours === null ? null : Number(oddsAgeHours.toFixed(2)),
          impliedProbability: odds !== null && odds > 1 ? Number(((1 / odds) * 100).toFixed(2)) : null,
          edge: edge === null ? null : Number(edge.toFixed(2)),
          expectedValue: ev === null ? null : Number(ev.toFixed(2)),
          confidence,
          actionable,
          status: actionable ? "value_candidate" : p === null ? "insufficient_data" : "watch",
          reasons
        };
      });
      const sourceKey = norm(market.market_key || market.marketKey || market.key) + " " + norm(market.name || market.category);
      const otherIndex = outcomes.findIndex(outcome => /^(diger|other)$/.test(norm(outcome.name || outcome.description)));
      if (otherIndex >= 0 && /correct score|dogru skor/.test(sourceKey)) {
        const listedProbability = rowsOut.reduce((sum, item, index) =>
          index === otherIndex || item.probability === null ? sum : sum + item.probability, 0);
        rowsOut[otherIndex].probability = Number((clamp((100 - listedProbability) / 100, 0, 1) * 100).toFixed(2));
        rowsOut[otherIndex].status = "estimated";
      }
      output.push({
        tab: categoryFor(market),
        market: market.name || market.market_key || "Bahis",
        marketKey: market.market_key || market.marketKey || market.key || null,
        marketAudit: {
          valid: marketSemanticsValid,
          ruleKey: auditRow?.ruleKey || null,
          periodMismatch: Boolean(auditRow?.periodMismatch),
          periodUnknown: Boolean(auditRow?.periodUnknown),
          invalidOutcomeCount: auditRow?.invalidOutcomeCount ?? outcomes.length
        },
        provider: market.sourceProvider || null,
        bookmaker: market.bookmaker || null,
        updatedAt: market.updatedAt || null,
        line: n(market.point ?? market.line),
        samples,
        actionableCount: rowsOut.filter(item => item.actionable).length,
        outcomes: rowsOut
      });
    }
    const tabs = TABS.map(tab => ({
      name: tab,
      markets: output.filter(item => item.tab === tab)
    }));
    const estimatedSelections = output.reduce((sum, m) => sum + m.outcomes.filter(o => o.probability !== null).length, 0);
    return {
      engine: "Tahminsel Prediction Engine V3",
      version: VERSION,
      generatedAt: new Date(now || Date.now()).toISOString(),
      historyMatches: history.length,
      status: estimatedSelections ? "estimated" : "insufficient_data",
      tabs,
      marketCount: output.length,
      estimatedSelections
    };
  }

  return { VERSION, TABS, DECISION_DEFAULTS, analyze, buildContext, estimatePair, eventProbability };
});
