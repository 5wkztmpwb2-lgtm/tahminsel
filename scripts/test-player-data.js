"use strict";

const assert = require("node:assert/strict");
const {
  parseEventMinute,
  extractPlayerStatistics,
  extractPlayerEvents,
  mergeStatistics
} = require("./update-data.js");

const match = { home: "Galatasaray", away: "Besiktas" };
const summary = {
  boxscore: {
    form: [
      { team: { displayName: "Galatasaray" } },
      { team: { displayName: "Besiktas" } }
    ],
    players: [],
    teams: []
  },
  rosters: [
    {
      roster: [
        {
          athlete: { id: "1", displayName: "Lucas Torreira" },
          starter: true,
          subbedIn: false,
          subbedOut: { didSub: true, clock: { displayValue: "80:00" } },
          position: { name: "Midfielder" },
          stats: [
            { name: "minutes", value: "80" },
            { name: "totalShots", value: "2" },
            { name: "shotsOnTarget", value: "1" },
            { name: "foulsCommitted", value: "3" }
          ]
        },
        {
          athlete: { id: "2", displayName: "Mauro Icardi" },
          starter: false,
          subbedIn: { didSub: true, clock: { displayValue: "60:00" } },
          subbedOut: false,
          position: { name: "Forward" },
          stats: []
        },
        {
          athlete: { id: "3", displayName: "Substitute Player" },
          starter: false,
          subbedIn: true,
          subbedOut: false,
          plays: [{ substitution: true, clock: { displayValue: "55:00" } }],
          position: { name: "Midfielder" },
          stats: []
        }
      ]
    },
    { roster: [] }
  ],
  keyEvents: [
    {
      type: { type: "goal", text: "Goal" },
      participants: [
        { athlete: { displayName: "Lucas Torreira" }, type: { text: "Scorer" } },
        { athlete: { displayName: "Mauro Icardi" }, type: { text: "Assist" } }
      ],
      team: { displayName: "Galatasaray" },
      clock: { displayValue: "32:00" },
      period: { number: 1 },
      text: "Goal"
    },
    {
      type: { type: "yellow_card", text: "Yellow Card" },
      participants: [
        { athlete: { displayName: "Lucas Torreira" } }
      ],
      team: { displayName: "Galatasaray" },
      clock: { displayValue: "70:00" },
      period: { number: 2 },
      text: "Yellow Card"
    },
    {
      type: { type: "red_card", text: "Red Card" },
      participants: [
        { athlete: { displayName: "Besiktas Player" } }
      ],
      team: { displayName: "Besiktas" },
      clock: { displayValue: "90+2:00" },
      period: { number: 2 },
      text: "Red Card"
    }
  ]
};

assert.equal(parseEventMinute("90+2:00"), 92);
const players = extractPlayerStatistics({ ...summary, __match: match });
assert.equal(players.length, 3);
assert.equal(players.find(item => item.player === "Lucas Torreira").team, "Galatasaray");
assert.equal(players.find(item => item.player === "Lucas Torreira").minutes, 80);
assert.equal(players.find(item => item.player === "Mauro Icardi").minutes, 30);
assert.equal(players.find(item => item.player === "Substitute Player").minutes, 35);

// ESPN kadroları bazı maçlarda home/away nesnesi olarak dönebilir.
const objectRosterSummary = {
  ...summary,
  rosters: {
    home: summary.rosters[0],
    away: summary.rosters[1]
  }
};
const objectPlayers = extractPlayerStatistics({ ...objectRosterSummary, __match: match });
assert.equal(objectPlayers.length, 3);
assert.equal(objectPlayers.find(item => item.player === "Lucas Torreira").team, "Galatasaray");
assert.equal(objectPlayers.find(item => item.player === "Mauro Icardi").minutes, 30);

const events = extractPlayerEvents(summary, match);
assert.equal(events.length, 3);
assert.equal(events[0].type, "goal");
assert.equal(events[0].player, "Lucas Torreira");
assert.equal(events[0].assist, "Mauro Icardi");
assert.equal(events[1].type, "yellow_card");
assert.equal(events[2].type, "red_card");
assert.equal(events[2].minute, 92);

const merged = mergeStatistics(
  { available: true, teamStatistics: [], playerStatistics: [], playerEvents: [events[0]] },
  { available: true, teamStatistics: [], playerStatistics: [], playerEvents: events }
);
assert.equal(merged.playerEvents.length, 3);
assert.equal(merged.playerDataStatus, "available");

console.log("BAŞARILI: ESPN oyuncu kadrosu, gol, asist ve kart olayları testleri geçti.");
