"use strict";

const assert = require("node:assert/strict");
const { sameTeam, simplifyPlayers, simplifyIncidents } = require("./sofascore-player-data.js");

assert.equal(sameTeam("Manchester United", "Man Utd"), true);
assert.equal(sameTeam("Paris Saint-Germain", "PSG"), true);
assert.equal(sameTeam("Arsenal", "Chelsea"), false);

const fixture = { home: "Galatasaray", away: "Beşiktaş" };
const players = simplifyPlayers({
  home: {
    team: { name: "Galatasaray" },
    players: [
      {
        player: { id: 1, name: "Victor Osimhen", position: "Forward" },
        position: "F",
        substitute: false,
        statistics: { minutesPlayed: 88, goals: 1, totalShots: 4, shotsOnTarget: 2 }
      }
    ]
  },
  away: {
    team: { name: "Besiktas" },
    players: [
      {
        player: { id: 2, shortName: "Rafa Silva" },
        substitute: true,
        statistics: { minutesPlayed: 25, assists: 1 }
      }
    ]
  }
}, fixture);
assert.equal(players.length, 2);
assert.equal(players[0].name, "Victor Osimhen");
assert.equal(players[0].team, "Galatasaray");
assert.equal(players[0].minutes, 88);
assert.equal(players[0].started, true);
assert.equal(players[1].name, "Rafa Silva");
assert.equal(players[1].team, "Besiktas");
assert.equal(players[1].started, false);
assert.equal(players[1].minutes, 25);

const incidents = simplifyIncidents({
  incidents: [
    {
      type: "goal",
      time: 32,
      player: { name: "Victor Osimhen" },
      assist: { name: "Dries Mertens" },
      isHome: true
    },
    {
      incidentType: "card",
      incidentClass: "yellow",
      time: 70,
      player: { name: "Rafa Silva" },
      isHome: false
    }
  ]
});
assert.equal(incidents.length, 2);
assert.equal(incidents[0].player, "Victor Osimhen");
assert.equal(incidents[0].assist, "Dries Mertens");
assert.equal(incidents[0].minute, 32);
assert.equal(incidents[1].class, "yellow");

console.log("BAŞARILI: SofaScore oyuncu kadrosu, dakika ve gol/asist/kart olayları ayrıştırıldı.");
