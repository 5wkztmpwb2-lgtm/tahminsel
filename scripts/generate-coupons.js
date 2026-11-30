"use strict";
const fs = require("node:fs");
const path = require("node:path");
const engine = require("./coupon-engine.js");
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

const performance = read("bot-performance.json", { snapshots: [] });
const store = read("coupons.json", { version: 1, generatedAt: null, coupons: [], archive: [] });
store.coupons = Array.isArray(store.coupons) ? store.coupons : [];
store.archive = Array.isArray(store.archive) ? store.archive : [];
const snapshots = Array.isArray(performance.snapshots) ? performance.snapshots : [];
const today = dateInIstanbul(new Date());

const matchMap = new Map();
for (const row of snapshots) {
  if (!row || !row.matchId || !row.kickoff) continue;
  if (dateInIstanbul(new Date(row.kickoff)) !== today) continue;
  const kickoff = Date.parse(row.kickoff);
  if (!Number.isFinite(kickoff) || kickoff <= Date.now()) continue;
  if (!matchMap.has(String(row.matchId))) {
    matchMap.set(String(row.matchId), {
      id: String(row.matchId), home: row.home, away: row.away,
      leagueName: row.league || "", date: row.kickoff
    });
  }
}

const candidates = engine.collectCandidates([...matchMap.values()], match => {
  return snapshots.filter(row =>
    String(row.matchId) === String(match.id) &&
    row.status === "pending" &&
    row.probabilitySource === "Tahminsel istatistik modeli" &&
    Number(row.odds) > 1 &&
    String(row.kickoff) === String(match.date)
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

const existingIds = new Set([
  ...store.coupons.map(coupon => String(coupon.id)),
  ...store.archive.map(coupon => String(coupon.id))
]);
const created = engine.generateDailyCoupons(candidates, today)
  .filter(coupon => !existingIds.has(String(coupon.id)));
if (created.length) store.coupons.push(...created);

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
  candidateCount: candidates.length,
  createdCount: created.length,
  settledCount: settled,
  readyCount: store.coupons.filter(coupon => coupon.status !== "settled").length,
  archivedCount: store.archive.length
}, null, 2));
