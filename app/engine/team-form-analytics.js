"use strict";

const HISTORY_PROVIDER = "mackolik";
const OPTIONAL_METRICS = Object.freeze(["shots", "shots_on_target", "corners", "yellow_cards", "red_cards", "possession"]);

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}
function scoreValue(score, side) {
  return score && Number.isInteger(score[side]) && score[side] >= 0 ? score[side] : null;
}
function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

/**
 * Derives descriptive recent-form indicators from completed Maçkolik history.
 * It never substitutes missing fields with zero and never ranks opponent strength.
 */
function calculateTeamForm(matches, teamName, options = {}) {
  if (!Array.isArray(matches)) throw new TypeError("matches must be an array");
  const limit = Number.isInteger(options.limit) && options.limit > 0 ? options.limit : 5;
  const team = String(teamName || "").trim();
  if (!team) return { status: "invalid", reason: "team_name_missing" };

  const eligible = matches.filter(match =>
    match && match.provider === HISTORY_PROVIDER &&
    match.status !== "scheduled" && match.status !== "live" &&
    (match.home === team || match.away === team) &&
    match.fullTimeScore && match.playedAt && Number.isFinite(new Date(match.playedAt).getTime())
  ).sort((a, b) => new Date(b.playedAt) - new Date(a.playedAt)).slice(0, limit);

  if (!eligible.length) return {
    status: "insufficient_data", team, sampleSize: 0, requestedSampleSize: limit,
    reason: "no_completed_mackolik_history"
  };

  const rows = eligible.map(match => {
    const isHome = match.home === team;
    const opponent = isHome ? match.away : match.home;
    const goalsFor = scoreValue(match.fullTimeScore, isHome ? "home" : "away");
    const goalsAgainst = scoreValue(match.fullTimeScore, isHome ? "away" : "home");
    if (goalsFor === null || goalsAgainst === null) return null;
    const points = goalsFor > goalsAgainst ? 3 : goalsFor === goalsAgainst ? 1 : 0;
    const halfFor = match.halfTimeScore ? scoreValue(match.halfTimeScore, isHome ? "home" : "away") : null;
    const halfAgainst = match.halfTimeScore ? scoreValue(match.halfTimeScore, isHome ? "away" : "home") : null;
    const validHalfTime = halfFor !== null && halfAgainst !== null &&
      halfFor <= goalsFor && halfAgainst <= goalsAgainst;
    const firstHalfGoalsFor = validHalfTime ? halfFor : null;
    const firstHalfGoalsAgainst = validHalfTime ? halfAgainst : null;
    const secondHalfFor = validHalfTime ? goalsFor - halfFor : null;
    const secondHalfAgainst = validHalfTime ? goalsAgainst - halfAgainst : null;
    const stats = {};
    for (const metric of OPTIONAL_METRICS) {
      const sides = match.statistics?.full_time?.[metric];
      const value = sides?.[isHome ? "home" : "away"];
      if (finite(value)) stats[metric] = value;
    }
    return {
      matchUuid: match.matchUuid, playedAt: new Date(match.playedAt).toISOString(),
      opponent, venue: isHome ? "home" : "away", goalsFor, goalsAgainst, points,
      firstHalfGoalsFor, firstHalfGoalsAgainst,
      secondHalfGoalsFor: secondHalfFor, secondHalfGoalsAgainst: secondHalfAgainst,
      statistics: stats
    };
  }).filter(Boolean);

  if (!rows.length) return {
    status: "insufficient_data", team, sampleSize: 0, requestedSampleSize: limit,
    reason: "no_valid_full_time_scores"
  };

  const venueSplits = {};
  for (const venue of ["home", "away"]) {
    const venueRows = rows.filter(row => row.venue === venue);
    const venueFirstHalfFor = venueRows.map(row => row.firstHalfGoalsFor).filter(finite);
    const venueFirstHalfAgainst = venueRows.map(row => row.firstHalfGoalsAgainst).filter(finite);
    const venueSecondHalfFor = venueRows.map(row => row.secondHalfGoalsFor).filter(finite);
    const venueSecondHalfAgainst = venueRows.map(row => row.secondHalfGoalsAgainst).filter(finite);
    venueSplits[venue] = {
      sampleSize: venueRows.length,
      goalsFor: average(venueRows.map(row => row.goalsFor)),
      goalsAgainst: average(venueRows.map(row => row.goalsAgainst)),
      firstHalfGoalsFor: average(venueFirstHalfFor),
      firstHalfGoalsAgainst: average(venueFirstHalfAgainst),
      secondHalfGoalsFor: average(venueSecondHalfFor),
      secondHalfGoalsAgainst: average(venueSecondHalfAgainst),
      firstHalfSampleSize: venueFirstHalfFor.length,
      secondHalfSampleSize: venueSecondHalfFor.length
    };
  }

  const statAverages = {};
  for (const metric of OPTIONAL_METRICS) {
    const values = rows.map(row => row.statistics[metric]).filter(finite);
    if (values.length) statAverages[metric] = { average: average(values), sampleSize: values.length };
  }
  const firstHalfFor = rows.map(row => row.firstHalfGoalsFor).filter(finite);
  const firstHalfAgainst = rows.map(row => row.firstHalfGoalsAgainst).filter(finite);
  const secondHalfFor = rows.map(row => row.secondHalfGoalsFor).filter(finite);
  const secondHalfAgainst = rows.map(row => row.secondHalfGoalsAgainst).filter(finite);

  return {
    status: "calculated", team, sampleSize: rows.length, requestedSampleSize: limit,
    record: {
      wins: rows.filter(row => row.points === 3).length,
      draws: rows.filter(row => row.points === 1).length,
      losses: rows.filter(row => row.points === 0).length,
      points: rows.reduce((sum, row) => sum + row.points, 0)
    },
    averages: {
      goalsFor: average(rows.map(row => row.goalsFor)),
      goalsAgainst: average(rows.map(row => row.goalsAgainst)),
      firstHalfGoalsFor: average(firstHalfFor),
      firstHalfGoalsAgainst: average(firstHalfAgainst),
      secondHalfGoalsFor: average(secondHalfFor),
      secondHalfGoalsAgainst: average(secondHalfAgainst),
      firstHalfSampleSize: firstHalfFor.length,
      secondHalfSampleSize: secondHalfFor.length,
      statistics: statAverages
    },
    venueSplits,
    matches: rows
  };
}

module.exports = { calculateTeamForm, OPTIONAL_METRICS };
