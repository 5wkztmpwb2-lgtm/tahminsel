(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TahminselCouponEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const MAX_MATCHES = 10;
  const ALLOWED = [
    { id: "both_halves_btts", label: "Her iki yarıda KG var", aliases: ["her iki yarida karsilikli gol", "her iki yarida kg", "both halves btts"] },
    { id: "halftime_fulltime", label: "İY/MS", aliases: ["iy ms", "halftime fulltime"] },
    { id: "first_half_btts", label: "İlk yarı KG var", aliases: ["ilk yari karsilikli gol", "ilk yari kg var", "btts h1"] },
    { id: "first_half_correct_score_other", label: "İlk yarı diğer (skor)", aliases: ["ilk yari diger", "ilk yari diger skor", "ilk yari dogru skor"] },
    { id: "first_half_goal_1_2", label: "İlk yarı gol var 1 & 2", aliases: ["ilk yari gol var 1", "ilk yari gol var 2", "ilk yari toplam gol"] },
    { id: "over_6_goals", label: "+6 gol", aliases: ["6 gol", "6.5 ust", "over 6", "over 6.5", "+6 gol"] }
  ];

  function normalize(value) {
    return String(value || "").toLocaleLowerCase("tr-TR")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/ı/g, "i").replace(/[^a-z0-9+./-]+/g, " ").trim().replace(/\s+/g, " ");
  }

  function marketId(row) {
    const key = normalize(row.marketKey || row.market_key || row.source_market_key || row.key || "").replace(/[^a-z0-9]/g, "");
    const name = normalize(row.market || row.marketName || row.name || "");
    const selection = normalize(row.selection || row.pick?.selection || row.outcome || "");
    const point = Number(row.point ?? row.line);
    if (key.includes("halftimefulltime") || name.includes("iy ms")) return "halftime_fulltime";
    if (key.includes("bothhalvesbtts") || name.includes("her iki yarida") && (name.includes("kg") || name.includes("karsilikli gol"))) return "both_halves_btts";
    if (["bttsh1","bttsfirsthalf"].includes(key) || name.includes("ilk yari karsilikli gol") || name.includes("ilk yari kg")) return "first_half_btts";
    if ((key.includes("correctscoreh1") || name.includes("ilk yari")) && /diger|other/.test(selection + " " + name)) return "first_half_correct_score_other";
    if (key.includes("firsthalftotalgoals") || key.includes("totalsh1") || key.includes("h1totalgoals") || name.includes("ilk yari toplam gol") || name.includes("ilk yari gol var")) {
      if (/^(1|2)$/.test(selection) || /^(over|ust) ?(0.5|1.5)?$/.test(selection) || point === 0.5 || point === 1.5) return "first_half_goal_1_2";
    }
    if ((key.includes("totalgoals6") || key.includes("totalgoals55") || point === 5.5 || name.includes("+6 gol") || selection.includes("6 gol") || selection.includes("6+ gol")) && /^(over|ust|var)/.test(selection)) return "over_6_goals";
    return null;
  }

  function probability(row) {
    const raw = row.probability ?? row.modelProbability ?? row.model_probability ?? row.marketProbability ?? row.market_probability ?? row.pick?.probability ?? row.pick?.modelProbability ?? row.pick?.model_probability ?? row.pick?.marketProbability;
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    const p = n > 1 ? n / 100 : n;
    return p > 0 && p < 1 ? p : null;
  }

  function allowedPick(row) {
    const id = marketId(row);
    const p = probability(row);
    if (!id || p === null) return null;
    return {
      marketId: id,
      market: ALLOWED.find(item => item.id === id).label,
      selection: String(row.selection || row.pick?.selection || row.outcome || ""),
      probability: Number(p.toFixed(6)),
      matchId: String(row.matchId || row.match_id || row.id || ""),
      home: String(row.home || ""),
      away: String(row.away || ""),
      kickoff: row.kickoff || row.date || null,
      source: row.sourceProvider || row.source || null
    };
  }

  function poissonBinomialAtLeast(probabilities, threshold) {
    const dp = Array(probabilities.length + 1).fill(0);
    dp[0] = 1;
    let used = 0;
    for (const p of probabilities) {
      used++;
      for (let k = used; k >= 0; k--) {
        dp[k] = (dp[k] || 0) * (1 - p) + (k > 0 ? (dp[k - 1] || 0) * p : 0);
      }
    }
    return dp.slice(threshold).reduce((sum, value) => sum + value, 0);
  }

  function systemTypes(matchCount) {
    if (!Number.isInteger(matchCount) || matchCount < 2 || matchCount > MAX_MATCHES) return [];
    const result = [];
    for (let size = 2; size <= matchCount; size++) {
      result.push(size);
    }
    return result;
  }

  function recommendSystem(picks) {
    if (!Array.isArray(picks) || picks.length < 2) return null;
    const sorted = [...picks].sort((a, b) => b.probability - a.probability);
    const n = Math.min(sorted.length, MAX_MATCHES);
    const legs = n >= 4 ? [2, 3, 4] : n === 3 ? [2, 3] : [2];
    const probabilities = sorted.slice(0, n).map(item => item.probability);
    const tiers = legs.map(size => ({
      size,
      probability: poissonBinomialAtLeast(probabilities, size)
    }));
    return {
      label: legs.join("-") + "/" + n,
      legs,
      matches: n,
      tierProbabilities: tiers,
      successProbability: Number(tiers[0].probability.toFixed(6))
    };
  }

  function buildCoupon(rawPicks, options) {
    const opts = options || {};
    const picks = (Array.isArray(rawPicks) ? rawPicks : [])
      .map(allowedPick).filter(Boolean)
      .filter(item => item.matchId && item.home && item.away);
    const unique = new Map();
    for (const pick of picks) {
      const key = pick.matchId;
      const previous = unique.get(key);
      if (!previous || pick.probability > previous.probability) unique.set(key, pick);
    }
    const selected = [...unique.values()].sort((a, b) => a.probability - b.probability).slice(-MAX_MATCHES);
    if (selected.length < 2) return null;
    const recommendation = recommendSystem(selected);
    const createdAt = opts.createdAt || new Date().toISOString();
    return Object.freeze({
      id: opts.id || "coupon-" + createdAt.replace(/[^0-9]/g, "").slice(0, 14) + "-" + selected.length,
      createdAt,
      frozen: true,
      system: recommendation.label,
      systemLegs: recommendation.legs,
      tierProbabilities: recommendation.tierProbabilities,
      matchCount: selected.length,
      successProbability: recommendation.successProbability,
      picks: selected.map(item => Object.freeze({ ...item })),
      status: "prepared",
      stake: null,
      returnAmount: null,
      settledAt: null
    });
  }

  function settleCoupon(coupon, stake, returnAmount, settledAt) {
    if (!coupon || coupon.frozen !== true) throw new Error("Sabitlenmiş kupon gerekli.");
    const paid = Number(stake);
    const returned = Number(returnAmount);
    if (!Number.isFinite(paid) || paid <= 0 || !Number.isFinite(returned) || returned < 0) {
      throw new Error("Geçerli yatırılan tutar ve geri dönüş girilmelidir.");
    }
    return Object.freeze({
      ...coupon,
      status: returned > paid ? "won" : "lost",
      stake: paid,
      returnAmount: returned,
      net: Number((returned - paid).toFixed(2)),
      settledAt: settledAt || new Date().toISOString()
    });
  }

  function summarize(coupons) {
    const rows = Array.isArray(coupons) ? coupons : [];
    const settled = rows.filter(row => row.status === "won" || row.status === "lost");
    const won = settled.filter(row => row.status === "won").length;
    const lost = settled.length - won;
    const stake = settled.reduce((sum, row) => sum + Number(row.stake || 0), 0);
    const returned = settled.reduce((sum, row) => sum + Number(row.returnAmount || 0), 0);
    return {
      total: rows.length,
      pending: rows.length - settled.length,
      settled: settled.length,
      won,
      lost,
      successRate: settled.length ? Number((won / settled.length * 100).toFixed(2)) : null,
      totalStake: Number(stake.toFixed(2)),
      totalReturn: Number(returned.toFixed(2)),
      net: Number((returned - stake).toFixed(2))
    };
  }

  return { MAX_MATCHES, ALLOWED, normalize, marketId, probability, allowedPick, poissonBinomialAtLeast, systemTypes, recommendSystem, buildCoupon, settleCoupon, summarize };
});
