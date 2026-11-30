"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {
  fetchRecentTeamMatches,
  fetchLivesportEvent
} = require("./livesport-player-data.js");

const DATA = path.join(process.cwd(), "data");
const LATEST_FILE = path.join(DATA, "latest.json");
const ARCHIVE_FILE = path.join(DATA, "livesport-player-archive.json");
const BASE = "https://www.livesport.com";
const SIGNATURE = "SW9D1eZo";
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";

function readJSON(file, fallback) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
}
function writeJSON(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n", "utf8");
}
function normalize(value) {
  const name = String(value || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const aliases = {
    manutd: "manchesterunited",
    manchesterunitedfc: "manchesterunited",
    mancity: "manchestercity",
    spurs: "tottenhamhotspur",
    tottenham: "tottenhamhotspur",
    wolves: "wolverhamptonwanderers",
    westham: "westhamunited",
    inter: "internazionale",
    intermilan: "internazionale",
    bayernmunich: "fcbayernmunchen",
    psg: "parissaintgermain",
    ajaxamsterdam: "ajax",
    psv: "psveindhoven",
    sportinglisbon: "sportingcp",
    benfica: "slbenfica",
    porto: "fcporto"
  };
  return aliases[name] || name;
}
function fields(block) {
  const out = {};
  for (const item of block.split("¬")) {
    const index = item.indexOf("÷");
    if (index > 0) out[item.slice(0, index)] = item.slice(index + 1);
  }
  return out;
}
async function getScoreboard() {
  const response = await fetch(BASE + "/x/feed/f_1_0_3_en-us_1", {
    headers: {
      "User-Agent": UA,
      "Accept": "text/plain, */*",
      "Referer": BASE + "/en/",
      "Origin": BASE,
      "x-fsign": SIGNATURE
    },
    signal: AbortSignal.timeout(20000)
  });
  const body = await response.text();
  if (!response.ok) throw new Error("Livesport scoreboard HTTP " + response.status);
  return body.split("~").map(fields).filter(item => item.AA && item.AE && item.AF && item.AD)
    .map(item => ({
      id: String(item.AA),
      date: new Date(Number(item.AD) * 1000).toISOString(),
      home: item.AE,
      away: item.AF,
      tournament: item.ZA || "",
      tournamentPath: item.ZL || ""
    }));
}
function matchFixture(fixture, livesportEvents) {
  const fixtureTime = Date.parse(fixture.date);
  if (!Number.isFinite(fixtureTime)) return null;
  let best = null;
  let bestDelta = Infinity;
  for (const event of livesportEvents) {
    if (normalize(fixture.home) !== normalize(event.home) ||
        normalize(fixture.away) !== normalize(event.away)) continue;
    const delta = Math.abs(Date.parse(event.date) - fixtureTime);
    if (delta <= 36 * 60 * 60 * 1000 && delta < bestDelta) {
      best = event;
      bestDelta = delta;
    }
  }
  return best;
}
async function runPool(items, worker, concurrency = 2) {
  let cursor = 0;
  const results = [];
  const errors = [];
  async function runOne() {
    while (cursor < items.length) {
      const item = items[cursor++];
      try {
        results.push(await worker(item));
      } catch (error) {
        errors.push({ id: item.id, error: error.message });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, runOne));
  return { results, errors };
}

async function main() {
  const latest = readJSON(LATEST_FILE, { matches: [] });
  const archive = readJSON(ARCHIVE_FILE, { events: [] });
  const stored = new Map((archive.events || []).map(event => [String(event.id), event]));
  const scoreboard = await getScoreboard();
  const now = Date.now();
  const horizonDays = Number(process.env.LIVESPORT_HORIZON_DAYS || 7);
  const maxFixtures = Number(process.env.LIVESPORT_MAX_FIXTURES || 10);
  const maxEvents = Number(process.env.LIVESPORT_MAX_HISTORICAL_EVENTS || 100);

  const fixtures = (latest.matches || [])
    .filter(item => !item.completed && item.home && item.away && item.date)
    .filter(item => {
      const time = Date.parse(item.date);
      return Number.isFinite(time) && time >= now - 6 * 60 * 60 * 1000 &&
        time <= now + horizonDays * 24 * 60 * 60 * 1000;
    })
    .map(fixture => ({ fixture, event: matchFixture(fixture, scoreboard) }))
    .filter(item => item.event)
    .sort((a, b) => Date.parse(a.fixture.date) - Date.parse(b.fixture.date))
    .slice(0, maxFixtures);

  const histories = await runPool(fixtures, async item => {
    const recent = await fetchRecentTeamMatches(item.event.id, 5);
    return { fixture: item.fixture, event: item.event, recent };
  }, 3);

  const historical = new Map();
  for (const item of histories.results) {
    for (const event of item.recent.events) {
      if (!historical.has(String(event.id))) historical.set(String(event.id), event);
    }
  }

  const pending = [...historical.values()]
    .filter(event => {
      const previous = stored.get(String(event.id));
      if (!previous) return true;
      if (previous.players?.length) return false;
      const age = Date.now() - Date.parse(previous.fetchedAt || 0);
      return !Number.isFinite(age) || age > 24 * 60 * 60 * 1000;
    })
    .slice(0, maxEvents);

  const fetched = await runPool(pending, async match => {
    await new Promise(resolve => setTimeout(resolve, 250));
    const event = await fetchLivesportEvent(match.id, match);
    return event;
  }, 2);

  for (const event of fetched.results) stored.set(String(event.id), event);
  const events = [...stored.values()].sort((a, b) => Date.parse(a.date || 0) - Date.parse(b.date || 0));
  const output = {
    updatedAt: new Date().toISOString(),
    source: "Livesport public scoreboard, recent-team feed and historical player GraphQL",
    status: events.some(event => event.players?.length) ? "available" : "unavailable",
    scoreboardEvents: scoreboard.length,
    fixturesConsidered: (latest.matches || []).length,
    fixturesMatched: fixtures.length,
    matchedFixtureDetails: fixtures.map(item => ({
      id: item.fixture.id,
      home: item.fixture.home,
      away: item.fixture.away,
      date: item.fixture.date,
      league: item.fixture.league,
      livesportEventId: item.event.id,
      tournament: item.event.tournament
    })),
    h2hFeedsFetched: histories.results.length,
    h2hErrors: histories.errors,
    historicalEventsDiscovered: historical.size,
    historicalEventsRequested: pending.length,
    newlyFetchedEvents: fetched.results.length,
    fetchErrors: fetched.errors,
    events
  };
  writeJSON(ARCHIVE_FILE, output);

  const withPlayers = events.filter(event => event.players?.length).length;
  if (process.env.LIVESPORT_REQUIRE_MATCH === "1" && fixtures.length === 0) {
    throw new Error("No latest.json fixture matched the Livesport scoreboard.");
  }
  if (process.env.LIVESPORT_REQUIRE_PLAYERS === "1" && withPlayers === 0) {
    throw new Error("No historical player records were fetched.");
  }
  console.log(JSON.stringify({
    status: output.status,
    scoreboardEvents: output.scoreboardEvents,
    fixturesMatched: output.fixturesMatched,
    h2hFeedsFetched: output.h2hFeedsFetched,
    historicalEventsDiscovered: output.historicalEventsDiscovered,
    historicalEventsRequested: output.historicalEventsRequested,
    newlyFetchedEvents: output.newlyFetchedEvents,
    storedEvents: events.length,
    eventsWithPlayerData: withPlayers,
    eventsWithoutPlayerData: events.length - withPlayers,
    h2hErrors: output.h2hErrors.length,
    fetchErrors: output.fetchErrors.length,
    output: "data/livesport-player-archive.json"
  }, null, 2));
}

if (require.main === module) {
  main().catch(error => {
    console.error("Livesport oyuncu geçmişi güncellemesi tamamlanamadı:", error.message);
    process.exit(1);
  });
}
module.exports = { normalize, fields, matchFixture };
