"use strict";

const fs = require("node:fs");
const path = require("node:path");

const DATA = path.join(__dirname, "..", "data");
const LATEST = path.join(DATA, "latest.json");
const ODDS = path.join(DATA, "market-odds.json");
const STATE = path.join(DATA, "the-odds-api-state.json");
const API_KEY = process.env.THE_ODDS_API_KEY || "";
const REFRESH_MS = 12 * 60 * 60 * 1000;
const TARGETS = [
  { league: "den.1", sport: "soccer_denmark_superliga" },
  { league: "nor.1", sport: "soccer_norway_eliteserien" }
];

function read(file, fallback) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
}
function normalize(value) {
  return String(value || "").toLocaleLowerCase("tr")
    .replace(/[ø]/g, "o").replace(/[æ]/g, "ae").replace(/[å]/g, "aa").replace(/[ä]/g, "a").replace(/[ö]/g, "o").replace(/[ð]/g, "d").replace(/[þ]/g, "th").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i").replace(/[^a-z0-9]/g, "");
}
function sameEvent(a, b) {
  const kickoffA = Date.parse(a.date || a.kickoff || "");
  const kickoffB = Date.parse(b.commence_time || b.kickoff || "");
  return normalize(a.home || a.home_team) === normalize(b.home_team || b.home) &&
    normalize(a.away || a.away_team) === normalize(b.away_team || b.away) &&
    Number.isFinite(kickoffA) && Number.isFinite(kickoffB) &&
    Math.abs(kickoffA - kickoffB) <= 4 * 60 * 60 * 1000;
}
function buildBookmakers(event) {
  return (event.bookmakers || []).map(book => ({
    name: book.title || book.key || "Bookmaker",
    key: book.key || normalize(book.title),
    updatedAt: book.last_update || null,
    markets: (book.markets || []).map(market => ({
      key: market.key,
      name: market.key === "h2h" ? "Maç Sonucu" : market.key === "spreads" ? "Handikap" : market.key === "totals" ? "Toplam Gol" : market.key,
      updatedAt: market.last_update || book.last_update || null,
      outcomes: (market.outcomes || []).map(outcome => {
        const raw = String(outcome.name || "");
        const point = outcome.point == null ? null : Number(outcome.point);
        let name = raw;
        if (market.key === "h2h") {
          name = raw === event.home_team ? "Ev Sahibi" :
            raw === event.away_team ? "Deplasman" :
            raw.toLowerCase() === "draw" ? "Beraberlik" : raw;
        } else if (market.key === "spreads") {
          name = raw === event.home_team ? "Ev Sahibi" : raw === event.away_team ? "Deplasman" : raw;
          if (point != null) name += " " + (point > 0 ? "+" : "") + String(point).replace(".", ",");
        } else if (market.key === "totals") {
          name = raw.toLowerCase() === "over" ? "Üst" : raw.toLowerCase() === "under" ? "Alt" : raw;
        }
        const price = Number(outcome.price);
        return {
          name: point == null || market.key !== "totals" ? name : name + " " + String(point).replace(".", ","),
          price: Number.isFinite(price) && price > 1 ? price : null,
          point: Number.isFinite(point) ? point : null,
          description: outcome.description || null,
          sourceBookmakerCount: 1,
          updatedAt: market.last_update || book.last_update || null
        };
      }).filter(outcome => outcome.name)
    })).filter(market => market.outcomes.length)
  })).filter(book => book.markets.length);
}
async function fetchLeague(sport) {
  const params = new URLSearchParams({
    apiKey: API_KEY,
    regions: "eu",
    markets: "h2h,spreads,totals",
    oddsFormat: "decimal",
    dateFormat: "iso"
  });
  const response = await fetch("https://api.the-odds-api.com/v4/sports/" + sport + "/odds?" + params, {
    headers: { "User-Agent": "Tahminsel/1.0" },
    signal: AbortSignal.timeout(25000)
  });
  if (!response.ok) throw new Error("The Odds API HTTP " + response.status + " (" + sport + ")");
  return { events: await response.json(), remaining: response.headers.get("x-requests-remaining") };
}
async function main() {
  if (!API_KEY) {
    console.log("The Odds API atlandı: THE_ODDS_API_KEY tanımlı değil; mevcut ücretsiz kaynaklar çalışmaya devam ediyor.");
    return;
  }
  const latest = read(LATEST, { matches: [] });
  const odds = read(ODDS, { results: [], failures: [] });
  const state = read(STATE, { leagues: {} });
  const now = Date.now();
  let calls = 0, matched = 0, markets = 0, outcomes = 0;
  let results = (odds.results || []).filter(row => String(row.sourceProvider || "").toLowerCase() !== "bsd");
  const failures = (odds.failures || []).filter(row => !["TheOddsAPI", "BSD"].includes(String(row.sourceProvider || "")));

  for (const target of TARGETS) {
    const lastFetched = Date.parse(state.leagues?.[target.league]?.fetchedAt || "");
    if (Number.isFinite(lastFetched) && now - lastFetched < REFRESH_MS) continue;
    try {
      const response = await fetchLeague(target.sport);
      calls++;
      results = results.filter(row => !(row.sourceProvider === "TheOddsAPI" && row.league === target.league));
      const leagueMatches = (latest.matches || []).filter(match =>
        match.leagueSlug === target.league && !match.completed
      );
      for (const event of response.events || []) {
        const match = leagueMatches.find(item => sameEvent(item, event));
        if (!match) continue;
        const bookmakers = buildBookmakers(event);
        if (!bookmakers.length) continue;
        const eventId = String(event.id || "");
        const row = {
          sourceProvider: "TheOddsAPI",
          league: target.league,
          competition: match.league,
          match: match.home + " - " + match.away,
          home: match.home,
          away: match.away,
          eventId,
          kickoff: match.date,
          updatedAt: new Date().toISOString(),
          checkedAt: new Date().toISOString(),
          bookmakerCount: bookmakers.length,
          requestedMarkets: [...new Set(bookmakers.flatMap(book => book.markets.map(market => market.key)))],
          returnedMarkets: [...new Set(bookmakers.flatMap(book => book.markets.map(market => market.key)))],
          bookmakers
        };
        results.push(row);
        matched++;
        markets += bookmakers.reduce((sum, book) => sum + book.markets.length, 0);
        outcomes += bookmakers.reduce((sum, book) => sum + book.markets.reduce((n, market) => n + market.outcomes.length, 0), 0);
      }
      state.leagues[target.league] = {
        fetchedAt: new Date().toISOString(),
        sport: target.sport,
        eventsReturned: (response.events || []).length,
        matchedFixtures: leagueMatches.length,
        matchedOddsEvents: matched,
        quotaRemaining: response.remaining
      };
    } catch (error) {
      failures.push({ sourceProvider: "TheOddsAPI", league: target.league, attemptedAt: new Date().toISOString(), error: error.message });
      state.leagues[target.league] = {
        fetchedAt: new Date().toISOString(),
        sport: target.sport,
        status: "error",
        error: error.message
      };
    }
  }
  odds.results = results;
  odds.failures = failures;
  odds.updatedAt = new Date().toISOString();
  odds.source = "Nesine + iddaa.com + The Odds API";
  fs.writeFileSync(ODDS, JSON.stringify(odds, null, 2) + "\n");
  fs.writeFileSync(STATE, JSON.stringify(state, null, 2) + "\n");
  console.log("THE ODDS API: istek", calls, "| eşleşen maç", matched, "| pazar", markets, "| seçenek", outcomes);
}
if (require.main === module) main().catch(error => {
  console.error("THE ODDS API TOPLAMA HATASI:", error.message);
  process.exitCode = 1;
});
module.exports = { normalize, sameEvent, buildBookmakers };
