"use strict";
const fs = require("node:fs");
const path = require("node:path");
const engine = require("./coupon-engine.js");
const { readJson: readStoredJson } = require("./performance-storage.js");
const DATA = path.join(process.cwd(), "data");
const read = (name, fallback) => fs.existsSync(path.join(DATA, name))
  ? JSON.parse(fs.readFileSync(path.join(DATA, name), "utf8"))
  : fallback;
const write = (name, value) => fs.writeFileSync(path.join(DATA, name), JSON.stringify(value) + "\n");
const dateInIstanbul = date => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const get = type => parts.find(part => part.type === type).value;
  return get("year") + "-" + get("month") + "-" + get("day");
};

const performance = readStoredJson(DATA, "bot-performance.json", { snapshots: [] });
const store = read("coupons.json", { version: 1, generatedAt: null, coupons: [], archive: [] });
store.coupons = Array.isArray(store.coupons) ? store.coupons : [];
store.archive = Array.isArray(store.archive) ? store.archive : [];
const snapshots = Array.isArray(performance.snapshots) ? performance.snapshots : [];
function countryFromLeague(league) {
  const label = String(league || "").trim();
  const separator = label.indexOf(" · ");
  return separator > 0 ? label.slice(0, separator).trim() : "";
}
function leagueWithoutCountry(league, country) {
  const label = String(league || "").trim();
  const prefix = String(country || "").trim() + " · ";
  return country && label.startsWith(prefix) ? label.slice(prefix.length).trim() : label;
}
const today = dateInIstanbul(new Date());
const now = Date.now();
const horizon = now + 7 * 24 * 60 * 60 * 1000;
const matchMap = new Map();
for (const row of snapshots) {
  if (!row || !row.matchId || !row.kickoff) continue;
  const kickoff = Date.parse(row.kickoff);
  if (!Number.isFinite(kickoff) || kickoff <= now || kickoff > horizon) continue;
  const id = String(row.matchId);
  const existing = matchMap.get(id);
  const isModelRow = row.probabilitySource === "Tahminsel istatistik modeli";
  if (!existing || (isModelRow && !existing.isModelRow)) {
    matchMap.set(id, {
      id, home: row.home, away: row.away,
      country: row.country || row.countryName || countryFromLeague(row.leagueName || row.league),
      leagueName: leagueWithoutCountry(row.leagueName || row.league, row.country || row.countryName || countryFromLeague(row.leagueName || row.league)), date: row.kickoff,
      couponDate: dateInIstanbul(new Date(kickoff)), isModelRow
    });
  }
}

const candidates = engine.collectCandidates([...matchMap.values()], match => {
  return snapshots.filter(row =>
    String(row.matchId) === String(match.id) &&
    row.status === "pending" &&
    row.probabilitySource === "Tahminsel istatistik modeli" &&
    Number(row.odds) > 1 &&
    Number.isFinite(Date.parse(row.kickoff)) &&
    Math.abs(Date.parse(row.kickoff) - Date.parse(match.date)) <= 4 * 60 * 60 * 1000
  ).map(row => ({
    market: row.market,
    market_key: row.marketKey || row.settlementMarketKey,
    point: row.point,
    sourceProvider: row.sourceProvider,
    bookmaker: row.bookmaker,
    pick: {
      selection: row.selection,
      modelProbability: row.probability,
      odds: row.odds,
      probabilitySource: row.probabilitySource,
      riskLevel: row.riskLevel
    }
  }));
});

const windowRows = snapshots.filter(row => {
  const kickoff = Date.parse(row?.kickoff || "");
  return Number.isFinite(kickoff) && kickoff > now && kickoff <= horizon;
});
const modelRows = windowRows.filter(row => row.status === "pending" && row.probabilitySource === "Tahminsel istatistik modeli");
const modelRowsWithOdds = modelRows.filter(row => Number(row.odds) > 1);
const classifiedModelRows = modelRowsWithOdds.filter(row => engine.classify({
  market: row.market, market_key: row.marketKey || row.settlementMarketKey, point: row.point,
  pick: { selection: row.selection }
}));
const providerModelRows = classifiedModelRows.filter(row =>
  ["nesine","oley","bilyoner","iddaa","misli"].some(provider => String(row.sourceProvider || "").toLowerCase().includes(provider))
);
const candidatesByDate = new Map();
for (const candidate of candidates) {
  const day = dateInIstanbul(new Date(candidate.kickoff));
  if (!candidatesByDate.has(day)) candidatesByDate.set(day, []);
  candidatesByDate.get(day).push(candidate);
}
const diagnostic = {
  today,
  horizonDays: 7,
  snapshotsInWindow: windowRows.length,
  futureMatchesInWindow: matchMap.size,
  modelPending: modelRows.length,
  modelWithOdds: modelRowsWithOdds.length,
  allowedMarket: classifiedModelRows.length,
  allowedProvider: providerModelRows.length,
  candidatesAfterProbabilityAndSelectionRules: candidates.length,
  candidateDates: Object.fromEntries([...candidatesByDate].map(([day, rows]) => [day, rows.length]))
};
console.log("TAHMİNSEL KUPON ADAY TEŞHİSİ", JSON.stringify(diagnostic));
const existingIds = new Set([
  ...store.coupons.map(coupon => String(coupon.id)),
  ...store.archive.map(coupon => String(coupon.id))
]);
const created = [];
for (const [day, dayCandidates] of candidatesByDate) {
  for (const coupon of engine.generateDailyCoupons(dayCandidates, day)) {
    if (!existingIds.has(String(coupon.id))) {
      created.push(coupon);
      existingIds.add(String(coupon.id));
    }
  }
}
if (created.length) store.coupons.push(...created);

// Seçimleri değiştirmeden eksik ülke etiketlerini lig bilgisinden tamamla.
for (const collection of [store.coupons, store.archive]) {
  for (const coupon of collection) {
    for (const pick of coupon.picks || []) {
      const snapshot = snapshots.find(row => String(row.matchId) === String(pick.matchId));
      const leagueLabel = pick.league || snapshot?.leagueName || snapshot?.league || "";
      const country = pick.country || snapshot?.country || snapshot?.countryName || countryFromLeague(leagueLabel);
      if (!String(pick.country || "").trim()) pick.country = country;
      if (country) pick.league = leagueWithoutCountry(leagueLabel, country);
    }
  }
}

let settled = 0;
for (const collection of [store.coupons, store.archive]) {
  for (let i = 0; i < collection.length; i++) {
    const coupon = collection[i];
    if (coupon.status === "settled") continue;
    const results = {};
    let complete = true;
    for (const pick of coupon.picks || []) {
      const snapshot = snapshots.find(row =>
        String(row.matchId) === String(pick.matchId) &&
        String(row.marketKey || row.settlementMarketKey || "") === String(pick.marketKey || "") &&
        String(row.selection || "") === String(pick.selection || "") &&
        String(row.sourceProvider || "") === String(pick.provider || "") &&
        row.status === "settled"
      );
      if (!snapshot || !["correct", "wrong"].includes(snapshot.result)) {
        complete = false;
        break;
      }
      results[pick.matchId] = snapshot.result;
    }
    if (complete) {
      const result = engine.settleFromPickResults(coupon, results);
      if (result) {
        collection[i] = result;
        settled++;
      }
    }
  }
}

engine.archivePreviousMonths(store, new Date());
store.version = 1;
store.generatedAt = new Date().toISOString();
write("coupons.json", store);
console.log("TAHMİNSEL KUPON ÜRETİMİ");
console.log(JSON.stringify({
  date: today,
  horizonDays: 7,
  candidateCount: candidates.length,
  createdCount: created.length,
  settledCount: settled,
  readyCount: store.coupons.filter(coupon => coupon.status !== "settled").length,
  archivedCount: store.archive.length
}, null, 2));
