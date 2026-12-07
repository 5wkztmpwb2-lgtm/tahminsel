/**
 * Canonical family allow-list used before specialist-bot handoff.
 * Raw provider labels are NOT accepted here; candidates must first resolve
 * through the production mapping registry and canonical market catalog.
 */
export const BET_MARKET_RULES = Object.freeze({
  goals_and_result: [
    "match_result", "double_chance", "half_time_full_time", "half_result_and_btts", "team_goals", "odd_even",
    "both_teams_to_score", "goals", "half_goals", "other_score",
    "goal_method", "goal_time", "first_last_goal",
  ],
  match_statistics: [
    "corners", "cards", "offsides", "shots", "throw_ins", "fouls",
    "passes", "possession", "team_stats",
  ],
  player_performance: ["player_stats"],
});

export function classifyBetMarketFamily(family) {
  if (typeof family !== "string") return null;
  for (const [category, families] of Object.entries(BET_MARKET_RULES)) {
    if (families.includes(family)) return category;
  }
  return null;
}
