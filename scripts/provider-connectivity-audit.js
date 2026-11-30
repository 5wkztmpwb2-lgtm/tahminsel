"use strict";

const fs = require("node:fs");
const path = require("node:path");

const TIMEOUT_MS = 12000;
const REPORT_FILE = path.join(process.cwd(), "data", "provider-audit.json");
const today = new Date().toISOString().slice(0, 10);
const { normalizeFootyStatsMatch } = require("./footystats-normalizer");

async function request(name, url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: { "Accept": "application/json, text/html;q=0.9, */*;q=0.8", ...(options.headers || {}) }
    });
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return {
      provider: name,
      status: response.ok ? "reachable" : "http_error",
      httpStatus: response.status,
      contentType: response.headers.get("content-type"),
      json: Boolean(json),
      itemCount: Array.isArray(json) ? json.length :
        Array.isArray(json?.m) ? json.m.length :
        Array.isArray(json?.response) ? json.response.length :
        Array.isArray(json?.data) ? json.data.length :
        Array.isArray(json?.results) ? json.results.length : null,
      sampleKeys: (() => {
        const rows = Array.isArray(json) ? json :
          Array.isArray(json?.m) ? json.m :
          Array.isArray(json?.data) ? json.data :
          Array.isArray(json?.response) ? json.response : [];
        return rows[0] && typeof rows[0] === "object" ? Object.keys(rows[0]).slice(0, 40) : [];
      })()
    };
  } catch (error) {
    return {
      provider: name,
      status: "network_error",
      error: error.name === "AbortError" ? "timeout" : String(error.message || "request failed").slice(0, 180)
    };
  } finally {
    clearTimeout(timer);
  }
}

async function keyed(name, key, url, headers) {
  if (!key) return { provider: name, status: "skipped_missing_secret" };
  const result = await request(name, url, { headers: headers(key) });
  return { ...result, status: result.status === "reachable" && result.json ? "api_ok" : result.status };
}


function normalizeTeamName(value) {
  return String(value || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
}

async function benchmarkFootyStatsArchiveLink() {
  const response = await fetch(
    "https://api.football-data-api.com/league-matches?key=example&season_id=12325&max_per_page=5",
    { headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) }
  );
  if (!response.ok) return { provider: "footyStats_bsd_archive_match_link", status: "http_error", httpStatus: response.status };
  const payload = await response.json();
  const rows = Array.isArray(payload?.data) ? payload.data : [];
  const normalizedRows = [];
  const normalizationErrors = [];
  for (const row of rows) {
    try { normalizedRows.push(normalizeFootyStatsMatch(row)); }
    catch (error) { normalizationErrors.push(String(error.message || "normalization failed")); }
  }
  const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "match-archive.json"), "utf8"));
  const archived = Array.isArray(archive.matches) ? archive.matches : [];
  const sampleTimes = rows.map(row => { const seconds = numberOrNull(row.date_unix); return seconds === null ? NaN : seconds * 1000; }).filter(Number.isFinite);
  const archiveTimes = archived.map(item => Date.parse(item.date || "")).filter(Number.isFinite);
  const sampleMin = sampleTimes.length ? Math.min(...sampleTimes) : null;
  const sampleMax = sampleTimes.length ? Math.max(...sampleTimes) : null;
  const archiveMin = archiveTimes.length ? Math.min(...archiveTimes) : null;
  const archiveMax = archiveTimes.length ? Math.max(...archiveTimes) : null;
  const temporalOverlap = sampleMin !== null && archiveMin !== null &&
    sampleMin <= archiveMax && sampleMax >= archiveMin;
  const matches = rows.map(row => {
    const kickoff = numberOrNull(row.date_unix);
    const home = normalizeTeamName(row.home_name);
    const away = normalizeTeamName(row.away_name);
    const found = archived.find(item => {
      const archivedTime = Date.parse(item.date || "");
      return home && away &&
        normalizeTeamName(item.home) === home &&
        normalizeTeamName(item.away) === away &&
        kickoff !== null && Number.isFinite(archivedTime) &&
        Math.abs(archivedTime - kickoff * 1000) <= 36 * 60 * 60 * 1000;
    });
    return { home: row.home_name || null, away: row.away_name || null, matched: Boolean(found) };
  });
  const matched = matches.filter(item => item.matched).length;
  return {
    provider: "footyStats_bsd_archive_match_link",
    status: temporalOverlap ? "benchmark_completed" : "no_temporal_overlap",
    sampleCount: matches.length,
    normalizedCount: normalizedRows.length,
    normalizationErrorCount: normalizationErrors.length,
    oddsFieldsExcluded: normalizedRows.reduce((sum, row) => sum + row.oddsExcluded, 0),
    matchedCount: matched,
    unmatchedCount: matches.length - matched,
    matchRatePercent: temporalOverlap && matches.length ? Number((matched * 100 / matches.length).toFixed(1)) : null,
    sampleDateRange: sampleMin === null ? null : {
      first: new Date(sampleMin).toISOString(), last: new Date(sampleMax).toISOString()
    },
    archiveDateRange: archiveMin === null ? null : {
      first: new Date(archiveMin).toISOString(), last: new Date(archiveMax).toISOString()
    },
    matchingRule: "home/away orientation + normalized team names + kickoff within 36 hours"
  };
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
async function main() {
  const checks = [];

  // Maçkolik public daily feed health probe. This is read-only and is not production ingestion.
  const mackolikDate = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric"
  }).format(new Date());
  const mackolik = await request(
    "mackolik_livedata",
    "https://vd.mackolik.com/livedata?date=" + encodeURIComponent(mackolikDate),
    { headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Referer": "https://arsiv.mackolik.com/Canli-Sonuclar",
      "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8"
    }}
  );
  if (mackolik.status === "reachable" && mackolik.json && mackolik.itemCount !== null) {
    mackolik.status = "feed_ok";
  } else if (mackolik.httpStatus === 403 || mackolik.httpStatus === 429) {
    mackolik.status = "blocked";
  }
  checks.push(mackolik);

  // Public documented sample key validates response shape; a real account key is optional.
  checks.push(await request(
    "footyStats_demo",
    "https://api.football-data-api.com/league-list?key=example"
  ));
  // Real sample match-stat endpoint for EPL 2024/25; capped to five rows.
  checks.push(await request(
    "footyStats_demo_match_stats",
    "https://api.football-data-api.com/league-matches?key=example&season_id=12325&max_per_page=5"
  ));
  checks.push(await benchmarkFootyStatsArchiveLink());
  checks.push(await keyed(
    "footyStats_account",
    process.env.FOOTYSTATS_API_KEY,
    "https://api.football-data-api.com/league-list?key=" + encodeURIComponent(process.env.FOOTYSTATS_API_KEY || ""),
    () => ({})
  ));

  // Include the latest authenticated BSD health report without exposing odds payloads.
  try {
    const bsd = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "bsd-api-health.json"), "utf8"));
    checks.push({
      provider: "bsd",
      status: bsd.authenticated ? "authenticated_report" : "not_authenticated",
      checkedAt: bsd.checkedAt || null,
      upcomingEventsSample: bsd.eventsEndpoint?.sampleCount ?? null,
      globalOddsSample: bsd.globalOddsFeed?.rowCount ?? null,
      historicalStatsAvailable: Boolean(bsd.historicalMatchCheck?.homeStatsAvailable && bsd.historicalMatchCheck?.awayStatsAvailable),
      firstHalfAvailable: Boolean(bsd.historicalMatchCheck?.firstHalfAvailable),
      secondHalfAvailable: Boolean(bsd.historicalMatchCheck?.secondHalfAvailable)
    });
  } catch {
    checks.push({ provider: "bsd", status: "health_report_unavailable" });
  }

  // Public research dataset. Do not mirror it into the production match pool.
  checks.push(await request(
    "statsbomb_open_data",
    "https://raw.githubusercontent.com/statsbomb/open-data/master/data/competitions.json"
  ));

  // Authenticated official API checks. Missing credentials are reported, not treated as success.
  checks.push(await keyed(
    "apiFootball",
    process.env.API_FOOTBALL_KEY,
    "https://v3.football.api-sports.io/status",
    key => ({ "x-apisports-key": key })
  ));
  checks.push(await keyed(
    "highlightly",
    process.env.HIGHLIGHTLY_API_KEY,
    "https://soccer.highlightly.net/leagues?season=2026",
    key => ({ "x-rapidapi-key": key })
  ));
  checks.push(await keyed(
    "sportmonks",
    process.env.SPORTMONKS_API_TOKEN,
    "https://api.sportmonks.com/v3/football/leagues",
    key => ({ "Authorization": key })
  ));
  checks.push(await keyed(
    "footballData",
    process.env.FOOTBALL_DATA_TOKEN,
    "https://api.football-data.org/v4/competitions",
    key => ({ "X-Auth-Token": key })
  ));

  // FootyStats sample key is documented by the provider and is not a user secret.
  // The demo result is a connection/schema check only, not production coverage.
  // Public pages are checked only for reachability; no scraping or bulk extraction.
  checks.push(await request(
    "understat_site_only",
    "https://understat.com/"
  ));
  checks.push(await request(
    "xgstats_terms_only",
    "https://xgstats.com/terms"
  ));
  checks.push(await request(
    "livesport_site_only",
    "https://www.livesport.com/"
  ));
  checks.push(await request(
    "fotmob_site_only",
    "https://www.fotmob.com/"
  ));

  // One low-volume probe of the previously used public SofaScore endpoint.
  checks.push(await request(
    "sofaScore_public_endpoint",
    "https://www.sofascore.com/api/v1/sport/football/scheduled-events/" + today,
    { headers: { "User-Agent": "Mozilla/5.0", "Referer": "https://www.sofascore.com/" } }
  ));

  const report = {
    generatedAt: new Date().toISOString(),
    purpose: "isolated provider connectivity audit; no production ingestion",
    productionPoolChanged: false,
    providers: checks
  };
  fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
  fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({
    checked: checks.length,
    apiOk: checks.filter(x => x.status === "api_ok" || (x.provider === "statsbomb_open_data" && x.status === "reachable" && x.json)).length,
    skippedMissingSecret: checks.filter(x => x.status === "skipped_missing_secret").map(x => x.provider),
    results: checks
  }, null, 2));
}

main().catch(error => {
  console.error("Provider audit failed:", error.message);
  process.exitCode = 1;
});
