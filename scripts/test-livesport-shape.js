"use strict";

const BASE = "https://www.livesport.com";
const SIGNATURE = "SW9D1eZo";
const EVENT_ID = "hdgwTxD6";
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";

async function get(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": UA,
      "Accept": "application/json, text/plain, */*",
      "Accept-Language": "en-US,en;q=0.9,tr;q=0.8",
      "Referer": BASE + "/en/",
      "Origin": BASE,
      "x-fsign": SIGNATURE
    },
    signal: AbortSignal.timeout(20000)
  });
  const body = await response.text();
  if (!response.ok) throw new Error("HTTP " + response.status + " " + url);
  return JSON.parse(body);
}

function summarize(value, depth = 0) {
  if (depth > 4 || value === null || value === undefined) return value;
  if (Array.isArray(value)) return {
    arrayLength: value.length,
    first: value.length ? summarize(value[0], depth + 1) : null
  };
  if (typeof value !== "object") return value;
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    if (["__typename", "id", "name", "firstName", "lastName", "shirtNumber", "position", "type", "value", "rawValue", "sortValue", "rating", "minutesPlayed"].includes(key)) {
      out[key] = item;
    } else if (Array.isArray(item) || (item && typeof item === "object")) {
      out[key] = summarize(item, depth + 1);
    } else {
      out[key] = item;
    }
  }
  return out;
}

async function main() {
  const pmsUrl = "https://1.ds.lsapp.eu/pq_graphql?_hash=epmsd&eventId=" + EVENT_ID + "&providerId=7";
  const lineupUrl = "https://1.ds.lsapp.eu/pq_graphql?_hash=dlie2&eventId=" + EVENT_ID + "&projectId=1";
  const [pms, lineup] = await Promise.all([get(pmsUrl), get(lineupUrl)]);
  const pmsEvent = pms?.data?.findEventPMSById || null;
  const lineupEvent = lineup?.data?.findEventById || null;
  const statsEntries = pmsEvent?.stats?.entries || [];
  const teams = lineupEvent?.eventParticipants || [];
  const players = teams.flatMap(team => (team.lineup?.players || []).map(player => ({
    id: player.id, participantId: player.participantId, name: player.listName || player.fieldName,
    team: team.name, groups: (team.lineup?.groups || []).filter(group => group.playerIds?.includes(player.id)).map(group => group.groupType)
  })));
  const ids = new Set(players.flatMap(player => [player.id, player.participantId]).filter(Boolean));
  const statIds = new Set(statsEntries.map(entry => entry.playerId).filter(Boolean));
  const types = [...new Set(statsEntries.map(entry => entry.typeId))].sort();
  console.log("STAT_TYPE_IDS", JSON.stringify(types));
  console.log("ID_MATCH", JSON.stringify({ lineupPlayers: players.length, statsPlayerIds: statIds.size, intersection: [...ids].filter(id => statIds.has(id)).length, sampleStats: statsEntries.slice(0, 8) }));
  console.log("LINEUP_PLAYERS", JSON.stringify(players.slice(0, 8)));
  console.log("PMS_SHAPE", JSON.stringify(summarize(pmsEvent)));
  console.log("LINEUP_SHAPE", JSON.stringify(summarize(lineupEvent)));
  if (!pmsEvent || !lineupEvent) throw new Error("Expected event payload missing");
  const { normalizeLivesportEvent } = require("./livesport-player-data.js");
  const normalized = normalizeLivesportEvent(lineup, pms, { id: EVENT_ID });
  const withStats = normalized.players.filter(player => Object.keys(player.statistics || {}).length > 0);
  const withRating = normalized.players.filter(player => Number.isFinite(player.statistics?.rating));
  console.log("NORMALIZED_LIVE_EVENT", JSON.stringify({
    players: normalized.players.length,
    withStats: withStats.length,
    withRating: withRating.length,
    starters: normalized.players.filter(player => player.started).length,
    substitutes: normalized.players.filter(player => !player.started).length,
    samplePlayer: normalized.players[0] || null
  }));
  if (normalized.players.length < 18 || withStats.length < 18 || withRating.length < 18) {
    throw new Error("Normalized player coverage below expected minimum.");
  }
  console.log("LIVESPORT_SCHEMA_TEST=PASS");
}
main().catch(error => {
  console.error("LIVESPORT_SCHEMA_TEST=FAIL", error.message);
  process.exit(1);
});
