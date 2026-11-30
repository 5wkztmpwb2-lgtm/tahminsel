"use strict";

const assert = require("node:assert/strict");
const { normalizeStats, normalizeLivesportEvent } = require("./livesport-player-data.js");

const entries = [
  { playerId: "p1", typeId: "GOALS", value: "2" },
  { playerId: "p1", typeId: "ASSISTS_GOAL", value: "1" },
  { playerId: "p1", typeId: "CARDS_YELLOW", value: "1" },
  { playerId: "p1", typeId: "CARDS_RED", value: "0" },
  { playerId: "p1", typeId: "SHOTS_TOTAL", value: "5" },
  { playerId: "p1", typeId: "SHOTS_ON_TARGET", value: "3" },
  { playerId: "p1", typeId: "EXPECTED_GOALS", value: "0.72" },
  { playerId: "p1", typeId: "EXPECTED_ASSISTS", value: "0.18" },
  { playerId: "p1", typeId: "FOULS_COMMITTED", value: "2" },
  { playerId: "p1", typeId: "MATCH_MINUTES_PLAYED", value: "87" }
];
const stats = normalizeStats(entries);
assert.equal(stats.get("p1").goals, 2);
assert.equal(stats.get("p1").assists, 1);
assert.equal(stats.get("p1").expectedGoals, 0.72);
assert.equal(stats.get("p1").minutesPlayed, 87);

const lineup = {
  data: {
    findEventById: {
      id: "event-1",
      eventParticipants: [
        {
          name: "Home FC",
          type: { side: "HOME" },
          lineup: {
            players: [
              { id: "p1", participantId: "p1", listName: "Player One", number: "9", playerRoles: [{ title: "Forward" }] },
              { id: "p2", participantId: "p2", listName: "Player Two", number: "10" }
            ],
            groups: [
              { groupType: "STARTERS", playerIds: ["p1"] },
              { groupType: "SUBSTITUTES", playerIds: ["p2"] }
            ]
          }
        },
        {
          name: "Away FC",
          type: { side: "AWAY" },
          lineup: {
            players: [{ id: "p3", participantId: "p3", listName: "Player Three" }],
            groups: [{ groupType: "STARTERS", playerIds: ["p3"] }]
          }
        }
      ]
    }
  }
};
const pms = {
  data: {
    findEventPMSById: {
      stats: { entries },
      ratings: [
        { participantId: "p1", value: "8.1" },
        { participantId: "p2", value: "6.5" }
      ]
    }
  }
};

const event = normalizeLivesportEvent(lineup, pms, {
  id: "event-1",
  date: "2026-11-29T18:00:00Z",
  home: "Home FC",
  away: "Away FC",
  homeScore: 2,
  awayScore: 0
});
assert.equal(event.players.length, 3);
const scorer = event.players.find(player => player.id === "p1");
assert.equal(scorer.name, "Player One");
assert.equal(scorer.team, "Home FC");
assert.equal(scorer.started, true);
assert.equal(scorer.minutes, 87);
assert.equal(scorer.statistics.goals, 2);
assert.equal(scorer.statistics.shotsOnTarget, 3);
assert.equal(scorer.statistics.rating, 8.1);
assert.equal(event.players.find(player => player.id === "p2").started, false);
assert.equal(event.players.find(player => player.id === "p3").team, "Away FC");
assert.equal(event.lineupsAvailable, true);

assert.throws(() => normalizeLivesportEvent({}, pms), /eksik/);
// Normalized Livesport events must feed the existing player-insights engine unchanged.
const { buildPlayerInsights } = require("./build-player-insights.js");
const historical = [
  {
    ...event,
    id: "livesport-history-1",
    date: "2026-11-27T18:00:00Z",
    home: "Home FC",
    away: "Away FC",
    players: event.players.map(player => ({
      ...player,
      team: player.id === "p1" || player.id === "p2" ? "Home FC" : "Away FC"
    }))
  },
  {
    ...event,
    id: "livesport-history-2",
    date: "2026-11-23T18:00:00Z",
    home: "Away FC",
    away: "Home FC",
    players: event.players.map(player => ({
      ...player,
      team: player.id === "p1" || player.id === "p2" ? "Home FC" : "Away FC"
    }))
  }
];
const insights = buildPlayerInsights({
  matches: [{ id: "upcoming", date: "2026-12-02T18:00:00Z", home: "Home FC", away: "Away FC", completed: false }]
}, { events: historical });
assert.equal(insights.matches.upcoming.available, true);
const homeInsight = insights.teams[insights.matches.upcoming.homeKey];
assert.ok(homeInsight);
assert.ok(homeInsight.goalCandidates.some(player => player.name === "Player One"));
assert.ok(homeInsight.assistCandidates.some(player => player.name === "Player One"));
assert.ok(homeInsight.cardCandidates.some(player => player.name === "Player One"));

console.log("BAŞARILI: Livesport kadro/istatistik normalizasyonu ve mevcut oyuncu tahmin motoruyla uyumluluk testleri geçti.");
