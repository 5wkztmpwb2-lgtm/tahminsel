"use strict";

const { normalizeProviderId } = require("./provider-registry");

const PERIODS = Object.freeze(["first_half", "second_half", "full_time"]);
const TEAM_METRICS = Object.freeze([
  "goals", "shots", "shots_on_target", "shots_off_target", "corners",
  "yellow_cards", "red_cards", "fouls", "offsides", "possession"
]);
const SCORE_KEYS = Object.freeze(["home", "away"]);

function validNonNegativeNumber(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
function normalizeScore(score) {
  if (!score || typeof score !== "object" || Array.isArray(score)) return null;
  if (!SCORE_KEYS.every(side => Number.isInteger(score[side]) && score[side] >= 0)) return null;
  return { home: score.home, away: score.away };
}

/**
 * Canonical historical-match shape. Only Maçkolik may populate match facts.
 * Missing fields remain absent; no values are inferred or backfilled.
 */
function normalizeMatchHistory(provider, input) {
  if (normalizeProviderId(provider) !== "mackolik") {
    return { status: "quarantined", reason: "match_history_source_must_be_mackolik" };
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { status: "quarantined", reason: "record_not_object" };
  }
  const required = ["matchUuid", "providerMatchId", "playedAt", "competition", "season", "home", "away"];
  const missing = required.filter(key => input[key] === undefined || input[key] === null || String(input[key]).trim() === "");
  if (missing.length) return { status: "quarantined", reason: "missing_required_fields", fields: missing };

  const playedAt = new Date(input.playedAt);
  if (!Number.isFinite(playedAt.getTime())) return { status: "quarantined", reason: "invalid_played_at" };
  const result = {
    matchUuid: String(input.matchUuid).trim(),
    provider: "mackolik",
    providerMatchId: String(input.providerMatchId).trim(),
    playedAt: playedAt.toISOString(),
    competition: String(input.competition).trim(),
    season: String(input.season).trim(),
    home: String(input.home).trim(),
    away: String(input.away).trim(),
    statistics: {}
  };

  if (input.status !== undefined) result.status = String(input.status);
  if (input.halfTimeScore !== undefined) {
    const score = normalizeScore(input.halfTimeScore);
    if (!score) return { status: "quarantined", reason: "invalid_half_time_score" };
    result.halfTimeScore = score;
  }
  if (input.fullTimeScore !== undefined) {
    const score = normalizeScore(input.fullTimeScore);
    if (!score) return { status: "quarantined", reason: "invalid_full_time_score" };
    result.fullTimeScore = score;
  }
  if (result.halfTimeScore && result.fullTimeScore &&
      SCORE_KEYS.some(side => result.halfTimeScore[side] > result.fullTimeScore[side])) {
    return { status: "quarantined", reason: "half_time_score_exceeds_full_time_score" };
  }

  if (input.statistics !== undefined) {
    if (!input.statistics || typeof input.statistics !== "object" || Array.isArray(input.statistics)) {
      return { status: "quarantined", reason: "statistics_not_object" };
    }
    for (const period of Object.keys(input.statistics)) {
      if (!PERIODS.includes(period)) return { status: "quarantined", reason: "unknown_statistics_period", period };
      const periodStats = input.statistics[period];
      if (!periodStats || typeof periodStats !== "object" || Array.isArray(periodStats)) {
        return { status: "quarantined", reason: "period_statistics_not_object", period };
      }
      const normalizedPeriod = {};
      for (const [metric, sides] of Object.entries(periodStats)) {
        if (!TEAM_METRICS.includes(metric)) return { status: "quarantined", reason: "unknown_statistic", period, metric };
        if (!sides || typeof sides !== "object" || Array.isArray(sides)) {
          return { status: "quarantined", reason: "statistic_sides_not_object", period, metric };
        }
        const normalizedSides = {};
        for (const side of SCORE_KEYS) {
          if (Object.prototype.hasOwnProperty.call(sides, side)) {
            const value = sides[side];
            if (!validNonNegativeNumber(value) || (metric !== "possession" && !Number.isInteger(value)) || (metric === "possession" && value > 100)) {
              return { status: "quarantined", reason: "invalid_statistic_value", period, metric, side };
            }
            normalizedSides[side] = value;
          }
        }
        if (Object.keys(normalizedSides).length) normalizedPeriod[metric] = normalizedSides;
      }
      result.statistics[period] = normalizedPeriod;
    }
  }
  return { status: "normalized", match: result };
}

module.exports = { PERIODS, TEAM_METRICS, normalizeScore, normalizeMatchHistory };
