"use strict";

function normalize(value) {
  return String(value || "").toLocaleLowerCase("tr-TR")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i").replace(/[^a-z0-9]/g, "");
}

function isVarVar(row) {
  const market = normalize(row?.market || row?.marketName || row?.marketKey || row?.market_key);
  const selection = normalize(row?.selection || row?.outcome || row?.pick);
  const provider = normalize(row?.provider || row?.sourceProvider || "Nesine");
  const isMarket = /herikiyari(da)?karsilikligol|1yarive2yari(da)?karsilikligol|bothhalvesbtts|bothteamstoscoreinbothhalves/.test(market);
  const isSelection = ["varvar", "evetevet", "yesyes"].includes(selection);
  return provider.includes("nesine") && isMarket && isSelection;
}

function matchKey(row) {
  const id = row?.matchId ?? row?.eventId ?? row?.id;
  if (id !== undefined && id !== null && String(id).trim()) return "id:" + String(id).trim();
  const home = normalize(row?.home || row?.homeTeam);
  const away = normalize(row?.away || row?.awayTeam);
  return home && away ? "teams:" + home + "|" + away : null;
}

function numeric(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace(",", ".").replace("%", ""));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function buildIndex(payload) {
  const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.matches) ? payload.matches : [];
  const index = new Map();
  for (const match of rows) {
    const key = matchKey(match);
    if (!key) continue;
    const bets = Array.isArray(match.popularBets) ? match.popularBets :
      Array.isArray(match.popularMarkets) ? match.popularMarkets :
      Array.isArray(match.bets) ? match.bets : [match];
    const eligible = bets.filter(isVarVar);
    if (!eligible.length) continue;
    const best = eligible.sort((a,b) =>
      (numeric(a.rank) ?? 999999) - (numeric(b.rank) ?? 999999) ||
      (numeric(b.playedCount ?? b.count) ?? -1) - (numeric(a.playedCount ?? a.count) ?? -1) ||
      (numeric(b.sharePercent ?? b.percentage ?? b.popularityPercent) ?? -1) -
      (numeric(a.sharePercent ?? a.percentage ?? a.popularityPercent) ?? -1)
    )[0];
    const value = {
      source: "Nesine",
      market: "Her iki yarıda karşılıklı gol",
      selection: "Var/Var",
      rank: numeric(best.rank),
      playedCount: numeric(best.playedCount ?? best.count),
      sharePercent: numeric(best.sharePercent ?? best.percentage ?? best.popularityPercent),
      updatedAt: best.updatedAt || match.updatedAt || payload?.updatedAt || null
    };
    index.set(key, value);
    const teamsKey = "teams:" + normalize(match.home || match.homeTeam) + "|" + normalize(match.away || match.awayTeam);
    if (teamsKey !== "teams:|") index.set(teamsKey, value);
  }
  return index;
}

function annotateCandidates(candidates, popularityIndex) {
  return (candidates || []).map(candidate => {
    if (candidate.type !== "both_halves_btts") return candidate;
    const byId = popularityIndex?.get("id:" + String(candidate.matchId));
    const byTeams = popularityIndex?.get("teams:" + normalize(candidate.home) + "|" + normalize(candidate.away));
    const popularity = byId || byTeams || null;
    return popularity ? {
      ...candidate,
      nesinePopularity: popularity,
      popularityBoost: 0.04
    } : candidate;
  });
}

module.exports = { normalize, isVarVar, matchKey, buildIndex, annotateCandidates };
