"use strict";

// Field-scoped provider registry. Fixture sources are read-only; Maçkolik is tried first,
// while ESPN and BSD remain explicit fallbacks whenever the public feed is unavailable.
const PROVIDERS = Object.freeze({
  mackolik: { enabled: true, role: "primary_fixtures_recent_history", auth: null, production: true },
  espn: { enabled: true, role: "fixture_fallback", auth: null, production: true },
  bsd: { enabled: true, role: "fixtures_and_selected_stats", auth: "BSD_API_KEY", production: true },
  nesine: { enabled: true, role: "bookmaker_markets_odds", auth: null, production: true },
  bilyoner: { enabled: true, role: "bookmaker_markets_odds", auth: null, production: true },
  iddaa: { enabled: true, role: "bookmaker_markets_odds", auth: null, production: true },
  oley: { enabled: false, role: "bookmaker_markets_odds_fallback", auth: null, production: false },
  misli: { enabled: false, role: "bookmaker_markets_odds_fallback", auth: null, production: false },
  theOddsApi: { enabled: false, role: "secondary_bookmaker_odds", auth: "THE_ODDS_API_KEY", production: false },
  apiFootball: { enabled: false, role: "statistics", auth: "API_FOOTBALL_KEY", production: false },
  highlightly: { enabled: false, role: "statistics_events_lineups", auth: "HIGHLIGHTLY_API_KEY", production: false },
  sportmonks: { enabled: false, role: "statistics_players_referees", auth: "SPORTMONKS_API_TOKEN", production: false },
  footyStats: { enabled: false, role: "team_league_trends_xg", auth: "FOOTYSTATS_API_KEY", production: false },
  footballData: { enabled: false, role: "fixtures_results_crosscheck", auth: "FOOTBALL_DATA_TOKEN", production: false },
  understat: { enabled: false, role: "xg_research_only", auth: null, production: false },
  xgstats: { enabled: false, role: "manual_reference_only", auth: null, production: false },
  statsbombOpen: { enabled: false, role: "historical_research", auth: null, production: false },
  sofaScore: { enabled: false, role: "optional_validation", auth: null, production: false },
  livesport: { enabled: false, role: "optional_validation", auth: null, production: false },
  fotmob: { enabled: false, role: "optional_validation", auth: null, production: false }
});

const FIELD_POLICY = Object.freeze({
  // Maçkolik is preferred for fixture identity/results when reachable; ESPN and BSD remain explicit fallbacks.
  fixture: ["mackolik", "espn", "bsd"],
  kickoff: ["mackolik", "espn", "bsd"],
  matchStatus: ["mackolik", "espn", "bsd"],
  // Nesine primary; fallback priority is explicit and source records remain separate.
  market: ["nesine", "oley", "bilyoner", "iddaa", "misli"],
  odds: ["nesine", "oley", "bilyoner", "iddaa", "misli"],
  // Statistics remain disabled until same-match benchmark results are reviewed.
  shots: [],
  shotsOnTarget: [],
  corners: [],
  fouls: [],
  cards: [],
  possession: [],
  xg: [],
  xa: []
});

// BSD team-stat enrichment is approved only for leagues with verified match-level coverage.
const LEAGUE_FIELD_POLICY = Object.freeze({
  "den.1": { shots: ["bsd"], shotsOnTarget: ["bsd"], corners: ["bsd"], fouls: ["bsd"], cards: ["bsd"], possession: ["bsd"], xg: ["bsd"], halfTimeScore: ["bsd"] },
  "nor.1": { shots: ["bsd"], shotsOnTarget: ["bsd"], corners: ["bsd"], fouls: ["bsd"], cards: ["bsd"], possession: ["bsd"], xg: ["bsd"], halfTimeScore: ["bsd"] },
  "swe.2": { shots: ["bsd"], shotsOnTarget: ["bsd"], corners: ["bsd"], fouls: ["bsd"], cards: ["bsd"], possession: ["bsd"], xg: ["bsd"], halfTimeScore: ["bsd"] },
  "ned.2": { shots: ["bsd"], shotsOnTarget: ["bsd"], corners: ["bsd"], fouls: ["bsd"], cards: ["bsd"], possession: ["bsd"], xg: ["bsd"], halfTimeScore: ["bsd"] },
  "por.2": { shots: ["bsd"], shotsOnTarget: ["bsd"], corners: ["bsd"], fouls: ["bsd"], cards: ["bsd"], possession: ["bsd"], xg: ["bsd"], halfTimeScore: ["bsd"] }
});

function clean(value) {
  return String(value ?? "").trim();
}

function observationKey(item) {
  const required = ["matchId", "provider", "metric", "period"];
  for (const field of required) {
    if (!clean(item?.[field])) throw new Error("Observation missing " + field);
  }
  const model = clean(item.model) || "raw";
  return [
    clean(item.matchId), clean(item.entityType) || "match",
    clean(item.entityId) || "match", clean(item.metric),
    clean(item.period), model, clean(item.provider)
  ].join("|").toLowerCase();
}

function deduplicateObservations(observations) {
  const unique = new Map();
  for (const item of observations || []) {
    const key = observationKey(item);
    const old = unique.get(key);
    const nextTime = Date.parse(item.observedAt || "") || 0;
    const oldTime = Date.parse(old?.observedAt || "") || 0;
    if (!old || nextTime >= oldTime) unique.set(key, item);
  }
  return [...unique.values()];
}

function selectObservation(observations, policy = {}) {
  const rows = (observations || []).filter(item =>
    item && item.value !== null && item.value !== undefined &&
    item.value !== "" && Number.isFinite(Number(item.value))
  );
  const allowed = Array.isArray(policy.priority) ? policy.priority : [];
  const eligible = rows.filter(item => allowed.includes(item.provider));
  if (!eligible.length) return { status: "missing", selected: null, conflicts: [] };

  eligible.sort((a, b) => allowed.indexOf(a.provider) - allowed.indexOf(b.provider));
  const selected = eligible[0];
  const tolerance = Number.isFinite(policy.tolerance) ? policy.tolerance : 0;
  const conflicts = eligible.filter(item =>
    Math.abs(Number(item.value) - Number(selected.value)) > tolerance
  );
  return {
    status: conflicts.length ? "conflict" : "verified",
    selected,
    conflicts
  };
}

function canProviderWriteField(provider, metric, leagueSlug = null) {
  if (!PROVIDERS[provider]?.enabled) return false;
  const scoped = leagueSlug && LEAGUE_FIELD_POLICY[leagueSlug]?.[metric];
  const owners = Array.isArray(scoped) ? scoped : FIELD_POLICY[metric];
  return Array.isArray(owners) && owners.includes(provider);
}

module.exports = {
  PROVIDERS,
  FIELD_POLICY,
  BOOKMAKER_PRIORITY: FIELD_POLICY.odds,
  LEAGUE_FIELD_POLICY,
  observationKey,
  deduplicateObservations,
  selectObservation,
  canProviderWriteField
};
