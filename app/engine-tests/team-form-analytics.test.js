"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { calculateTeamForm } = require("../engine/team-form-analytics");

const history = [
  { matchUuid: "m1", provider: "mackolik", playedAt: "2026-12-01T18:00:00Z", status: "finished", home: "A", away: "B",
    halfTimeScore: { home: 1, away: 0 }, fullTimeScore: { home: 2, away: 1 },
    statistics: { full_time: { shots: { home: 10, away: 4 }, corners: { home: 5, away: 2 } } } },
  { matchUuid: "m2", provider: "mackolik", playedAt: "2026-11-25T18:00:00Z", status: "finished", home: "C", away: "A",
    halfTimeScore: { home: 0, away: 0 }, fullTimeScore: { home: 1, away: 1 },
    statistics: { full_time: { shots: { home: 7, away: 8 } } } },
  { matchUuid: "m3", provider: "mackolik", playedAt: "2026-11-20T18:00:00Z", status: "finished", home: "A", away: "D",
    fullTimeScore: { home: 0, away: 1 } },
  { matchUuid: "m4", provider: "mackolik", playedAt: "2026-12-02T18:00:00Z", status: "live", home: "A", away: "E",
    fullTimeScore: { home: 9, away: 0 } },
  { matchUuid: "foreign", provider: "nesine", playedAt: "2026-12-03T18:00:00Z", status: "finished", home: "A", away: "F",
    fullTimeScore: { home: 9, away: 0 } }
];

test("calculates recent form and home/away perspective only from Maçkolik completed matches", () => {
  const result = calculateTeamForm(history, "A", { limit: 5 });
  assert.equal(result.status, "calculated");
  assert.equal(result.sampleSize, 3);
  assert.deepEqual(result.record, { wins: 1, draws: 1, losses: 1, points: 4 });
  assert.equal(result.averages.goalsFor, 1);
  assert.equal(result.averages.goalsAgainst, 1);
  assert.equal(result.averages.firstHalfGoalsFor, 0.5);
  assert.equal(result.averages.secondHalfGoalsFor, 1);
  assert.equal(result.averages.statistics.shots.average, 9);
  assert.equal(result.averages.statistics.shots.sampleSize, 2);
  assert.equal(result.venueSplits.home.sampleSize, 2);
  assert.equal(result.venueSplits.home.goalsFor, 1);
  assert.equal(result.venueSplits.home.goalsAgainst, 1);
  assert.equal(result.venueSplits.away.sampleSize, 1);
  assert.equal(result.venueSplits.away.goalsFor, 1);
  assert.equal(result.venueSplits.away.goalsAgainst, 1);
});

test("does not turn absent half-time or statistics into zero", () => {
  const result = calculateTeamForm([history[2]], "A");
  assert.equal(result.averages.firstHalfGoalsFor, null);
  assert.equal(result.averages.secondHalfGoalsFor, null);
  assert.equal(result.averages.statistics.shots, undefined);
});

test("returns explicit insufficient-data status and respects requested sample size", () => {
  assert.deepEqual(calculateTeamForm([], "A"), {
    status: "insufficient_data", team: "A", sampleSize: 0,
    requestedSampleSize: 5, reason: "no_completed_mackolik_history"
  });
  assert.equal(calculateTeamForm(history, "A", { limit: 2 }).sampleSize, 2);
});

test("rejects empty team names", () => {
  assert.equal(calculateTeamForm(history, " ").reason, "team_name_missing");
});

test("does not derive negative second-half goals from impossible halftime data", () => {
  const impossible = {
    matchUuid: "bad-half", provider: "mackolik", playedAt: "2026-12-04T18:00:00Z",
    status: "finished", home: "A", away: "B",
    halfTimeScore: { home: 3, away: 0 }, fullTimeScore: { home: 2, away: 0 }
  };
  const result = calculateTeamForm([impossible], "A");
  assert.equal(result.averages.firstHalfGoalsFor, null);
  assert.equal(result.averages.secondHalfGoalsFor, null);
  assert.equal(result.matches[0].secondHalfGoalsFor, null);
});
