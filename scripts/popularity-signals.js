"use strict";

const ALLOWED_PROVIDERS = new Set(["nesine","misli","bilyoner","iddaa","oley"]);
const MAX_AGE_HOURS = 72;
const MAX_BOOST = 0.015;

function normalize(value) {
  return String(value || "").toLocaleLowerCase("tr-TR")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i").replace(/[^a-z0-9]/g, "");
}
function providerName(value) {
  const p = normalize(value);
  for (const allowed of ALLOWED_PROVIDERS) if (p === allowed || p.startsWith(allowed)) return allowed;
  return null;
}
function isTargetMarket(market, selection) {
  const m = normalize(market);
  const s = normalize(selection);
  const target = /herikiyari(da)?karsilikligol|herikiyarikg|1yarive2yari(da)?karsilikligol|1yari2yarikg|bothhalvesbtts|bothteamstoscoreinbothhalves/.test(m);
  return target && ["varvar","evetevet","yesyes"].includes(s);
}
function numeric(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(String(value).replace(",", ".").replace("%", ""));
  return Number.isFinite(n) && n >= 0 ? n : null;
}
function teamKey(home, away) {
  const h = normalize(home), a = normalize(away);
  return h && a ? h + "|" + a : null;
}
function buildIndex(payload, now = Date.now()) {
  const sources = Array.isArray(payload?.sources) ? payload.sources : [];
  const index = new Map();
  for (const source of sources) {
    const provider = providerName(source.provider || source.source);
    if (!provider) continue;
    const updatedAt = Date.parse(source.updatedAt || source.fetchedAt || "");
    if (!Number.isFinite(updatedAt) || updatedAt > now + 5 * 60 * 1000 ||
        now - updatedAt > MAX_AGE_HOURS * 60 * 60 * 1000) continue;
    for (const match of Array.isArray(source.matches) ? source.matches : []) {
      const key = teamKey(match.home || match.homeTeam, match.away || match.awayTeam);
      if (!key) continue;
      const bets = Array.isArray(match.popularBets) ? match.popularBets :
        Array.isArray(match.markets) ? match.markets :
        Array.isArray(match.bets) ? match.bets : [match];
      for (const bet of bets) {
        const market = bet.market || bet.marketName || bet.marketKey || "";
        const selection = bet.selection || bet.outcome || bet.pick || "";
        if (!isTargetMarket(market, selection)) continue;
        const playedCount = numeric(bet.playedCount ?? bet.count ?? bet.couponCount);
        const sharePercent = numeric(bet.sharePercent ?? bet.percentage ?? bet.popularityPercent);
        const rank = numeric(bet.rank);
        if (playedCount === null && sharePercent === null && rank === null) continue;
        const row = { provider, playedCount, sharePercent, rank, updatedAt: new Date(updatedAt).toISOString() };
        if (!index.has(key)) index.set(key, []);
        const rows = index.get(key);
        const old = rows.find(item => item.provider === provider);
        if (!old || (row.playedCount ?? -1) > (old.playedCount ?? -1)) {
          if (old) rows.splice(rows.indexOf(old), 1);
          rows.push(row);
        }
      }
    }
  }
  return index;
}
function annotateCandidates(candidates, index) {
  return (candidates || []).map(candidate => {
    if (candidate.type !== "both_halves_btts" ||
        !isTargetMarket("Her iki yarıda karşılıklı gol", candidate.selection || "Var/Var")) return candidate;
    const signals = index.get(teamKey(candidate.home, candidate.away)) || [];
    if (!signals.length) return candidate;
    const providers = new Set(signals.map(row => row.provider)).size;
    const totalPlayed = signals.reduce((sum, row) => sum + (row.playedCount || 0), 0);
    const avgShare = signals.reduce((sum, row) => sum + (row.sharePercent || 0), 0) / signals.length;
    const avgRank = signals.reduce((sum, row) => sum + (row.rank || 100) / 100, 0) / signals.length;
    // Popularity is a weak tie-breaker, never a replacement for model probability or value.
    const evidence = Math.min(1, Math.log1p(totalPlayed) / Math.log1p(10000)) * 0.55 +
      Math.min(1, providers / 3) * 0.30 +
      Math.min(1, avgShare / 25) * 0.10 +
      Math.max(0, 1 - Math.min(1, avgRank)) * 0.05;
    const boost = Math.min(MAX_BOOST, Math.max(0, evidence * MAX_BOOST));
    return {
      ...candidate,
      popularitySignals: signals,
      popularityProviders: providers,
      popularityPlayedCount: totalPlayed,
      popularityScore: Number(evidence.toFixed(4)),
      popularityBoost: boost
    };
  });
}
function fromNesine(payload) {
  return {
    provider: "Nesine",
    updatedAt: payload?.fetchedAt || payload?.updatedAt,
    matches: (payload?.matches || []).map(match => ({
      ...match,
      popularBets: match.popularBets || []
    }))
  };
}
module.exports = { normalize, providerName, isTargetMarket, buildIndex, annotateCandidates, fromNesine, MAX_AGE_HOURS, MAX_BOOST };
