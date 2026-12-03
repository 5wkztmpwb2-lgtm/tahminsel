"use strict";

function normalize(value) {
  return String(value || "").toLocaleLowerCase("tr").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9]/g, "");
}

function canonicalTeam(value) {
  return normalize(value)
    .replace(/(?:footballclub|soccerclub|associationfootballclub|afc|fc|cf|sc|club)$/g, "");
}

function sameTeam(left, right) {
  const a = canonicalTeam(left);
  const b = canonicalTeam(right);
  return Boolean(a && b && a === b);
}

function hasRealOdds(row) {
  const odds = Number(row?.odds);
  return Number.isFinite(odds) && odds > 1;
}

function matchKey(row) {
  const kickoff = Date.parse(row?.kickoff || "");
  const home = normalize(row?.home);
  const away = normalize(row?.away);
  if (!home || !away || !Number.isFinite(kickoff)) {
    return String(row?.matchId || "");
  }
  return home + "|" + away + "|" + String(kickoff);
}

function uniqueRowsForMatch(rows) {
  const sorted = (Array.isArray(rows) ? rows : []).slice().sort((a, b) => {
    const aModel = String(a.probabilitySource || "").includes("Tahminsel istatistik modeli") ? 1 : 0;
    const bModel = String(b.probabilitySource || "").includes("Tahminsel istatistik modeli") ? 1 : 0;
    return bModel - aModel ||
      Number(b.probability || 0) - Number(a.probability || 0) ||
      String(a.market || "").localeCompare(String(b.market || ""), "tr");
  });
  const seen = new Set();
  return sorted.filter(row => {
    const key = [
      row.marketKey || row.settlementMarketKey || row.market || "",
      row.point ?? "",
      normalize(row.selection),
      normalize(row.description)
    ].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

module.exports = { hasRealOdds, matchKey, sameTeam, uniqueRowsForMatch };
