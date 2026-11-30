"use strict";

const fs = require("node:fs");
const path = require("node:path");

const DATA = path.join(process.cwd(), "data");
const LATEST_FILE = path.join(DATA, "latest.json");
const ARCHIVE_FILE = path.join(DATA, "match-archive.json");
const OUTPUT_FILE = path.join(DATA, "sofascore-archive.json");
const DAYS_BACK = 14;
const DAYS_AHEAD = 1;
const CONCURRENCY = 3;
const SOFASCORE_BASES = ["https://api.sofascore.com/api/v1", "https://www.sofascore.com/api/v1"];

function readJSON(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
function writeJSON(file, value) {
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n", "utf8");
}
function normalize(value) {
  return String(value || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
}
function number(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(String(value).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
function dateKey(date) {
  return date.toISOString().slice(0, 10);
}
function sameTeam(a, b) {
  const x = normalize(a), y = normalize(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const aliases = [
    ["manchesterunited", "manutd"],
    ["manchestercity", "mancity"],
    ["parissaintgermain", "psg"],
    ["internazionale", "inter"],
    ["fcbayernmunchen", "bayernmunich"],
    ["tottenhamhotspur", "tottenham"],
    ["wolverhamptonwanderers", "wolves"],
    ["westhamunited", "westham"],
    ["slbenfica", "benfica"],
    ["fcporto", "porto"],
    ["psveindhoven", "psv"]
  ];
  return aliases.some(pair => pair.includes(x) && pair.includes(y));
}
async function getJSON(endpoint) {
  let error;
  for (const base of SOFASCORE_BASES) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const url = endpoint.startsWith("http") ? endpoint : base + endpoint;
        const response = await fetch(url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
            "Accept": "application/json, text/plain, */*",
            "Referer": "https://www.sofascore.com/",
            "Origin": "https://www.sofascore.com",
            "Cache-Control": "no-cache"
          },
          signal: AbortSignal.timeout(12000)
        });
        if (!response.ok) throw new Error("SofaScore HTTP " + response.status);
        return await response.json();
      } catch (e) {
        error = e;
        if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 600));
      }
    }
  }
  throw error;
}
async function runPool(items, worker) {
  let cursor = 0;
  const errors = [];
  const results = [];
  async function runOne() {
    while (cursor < items.length) {
      const item = items[cursor++];
      try {
        results.push(await worker(item));
      } catch (error) {
        errors.push({ id: item.id || null, error: error.message });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, runOne));
  return { results, errors };
}
function simplifyPlayers(lineups, fixture) {
  const output = [];
  for (const side of ["home", "away"]) {
    const team = (side === "home" ? fixture?.home : fixture?.away) || lineups?.[side]?.team?.name || lineups?.[side]?.name || "";
    for (const entry of lineups?.[side]?.players || []) {
      const player = entry.player || entry;
      const stats = entry.statistics || {};
      const minutes = number(stats.minutesPlayed ?? stats.minutes_played ?? entry.minutesPlayed);
      output.push({
        id: player.id ?? null,
        name: player.name || player.shortName || "",
        team,
        position: entry.position || player.position || null,
        started: entry.substitute !== true,
        minutes,
        statistics: stats
      });
    }
  }
  return output.filter(player => player.name);
}
function simplifyIncidents(data) {
  return (data?.incidents || []).map(item => ({
    type: item.type || item.incidentType || "",
    incidentType: item.incidentType || "",
    class: item.incidentClass || item.class || "",
    minute: item.time ?? item.minute ?? null,
    addedTime: item.addedTime ?? null,
    player: item.player?.name || null,
    assist: item.assist?.name || null,
    isHome: typeof item.isHome === "boolean" ? item.isHome : null,
    text: item.text || null
  }));
}
async function main() {
  const latest = readJSON(LATEST_FILE, { matches: [] });
  const archive = readJSON(ARCHIVE_FILE, { matches: [] });
  const previous = readJSON(OUTPUT_FILE, { events: [] });
  const stored = new Map((previous.events || []).map(item => [String(item.id), item]));
  const archiveMatches = (archive.matches || []).filter(item => item.completed && item.date);
  const dates = [];
  for (let offset = -DAYS_BACK; offset <= DAYS_AHEAD; offset++) {
    const date = new Date();
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() + offset);
    dates.push(dateKey(date));
  }

  const scheduleResults = await runPool(dates, async date => {
    await new Promise(resolve => setTimeout(resolve, 180));
    const data = await getJSON("/sport/football/scheduled-events/" + date);
    return { date, events: data.events || [] };
  });

  const scheduled = scheduleResults.results.flatMap(item => item.events);
  const matched = new Map();
  for (const event of scheduled) {
    const home = event.homeTeam?.name || "";
    const away = event.awayTeam?.name || "";
    const timestamp = number(event.startTimestamp);
    const eventDate = timestamp ? timestamp * 1000 : Date.parse(event.startTime || "");
    if (!home || !away || !Number.isFinite(eventDate)) continue;
    const fixture = archiveMatches.find(match =>
      sameTeam(match.home, home) && sameTeam(match.away, away) &&
      Math.abs(Date.parse(match.date) - eventDate) <= 36 * 60 * 60 * 1000
    );
    if (!fixture) continue;
    const status = event.status?.type || "";
    if (status !== "finished" && event.status?.description !== "Ended") continue;
    matched.set(String(event.id), { event, fixture });
  }

  const candidates = [...matched.entries()].filter(([id]) => {
    const old = stored.get(id);
    return !old || (!old.players?.length && !old.incidents?.length &&
      Date.now() - Date.parse(old.fetchedAt || 0) > 24 * 60 * 60 * 1000);
  });

  const fetched = await runPool(candidates, async ([id, pair]) => {
    await new Promise(resolve => setTimeout(resolve, 250));
    const base = "/event/" + encodeURIComponent(id);
    const [lineups, incidents] = await Promise.all([
      getJSON(base + "/lineups").catch(error => ({ _error: error.message })),
      getJSON(base + "/incidents").catch(error => ({ _error: error.message }))
    ]);
    return {
      id,
      espnMatchId: String(pair.fixture.id),
      date: pair.fixture.date,
      leagueSlug: pair.fixture.leagueSlug,
      home: pair.fixture.home,
      away: pair.fixture.away,
      homeScore: pair.fixture.homeScore,
      awayScore: pair.fixture.awayScore,
      tournament: pair.event.tournament?.name || "",
      source: "SofaScore public match endpoints",
      fetchedAt: new Date().toISOString(),
      lineupsAvailable: !lineups._error && Boolean(lineups.home || lineups.away),
      incidentsAvailable: !incidents._error && Array.isArray(incidents.incidents),
      players: simplifyPlayers(lineups, pair.fixture),
      incidents: simplifyIncidents(incidents),
      errors: [lineups._error, incidents._error].filter(Boolean)
    };
  });

  for (const item of fetched.results) stored.set(String(item.id), item);
  const events = [...stored.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const output = {
    updatedAt: new Date().toISOString(),
    source: "SofaScore public match endpoints; best-effort, no paid API",
    status: events.some(item => item.players.length || item.incidents.length) ? "available" : "unavailable",
    scheduleDatesRequested: dates.length,
    scheduledEventsFound: scheduled.length,
    matchedArchivedEvents: matched.size,
    newlyFetchedEvents: fetched.results.length,
    scheduleErrors: scheduleResults.errors,
    detailErrors: fetched.errors,
    events
  };
  writeJSON(OUTPUT_FILE, output);
  console.log(JSON.stringify({
    status: output.status,
    scheduleDatesRequested: output.scheduleDatesRequested,
    scheduledEventsFound: output.scheduledEventsFound,
    matchedArchivedEvents: output.matchedArchivedEvents,
    newlyFetchedEvents: output.newlyFetchedEvents,
    storedEvents: events.length,
    scheduleErrors: output.scheduleErrors.length,
    detailErrors: output.detailErrors.length
  }, null, 2));
}
if (require.main === module) {
  main().catch(error => {
    console.error("SofaScore oyuncu verisi güncellemesi tamamlanamadı:", error.message);
    process.exit(1);
  });
}
module.exports = { normalize, sameTeam, simplifyPlayers, simplifyIncidents };
