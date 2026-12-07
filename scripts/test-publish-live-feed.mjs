import assert from "node:assert/strict";
import { buildLiveFeed } from "./publish-live-feed.mjs";

const now = new Date("2026-12-07T12:00:00.000Z");
const latest = {
  updated_at: "2026-12-07T11:55:00.000Z",
  source: ["ESPN public soccer API", "Maçkolik"],
  matches: [
    {
      id: "mackolik-1", mackolikId: "1", nesineEventId: "101",
      sourceProvider: "Maçkolik", sourceProviders: ["Maçkolik"],
      home: "Home FC", away: "Away FC", league: "Türkiye · Süper Lig",
      date: "2026-12-07T13:00:00.000Z", status: "NS", completed: false
    },
    {
      id: "bsd-2", sourceProvider: "BSD", sourceProviders: ["BSD"],
      home: "Old Home", away: "Old Away", league: "Lig 2",
      date: "2026-12-07T14:00:00.000Z", status: "NS", completed: false
    },
    {
      id: "espn-3", eventId: "3",
      home: "ESPN Home", away: "ESPN Away", league: "Premier League",
      date: "2026-12-07T14:30:00.000Z", status: "NS", completed: false
    },
    {
      id: "mackolik-4", mackolikId: "4", sourceProvider: "Maçkolik",
      home: "Recent Home", away: "Recent Away", league: "La Liga",
      date: "2026-12-06T12:00:00.000Z", status: "FT", completed: true,
      homeScore: 2, awayScore: 1
    },
    {
      id: "postponed", mackolikId: "postponed", sourceProvider: "Maçkolik",
      home: "Postponed Home", away: "Postponed Away", league: "La Liga",
      date: "2026-12-07T15:00:00.000Z", status: "Postponed", completed: false
    },
    {
      id: "mackolik-old", mackolikId: "old", sourceProvider: "Maçkolik",
      home: "Old Recent", away: "Old Recent 2", league: "La Liga",
      date: "2026-11-29T12:00:00.000Z", status: "FT", completed: true
    }
  ]
};
const odds = {
  updatedAt: "2026-12-07T11:58:00.000Z",
  results: [
    {
      sourceProvider: "BSD", eventId: "101",
      bookmakers: [{ name: "BSD", markets: [{ key: "h2h_3_way", name: "Maç Sonucu", outcomes: [{ name: "1", price: 1.5 }] }] }]
    },
    {
      sourceProvider: "Nesine", eventId: "101", home: "Home FC", away: "Away FC",
      kickoff: "2026-12-07T13:00:00.000Z", updatedAt: "2026-12-07T11:58:00.000Z",
      bookmakers: [{
        name: "Nesine",
        markets: [{
          key: "h2h_3_way", name: "Maç Sonucu",
          outcomes: [{ name: "1", price: 2.1 }, { name: "X", price: 3.2 }, { name: "2", price: 3.5 }]
        }]
      }]
    }
  ]
};
const readiness = { markets: [{ id: "h2h_3_way", categoryLabel: "Taraf" }] };
const feed = buildLiveFeed(latest, odds, { now, marketReadiness: readiness });
assert.equal(feed.counts.total, 3);
assert.equal(feed.matches.some(match => match.id === "postponed"), false);
assert.equal(feed.counts.upcoming, 2);
assert.equal(feed.counts.recent, 1);
assert.equal(feed.counts.withOdds, 1);
assert.equal(feed.counts.markets, 1);
assert.equal(feed.counts.selections, 3);
assert.equal(feed.health.droppedBsdMatches, 1);
assert.equal(feed.health.droppedBsdOdds, 1);
assert.equal(feed.matches.some(match => match.id === "bsd-2"), false);
assert.equal(feed.matches.some(match => match.id === "mackolik-old"), false);
const match = feed.matches.find(item => item.id === "mackolik-1");
assert.deepEqual(match.sources, ["Maçkolik"]);
assert.equal(match.odds.providers[0], "Nesine");
assert.equal(match.odds.markets[0].categoryLabel, "Taraf");
assert.equal(match.odds.fresh, true);
assert.equal(match.homeScore, null);
const espn = feed.matches.find(item => item.id === "espn-3");
assert.deepEqual(espn.sources, ["ESPN"]);
assert.equal(espn.fixtureAuthority, "secondary");
console.log("V2 live feed publisher tests: PASS");
