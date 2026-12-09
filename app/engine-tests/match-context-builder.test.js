"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { buildMatchContext } = require("../engine/match-context-builder");

const history = [];
for (let i = 0; i < 3; i++) {
  history.push({
    matchUuid: "h" + i, provider: "mackolik", status: "finished",
    playedAt: `2026-11-${String(20 + i).padStart(2, "0")}T18:00:00Z`,
    home: "A", away: "Opponent " + i,
    halfTimeScore: { home: 1, away: 0 },
    fullTimeScore: { home: 2, away: 0 }
  });
  history.push({
    matchUuid: "a" + i, provider: "mackolik", status: "finished",
    playedAt: `2026-11-${String(15 + i).padStart(2, "0")}T18:00:00Z`,
    home: "Opponent " + i, away: "B",
    halfTimeScore: { home: 0, away: 0 },
    fullTimeScore: { home: 1, away: 1 }
  });
}

test("builds evidence-ready context when both teams meet history threshold", () => {
  const result = buildMatchContext({ matchUuid: "fixture-1", competition: "League", home: "A", away: "B" }, history);
  assert.equal(result.status, "evidence_ready");
  assert.equal(result.teams.home.sampleSize, 3);
  assert.equal(result.teams.away.sampleSize, 3);
  assert.deepEqual(result.generatedForecasts, []);
  assert.equal(result.sourcePolicy.matchHistory, "mackolik_only");
  assert.equal(result.sourcePolicy.oddsAndMarkets, "nesine_only");
  assert.equal(result.venueEvidence.homeAtHome.sampleSize, 3);
  assert.equal(result.venueEvidence.awayAway.sampleSize, 3);
  assert.equal(result.venueForms.homeAtHome.goalsFor, 2);
  assert.equal(result.venueForms.awayAway.goalsFor, 1);
});

test("does not declare readiness when either team history is missing", () => {
  const result = buildMatchContext({ home: "A", away: "Unknown" }, history);
  assert.equal(result.status, "insufficient_evidence");
  assert.ok(result.missing.includes("away_team_history"));
});

test("does not declare readiness below configured sample threshold", () => {
  const result = buildMatchContext({ home: "A", away: "B" }, history, { minimumFormMatches: 4 });
  assert.equal(result.status, "insufficient_evidence");
  assert.ok(result.missing.includes("home_team_sample_below_minimum"));
});

test("validates match identity and history input", () => {
  assert.equal(buildMatchContext(null, []).reason, "match_required");
  assert.equal(buildMatchContext({ home: "A" }, []).reason, "home_and_away_required");
  assert.equal(buildMatchContext({ home: "A", away: "A" }, []).reason, "teams_must_be_different");
  assert.equal(buildMatchContext({ home: "A", away: "B" }, null).reason, "history_must_be_array");
});
