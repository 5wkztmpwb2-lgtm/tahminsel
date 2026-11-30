"use strict";

const assert = require("node:assert/strict");
const { fetchLivesportRecentTeamHistory } = require("./livesport-player-data.js");
const { buildPlayerInsights } = require("./build-player-insights.js");

async function main() {
  const fixture = {
    id: "upcoming-rosario-test",
    date: "2026-12-02T18:00:00.000Z",
    home: "Rosario Central",
    away: "Barracas Central",
    completed: false
  };

  const history = await fetchLivesportRecentTeamHistory("hdgwTxD6", fixture, 5);
  const eventsWithPlayers = history.events.filter(event => (event.players || []).length >= 18);
  const homeHistory = history.events.filter(event =>
    event.home === fixture.home || event.away === fixture.home
  );
  const awayHistory = history.events.filter(event =>
    event.home === fixture.away || event.away === fixture.away
  );

  assert.ok(homeHistory.length >= 2, "Home team must have at least two recent matches.");
  assert.ok(awayHistory.length >= 2, "Away team must have at least two recent matches.");
  assert.ok(eventsWithPlayers.length >= 2, "At least two historical matches must include player data.");

  const insights = buildPlayerInsights(
    { matches: [fixture] },
    { events: history.events, status: "available" },
    []
  );
  const matchInsight = insights.matches[fixture.id];
  assert.ok(matchInsight?.available, "The existing player-insights engine must accept Livesport history.");
  const homeInsight = insights.teams[matchInsight.homeKey];
  const awayInsight = insights.teams[matchInsight.awayKey];
  assert.ok(homeInsight && homeInsight.matchesAnalyzed >= 2);
  assert.ok(awayInsight && awayInsight.matchesAnalyzed >= 2);
  assert.ok(homeInsight.playerSamples > 0 || awayInsight.playerSamples > 0);

  console.log("LIVESPORT_HISTORY_PIPELINE", JSON.stringify({
    h2hSections: Object.fromEntries(Object.entries(history.teamMatches).map(([team, matches]) => [team, matches.length])),
    historicalEvents: history.events.length,
    eventsWithPlayers: eventsWithPlayers.length,
    home: { matchesAnalyzed: homeInsight.matchesAnalyzed, playerSamples: homeInsight.playerSamples, goals: homeInsight.goalCandidates.length, assists: homeInsight.assistCandidates.length, cards: homeInsight.cardCandidates.length },
    away: { matchesAnalyzed: awayInsight.matchesAnalyzed, playerSamples: awayInsight.playerSamples, goals: awayInsight.goalCandidates.length, assists: awayInsight.assistCandidates.length, cards: awayInsight.cardCandidates.length }
  }));
  console.log("LIVESPORT_HISTORY_PIPELINE_TEST=PASS");
}

main().catch(error => {
  console.error("LIVESPORT_HISTORY_PIPELINE_TEST=FAIL", error.message);
  process.exit(1);
});
