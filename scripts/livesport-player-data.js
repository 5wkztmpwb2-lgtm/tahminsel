"use strict";

const BASE = "https://1.ds.lsapp.eu/pq_graphql";
const SIGNATURE = "SW9D1eZo";
const USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";

function numeric(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeStats(entries) {
  const byPlayer = new Map();
  for (const entry of entries || []) {
    if (!entry?.playerId || !entry?.typeId) continue;
    if (!byPlayer.has(String(entry.playerId))) byPlayer.set(String(entry.playerId), {});
    const target = byPlayer.get(String(entry.playerId));
    const value = numeric(entry.value);
    if (value === null) continue;
    const key = {
      GOALS: "goals",
      ASSISTS_GOAL: "assists",
      CARDS_YELLOW: "yellowCards",
      CARDS_RED: "redCards",
      CARDS_YELLOW_SECOND: "secondYellowCards",
      SHOTS_TOTAL: "totalShots",
      SHOTS_ON_TARGET: "shotsOnTarget",
      EXPECTED_GOALS: "expectedGoals",
      EXPECTED_GOALS_NO_PENALTIES: "expectedGoalsNoPenalties",
      EXPECTED_ASSISTS: "expectedAssists",
      FOULS_COMMITTED: "foulsCommitted",
      FOULS_SUFFERED: "foulsSuffered",
      MATCH_MINUTES_PLAYED: "minutesPlayed",
      SAVES_TOTAL: "saves",
      PASSES_TOTAL: "passes",
      KEY_PASSES: "keyPasses",
      TACKLES_WON: "tacklesWon",
      INTERCEPTIONS: "interceptions",
      OFFSIDES: "offsides",
      CLEARANCES: "clearances",
      SHOTS_BLOCKED: "shotsBlocked",
      DUELS_WON: "duelsWon"
    }[entry.typeId];
    if (key) target[key] = value;
  }
  return byPlayer;
}

function normalizeLivesportEvent(lineupPayload, pmsPayload, fixture = {}) {
  const event = lineupPayload?.data?.findEventById;
  const pms = pmsPayload?.data?.findEventPMSById;
  if (!event || !pms) throw new Error("Livesport kadro veya oyuncu istatistik verisi eksik.");

  const statsByPlayer = normalizeStats(pms.stats?.entries);
  const ratings = new Map((pms.ratings || []).map(item => [
    String(item.participantId),
    numeric(item.value)
  ]));

  const players = [];
  for (const participant of event.eventParticipants || []) {
    const side = participant.type?.side;
    const team = (side === "HOME" ? fixture.home : side === "AWAY" ? fixture.away : "") || participant.name || "";
    const lineup = participant.lineup || {};
    const starters = new Set(
      (lineup.groups || []).filter(group => group.groupType === "STARTERS")
        .flatMap(group => group.playerIds || []).map(String)
    );

    for (const player of lineup.players || []) {
      const id = String(player.participantId || player.id || "");
      if (!id) continue;
      const statistics = statsByPlayer.get(id) || {};
      const rating = ratings.get(id) ?? numeric(player.rating?.value ?? player.averageRating);
      if (rating !== null) statistics.rating = rating;
      const minutes = statistics.minutesPlayed ?? null;
      const role = player.playerRoles?.[0]?.title || null;
      const name = player.listName || player.name || player.fieldName || "";
      if (!name) continue;

      players.push({
        id,
        name,
        team,
        position: role,
        shirtNumber: player.number || null,
        started: starters.has(id),
        minutes,
        statistics
      });
    }
  }

  const home = (event.eventParticipants || []).find(item => item.type?.side === "HOME");
  const away = (event.eventParticipants || []).find(item => item.type?.side === "AWAY");
  const playersWithStats = players.filter(player => Object.keys(player.statistics || {}).length > 0).length;
  const playersWithRatings = players.filter(player => Number.isFinite(player.statistics?.rating)).length;

  return {
    id: String(fixture.id || event.id || ""),
    date: fixture.date || null,
    home: fixture.home || home?.name || "",
    away: fixture.away || away?.name || "",
    homeScore: fixture.homeScore ?? null,
    awayScore: fixture.awayScore ?? null,
    tournament: fixture.tournament || "",
    source: "Livesport public GraphQL",
    fetchedAt: new Date().toISOString(),
    lineupsAvailable: players.length > 0,
    statsAvailable: playersWithStats > 0,
    ratingsAvailable: playersWithRatings > 0,
    playersWithStats,
    playersWithRatings,
    incidentsAvailable: false,
    players,
    incidents: []
  };
}

function parseH2HFeed(feed, limit = 5) {
  const teams = new Map();
  const allEvents = new Map();
  let currentTeam = "";

  for (const block of String(feed || "").split("~")) {
    const fields = {};
    for (const item of block.split("¬")) {
      const index = item.indexOf("÷");
      if (index > 0) fields[item.slice(0, index)] = item.slice(index + 1);
    }

    if (fields.KB) {
      const heading = fields.KB.trim();
      currentTeam = /^Last games:/i.test(heading)
        ? heading.replace(/^Last games:\s*/i, "").trim()
        : "";
    }

    if (!fields.KP || !fields.KC || !fields.KJ || !fields.KK) continue;
    const timestamp = numeric(fields.KC);
    const scoreHome = numeric(fields.KU);
    const scoreAway = numeric(fields.KT);
    const event = {
      id: String(fields.KP),
      date: timestamp === null ? null : new Date(timestamp * 1000).toISOString(),
      home: String(fields.KJ).replace(/^\*/, "").trim(),
      away: String(fields.KK).replace(/^\*/, "").trim(),
      homeScore: scoreHome,
      awayScore: scoreAway,
      tournament: fields.KF || "",
      source: "Livesport recent-team feed"
    };
    allEvents.set(event.id, event);

    if (!currentTeam) continue;
    if (!teams.has(currentTeam)) teams.set(currentTeam, []);
    const matches = teams.get(currentTeam);
    if (matches.length < limit && !matches.some(item => item.id === event.id)) {
      matches.push(event);
    }
  }

  return {
    teams: Object.fromEntries([...teams.entries()]),
    events: [...new Map([...teams.values()].flat().map(event => [event.id, event])).values()]
  };
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      "Accept": "text/plain, */*",
      "Referer": "https://www.livesport.com/en/",
      "Origin": "https://www.livesport.com",
      "x-fsign": SIGNATURE
    },
    signal: AbortSignal.timeout(15000)
  });
  const body = await response.text();
  if (!response.ok) throw new Error("Livesport HTTP " + response.status);
  return body;
}

async function fetchRecentTeamMatches(eventId, limit = 5) {
  const id = encodeURIComponent(String(eventId));
  const feed = await fetchText("https://www.livesport.com/x/feed/df_hh_1_" + id);
  return parseH2HFeed(feed, limit);
}

async function fetchLivesportRecentTeamHistory(eventId, fixture = {}, limit = 5) {
  const recent = await fetchRecentTeamMatches(eventId, limit);
  const matches = recent.events;
  const events = [];
  let cursor = 0;

  async function worker() {
    while (cursor < matches.length) {
      const match = matches[cursor++];
      try {
        const event = await fetchLivesportEvent(match.id, match);
        events.push({
          ...event,
          espnMatchId: null,
          source: "Livesport public historical match data"
        });
      } catch (error) {
        events.push({
          ...match,
          players: [],
          incidents: [],
          lineupsAvailable: false,
          incidentsAvailable: false,
          fetchError: error.message,
          source: "Livesport public historical match data"
        });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(2, matches.length) }, worker));
  events.sort((a, b) => Date.parse(a.date || 0) - Date.parse(b.date || 0));

  return {
    fixture: { id: String(eventId), ...fixture },
    teamMatches: recent.teams,
    events
  };
}

async function fetchJSON(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      "Accept": "application/json, text/plain, */*",
      "Referer": "https://www.livesport.com/en/",
      "Origin": "https://www.livesport.com",
      "x-fsign": SIGNATURE
    },
    signal: AbortSignal.timeout(20000)
  });
  const text = await response.text();
  if (!response.ok) throw new Error("Livesport HTTP " + response.status);
  return JSON.parse(text);
}

async function fetchLivesportEvent(eventId, fixture = {}) {
  const id = encodeURIComponent(String(eventId));
  const lineup = await fetchJSON(BASE + "?_hash=dlie2&eventId=" + id + "&projectId=1");
  const lineupPlayers = (lineup?.data?.findEventById?.eventParticipants || [])
    .reduce((sum, participant) => sum + (participant.lineup?.players || []).length, 0);
  const pms = lineupPlayers > 0
    ? await fetchJSON(BASE + "?_hash=epmsd&eventId=" + id + "&providerId=7")
    : { data: { findEventPMSById: { stats: { entries: [] }, ratings: [] } } };
  return normalizeLivesportEvent(lineup, pms, { ...fixture, id: fixture.id || eventId });
}

module.exports = { numeric, normalizeStats, normalizeLivesportEvent, parseH2HFeed, fetchRecentTeamMatches, fetchLivesportRecentTeamHistory, fetchLivesportEvent };
