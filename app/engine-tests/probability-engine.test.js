"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { generateMatchProbabilities, scoreProbabilities } = require("../engine/probability-engine");

const context = {
  status: "evidence_ready",
  venueForms: {
    homeAtHome: {
      sampleSize: 4, goalsFor: 2, goalsAgainst: 1,
      firstHalfGoalsFor: 1, firstHalfGoalsAgainst: 0.25,
      secondHalfGoalsFor: 1, secondHalfGoalsAgainst: 0.75,
      firstHalfSampleSize: 4, secondHalfSampleSize: 4
    },
    awayAway: {
      sampleSize: 3, goalsFor: 1, goalsAgainst: 1.5,
      firstHalfGoalsFor: 0.25, firstHalfGoalsAgainst: 0.75,
      secondHalfGoalsFor: 0.75, secondHalfGoalsAgainst: 0.75,
      firstHalfSampleSize: 3, secondHalfSampleSize: 3
    }
  }
};

test("generates normalized full-time and half-period Poisson estimates", () => {
  const result = generateMatchProbabilities(context);
  assert.equal(result.status, "estimated");
  assert.equal(result.model, "independent_poisson_baseline");
  const match = result.markets.find(item => item.market === "match_result_1x2");
  assert.ok(Math.abs(Object.values(match.outcomes).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.deepEqual(result.markets.filter(item => item.market === "total_goals" && item.period === "full_time").map(item => item.line), [0.5, 1.5, 2.5, 3.5]);
  assert.equal(result.halfPeriods.first_half.status, "estimated");
  assert.equal(result.halfPeriods.second_half.status, "estimated");
  assert.equal(result.calibration, "not_calibrated");
});

test("does not forecast when match context is not evidence-ready", () => {
  assert.equal(generateMatchProbabilities({ status: "insufficient_evidence" }).reason, "match_context_not_ready");
});

test("blocks estimates when venue samples are too small", () => {
  const thin = structuredClone(context);
  thin.venueForms.homeAtHome.sampleSize = 1;
  const result = generateMatchProbabilities(thin);
  assert.equal(result.status, "insufficient_evidence");
  assert.equal(result.reason, "venue_sample_below_minimum");
  assert.deepEqual(result.markets, []);
});

test("omits half-period probabilities when half-time evidence is absent", () => {
  const noHalves = structuredClone(context);
  for (const venue of Object.values(noHalves.venueForms)) {
    venue.firstHalfGoalsFor = null;
    venue.firstHalfGoalsAgainst = null;
    venue.secondHalfGoalsFor = null;
    venue.secondHalfGoalsAgainst = null;
    venue.firstHalfSampleSize = 0;
    venue.secondHalfSampleSize = 0;
  }
  const result = generateMatchProbabilities(noHalves);
  assert.equal(result.status, "estimated");
  assert.equal(result.halfPeriods.first_half.status, "unavailable");
  assert.equal(result.halfPeriods.second_half.status, "unavailable");
  assert.equal(result.markets.some(item => item.period === "first_half"), false);
});

test("score grid returns sensible probabilities", () => {
  const result = scoreProbabilities(0, 0);
  assert.ok(result.draw > result.homeWin);
  assert.ok(result.draw > result.awayWin);
  assert.ok(Math.abs(result.bttsYes) < 1e-12);
});
