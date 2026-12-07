"use strict";
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TahminselCouponEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const STORAGE_KEY = "tahminselCouponsV1";
  const PROVIDER_ORDER = ["nesine", "oley", "bilyoner", "iddaa", "misli"];
  const MAX_MATCHES = 10;

  function normalize(value) {
    return String(value || "").toLocaleLowerCase("tr-TR")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/ı/g, "i").replace(/[^a-z0-9/+.-]+/g, " ").trim()
      .replace(/\s+/g, " ");
  }

  function probability(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    const p = n > 1 ? n / 100 : n;
    return p > 0 && p < 1 ? p : null;
  }

  function equivalentSelection(type, modelSelection, providerSelection, providerPoint) {
    const model = normalize(modelSelection);
    const provider = normalize(providerSelection);
    if (model === provider) return true;
    // +6 gol, Avrupa 5.5 üst çizgisiyle aynı kazanma koşuludur.
    if (type === "over_six_goals") {
      const compactModel = model.replace(/\s+/g, "");
      const isSixPlus = /^(?:6\+|6veustu|altigolveustu|over6|ust6|6\+gol)$/.test(compactModel);
      const isOver = /^(?:ust|over)(?:\s|$)/.test(provider);
      return isSixPlus && isOver && Number(providerPoint) === 5.5;
    }
    return false;
  }
  function providerOf(decision) {
    return normalize(decision?.sourceProvider || decision?.bookmaker || "");
  }

  function providerRank(decision) {
    const provider = providerOf(decision);
    const index = PROVIDER_ORDER.findIndex(name => provider.includes(name));
    return index < 0 ? 999 : index;
  }

  function classify(decision) {
    const market = normalize(decision?.market || "");
    const key = normalize(decision?.market_key || decision?.marketKey || decision?.pick?.market_key || "");
    const selection = normalize(decision?.pick?.selection || decision?.selection || "");
    const point = Number(decision?.point ?? decision?.pick?.point);
    const source = key + " " + market;

    if (
      key === "halftime fulltime" ||
      /iy ms|halftime fulltime|ilk yari mac sonucu|ilk yari\/mac sonucu|1\.? yari\s*\/\s*mac sonucu/.test(market)
    ) {
      return /^([1x2])\s*\/\s*([1x2])$/.test(selection.replace(/\s/g, "").replace(/0/g,"x")) ? "iyms" : null;
    }
    if (/ilk yari sonucu ve karsilikli gol|first half result and btts/.test(source)) {
      const comboSelection=selection.replace(/^(?:ilk yari|1\.?\s*yari|1\.?\s*y|iy)\s*/,"").replace(/\b0\b/g,"x");
      return /^[1x2]\s+ve\s+(var|yok|yes|no)$/.test(comboSelection) ? "first_half_result_btts" : null;
    }
    const modelBothHalvesMarket = /model both halves btts/.test(key);
    if (modelBothHalvesMarket) {
      // Tahminsel birleşik model pazarı tek Var/Yok olasılığı üretir.
      return /^(var|yes|evet)$/.test(selection) ? "both_halves_btts" : null;
    }
    if (
      /both halves btts|both teams to score in both halves|both halves both teams|her iki yarida karsilikli gol|her iki yari kg|1\.? yari ve 2\.? yari(da)? karsilikli gol|1\.? yari ve 2\.? yari da karsilikli gol olur/.test(source)
    ) {
      return /^(var|yes|evet|yok|no|hayir)\s*\/\s*(var|yes|evet|yok|no|hayir)$/.test(selection)
        ? "both_halves_btts" : null;
    }
    if (/correct score h1|ilk yari dogru skor|ilk yari diger/.test(source)) {
      return /^(diger|other|diger skor|other score)$/.test(selection) ? "first_half_other" : null;
    }
    if (
      /btts h1|btts first half|ilk yari karsilikli gol|ilk yari kg|1\.? yari karsilikli gol/.test(source)
    ) {
      return /^(var|yes|evet|yok|no|hayir)$/.test(selection) ? "first_half_btts" : null;
    }
    if (
      /btts h2|btts second half|second half btts|ikinci yari karsilikli gol|ikinci yari kg|2\.? yari karsilikli gol/.test(source)
    ) {
      return /^(var|yes|evet|yok|no|hayir)$/.test(selection) ? "second_half_btts" : null;
    }

    const teamFirstHalfGoal = /ev sahibi 1\.? yari|deplasman 1\.? yari|home 1st half|away 1st half|ilk yari gol var/.test(source);
    if (teamFirstHalfGoal || /first half goal yes/.test(source)) {
      return /^(var|yes|evet|yok|no|hayir)$/.test(selection) || /^(ust|over|alt|under)(\s|$)/.test(selection)
        ? "first_half_goal_1_2" : null;
    }
    if (/model over six goals|model_over_six_goals|6\s*\+\s*gol|\+\s*6\s*gol|6\s*gol ve ustu/.test(source)) {
      return /^(var|yes|evet|ust|over|6\+|6 gol ve ustu)$/.test(selection) ? "over_six_goals" : null;
    }
    const overSelection = /^(ust|over)(\s|$)/.test(selection);
    const highGoalLine = Number.isFinite(point) && point >= 5.5;
    const goalTotalsMarket =
      /alternate totals|total goals|toplam gol/.test(source) ||
      (/alt\s*\/\s*ust|altust/.test(source) && !/corner|korner|kart|card/.test(source));
    if (goalTotalsMarket && highGoalLine && overSelection) return "over_six_goals";
    return null;
  }

  function labelFor(type) {
    return ({
      iyms: "İY/MS",
      first_half_btts: "İlk yarı KG var",
      second_half_btts: "İkinci yarı KG var",
      first_half_result_btts: "İlk yarı sonucu + KG",
      first_half_other: "İlk yarı diğer (skor)",
      both_halves_btts: "Her iki yarıda KG var",
      first_half_goal_1_2: "İlk yarı gol var 1 & 2",
      over_six_goals: "+6 gol"
    })[type] || "Bahis";
  }

  function allowedCouponSelection(type, value) {
    const selection = normalize(value);
    if (type === "iyms") return /^([1x2])\s*\/\s*([1x2])$/.test(selection.replace(/0/g,"x"));
    if (type === "first_half_other") return /^(diger|other|diger skor|other score)$/.test(selection);
    if (type === "first_half_result_btts") {
      const comboSelection=selection.replace(/^(?:ilk yari|1\.?\s*yari|1\.?\s*y|iy)\s*/,"").replace(/\b0\b/g,"x");
      return /^[1x2]\s+ve\s+(var|yok|yes|no)$/.test(comboSelection);
    }
    if (type === "both_halves_btts") {
      return /^(var|yes|evet)\s*\/\s*(var|yes|evet)$/.test(selection);
    }
    if (type === "first_half_btts" || type === "second_half_btts" || type === "first_half_goal_1_2") {
      return /^(var|yes|evet)$/.test(selection) || /^(ust|over)(\s|$)/.test(selection);
    }
    if (type === "over_six_goals") {
      return /^(var|yes|evet|ust|over)(\s|$)/.test(selection);
    }
    return false;
  }

  function collectCandidates(matches, decisionsForMatch) {
    const candidates = [];
    for (const match of Array.isArray(matches) ? matches : []) {
      if (!match || !match.id || !match.home || !match.away) continue;
      const kickoff = Date.parse(match.date);
      if (!Number.isFinite(kickoff) || kickoff <= Date.now()) continue;
      const decisions = decisionsForMatch(match) || [];
      for (const decision of decisions) {
        if (!decision?.pick?.selection) continue;
        const type = classify(decision);
        const modelBothHalvesMarket = /model both halves btts/.test(normalize(
          decision.market_key || decision.marketKey || decision.pick?.market_key || ""
        ));
        const couponSelection = type === "both_halves_btts" && modelBothHalvesMarket
          ? "Var/Var" : String(decision.pick.selection);
        if (!type || !allowedCouponSelection(type, couponSelection)) continue;
        const p = probability(decision.pick.modelProbability ?? decision.pick.probability);
        const odds = Number(decision.pick.odds ?? decision.pick.price);
        if (p === null || !Number.isFinite(odds) || odds <= 1 || p * odds <= 1) continue;
        const provider = decision.sourceProvider || decision.bookmaker || "";
        if (!PROVIDER_ORDER.some(name => normalize(provider).includes(name))) continue;
        candidates.push({
          matchId: String(match.id),
          home: String(match.home),
          away: String(match.away),
          country: String(match.country || ""),
          league: String(match.leagueName || match.league || ""),
          kickoff: new Date(kickoff).toISOString(),
          type,
          market: type === "first_half_goal_1_2"
            ? (/away|deplasman|gol var 2|ilkyarigolvar2/.test(normalize([decision.market_key,decision.marketKey,decision.market].filter(Boolean).join(" "))) ? "İlk yarı gol var 2" : "İlk yarı gol var 1")
            : labelFor(type),
          selection: couponSelection,
          probability: p,
          odds,
          provider: String(provider),
          bookmaker: String(decision.bookmaker || ""),
          marketKey: String(decision.market_key || decision.marketKey || ""),
          risk: String(decision.pick.riskLevel || ""),
          probabilitySource: String(decision.pick.probabilitySource || decision.probabilitySource || "Kaynak olasılığı"),
          expectedValue: p * odds - 1
        });
      }
    }

    const bestByMatchAndType = new Map();
    for (const item of candidates) {
      const key = [item.matchId, item.type].join("|");
      const previous = bestByMatchAndType.get(key);
      if (!previous || providerRank({sourceProvider:item.provider}) < providerRank({sourceProvider:previous.provider}) ||
          (providerRank({sourceProvider:item.provider}) === providerRank({sourceProvider:previous.provider}) && item.expectedValue > previous.expectedValue)) {
        bestByMatchAndType.set(key, item);
      }
    }
    return [...bestByMatchAndType.values()];
  }

  function combinations(items, size) {
    const result = [];
    function visit(start, chosen) {
      if (chosen.length === size) { result.push(chosen.slice()); return; }
      for (let i = start; i <= items.length - (size - chosen.length); i++) {
        chosen.push(items[i]); visit(i + 1, chosen); chosen.pop();
      }
    }
    visit(0, []);
    return result;
  }

  function availableSystemSizes(count) {
    return Array.from({length: Math.max(0, count - 1)}, (_, index) => index + 2);
  }

  function suggestSystem(count, picks) {
    if (count < 1) return [];
    if (count === 1) return [1];
    if (!Array.isArray(picks) || picks.length !== count) {
      if (count >= 4) return [2, 3, 4];
      return availableSystemSizes(count);
    }
    const sizes = availableSystemSizes(count);
    const strategies = [];
    for (const size of sizes) strategies.push([size]);
    for (let length = 2; length <= Math.min(4, sizes.length); length++) {
      for (let start = 0; start <= sizes.length - length; start++) {
        strategies.push(sizes.slice(start, start + length));
      }
    }
    strategies.push(sizes);
    const unique = new Map(strategies.map(system => [system.join("-"), system]));
    const ranked = [...unique.values()].map(system => ({
      system,
      probability: systemProfitProbability(picks, system),
      lines: buildLines(picks, system).length
    })).filter(item => item.probability !== null);
    ranked.sort((a,b) => b.probability-a.probability || a.lines-b.lines || a.system.length-b.system.length);
    return ranked[0]?.system || (count >= 4 ? [2,3,4] : sizes);
  }

  function buildLines(picks, systemSizes) {
    const lines = [];
    for (const size of [...new Set(systemSizes)].sort((a,b)=>a-b)) {
      if (size < 1 || size > picks.length) continue;
      for (const selection of combinations(picks, size)) lines.push({size, matchIds:selection.map(item=>item.matchId), odds:selection.reduce((v,item)=>v*item.odds,1)});
    }
    return lines;
  }

  // Exact enumeration under independent-match assumptions. Success means simulated return exceeds total line stake.
  function systemProfitProbability(picks, systemSizes) {
    const lines = buildLines(picks, systemSizes);
    if (!lines.length || picks.length > MAX_MATCHES) return null;
    const totalStake = lines.length;
    let successProbability = 0;
    for (let mask = 0; mask < (1 << picks.length); mask++) {
      let scenarioProbability = 1;
      for (let i = 0; i < picks.length; i++) {
        scenarioProbability *= (mask & (1 << i)) ? picks[i].probability : (1 - picks[i].probability);
      }
      if (!scenarioProbability) continue;
      let returned = 0;
      for (const line of lines) {
        const won = line.matchIds.every(id => {
          const index = picks.findIndex(item => item.matchId === id);
          return index >= 0 && Boolean(mask & (1 << index));
        });
        if (won) returned += line.odds;
      }
      if (returned > totalStake) successProbability += scenarioProbability;
    }
    return Math.max(0, Math.min(1, successProbability));
  }

  function stableHash(value) {
    let hash = 2166136261;
    for (const char of String(value)) {
      hash ^= char.charCodeAt(0);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  }

  const DEFAULT_COUPON_STAKE_TL = 1000;

  function makeCoupon(picks, date, variant, batchId, systemOverride) {
    const chosen = picks.slice(0, MAX_MATCHES);
    if (chosen.length < 1) return null;
    const system = Array.isArray(systemOverride) && systemOverride.length
      ? [...new Set(systemOverride)].sort((a,b)=>a-b)
      : suggestSystem(chosen.length, chosen);
    const lines = buildLines(chosen, system);
    if (!lines.length) return null;
    const createdAt = new Date().toISOString();
    const pickSignature = chosen.map(item => [item.matchId, item.type, normalize(item.selection)].join(":")).sort().join("|");
    const signature = systemOverride ? pickSignature + "|system:" + system.join("-") : pickSignature;
    const stakePerLineAmount = DEFAULT_COUPON_STAKE_TL / lines.length;
    return {
      id: "ts-" + date.replace(/-/g, "") + "-" + variant + (batchId ? "-" + batchId : "") + "-" + stableHash(signature),
      date,
      batchId: batchId || null,
      createdAt,
      status: "ready",
      played: true,
      playedAt: createdAt,
      simulatedPlay: true,
      variant,
      system,
      availableSystems: chosen.length === 1 ? [1] : availableSystemSizes(chosen.length),
      systemSuccessProbability: systemProfitProbability(chosen, system),
      lineCount: lines.length,
      stakePerLine: stakePerLineAmount,
      totalStakeUnits: lines.length,
      stakeAmount: DEFAULT_COUPON_STAKE_TL,
      picks: chosen.map(item => ({...item})),
      frozen: true,
      settledAt: null,
      returnAmount: null,
      outcome: "pending"
    };
  }

  function generateOnDemandCoupon(matches, decisionsForMatch, date) {
    const allowedTypes = new Set(["iyms", "both_halves_btts", "over_six_goals"]);
    const candidates = collectCandidates(matches, decisionsForMatch)
      .filter(item => allowedTypes.has(item.type));
    const bestByMatch = new Map();
    for (const item of candidates) {
      const previous = bestByMatch.get(item.matchId);
      if (!previous || item.probability > previous.probability ||
          (item.probability === previous.probability && item.expectedValue > previous.expectedValue)) {
        bestByMatch.set(item.matchId, item);
      }
    }
    const picks = [...bestByMatch.values()]
      .sort((a,b) => b.probability-a.probability || b.expectedValue-a.expectedValue)
      .slice(0, MAX_MATCHES);
    if (!picks.length) return { coupon:null, candidateCount:0, targetCount:MAX_MATCHES };
    const coupon = makeCoupon(picks, date, "v3-on-demand", "v3-coupon-reset");
    return { coupon, candidateCount:picks.length, targetCount:MAX_MATCHES };
  }

  function generateDailyCoupons(candidates, date, batchId) {
    const byMatch = new Map();
    for (const item of candidates) {
      if (!byMatch.has(item.matchId)) byMatch.set(item.matchId, []);
      byMatch.get(item.matchId).push(item);
    }
    const matches = [...byMatch.entries()].map(([matchId, options]) => ({
      matchId,
      options: options.sort((a,b)=>b.probability-a.probability || b.expectedValue-a.expectedValue)
    }));
    if (matches.length < 2) return [];

    const preferredTypes = [
      "first_half_btts", "second_half_btts", "first_half_result_btts", "both_halves_btts",
      "first_half_goal_1_2", "first_half_other", "over_six_goals", "iyms"
    ];
    const selectPortfolio = (mode) => {
      const popularityTieBreak = (a,b,metric,epsilon=0.01) => {
        const primary = metric(b) - metric(a);
        if (Math.abs(primary) > epsilon) return primary;
        return (b.popularityBoost || 0) - (a.popularityBoost || 0) || primary;
      };
      const rows = matches.map(match => {
        let options = match.options.slice();
        if (mode === "value") options.sort((a,b)=>popularityTieBreak(a,b,item=>item.expectedValue,0.015) || b.probability-a.probability);
        else if (mode === "odds") options.sort((a,b)=>b.odds-a.odds || b.expectedValue-a.expectedValue);
        else if (mode === "markets") options.sort((a,b)=>preferredTypes.indexOf(a.type)-preferredTypes.indexOf(b.type) || popularityTieBreak(a,b,item=>item.probability,0.01) || b.expectedValue-a.expectedValue);
        else if (mode === "alternate") options.sort((a,b)=>popularityTieBreak(a,b,item=>item.expectedValue,0.015) || b.probability-a.probability);
        else options.sort((a,b)=>popularityTieBreak(a,b,item=>item.probability,0.01) || b.expectedValue-a.expectedValue);
        const chosen = mode === "alternate" ? (options[1] || options[0]) : options[0];
        return chosen;
      });
      const score = item => mode === "value" ? item.expectedValue :
        mode === "odds" ? item.odds :
        mode === "markets" ? (preferredTypes.length-preferredTypes.indexOf(item.type))*0.03+item.probability :
        item.probability;
      return rows.sort((a,b)=>popularityTieBreak(a,b,score,0.015) || b.expectedValue-a.expectedValue).slice(0,MAX_MATCHES);
    };

    const variants = [
      selectPortfolio("safe"),
      selectPortfolio("value"),
      selectPortfolio("markets"),
      selectPortfolio("odds"),
      selectPortfolio("alternate")
    ];
    const coupons = [];
    const signatures = new Set();
    // Küçük aday havuzunda aynı maçları farklı kuponlarda tekrar etmeyelim.
    const MAX_DAILY_COUPONS = matches.length >= 5 ? 5 : 1;
    const addCoupon = (picks, variant, systemOverride) => {
      if (!picks || picks.length < 2 || coupons.length >= MAX_DAILY_COUPONS) return;
      const system = systemOverride || suggestSystem(picks.length, picks);
      const signature = picks.map(item=>item.matchId+":"+item.type+":"+normalize(item.selection)).sort().join("|") + "|system:" + system.join("-");
      if (signatures.has(signature)) return;
      signatures.add(signature);
      const coupon = makeCoupon(picks, date, variant, batchId, systemOverride);
      if (coupon) coupons.push(coupon);
    };
    for (let i=0;i<variants.length;i++) {
      const picks = variants[i];
      if (picks.length < 2) continue;
      addCoupon(picks, String(i+1), null);
    }
    // Fill remaining slots with distinct system combinations over already-approved picks.
    if (coupons.length < MAX_DAILY_COUPONS) {
      for (const picks of variants) {
        if (!picks || picks.length < 2) continue;
        const preferred = suggestSystem(picks.length, picks);
        const sizes = availableSystemSizes(picks.length);
        const alternatives = [...sizes.map(size=>[size]), sizes.slice()]
          .filter(system=>system.length && system.join("-")!==preferred.join("-"));
        alternatives.sort((a,b)=>
          (systemProfitProbability(picks,b)??-1)-(systemProfitProbability(picks,a)??-1) ||
          buildLines(picks,a).length-buildLines(picks,b).length
        );
        for (const system of alternatives) {
          addCoupon(picks, "system-"+system.join("-"), system);
          if (coupons.length >= MAX_DAILY_COUPONS) break;
        }
        if (coupons.length >= MAX_DAILY_COUPONS) break;
      }
    }
    return coupons;
  }

  function readStore(storage) {
    try {
      const raw = storage?.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && Array.isArray(parsed.coupons) ? {coupons:parsed.coupons,archive:Array.isArray(parsed.archive)?parsed.archive:[]} : {coupons:[],archive:[]};
    } catch { return {coupons:[],archive:[]}; }
  }

  function writeStore(store, storage) {
    try { storage?.setItem(STORAGE_KEY, JSON.stringify(store)); return true; } catch { return false; }
  }

  function archivePreviousMonths(store, now) {
    const parts = new Intl.DateTimeFormat("en-US", {timeZone:"Europe/Istanbul", year:"numeric", month:"2-digit"}).formatToParts(now);
    const month = parts.find(part => part.type === "year").value + "-" + parts.find(part => part.type === "month").value;
    const keep = [];
    const moved = [];
    for (const coupon of store.coupons || []) {
      if (String(coupon.date || "").slice(0,7) < month && coupon.status === "settled") moved.push(coupon);
      else keep.push(coupon);
    }
    store.coupons = keep;
    store.archive = [...(store.archive || []), ...moved];
    return store;
  }

  function settleFromPickResults(coupon, resultsByMatchId) {
    const picks = coupon.picks || [];
    if (!picks.length || picks.some(item => !resultsByMatchId || !resultsByMatchId[item.matchId])) return null;
    const lines = buildLines(picks, coupon.system || []);
    const stakeAmount = Number(coupon.stakeAmount) > 0 ? Number(coupon.stakeAmount) : DEFAULT_COUPON_STAKE_TL;
    const stakePerLineAmount = stakeAmount / Math.max(1, lines.length);
    const returnAmount = lines.reduce((sum, line) => {
      const won = line.matchIds.every(id => resultsByMatchId[id] === "correct");
      return sum + (won ? line.odds * stakePerLineAmount : 0);
    }, 0);
    return {
      ...coupon, played: true, simulatedPlay: true, stakeAmount,
      returnAmount: Number(returnAmount.toFixed(2)),
      net: Number((returnAmount - stakeAmount).toFixed(2)),
      status: "settled", settledAt: new Date().toISOString(),
      simulatedStakeUnits: lines.length, simulatedReturnUnits: returnAmount,
      simulatedNetUnits: returnAmount - stakeAmount,
      outcome: returnAmount > stakeAmount ? "won" : "lost"
    };
  }

  function settleByReturn(coupon, stakeAmount, returnAmount) {
    const stake = Number(stakeAmount);
    const returned = Number(returnAmount);
    if (!Number.isFinite(stake) || stake <= 0 || !Number.isFinite(returned) || returned < 0) return null;
    return {
      ...coupon,
      played: true,
      stakeAmount: stake,
      returnAmount: returned,
      net: returned - stake,
      outcome: returned > stake ? "won" : "lost",
      status: "settled",
      settledAt: new Date().toISOString()
    };
  }

  return {
    STORAGE_KEY, MAX_MATCHES, PROVIDER_ORDER, DEFAULT_COUPON_STAKE_TL,
    normalize, classify, allowedCouponSelection, equivalentSelection, labelFor, collectCandidates,
    combinations, availableSystemSizes, suggestSystem, buildLines,
    systemProfitProbability, makeCoupon, generateOnDemandCoupon, generateDailyCoupons, settleFromPickResults,
    readStore, writeStore, archivePreviousMonths, settleByReturn
  };
});
