"use strict";

const fs = require("node:fs");
const path = require("node:path");

const DATA = path.join(__dirname, "..", "data");
const LATEST = path.join(DATA, "latest.json");
const ODDS = path.join(DATA, "market-odds.json");
const API_URL = "https://www.bilyoner.com/api/v3/mobile/aggregator/gamelist/all/v1?tabType=1&bulletinType=2";

function read(file, fallback) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
}
function normalize(value) {
  return String(value || "").toLocaleLowerCase("tr")
    .replace(/[ø]/g, "o").replace(/[æ]/g, "ae").replace(/[å]/g, "aa")
    .replace(/[ä]/g, "a").replace(/[ö]/g, "o").replace(/[ð]/g, "d")
    .replace(/[þ]/g, "th").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i").replace(/[^a-z0-9]/g, "");
}
function toPrice(value) {
  const price = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(price) && price > 1 ? price : null;
}
function eventTime(event) {
  const raw = event.esd || event.startDate || event.start_date || event.date || event.kickoff;
  if (typeof raw === "number" || /^\d{10,13}$/.test(String(raw || ""))) {
    const value = Number(raw);
    return value < 1e12 ? value * 1000 : value;
  }
  const parsed = Date.parse(raw || "");
  return Number.isFinite(parsed) ? parsed : null;
}
function sameEvent(fixture, event, maxDiffMs = 4 * 60 * 60 * 1000) {
  const home = normalize(fixture.home);
  const away = normalize(fixture.away);
  const eventHome = normalize(event.htn || event.home || event.homeTeam);
  const eventAway = normalize(event.atn || event.away || event.awayTeam);
  const a = Date.parse(fixture.date || fixture.kickoff || "");
  const b = eventTime(event);
  return home && away && home === eventHome && away === eventAway &&
    Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= maxDiffMs;
}
function marketName(group, index) {
  const explicit = group.n || group.name || group.title || group.marketName || group.label;
  if (explicit) return String(explicit);
  const labels = (group.odds || []).map(item => String(item.n || item.name || ""));
  if (labels.some(name => /^MS\s*[1x2]/i.test(name))) return "Maç Sonucu";
  if (labels.some(name => /alt|üst|over|under/i.test(name))) return "Alt / Üst";
  if (labels.some(name => /var|yok|btts/i.test(name))) return "Karşılıklı Gol";
  return "Bilyoner Pazarı " + (index + 1);
}
function buildMarkets(event) {
  return (event.marketGroups || []).map((group, index) => {
    const name = marketName(group, index);
    const outcomes = (group.odds || []).map(item => ({
      sourceProvider: "Bilyoner",
      providerSelectionId: item.id ?? item.oid ?? item.outcomeId ?? item.code ?? null,
      name: String(item.n || item.name || item.value || "").trim(),
      price: toPrice(item.val ?? item.odd ?? item.price),
      point: item.point == null ? null : Number(item.point),
      updatedAt: event.updatedAt || event.lastUpdate || null,
      sourceBookmakerCount: 1
    })).filter(item => item.name && item.price !== null);
    return {
      sourceProvider: "Bilyoner",
      providerMarketId: String(group.id ?? group.marketId ?? group.marketID ?? group.code ?? ""),
      key: "bilyoner_" + normalize(name || String(index + 1)),
      name,
      period: group.period ?? group.periodName ?? group.periodType ?? group.periodCode ?? null,
      updatedAt: event.updatedAt || event.lastUpdate || null,
      outcomes
    };
  }).filter(market => market.outcomes.length);
}
function buildRow(event, fixture) {
  const bookmakers = [{
    name: "Bilyoner",
    key: "bilyoner",
    updatedAt: new Date().toISOString(),
    markets: buildMarkets(event)
  }].filter(book => book.markets.length);
  if (!bookmakers.length) return null;
  const markets = bookmakers.flatMap(book => book.markets);
  return {
    sourceProvider: "Bilyoner",
    league: fixture.leagueSlug,
    competition: fixture.league || event.lgn || null,
    match: fixture.home + " - " + fixture.away,
    home: fixture.home,
    away: fixture.away,
    eventId: String(event.id || event.eventId || ""),
    providerEventId: String(event.id || event.eventId || ""),
    kickoff: fixture.date,
    updatedAt: new Date().toISOString(),
    checkedAt: new Date().toISOString(),
    bookmakerCount: 1,
    requestedMarkets: markets.map(market => market.key),
    returnedMarkets: markets.map(market => market.key),
    bookmakers
  };
}
function extractEvents(payload) {
  const events = payload?.events;
  if (Array.isArray(events)) return events;
  if (events && typeof events === "object") return Object.values(events);
  return [];
}
function collectRows(payload, fixtures) {
  const events = extractEvents(payload);
  const rows = [];
  for (const event of events) {
    const home = event.htn || event.home || "";
    const away = event.atn || event.away || "";
    if (!home || !away || /e[- ]?futbol|sanal/i.test(String(event.lgn || ""))) continue;
    const fixture = fixtures.find(item => sameEvent(item, event));
    if (!fixture) continue;
    const row = buildRow(event, fixture);
    if (row) rows.push(row);
  }
  return { eventsSeen: events.length, matchedFixtures: rows.length, rows };
}
async function fetchBilyoner() {
  const response = await fetch(API_URL, {
    headers: {
      "Accept": "application/json, text/plain, */*",
      "Origin": "https://www.bilyoner.com",
      "Referer": "https://www.bilyoner.com/iddaa/futbol",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36"
    },
    signal: AbortSignal.timeout(25000)
  });
  if (!response.ok) {
    let detail = "";
    try { detail = await response.text(); } catch {}
    throw new Error("Bilyoner HTTP " + response.status + (detail ? ": " + detail.slice(0, 300) : ""));
  }
  return response.json();
}
async function main() {
  const latest = read(LATEST, { matches: [] });
  const odds = read(ODDS, { results: [], failures: [] });
  odds.results = (odds.results || []).filter(row => String(row.sourceProvider || "").toLowerCase() !== "bsd");
  odds.failures = (odds.failures || []).filter(row => String(row.sourceProvider || "").toLowerCase() !== "bsd");
  const now = Date.now();
  const fixtures = (latest.matches || []).filter(match => {
    const kickoff = Date.parse(match.date || "");
    return !match.completed && Number.isFinite(kickoff) && kickoff >= now - 60 * 60 * 1000 && kickoff <= now + 72 * 60 * 60 * 1000;
  });
  try {
    const payload = await fetchBilyoner();
    const collected = collectRows(payload, fixtures);
    const fetchedAt = new Date().toISOString();
    if (collected.rows.length) {
      odds.results = (odds.results || []).filter(row => !["Bilyoner", "BSD"].includes(String(row.sourceProvider || ""))).concat(collected.rows);
    }
    odds.failures = (odds.failures || []).filter(row => row.sourceProvider !== "Bilyoner");
    odds.bilyoner = {
      fetchedAt,
      eventsSeen: collected.eventsSeen,
      matchedFixtures: collected.matchedFixtures,
      records: collected.rows.length,
      markets: collected.rows.reduce((sum, row) => sum +
        (row.bookmakers || []).reduce((bookSum, book) => bookSum + (book.markets || []).length, 0), 0)
    };
    odds.updatedAt = fetchedAt;
    odds.source = "Nesine + iddaa.com + Bilyoner + The Odds API";
    fs.writeFileSync(ODDS, JSON.stringify(odds, null, 2) + "\n");
    console.log("BILYONER: bültendeki maç", collected.eventsSeen, "| Tahminsel fikstürüyle eşleşen maç", collected.matchedFixtures, "| gerçek pazar satırı", collected.rows.length);
    if (!collected.rows.length) console.log("Bilyoner yeni eşleşen oran döndürmedi; önceki Bilyoner kayıtları korunuyor.");
  } catch (error) {
    odds.failures = (odds.failures || []).filter(row => row.sourceProvider !== "Bilyoner");
    odds.failures.push({ sourceProvider: "Bilyoner", attemptedAt: new Date().toISOString(), error: error.message });
    fs.writeFileSync(ODDS, JSON.stringify(odds, null, 2) + "\n");
    console.log("BILYONER ATLANDI:", error.message);
    process.exitCode = 1;
  }
}
if (require.main === module) main().catch(error => {
  console.error("Bilyoner oran toplama hatası:", error.message);
  process.exitCode = 1;
});
module.exports = { normalize, toPrice, eventTime, sameEvent, marketName, buildMarkets, buildRow, extractEvents, collectRows, fetchBilyoner };
