"use strict";

function finiteNonNegative(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function poisson(lambda, maxGoals) {
  const values = [];
  let p = Math.exp(-lambda);
  values.push(p);
  for (let k = 1; k <= maxGoals; k++) {
    p = p * lambda / k;
    values.push(p);
  }
  const total = values.reduce((sum, value) => sum + value, 0);
  return values.map(value => value / total);
}

function scoreProbabilities(homeLambda, awayLambda, maxGoals = 10) {
  const home = poisson(homeLambda, maxGoals);
  const away = poisson(awayLambda, maxGoals);
  let homeWin = 0, draw = 0, awayWin = 0, bttsYes = 0;
  const totals = new Map();
  for (let h = 0; h <= maxGoals; h++) {
    for (let a = 0; a <= maxGoals; a++) {
      const probability = home[h] * away[a];
      if (h > a) homeWin += probability;
      else if (h === a) draw += probability;
      else awayWin += probability;
      if (h > 0 && a > 0) bttsYes += probability;
      totals.set(h + a, (totals.get(h + a) || 0) + probability);
    }
  }
  const over = line => [...totals].reduce((sum, [goals, probability]) => sum + (goals > line ? probability : 0), 0);
  return {
    homeWin, draw, awayWin, bttsYes, bttsNo: 1 - bttsYes,
    totals: Object.fromEntries([0.5, 1.5, 2.5, 3.5].map(line => [
      String(line), { over: over(line), under: 1 - over(line) }
    ]))
  };
}

function estimateLambdas(homeVenue, awayVenue, period = "full_time") {
  const keys = period === "full_time"
    ? ["goalsFor", "goalsAgainst"]
    : period === "first_half"
      ? ["firstHalfGoalsFor", "firstHalfGoalsAgainst"]
      : ["secondHalfGoalsFor", "secondHalfGoalsAgainst"];
  const [forKey, againstKey] = keys;
  const values = [
    homeVenue?.[forKey], homeVenue?.[againstKey],
    awayVenue?.[forKey], awayVenue?.[againstKey]
  ];
  if (!values.every(finiteNonNegative)) return null;
  const homeLambda = (homeVenue[forKey] + awayVenue[againstKey]) / 2;
  const awayLambda = (awayVenue[forKey] + homeVenue[againstKey]) / 2;
  if (![homeLambda, awayLambda].every(finiteNonNegative)) return null;
  return { home: homeLambda, away: awayLambda };
}

/**
 * Transparent descriptive Poisson baseline. This is not a calibrated betting model.
 * It refuses to publish probabilities unless both venue samples and half-time samples
 * meet the configured minimum; missing half-time observations are never treated as zero.
 */
function generateMatchProbabilities(context, options = {}) {
  if (!context || typeof context !== "object" || context.status !== "evidence_ready") {
    return { status: "insufficient_evidence", reason: "match_context_not_ready", markets: [] };
  }
  const minimumVenue = Number.isInteger(options.minimumVenueMatches) && options.minimumVenueMatches > 0
    ? options.minimumVenueMatches : 2;
  const home = context.venueForms?.homeAtHome;
  const away = context.venueForms?.awayAway;
  if (!home || !away || home.sampleSize < minimumVenue || away.sampleSize < minimumVenue) {
    return {
      status: "insufficient_evidence", reason: "venue_sample_below_minimum",
      requiredVenueSample: minimumVenue,
      observedVenueSamples: { home: home?.sampleSize || 0, away: away?.sampleSize || 0 },
      markets: []
    };
  }

  const full = estimateLambdas(home, away, "full_time");
  if (!full || full.home + full.away <= 0) {
    return { status: "insufficient_evidence", reason: "full_time_goal_evidence_missing", markets: [] };
  }
  const fullProbabilities = scoreProbabilities(full.home, full.away);
  const markets = [
    { market: "match_result_1x2", period: "full_time", outcomes: {
      home: fullProbabilities.homeWin, draw: fullProbabilities.draw, away: fullProbabilities.awayWin
    }},
    { market: "both_teams_to_score", period: "full_time", outcomes: {
      yes: fullProbabilities.bttsYes, no: fullProbabilities.bttsNo
    }},
    ...Object.entries(fullProbabilities.totals).map(([line, probabilities]) => ({
      market: "total_goals", period: "full_time", line: Number(line), outcomes: probabilities
    }))
  ];

  const halfResults = {};
  for (const period of ["first_half", "second_half"]) {
    const lambdas = estimateLambdas(home, away, period);
    if (!lambdas) {
      halfResults[period] = { status: "unavailable", reason: "half_goal_observations_missing" };
      continue;
    }
    const probabilities = scoreProbabilities(lambdas.home, lambdas.away);
    halfResults[period] = { status: "estimated", expectedGoals: lambdas, probabilities };
    markets.push(
      { market: "both_teams_to_score", period, outcomes: { yes: probabilities.bttsYes, no: probabilities.bttsNo } },
      ...Object.entries(probabilities.totals).map(([line, outcomes]) => ({
        market: "total_goals", period, line: Number(line), outcomes
      }))
    );
  }

  return {
    status: "estimated",
    model: "independent_poisson_baseline",
    calibration: "not_calibrated",
    expectedGoals: full,
    markets,
    halfPeriods: halfResults,
    evidence: {
      homeAtHomeMatches: home.sampleSize,
      awayAwayMatches: away.sampleSize,
      minimumVenueMatches: minimumVenue,
      homeFirstHalfSamples: home.firstHalfSampleSize || 0,
      awayFirstHalfSamples: away.firstHalfSampleSize || 0,
      homeSecondHalfSamples: home.secondHalfSampleSize || 0,
      awaySecondHalfSamples: away.secondHalfSampleSize || 0
    },
    caveats: [
      "Probabilities are statistical estimates, not guaranteed outcomes or proven betting edge.",
      "The baseline does not adjust for opponent strength, injuries, lineups, or league scoring environment.",
      "Half-period probabilities are omitted when half-time evidence is unavailable."
    ]
  };
}

module.exports = { generateMatchProbabilities, scoreProbabilities, estimateLambdas };
