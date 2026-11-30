"use strict";

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function dateFromUnix(value) {
  const seconds = numberOrNull(value);
  return seconds === null || seconds <= 0 ? null : new Date(seconds * 1000).toISOString();
}

function normalizeFootyStatsMatch(row) {
  if (!row || row.id === null || row.id === undefined) {
    throw new Error("FootyStats match ID is required");
  }
  const home = String(row.home_name || "").trim();
  const away = String(row.away_name || "").trim();
  if (!home || !away) throw new Error("FootyStats home/away team names are required");

  const sideStats = {
    home: {
      corners: numberOrNull(row.team_a_corners),
      offsides: numberOrNull(row.team_a_offsides),
      yellowCards: numberOrNull(row.team_a_yellow_cards),
      redCards: numberOrNull(row.team_a_red_cards),
      shotsOnTarget: numberOrNull(row.team_a_shotsOnTarget),
      shotsOffTarget: numberOrNull(row.team_a_shotsOffTarget),
      shots: numberOrNull(row.team_a_shots),
      fouls: numberOrNull(row.team_a_fouls),
      possession: numberOrNull(row.team_a_possession)
    },
    away: {
      corners: numberOrNull(row.team_b_corners),
      offsides: numberOrNull(row.team_b_offsides),
      yellowCards: numberOrNull(row.team_b_yellow_cards),
      redCards: numberOrNull(row.team_b_red_cards),
      shotsOnTarget: numberOrNull(row.team_b_shotsOnTarget),
      shotsOffTarget: numberOrNull(row.team_b_shotsOffTarget),
      shots: numberOrNull(row.team_b_shots),
      fouls: numberOrNull(row.team_b_fouls),
      possession: numberOrNull(row.team_b_possession)
    }
  };

  return {
    provider: "footyStats",
    providerMatchId: String(row.id),
    canonicalMatchId: null,
    matchLinkStatus: "unmatched",
    date: dateFromUnix(row.date_unix),
    home,
    away,
    status: row.status || null,
    score: {
      fullTime: {
        home: numberOrNull(row.homeGoalCount),
        away: numberOrNull(row.awayGoalCount)
      },
      halfTime: {
        home: numberOrNull(row.ht_goals_team_a),
        away: numberOrNull(row.ht_goals_team_b)
      }
    },
    teamStatistics: sideStats,
    oddsExcluded: Object.keys(row).filter(key => /^odds_/i.test(key)).length,
    sourceUpdatedAt: null
  };
}

module.exports = { numberOrNull, dateFromUnix, normalizeFootyStatsMatch };
