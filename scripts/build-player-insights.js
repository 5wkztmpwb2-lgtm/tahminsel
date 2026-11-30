"use strict";

const fs = require("node:fs");
const path = require("node:path");

const DATA = path.join(process.cwd(), "data");
const LATEST_FILE = path.join(DATA, "latest.json");
const SOFA_FILE = path.join(DATA, "sofascore-archive.json");
const OUTPUT_FILE = path.join(DATA, "player-insights.json");

function readJSON(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
function writeJSON(file, value) {
  fs.writeFileSync(file, JSON.stringify(value) + "\n", "utf8");
}
function normalize(value) {
  return String(value || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
}
function num(value) {
  if (value === null || value === undefined || value === "") return null;
  const result = Number(String(value).replace(",", "."));
  return Number.isFinite(result) ? result : null;
}
function stat(player, names) {
  const stats = player.statistics || {};
  for (const name of names) {
    const key = Object.keys(stats).find(item => normalize(item) === normalize(name));
    if (key && num(stats[key]) !== null) return num(stats[key]);
  }
  return null;
}
function eventType(item) {
  return normalize([item.type, item.incidentType, item.class].join(" "));
}
function incidentsFor(event, playerName) {
  const key = normalize(playerName);
  return (event.incidents || []).filter(item =>
    normalize(item.player) === key
  );
}
function playerMatchRecord(event, player) {
  const incidents = incidentsFor(event, player.name);
  const goals = incidents.filter(item => /goal/.test(eventType(item)) && !/owngoal/.test(eventType(item))).length;
  const assists = (event.incidents || []).filter(item =>
    normalize(item.assist) === normalize(player.name) && /goal/.test(eventType(item))
  ).length;
  const yellow = incidents.filter(item => /yellow/.test(eventType(item)) && !/red/.test(eventType(item))).length;
  const red = incidents.filter(item => /red/.test(eventType(item))).length;
  const statsGoals = stat(player, ["goals"]);
  const statsAssists = stat(player, ["assists"]);
  const statsYellow = stat(player, ["yellowCards", "yellow_cards"]);
  const statsRed = stat(player, ["redCards", "red_cards"]);
  return {
    ...player,
    goals: Math.max(goals, statsGoals || 0),
    assists: Math.max(assists, statsAssists || 0),
    yellowCards: Math.max(yellow, statsYellow || 0),
    redCards: Math.max(red, statsRed || 0),
    shots: stat(player, ["totalShots", "total_shots", "shots"]),
    shotsOnTarget: stat(player, ["shotsOnTarget", "shots_on_target"]),
    expectedGoals: stat(player, ["expectedGoals", "xG", "expected_goals"]),
    expectedAssists: stat(player, ["expectedAssists", "xA", "expected_assists"]),
    fouls: stat(player, ["fouls", "foulsCommitted", "fouls_committed"]),
    rating: stat(player, ["rating"])
  };
}
function sumKnown(values) {
  const known = values.filter(value => typeof value === "number" && Number.isFinite(value));
  return known.length ? known.reduce((sum, value) => sum + value, 0) : null;
}
function probabilityRate(events, countKey, xgKey) {
  if (!events.length) return null;
  const xgValues = events.map(item => item[xgKey]).filter(value => typeof value === "number" && Number.isFinite(value));
  if (xgValues.length) {
    const averageXg = xgValues.reduce((sum, value) => sum + value, 0) / xgValues.length;
    return Number((Math.max(0, Math.min(0.95, 1 - Math.exp(-averageXg))) * 100).toFixed(1));
  }
  const countValues = events.map(item => item[countKey]).filter(value => typeof value === "number" && Number.isFinite(value));
  if (!countValues.length) return null;
  const total = countValues.reduce((sum, value) => sum + value, 0);
  return Number((Math.max(0, Math.min(0.9, (total + 0.2) / (countValues.length + 2))) * 100).toFixed(1));
}
function buildPlayerInsights(latest, sofaData, espnEvents = []) {
  const fixtures = (latest.matches || []).filter(item =>
    !item.completed && item.home && item.away && item.date
  );
  const eventMap = new Map();
  for (const event of [...(sofaData.events || []), ...espnEvents]) {
    if (!event.date || !(event.players?.length || event.incidents?.length)) continue;
    const fixtureKey = [
      String(event.date).slice(0, 10),
      normalize(event.home),
      normalize(event.away)
    ].join("|");
    const key = normalize(event.home) && normalize(event.away)
      ? fixtureKey
      : String(event.id || fixtureKey);
    const previous = eventMap.get(key);
    if (!previous) {
      eventMap.set(key, event);
      continue;
    }
    const players = new Map();
    for (const player of [...(previous.players || []), ...(event.players || [])]) {
      const playerKey = normalize(player.name) + "|" + normalize(player.team);
      const old = players.get(playerKey);
      players.set(playerKey, old ? {
        ...old,
        ...player,
        id: old.id ?? player.id ?? null,
        statistics: { ...(old.statistics || {}), ...(player.statistics || {}) }
      } : player);
    }
    const incidents = new Map();
    for (const incident of [...(previous.incidents || []), ...(event.incidents || [])]) {
      const incidentKey = [
        incident.minute ?? incident.time ?? "",
        normalize(incident.type || incident.incidentType || incident.class),
        normalize(incident.player),
        normalize(incident.assist),
        normalize(incident.team)
      ].join("|");
      incidents.set(incidentKey, incident);
    }
    eventMap.set(key, {
      ...previous,
      ...event,
      id: previous.id || event.id,
      players: [...players.values()],
      incidents: [...incidents.values()]
    });
  }
  const events = [...eventMap.values()];
  const now = Date.now();
  const teamNames = new Map();
  for (const fixture of fixtures) {
    teamNames.set(normalize(fixture.home), fixture.home);
    teamNames.set(normalize(fixture.away), fixture.away);
  }

  const teams = {};
  for (const [teamKey, team] of teamNames) {
    const history = events.filter(event =>
      Date.parse(event.date) < now &&
      (normalize(event.home) === teamKey || normalize(event.away) === teamKey)
    ).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 5);

    const players = new Map();
    for (const event of history) {
      const teamPlayers = (event.players || []).filter(player =>
        normalize(player.team) === teamKey &&
        (player.minutes === null || player.minutes === undefined
          ? player.started !== false
          : player.minutes > 0)
      );
      for (const source of teamPlayers) {
        const record = playerMatchRecord(event, source);
        const key = String(source.id || normalize(source.name));
        if (!players.has(key)) players.set(key, { id: source.id, name: source.name, team, appearances: [] });
        players.get(key).appearances.push({
          date: event.date,
          minutes: record.minutes,
          goals: record.goals,
          assists: record.assists,
          yellowCards: record.yellowCards,
          redCards: record.redCards,
          shots: record.shots,
          shotsOnTarget: record.shotsOnTarget,
          expectedGoals: record.expectedGoals,
          expectedAssists: record.expectedAssists,
          fouls: record.fouls,
          rating: record.rating
        });
      }
    }

    const profiles = [...players.values()].map(player => {
      const apps = player.appearances;
      const minutes = sumKnown(apps.map(item => item.minutes));
      const goals = apps.reduce((sum, item) => sum + item.goals, 0);
      const assists = apps.reduce((sum, item) => sum + item.assists, 0);
      const yellowCards = apps.reduce((sum, item) => sum + item.yellowCards, 0);
      const redCards = apps.reduce((sum, item) => sum + item.redCards, 0);
      const shotsOnTarget = sumKnown(apps.map(item => item.shotsOnTarget));
      const fouls = sumKnown(apps.map(item => item.fouls));
      const avgRating = apps.map(item => item.rating).filter(Number.isFinite);
      const goalProbability = probabilityRate(apps, "goals", "expectedGoals");
      const assistProbability = probabilityRate(apps, "assists", "expectedAssists");
      const cardProbability = Number((Math.max(0, Math.min(0.9, (yellowCards + redCards + 0.15) / (apps.length + 2))) * 100).toFixed(1));
      return {
        id: player.id,
        name: player.name,
        team,
        appearances: apps.length,
        minutes,
        goals,
        assists,
        yellowCards,
        redCards,
        shotsOnTarget,
        fouls,
        averageRating: avgRating.length ? Number((avgRating.reduce((a, b) => a + b, 0) / avgRating.length).toFixed(2)) : null,
        goalProbability,
        assistProbability,
        cardProbability
      };
    }).filter(player => player.appearances >= 2);

    // Kadro/süre verisi olmayan maçlarda olay kayıtlarını da kullan:
    // oyuncuyu gol/kart/asist adayı olarak gösterebiliriz, ancak yüzde uydurmayız.
    const profileNames = new Set(profiles.map(player => normalize(player.name)));
    const eventPlayers = new Map();
    for (const event of history) {
      const matchKey = String(event.id || event.date);
      for (const incident of event.incidents || []) {
        const type = eventType(incident);
        if (/substitution/.test(type)) continue;
        const eventTeam = incident.team ||
          (incident.isHome === true ? event.home : incident.isHome === false ? event.away : "");
        if (normalize(eventTeam) !== teamKey) continue;

        const addEvent = (name, kind) => {
          if (!name) return;
          const key = normalize(name);
          if (!eventPlayers.has(key)) eventPlayers.set(key, {
            id: null, name, team, eventOnly: true,
            matchesWithEvent: new Set(), goals: 0, assists: 0,
            yellowCards: 0, redCards: 0
          });
          const player = eventPlayers.get(key);
          player.matchesWithEvent.add(matchKey);
          if (kind === "goal") player.goals += 1;
          if (kind === "assist") player.assists += 1;
          if (kind === "yellow") player.yellowCards += 1;
          if (kind === "red") player.redCards += 1;
        };

        if (incident.player) {
          if (/goal/.test(type) && !/own.?goal/.test(type)) addEvent(incident.player, "goal");
          else if (/yellow/.test(type) && !/red/.test(type)) addEvent(incident.player, "yellow");
          else if (/red/.test(type)) addEvent(incident.player, "red");
        }
        if (incident.assist && /goal/.test(type)) addEvent(incident.assist, "assist");
      }
    }

    const eventOnlyProfiles = [...eventPlayers.values()]
      .filter(player => !profileNames.has(normalize(player.name)))
      .map(player => ({
        ...player,
        matchesWithEvent: player.matchesWithEvent.size,
        appearances: null,
        minutes: null,
        shotsOnTarget: null,
        fouls: null,
        averageRating: null,
        goalProbability: null,
        assistProbability: null,
        cardProbability: null
      }));

    const goalCandidates = [
      ...profiles.filter(player => player.goals > 0 || player.shotsOnTarget > 0 || player.goalProbability >= 8),
      ...eventOnlyProfiles.filter(player => player.goals > 0)
    ].sort((a, b) =>
      ((b.goalProbability ?? b.goals * 10) - (a.goalProbability ?? a.goals * 10))
    ).slice(0, 4);
    const assistCandidates = [
      ...profiles.filter(player => player.assists > 0 || player.assistProbability >= 8),
      ...eventOnlyProfiles.filter(player => player.assists > 0)
    ].sort((a, b) =>
      ((b.assistProbability ?? b.assists * 10) - (a.assistProbability ?? a.assists * 10))
    ).slice(0, 4);
    const cardCandidates = [
      ...profiles.filter(player => player.yellowCards + player.redCards > 0 || player.fouls >= 4),
      ...eventOnlyProfiles.filter(player => player.yellowCards + player.redCards > 0)
    ].sort((a, b) =>
      ((b.cardProbability ?? (b.yellowCards + b.redCards) * 10) -
       (a.cardProbability ?? (a.yellowCards + a.redCards) * 10))
    ).slice(0, 4);

    const recentMatches = history.slice(0, 3).map(event => {
      const teamIsHome = normalize(event.home) === teamKey;
      const highlights = (event.incidents || []).filter(item => {
        const type = eventType(item);
        return (item.player || item.assist) &&
          /(goal|yellow|red|card|penalty)/.test(type) &&
          !/substitution/.test(type);
      }).slice(0, 5).map(item => ({
        type: item.type || item.incidentType || item.class || "",
        minute: item.minute,
        player: item.player,
        assist: item.assist,
        isHome: item.isHome
      }));
      return {
        date: event.date,
        opponent: teamIsHome ? event.away : event.home,
        score: String(event.homeScore ?? "?") + "-" + String(event.awayScore ?? "?"),
        venue: teamIsHome ? "Ev sahibi" : "Deplasman",
        teamIsHome,
        highlights
      };
    }).filter(event => event.highlights.length).slice(0, 2);

    const teamInsight = {
      team,
      matchesAnalyzed: history.length,
      playerSamples: profiles.length,
      goalCandidates,
      assistCandidates,
      cardCandidates,
      recentMatches
    };
    if (teamInsight.playerSamples > 0 || recentMatches.length > 0) {
      teams[teamKey] = teamInsight;
    }
  }

  const matches = {};
  for (const fixture of fixtures) {
    const homeKey = normalize(fixture.home);
    const awayKey = normalize(fixture.away);
    const homeAvailable = Boolean(teams[homeKey]);
    const awayAvailable = Boolean(teams[awayKey]);
    if (!homeAvailable && !awayAvailable) continue;
    matches[String(fixture.id)] = {
      homeKey: homeAvailable ? homeKey : null,
      awayKey: awayAvailable ? awayKey : null,
      available: homeAvailable || awayAvailable
    };
  }

  const hasEspnData = espnEvents.some(event => event.players.length || event.incidents.length);
  const hasSofaData = (sofaData.events || []).some(event => event.players?.length || event.incidents?.length);
  return {
    generatedAt: new Date().toISOString(),
    source: hasEspnData ? "ESPN maç kadroları ve gol/kart/asist olayları" : "SofaScore maç geçmişi",
    sourceStatus: hasEspnData || hasSofaData ? "available" : (sofaData.status || "unavailable"),
    sourceErrors: (sofaData.scheduleErrors || []).length + (sofaData.detailErrors || []).length,
    fixtures: Object.keys(matches).length,
    teamCount: Object.keys(teams).length,
    teams,
    matches
  };
}
function loadEspnEvents() {
  const index = readJSON(path.join(DATA, "match-pool", "index.json"), { matches: [] });
  const events = [];
  for (const item of index.matches || []) {
    if (!item.path) continue;
    const match = readJSON(path.join(process.cwd(), item.path), null);
    const playerStatistics = match?.statistics?.playerStatistics || [];
    const players = playerStatistics.map(player => {
      const statistics = {};
      for (const entry of player.statistics || []) {
        if (entry.name) statistics[entry.name] = entry.value;
      }
      return {
        id: player.playerId || null,
        name: player.player || "",
        team: player.team || "",
        started: player.started ?? undefined,
        minutes: num(player.minutes ?? statistics.minutesPlayed ?? statistics.minutes),
        statistics
      };
    }).filter(player => player.name && player.team);
    const incidents = (match?.statistics?.playerEvents || []).map(event => ({
      type: event.type || "",
      incidentType: event.rawType || event.type || "",
      class: event.type || "",
      minute: event.minute ?? event.clock ?? null,
      player: event.player || null,
      assist: event.assist || null,
      isHome: typeof event.isHome === "boolean" ? event.isHome : null,
      team: event.team || "",
      text: event.text || ""
    }));
    if (!players.length && !incidents.length) continue;
    events.push({
      id: "espn-" + match.id,
      date: match.date,
      home: match.home,
      away: match.away,
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      players,
      incidents
    });
  }
  return events;
}
function main() {
  const latest = readJSON(LATEST_FILE, { matches: [] });
  const sofaData = readJSON(SOFA_FILE, { events: [] });
  const espnEvents = loadEspnEvents();
  const output = buildPlayerInsights(latest, sofaData, espnEvents);
  writeJSON(OUTPUT_FILE, output);
  const available = Object.values(output.matches).filter(item => item.available).length;
  const teamInsights = Object.values(output.teams || {});
  const candidateCounts = ["goalCandidates", "assistCandidates", "cardCandidates"].reduce((result, key) => {
    result[key] = teamInsights.reduce((sum, team) => sum + (team[key] || []).length, 0);
    return result;
  }, {});
  const teamsWithPlayerSamples = teamInsights.filter(team => Number(team.playerSamples) > 0).length;
  console.log(JSON.stringify({
    fixtures: output.fixtures,
    fixturesWithPlayerData: available,
    teams: teamInsights.length,
    teamsWithPlayerSamples,
    candidateCounts,
    sofaEvents: (sofaData.events || []).length,
    espnPlayerEvents: espnEvents.length,
    sourceStatus: output.sourceStatus,
    output: "data/player-insights.json"
  }, null, 2));
  return output;
}
if (require.main === module) main();
module.exports = { normalize, stat, playerMatchRecord, buildPlayerInsights, loadEspnEvents };
