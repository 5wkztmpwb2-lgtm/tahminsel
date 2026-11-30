"use strict";

const assert = require("node:assert/strict");
const { normalizeFootyStatsMatch } = require("./footystats-normalizer");

const normalized = normalizeFootyStatsMatch({
  id: 453873,
  home_name: "Manchester United",
  away_name: "Leicester City",
  date_unix: 1544889600,
  status: "complete",
  homeGoalCount: 2,
  awayGoalCount: 1,
  ht_goals_team_a: 1,
  ht_goals_team_b: 0,
  team_a_corners: 7,
  team_b_corners: 3,
  team_a_offsides: 2,
  team_b_offsides: 1,
  team_a_yellow_cards: 1,
  team_b_yellow_cards: 2,
  team_a_red_cards: 0,
  team_b_red_cards: 0,
  team_a_shotsOnTarget: 5,
  team_b_shotsOnTarget: 2,
  team_a_shotsOffTarget: 4,
  team_b_shotsOffTarget: 3,
  team_a_shots: 9,
  team_b_shots: 5,
  team_a_fouls: 8,
  team_b_fouls: 11,
  team_a_possession: 55,
  team_b_possession: 45,
  odds_ft_1: 1.5,
  odds_ft_x: 4.0,
  odds_ft_2: 6.0
});

assert.equal(normalized.provider, "footyStats");
assert.equal(normalized.providerMatchId, "453873");
assert.equal(normalized.canonicalMatchId, null, "Never assume a provider ID is the canonical ID");
assert.equal(normalized.matchLinkStatus, "unmatched");
assert.equal(normalized.score.fullTime.home, 2);
assert.equal(normalized.score.halfTime.away, 0, "Zero is a valid stat, not missing");
assert.equal(normalized.teamStatistics.home.corners, 7);
assert.equal(normalized.teamStatistics.away.shotsOnTarget, 2);
assert.equal(normalized.teamStatistics.home.redCards, 0);
assert.equal(normalized.oddsExcluded, 3);
assert.equal("odds" in normalized, false, "Secondary provider odds must never enter the app");
assert.equal(normalized.teamStatistics.home.possession, 55);
assert.ok(normalized.date && normalized.date.endsWith("Z"));

assert.equal(
  normalizeFootyStatsMatch({
    id: 1, home_name: "Home", away_name: "Away",
    team_a_corners: "", team_b_corners: null
  }).teamStatistics.home.corners,
  null,
  "Missing statistics must stay null, not become zero"
);

assert.throws(() => normalizeFootyStatsMatch({ home_name: "Home", away_name: "Away" }), /ID/);
assert.throws(() => normalizeFootyStatsMatch({ id: 2, home_name: "Home" }), /team names/);

console.log("FootyStats normalizer tests: PASS");
