"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const contract = require("../engine/match-history-contract");

const base = {
  matchUuid: "match-1", providerMatchId: "mk-77",
  playedAt: "2026-11-30T17:00:00Z", competition: "Super Lig",
  season: "2026/27", home: "Team A", away: "Team B"
};

test("accepts Maçkolik match history and preserves first/second-half statistics", () => {
  const result = contract.normalizeMatchHistory("Maçkolik", {
    ...base,
    halfTimeScore: { home: 1, away: 0 },
    fullTimeScore: { home: 2, away: 1 },
    statistics: {
      first_half: { goals: { home: 1, away: 0 }, corners: { home: 2, away: 1 } },
      second_half: { goals: { home: 1, away: 1 }, shots: { home: 4, away: 3 } },
      full_time: { possession: { home: 56.5, away: 43.5 } }
    }
  });
  assert.equal(result.status, "normalized");
  assert.deepEqual(result.match.statistics.first_half.goals, { home: 1, away: 0 });
  assert.deepEqual(result.match.statistics.second_half.goals, { home: 1, away: 1 });
  assert.equal(result.match.statistics.full_time.possession.home, 56.5);
});

test("rejects every non-Maçkolik match-history source", () => {
  assert.equal(contract.normalizeMatchHistory("Nesine", base).reason, "match_history_source_must_be_mackolik");
  assert.equal(contract.normalizeMatchHistory("BSD", base).reason, "match_history_source_must_be_mackolik");
});

test("does not invent absent historical statistics", () => {
  const result = contract.normalizeMatchHistory("Maçkolik", base);
  assert.equal(result.status, "normalized");
  assert.deepEqual(result.match.statistics, {});
  assert.equal(Object.hasOwn(result.match, "fullTimeScore"), false);
});

test("rejects malformed scores and unknown metrics", () => {
  assert.equal(contract.normalizeMatchHistory("Maçkolik", {
    ...base, fullTimeScore: { home: -1, away: 0 }
  }).reason, "invalid_full_time_score");
  assert.equal(contract.normalizeMatchHistory("Maçkolik", {
    ...base, statistics: { full_time: { xg: { home: 1, away: 0 } } }
  }).reason, "unknown_statistic");
});

test("rejects impossible statistic values and invalid possession percentages", () => {
  assert.equal(contract.normalizeMatchHistory("Maçkolik", {
    ...base, statistics: { full_time: { corners: { home: 1.5, away: 2 } } }
  }).reason, "invalid_statistic_value");
  assert.equal(contract.normalizeMatchHistory("Maçkolik", {
    ...base, statistics: { full_time: { possession: { home: 101, away: 0 } } }
  }).reason, "invalid_statistic_value");
});

test("requires stable match and historical identity fields", () => {
  assert.equal(contract.normalizeMatchHistory("Maçkolik", {
    ...base, playedAt: "not-a-date"
  }).reason, "invalid_played_at");
});

test("rejects halftime scores greater than full-time scores", () => {
  assert.equal(contract.normalizeMatchHistory("Maçkolik", {
    ...base, halfTimeScore: { home: 2, away: 0 }, fullTimeScore: { home: 1, away: 0 }
  }).reason, "half_time_score_exceeds_full_time_score");
});
