"use strict";

const { calculateTeamForm } = require("./team-form-analytics");

/**
 * Builds an auditable pre-match evidence package.
 * This module does not generate probabilities or betting recommendations.
 * Match history is accepted only from Maçkolik; odds remain a separate Nesine domain.
 */
function buildMatchContext(match, history, options = {}) {
  if (!match || typeof match !== "object" || Array.isArray(match)) {
    return { status: "invalid", reason: "match_required" };
  }
  const home = String(match.home || "").trim();
  const away = String(match.away || "").trim();
  if (!home || !away) return { status: "invalid", reason: "home_and_away_required" };
  if (home.toLocaleLowerCase("tr") === away.toLocaleLowerCase("tr")) {
    return { status: "invalid", reason: "teams_must_be_different" };
  }
  if (!Array.isArray(history)) return { status: "invalid", reason: "history_must_be_array" };

  const limit = Number.isInteger(options.formLimit) && options.formLimit > 0 ? options.formLimit : 5;
  const homeForm = calculateTeamForm(history, home, { limit });
  const awayForm = calculateTeamForm(history, away, { limit });
  const minimum = Number.isInteger(options.minimumFormMatches) && options.minimumFormMatches > 0
    ? options.minimumFormMatches : 3;

  const evidence = {
    homeForm: homeForm.status === "calculated",
    awayForm: awayForm.status === "calculated",
    homeFormMeetsMinimum: homeForm.status === "calculated" && homeForm.sampleSize >= minimum,
    awayFormMeetsMinimum: awayForm.status === "calculated" && awayForm.sampleSize >= minimum
  };
  const homeVenueForm = homeForm.status === "calculated" ? homeForm.venueSplits?.home || null : null;
  const awayVenueForm = awayForm.status === "calculated" ? awayForm.venueSplits?.away || null : null;
  const venueEvidence = {
    homeAtHome: { sampleSize: homeVenueForm?.sampleSize || 0, available: Boolean(homeVenueForm?.sampleSize) },
    awayAway: { sampleSize: awayVenueForm?.sampleSize || 0, available: Boolean(awayVenueForm?.sampleSize) }
  };
  const missing = [];
  if (!evidence.homeForm) missing.push("home_team_history");
  if (!evidence.awayForm) missing.push("away_team_history");
  if (homeForm.status === "calculated" && !evidence.homeFormMeetsMinimum) missing.push("home_team_sample_below_minimum");
  if (awayForm.status === "calculated" && !evidence.awayFormMeetsMinimum) missing.push("away_team_sample_below_minimum");

  return {
    status: missing.length ? "insufficient_evidence" : "evidence_ready",
    match: {
      matchUuid: match.matchUuid || null,
      competition: match.competition || null,
      kickoffAt: match.kickoffAt || null,
      home,
      away
    },
    sourcePolicy: { matchHistory: "mackolik_only", oddsAndMarkets: "nesine_only" },
    samplePolicy: { requestedPerTeam: limit, minimumPerTeam: minimum },
    evidence,
    venueEvidence,
    venueForms: { homeAtHome: homeVenueForm, awayAway: awayVenueForm },
    missing,
    teams: { home: homeForm, away: awayForm },
    generatedForecasts: [],
    note: "Evidence preparation only; no probability or selection is generated here."
  };
}

module.exports = { buildMatchContext };
