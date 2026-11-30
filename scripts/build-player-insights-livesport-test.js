"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { normalize, buildPlayerInsights, loadEspnEvents } = require("./build-player-insights.js");

const DATA = path.join(process.cwd(), "data");
function readJSON(file, fallback) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
}
function sameMatch(a, b) {
  if (normalize(a.home) !== normalize(b.home) || normalize(a.away) !== normalize(b.away)) return false;
  const delta = Math.abs(Date.parse(a.date) - Date.parse(b.date));
  return Number.isFinite(delta) && delta <= 36 * 60 * 60 * 1000;
}
function mergePlayers(existing = [], incoming = []) {
  const map = new Map();
  for (const player of [...existing, ...incoming]) {
    const key = normalize(player.name) + "|" + normalize(player.team);
    if (!player.name || !player.team) continue;
    const previous = map.get(key);
    if (!previous) {
      map.set(key, player);
      continue;
    }
    map.set(key, {
      ...previous,
      ...player,
      id: previous.id || player.id,
      started: player.started ?? previous.started,
      minutes: player.minutes ?? previous.minutes,
      statistics: { ...(previous.statistics || {}), ...(player.statistics || {}) }
    });
  }
  return [...map.values()];
}
function mergeHistoricalEvents(sources) {
  const merged = [];
  const counts = { livesportMerged: 0, livesportAdded: 0 };
  for (const source of sources) {
    for (const event of source.events || []) {
      if (!event.date || !event.home || !event.away) continue;
      const existing = merged.find(item => sameMatch(item, event));
      if (!existing) {
        merged.push({ ...event, players: [...(event.players || [])] });
        if (String(event.source || "").includes("Livesport")) counts.livesportAdded++;
        continue;
      }
      const isLivesport = String(event.source || "").includes("Livesport");
      if (isLivesport) counts.livesportMerged++;
      existing.players = mergePlayers(existing.players, event.players || []);
      existing.incidents = event.incidents?.length ? [
        ...(existing.incidents || []),
        ...event.incidents
      ] : existing.incidents || [];
      existing.homeScore = existing.homeScore ?? event.homeScore;
      existing.awayScore = existing.awayScore ?? event.awayScore;
      existing.date = existing.date || event.date;
      existing.source = [existing.source, event.source].filter(Boolean).join(" + ");
    }
  }
  return { events: merged, counts };
}

function main() {
  const latest = readJSON(path.join(DATA, "latest.json"), { matches: [] });
  const sofa = readJSON(path.join(DATA, "sofascore-archive.json"), { events: [] });
  const livesport = readJSON(path.join(DATA, "livesport-player-archive.json"), { events: [] });
  const espn = loadEspnEvents();
  const liveEvents = (livesport.events || []).filter(event => event.players?.length);
  const merged = mergeHistoricalEvents([
    { events: sofa.events || [] },
    { events: espn },
    { events: liveEvents }
  ]);

  const baseline = buildPlayerInsights(latest, sofa, espn);
  const output = buildPlayerInsights(latest, { ...sofa, events: merged.events }, []);
  output.source = "SofaScore + ESPN + Livesport public historical player data";
  const affectedTeamKeys = new Set(liveEvents.flatMap(event => [normalize(event.home), normalize(event.away)]));
  const teamImprovements = [...affectedTeamKeys].map(key => ({
    team: output.teams[key]?.team || baseline.teams[key]?.team || key,
    matchesBefore: baseline.teams[key]?.matchesAnalyzed || 0,
    matchesAfter: output.teams[key]?.matchesAnalyzed || 0,
    playersBefore: baseline.teams[key]?.playerSamples || 0,
    playersAfter: output.teams[key]?.playerSamples || 0
  })).filter(item => item.matchesAfter > item.matchesBefore || item.playersAfter > item.playersBefore);
  output.source = "SofaScore + ESPN + Livesport public historical player data";
  output.livesport = {
    sourceEventsWithPlayers: liveEvents.length,
    mergedIntoExistingMatches: merged.counts.livesportMerged,
    addedAsNewMatches: merged.counts.livesportAdded,
    teamImprovements
  };
  const available = Object.values(output.matches).filter(item => item.available).length;
  const outputFile = path.join(DATA, "player-insights-livesport-test.json");
  fs.writeFileSync(outputFile, JSON.stringify(output) + "\n", "utf8");

  console.log(JSON.stringify({
    historicalEventsMerged: merged.events.length,
    livesportEventsWithPlayers: liveEvents.length,
    livesportMergedIntoExistingMatches: merged.counts.livesportMerged,
    livesportAddedAsNewMatches: merged.counts.livesportAdded,
    upcomingFixtures: output.fixtures,
    fixturesWithPlayerData: available,
    teamCount: output.teamCount,
    teamImprovements,
    matchedFixtures: livesport.matchedFixtureDetails || [],
    output: "data/player-insights-livesport-test.json"
  }, null, 2));

  if (liveEvents.length > 0 && available === 0) {
    throw new Error("Livesport data exists but no upcoming fixture received player insights.");
  }
}
if (require.main === module) main();
module.exports = { sameMatch, mergePlayers, mergeHistoricalEvents };
