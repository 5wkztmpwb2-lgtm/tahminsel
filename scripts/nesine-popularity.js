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
  const isMarket = /herikiyari(da)?karsilikligol|1yarive2yari(da)?karsilikligol|1yari2yarikg|1yarive2yarikg|bothhalvesbtts|bothteamstoscoreinbothhalves/.test(market);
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


function parsePopularCouponsHtml(html) {
  const decoded = String(html || "")
    .replace(/<script[\\s\\S]*?<\\/script>/gi, " ")
    .replace(/<style[\\s\\S]*?<\\/style>/gi, " ")
    .replace(/<\\/(?:div|p|li|article|section|button|h[1-6])\\s*>/gi, "\\n")
    .replace(/<br\\s*\\/?\\s*>/gi, "\\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">");
  const lines = decoded.split(/\\r?\\n/).map(line => line.replace(/\\s+/g, " ").trim()).filter(Boolean);
  const blocks = [];
  let current = [];
  for (const line of lines) {
    if (/^#\\s*\\d+\\b/.test(line) && current.length) {
      blocks.push(current);
      current = [];
    }
    current.push(line);
  }
  if (current.length) blocks.push(current);
  const aggregate = new Map();
  for (const block of blocks) {
    const heading = block.join(" ");
    const countMatch = heading.match(/([\\d.,]+)\\s*Kişi\\s*Oynadı/i);
    if (!countMatch) continue;
    const playedCount = Number(countMatch[1].replace(/\\./g, "").replace(",", "."));
    if (!Number.isFinite(playedCount) || playedCount <= 0) continue;
    for (let i = 0; i < block.length; i++) {
      const line = block[i];
      const isVarVarLine = /(?:1\\.?\\s*yari\\s*\\/\\s*2\\.?\\s*yari\\s*kg|her\\s*iki\\s*yari(?:da)?\\s*(?:karsilikli\\s*gol|kg)|both\\s*halves\\s*btts)/i.test(line) &&
        /(?:evet\\s*\\/\\s*evet|var\\s*\\/\\s*var|yes\\s*\\/\\s*yes)/i.test(line);
      if (!isVarVarLine) continue;
      let fixture = "";
      for (let back = i - 1; back >= Math.max(0, i - 5); back--) {
        if (/\\s[-–—]\\s/.test(block[back]) && !/oran|bugün|yarın|oynandı|kişi/i.test(block[back])) {
          fixture = block[back];
          break;
        }
      }
      const sides = fixture.split(/\\s[-–—]\\s/);
      if (sides.length !== 2 || !sides[0].trim() || !sides[1].trim()) continue;
      const home = sides[0].trim();
      const away = sides.slice(1).join(" - ").trim();
      const key = normalize(home) + "|" + normalize(away);
      const previous = aggregate.get(key) || { home, away, playedCount: 0, couponCount: 0 };
      previous.playedCount += playedCount;
      previous.couponCount += 1;
      aggregate.set(key, previous);
    }
  }
  const ranked = [...aggregate.values()].sort((a,b) => b.playedCount-a.playedCount);
  return {
    source: "Nesine Popüler Kuponlar",
    updatedAt: new Date().toISOString(),
    matches: ranked.map((row, index) => ({
      home: row.home,
      away: row.away,
      popularBets: [{
        provider: "Nesine",
        market: "1. Yarı / 2. Yarı KG",
        selection: "Evet/Evet",
        rank: index + 1,
        playedCount: row.playedCount,
        couponCount: row.couponCount
      }]
    }))
  };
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

module.exports = { normalize, isVarVar, matchKey, parsePopularCouponsHtml, buildIndex, annotateCandidates };
