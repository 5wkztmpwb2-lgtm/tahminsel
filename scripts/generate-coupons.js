"use strict";
const fs = require("node:fs");
const path = require("node:path");
const engine = require("./coupon-engine.js");
const nesinePopularity = require("./nesine-popularity.js");
const popularitySignals = require("./popularity-signals.js");
const DATA = path.join(process.cwd(), "data");
const { readJson } = require("./performance-storage.js");
const read = (name, fallback) => readJson(DATA, name, fallback);
const write = (name, value) => fs.writeFileSync(path.join(DATA, name), JSON.stringify(value) + "\n");
const dateInIstanbul = date => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const get = type => parts.find(part => part.type === type).value;
  return get("year") + "-" + get("month") + "-" + get("day");
};

const performance = read("bot-performance.json", { snapshots: [] });
const store = read("coupons.json", { version: 1, generatedAt: null, coupons: [], archive: [] });
store.coupons = Array.isArray(store.coupons) ? store.coupons : [];
store.archive = Array.isArray(store.archive) ? store.archive : [];
const snapshots = Array.isArray(performance.snapshots) ? performance.snapshots : [];
const snapshotsByMatchId = new Map();
for (const row of snapshots) {
  const matchId = String(row.matchId);
  if (!snapshotsByMatchId.has(matchId)) snapshotsByMatchId.set(matchId, []);
  snapshotsByMatchId.get(matchId).push(row);
}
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
const COUPON_RULES_VERSION = 4;
const today = dateInIstanbul(new Date());
const now = Date.now();
const istanbulClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
}).format(new Date(now));
const isAfterDailyCreationTime = istanbulClock >= "06:00";
function couponBatchId(date) {
  return "d" + String(date) + "-r" + COUPON_RULES_VERSION;
}
const batchId = couponBatchId(today);
const isNewBatch = isAfterDailyCreationTime && store.activeBatchId !== batchId;
if (isNewBatch) {
  for (const coupon of store.coupons) {
    if (coupon.status !== "settled" && coupon.status !== "expired") {
      coupon.status = "expired";
      coupon.outcome = "expired";
      coupon.expiredAt = new Date(now).toISOString();
    }
  }
}
store.dailyGenerationTime = "06:00 Europe/Istanbul";
store.couponRulesVersion = COUPON_RULES_VERSION;
const dayEnd = Date.parse(today + "T23:59:59.999+03:00");
const matchMap = new Map();
for (const row of snapshots) {
  if (!row || !row.matchId || !row.kickoff) continue;
  const kickoff = Date.parse(row.kickoff);
  if (!Number.isFinite(kickoff) || kickoff <= now || kickoff > dayEnd) continue;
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

const legacyNesinePopularity = read("nesine-popularity.json", { matches: [] });
const externalPopularity = read("popularity-signals.json", { sources: [] });
const popularitySources = Array.isArray(externalPopularity.sources) ? externalPopularity.sources.slice() : [];
popularitySources.push(popularitySignals.fromNesine(legacyNesinePopularity));
const popularityIndex = popularitySignals.buildIndex({ sources: popularitySources });
const rawCandidates = engine.collectCandidates([...matchMap.values()], match => {
  return (snapshotsByMatchId.get(String(match.id)) || []).filter(row =>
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
const candidates = popularitySignals.annotateCandidates(rawCandidates, popularityIndex);

const windowRows = snapshots.filter(row => {
  const kickoff = Date.parse(row?.kickoff || "");
  return Number.isFinite(kickoff) && kickoff > now && kickoff <= dayEnd;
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
  horizonDays: 1,
  snapshotsInWindow: windowRows.length,
  futureMatchesInWindow: matchMap.size,
  modelPending: modelRows.length,
  modelWithOdds: modelRowsWithOdds.length,
  allowedMarket: classifiedModelRows.length,
  allowedProvider: providerModelRows.length,
  candidatesAfterProbabilityAndSelectionRules: candidates.length,
  candidateDates: Object.fromEntries([...candidatesByDate].map(([day, rows]) => [day, rows.length])),
  classifiedMarketTypes: classifiedModelRows.reduce((counts, row) => {
    const type = engine.classify({market:row.market,market_key:row.marketKey || row.settlementMarketKey,point:row.point,pick:{selection:row.selection}});
    if (type) counts[type] = (counts[type] || 0) + 1;
    return counts;
  }, {}),
  popularityMatchKeys: popularityIndex.size,
  popularitySources: popularitySources.map(source => ({ provider: source.provider, updatedAt: source.updatedAt || source.fetchedAt || null, matchCount: Array.isArray(source.matches) ? source.matches.length : 0 })),
  popularityAnnotatedCandidates: candidates.filter(row => row.popularitySignals?.length).length,
  modelBothHalvesRows: modelRows.filter(row => /both.?halves.?btts|her iki yari/i.test(String(row.marketKey || "") + " " + String(row.market || ""))).map(row => ({
    match: String(row.home || "") + " - " + String(row.away || ""),
    market: row.market, marketKey: row.marketKey, selection: row.selection,
    probability: row.probability, odds: row.odds ?? null, provider: row.sourceProvider || null
  })).slice(0, 30)
};
diagnostic.candidateDetails = candidates.map(row => ({
  match: row.home + " - " + row.away, market: row.market, selection: row.selection,
  probability: row.probability, odds: row.odds, expectedValue: row.expectedValue, provider: row.provider, popularityProviders: row.popularityProviders || 0,
  popularityPlayedCount: row.popularityPlayedCount || 0, popularityScore: row.popularityScore || 0
}));
console.log("TAHMİNSEL KUPON ADAY TEŞHİSİ", JSON.stringify(diagnostic));
const existingIds = new Set([
  ...store.coupons.map(coupon => String(coupon.id)),
  ...store.archive.map(coupon => String(coupon.id))
]);
const created = [];
if (isNewBatch) {
  for (const [day, dayCandidates] of candidatesByDate) {
    for (const coupon of engine.generateDailyCoupons(dayCandidates, day, batchId)) {
      if (!existingIds.has(String(coupon.id))) {
        created.push(coupon);
        existingIds.add(String(coupon.id));
      }
    }
  }
}
if (created.length) store.coupons.push(...created);
if (isNewBatch && created.length) {
  store.activeBatchId = batchId;
}

// Seçimleri değiştirmeden eksik ülke etiketlerini lig bilgisinden tamamla.
for (const collection of [store.coupons, store.archive]) {
  for (const coupon of collection) {
    for (const pick of coupon.picks || []) {
      const snapshot = (snapshotsByMatchId.get(String(pick.matchId)) || []).find(row => row.country || row.countryName || row.leagueName || row.league) || null;
      const leagueLabel = pick.league || snapshot?.leagueName || snapshot?.league || "";
      const country = pick.country || snapshot?.country || snapshot?.countryName || countryFromLeague(leagueLabel);
      if (!String(pick.country || "").trim()) pick.country = country;
      if (country) pick.league = leagueWithoutCountry(leagueLabel, country);
    }
  }
}

const settledSnapshotByPickKey = new Map();
for (const row of snapshots) {
  if (row.status !== "settled" || !["correct", "wrong"].includes(row.result)) continue;
  const key = [
    String(row.matchId), String(row.marketKey || row.settlementMarketKey || ""),
    String(row.selection || ""), String(row.sourceProvider || "")
  ].join("|");
  settledSnapshotByPickKey.set(key, row);
}
let settled = 0;
for (const collection of [store.coupons, store.archive]) {
  for (let i = 0; i < collection.length; i++) {
    const coupon = collection[i];
    if (coupon.status === "settled") continue;
    const results = {};
    let complete = true;
    for (const pick of coupon.picks || []) {
      const snapshot = settledSnapshotByPickKey.get([
        String(pick.matchId), String(pick.marketKey || ""),
        String(pick.selection || ""), String(pick.provider || "")
      ].join("|"));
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
  batchId,
  dailyGenerationTime: "06:00 Europe/Istanbul",
  newBatch: isNewBatch,
  horizonDays: 1,
  candidateCount: candidates.length,
  createdCount: created.length,
  settledCount: settled,
  readyCount: store.coupons.filter(coupon => coupon.status !== "settled").length,
  archivedCount: store.archive.length
}, null, 2));
