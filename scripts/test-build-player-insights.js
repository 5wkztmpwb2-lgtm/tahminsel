"use strict";

const assert = require("node:assert/strict");
const { buildPlayerInsights } = require("./build-player-insights.js");

const latest = {
  matches: [{
    id: "gs-fixture",
    date: "2026-12-01T18:00:00Z",
    home: "Galatasaray",
    away: "Besiktas",
    completed: false
  }]
};
const sofaData = {
  updatedAt: "2026-11-30T07:00:00Z",
  status: "available",
  events: [
    {
      id: "previous-1",
      date: "2026-11-27T18:00:00Z",
      home: "Galatasaray",
      away: "Trabzonspor",
      homeScore: 2,
      awayScore: 1,
      players: [
        { id: 1, name: "Lucas Torreira", team: "Galatasaray", minutes: 90, statistics: { totalShots: 2, shotsOnTarget: 1, rating: 7.4 } },
        { id: 2, name: "Player Assist", team: "Galatasaray", minutes: 85, statistics: { rating: 7.2 } }
      ],
      incidents: [
        { type: "goal", player: "Lucas Torreira", assist: "Player Assist", minute: 32, isHome: true },
        { type: "card", class: "yellow", player: "Lucas Torreira", minute: 70, isHome: true }
      ]
    },
    {
      id: "previous-2",
      date: "2026-11-23T18:00:00Z",
      home: "Fenerbahce",
      away: "Galatasaray",
      homeScore: 1,
      awayScore: 1,
      players: [
        { id: 1, name: "Lucas Torreira", team: "Galatasaray", minutes: 90, statistics: { totalShots: 1, shotsOnTarget: 1, rating: 7.1 } },
        { id: 2, name: "Player Assist", team: "Galatasaray", minutes: 90, statistics: { rating: 7.0 } }
      ],
      incidents: [
        { type: "goal", player: "Lucas Torreira", minute: 51, isHome: false },
        { type: "goal", player: "Other Player", minute: 66, isHome: true }
      ]
    }
  ]
};

const result = buildPlayerInsights(latest, sofaData);
const fixture = result.matches["gs-fixture"];
const homeInsight = result.teams[fixture.homeKey];
assert.ok(fixture);
assert.equal(fixture.available, true);
assert.equal(homeInsight.matchesAnalyzed, 2);
assert.equal(homeInsight.goalCandidates[0].name, "Lucas Torreira");
assert.equal(homeInsight.goalCandidates[0].goals, 2);
assert.equal(homeInsight.goalCandidates[0].appearances, 2);
assert.ok(homeInsight.cardCandidates.some(player => player.name === "Lucas Torreira"));
assert.ok(homeInsight.assistCandidates.some(player => player.name === "Player Assist"));
const assistProfile = homeInsight.assistCandidates.find(player => player.name === "Player Assist");
assert.equal(assistProfile.shotsOnTarget, null, "Eksik isabetli şut verisi sıfıra çevrilmemeli.");
assert.equal(assistProfile.fouls, null, "Eksik faul verisi sıfıra çevrilmemeli.");
assert.equal(assistProfile.minutes, 175, "Bilinen dakika değerleri toplanmalı.");
assert.equal(homeInsight.recentMatches.length, 2);
assert.equal(homeInsight.recentMatches[0].teamIsHome, true);
assert.equal(homeInsight.recentMatches[0].highlights[0].player, "Lucas Torreira");

// Aynı karşılaşmanın ESPN ve SofaScore kayıtları tek maçta birleştirilmeli.
const mergedSources = buildPlayerInsights(latest, sofaData, [{
  id: "espn-duplicate-of-previous-1",
  date: "2026-11-27T18:00:00Z",
  home: "Galatasaray",
  away: "Trabzonspor",
  homeScore: 2,
  awayScore: 1,
  players: [{
    id: 1,
    name: "Lucas Torreira",
    team: "Galatasaray",
    minutes: 90,
    statistics: { goals: "1", totalShots: "3", shotsOnTarget: "2" }
  }, {
    id: 77,
    name: "ESPN Extra Player",
    team: "Galatasaray",
    minutes: 15,
    statistics: { goals: "0", assists: "1" }
  }],
  incidents: [
    { type: "goal", player: "Lucas Torreira", assist: "Player Assist", minute: 32, isHome: true }
  ]
}, {
  id: "espn-previous-5",
  date: "2026-11-19T18:00:00Z",
  home: "Galatasaray",
  away: "Kasimpasa",
  homeScore: 1,
  awayScore: 0,
  players: [{
    id: 77,
    name: "ESPN Extra Player",
    team: "Galatasaray",
    minutes: 90,
    statistics: { goals: "0", assists: "0" }
  }],
  incidents: []
}]);
const mergedHome = mergedSources.teams[mergedSources.matches["gs-fixture"].homeKey];
console.log("PLAYER MERGE DIAGNOSTIC", JSON.stringify({team: mergedHome.team, samples: mergedHome.playerSamples, assists: mergedHome.assistCandidates, goals: mergedHome.goalCandidates}));
assert.equal(mergedHome.matchesAnalyzed, 3, "Aynı maçın iki sağlayıcı kaydı iki ayrı maç sayılmamalı; ayrı maçlar korunmalı.");
assert.equal(mergedHome.goalCandidates.find(player => player.name === "Lucas Torreira").goals, 2,
  "Aynı gol olayı ESPN ve SofaScore kaynaklarından iki kez sayılmamalı.");
assert.ok(mergedHome.assistCandidates.some(player => player.name === "ESPN Extra Player"),
  "Kaynaklardan gelen farklı oyuncu istatistikleri birleştirilmeli.");

const unknownStatsRecord = require("./build-player-insights.js").playerMatchRecord(
  { incidents: [] },
  { name: "No Stats", statistics: {} }
);
assert.equal(unknownStatsRecord.shots, null);
assert.equal(unknownStatsRecord.shotsOnTarget, null);
assert.equal(unknownStatsRecord.fouls, null);

const noData = buildPlayerInsights(latest, { events: [] });
assert.equal(noData.matches["gs-fixture"], undefined, "Oyuncu verisi olmayan maçlar çıktı dosyasına eklenmemeli.");
assert.equal(noData.fixtures, 0);

const eventOnly = buildPlayerInsights(latest, { events: [] }, [{
  id: "event-only",
  date: "2026-11-27T18:00:00Z",
  home: "Galatasaray",
  away: "Trabzonspor",
  homeScore: 1,
  awayScore: 0,
  players: [],
  incidents: [{ type: "goal", player: "Unknown Lineup Player", minute: 32, team: "Galatasaray", isHome: true }]
}]);
assert.equal(eventOnly.matches["gs-fixture"].available, true);
const eventOnlyHome = eventOnly.teams[eventOnly.matches["gs-fixture"].homeKey];
assert.equal(eventOnlyHome.goalCandidates[0].name, "Unknown Lineup Player");
assert.equal(eventOnlyHome.goalCandidates[0].eventOnly, true);
assert.equal(eventOnlyHome.goalCandidates[0].goalProbability, null);
assert.equal(eventOnlyHome.recentMatches[0].highlights[0].player, "Unknown Lineup Player");

// ESPN maç arşivinden gelen oyuncu istatistikleri de aynı analiz motoruna girmeli.
const espnEvents = [
  {
    id: "espn-previous-3",
    date: "2026-11-20T18:00:00Z",
    home: "Galatasaray",
    away: "Kasimpasa",
    homeScore: 3,
    awayScore: 1,
    players: [{
      id: 99,
      name: "ESPN Player",
      team: "Galatasaray",
      minutes: 90,
      statistics: {
        goals: "1",
        assists: "1",
        yellowCards: "1",
        totalShots: "3",
        shotsOnTarget: "2",
        foulsCommitted: "2",
        rating: "7.8"
      }
    }],
    incidents: []
  },
  {
    id: "espn-previous-4",
    date: "2026-11-16T18:00:00Z",
    home: "Galatasaray",
    away: "Antalyaspor",
    homeScore: 2,
    awayScore: 0,
    players: [{
      id: 99,
      name: "ESPN Player",
      team: "Galatasaray",
      minutes: 90,
      statistics: {
        goals: "0",
        assists: "0",
        yellowCards: "0",
        totalShots: "2",
        shotsOnTarget: "1",
        foulsCommitted: "1",
        rating: "7.1"
      }
    }],
    incidents: []
  }
];
const espnFallback = buildPlayerInsights(latest, { events: [] }, espnEvents);
assert.equal(espnFallback.matches["gs-fixture"].available, true);
const espnHome = espnFallback.teams[espnFallback.matches["gs-fixture"].homeKey];
assert.ok(espnHome.goalCandidates.some(player => player.name === "ESPN Player"));
assert.ok(espnHome.assistCandidates.some(player => player.name === "ESPN Player"));
assert.ok(espnHome.cardCandidates.some(player => player.name === "ESPN Player"));

console.log("BAŞARILI: SofaScore/ESPN oyuncu gol, asist, kart ve geçmiş maç analiz testleri geçti.");
