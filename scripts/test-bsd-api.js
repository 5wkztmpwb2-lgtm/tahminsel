const fs = require("node:fs");
const path = require("node:path");

const BASE = "https://sports.bzzoiro.com/api/v2";
const KEY = process.env.BSD_API_KEY;
const OUT = path.join(process.cwd(), "data", "bsd-api-health.json");

async function getJSON(endpoint) {
  const response = await fetch(BASE + endpoint, {
    headers: { Authorization: `Token ${KEY}`, Accept: "application/json" },
    signal: AbortSignal.timeout(25000)
  });
  const body = await response.text();
  let data;
  try { data = JSON.parse(body); } catch { throw new Error(`Geçersiz JSON: HTTP ${response.status}`); }
  if (!response.ok) throw new Error(`BSD HTTP ${response.status}: ${data.detail || data.error || "İstek başarısız"}`);
  return { data, headers: {
    rateLimit: response.headers.get("RateLimit"),
    rateLimitPolicy: response.headers.get("RateLimit-Policy"),
    retryAfter: response.headers.get("Retry-After")
  }};
}

function summarizeOdds(data) {
  const rows = Array.isArray(data) ? data : (data.results || []);
  const validRows = rows.filter(row => {
    const price = Number(row.decimal_odds ?? row.price ?? row.odds);
    return Number.isFinite(price) && price > 1;
  });
  const markets = [...new Set(validRows.map(row => row.market || row.market_key || row.market_name).filter(Boolean))];
  return {
    available: validRows.length > 0,
    rowCount: validRows.length,
    markets,
    sampleRow: validRows[0] ? {
      event_id: validRows[0].event_id ?? null,
      market: validRows[0].market ?? null,
      outcome: validRows[0].outcome_name ?? validRows[0].outcome ?? null,
      decimal_odds: validRows[0].decimal_odds ?? null,
      bookmaker: validRows[0].bookmaker_name ?? null,
      bookmaker_count: validRows[0].bookmaker_count ?? null,
      updated_at: validRows[0].updated_at ?? null
    } : null
  };
}

async function main() {
  if (!KEY) throw new Error("BSD_API_KEY GitHub Secret bulunamadı.");
  const now = new Date();
  const from = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const eventsResult = await getJSON(`/events/?date_from=${from}&date_to=${to}&status=upcoming&limit=30`);
  const payload = eventsResult.data;
  const events = Array.isArray(payload) ? payload : (payload.results || []);
  const checked = [];
  let priced = null;
  let latestHeaders = eventsResult.headers;

  for (const event of events.filter(e => e && e.id).slice(0, 15)) {
    try {
      const availability = await getJSON(`/events/${encodeURIComponent(event.id)}/availability/`);
      latestHeaders = availability.headers;
      const available = availability.data.available || {};
      const hasOdds = available.odds === true;
      checked.push({
        eventId: event.id,
        home: event.home_team?.name || event.home?.name || event.home_team || null,
        away: event.away_team?.name || event.away?.name || event.away_team || null,
        hasOdds,
        oddsMarkets: availability.data.odds_markets || []
      });
      if (!hasOdds) continue;
      const feed = await getJSON(`/odds/?event_id=${encodeURIComponent(event.id)}&limit=100`);
      latestHeaders = feed.headers;
      const summary = summarizeOdds(feed.data);
      if (summary.available) {
        priced = { ...checked[checked.length - 1], ...summary, totalOddsRows: feed.data.count ?? summary.rowCount };
        break;
      }
    } catch (error) {
      checked.push({ eventId: event.id, error: error.message });
    }
  }

  const globalResult = await getJSON("/odds/?limit=100");
  const globalSummary = summarizeOdds(globalResult.data);
  const recentSince = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const recentResult = await getJSON(`/odds/?updated_after=${encodeURIComponent(recentSince)}&limit=100`);
  const recentSummary = summarizeOdds(recentResult.data);
  const recentEventChecks = [];
  const recentEventIds = [...new Set((recentResult.data.results || []).map(row => row.event_id).filter(Boolean))].slice(0, 5);
  for (const eventId of recentEventIds) {
    try {
      const detail = await getJSON(`/events/${encodeURIComponent(eventId)}/`);
      recentEventChecks.push({
        eventId,
        status: detail.data.status || detail.data.event_status || null,
        eventDate: detail.data.event_date || detail.data.date || detail.data.kickoff || null,
        home: detail.data.home_team?.name || detail.data.home_team || null,
        away: detail.data.away_team?.name || detail.data.away_team || null
      });
    } catch (error) {
      recentEventChecks.push({ eventId, error: error.message });
    }
  }
  let historicalMatchCheck = null;
  const finishedSample = recentEventChecks.find(row => row.status === "finished" && row.eventId);
  if (finishedSample) {
    try {
      const [availabilityResult, statsResult, h2hResult] = await Promise.all([
        getJSON(`/events/${encodeURIComponent(finishedSample.eventId)}/availability/`),
        getJSON(`/events/${encodeURIComponent(finishedSample.eventId)}/stats/`),
        getJSON(`/events/${encodeURIComponent(finishedSample.eventId)}/h2h/`)
      ]);
      const stats = statsResult.data.stats || {};
      historicalMatchCheck = {
        eventId: finishedSample.eventId,
        home: finishedSample.home,
        away: finishedSample.away,
        available: availabilityResult.data.available || {},
        statKeys: Object.keys(stats.home || {}),
        homeStatsAvailable: Object.keys(stats.home || {}).length > 0,
        awayStatsAvailable: Object.keys(stats.away || {}).length > 0,
        firstHalfAvailable: Boolean(stats.first_half),
        secondHalfAvailable: Boolean(stats.second_half),
        xgEstimated: statsResult.data.xg_estimated ?? null,
        shotmapCount: Array.isArray(statsResult.data.shotmap) ? statsResult.data.shotmap.length : 0,
        h2hMatches: h2hResult.data.total_matches ?? null,
        h2hRecentCount: Array.isArray(h2hResult.data.recent_matches) ? h2hResult.data.recent_matches.length : 0
      };
    } catch (error) {
      historicalMatchCheck = { eventId: finishedSample.eventId, error: error.message };
    }
  }

  const report = {
    provider: "Bzzoiro Sports Data",
    apiVersion: "v2",
    checkedAt: new Date().toISOString(),
    authenticated: true,
    eventsEndpoint: {
      success: true,
      sampleCount: events.length,
      totalCount: payload.count ?? null,
      dateFrom: from,
      dateTo: to,
      headers: eventsResult.headers
    },
    upcomingOddsCheck: {
      checkedMatches: checked.length,
      pricedMatchFound: Boolean(priced),
      sample: priced,
      checked
    },
    globalOddsFeed: {
      available: globalSummary.available,
      rowCount: globalSummary.rowCount,
      totalCount: globalResult.data.count ?? null,
      markets: globalSummary.markets,
      sampleRow: globalSummary.sampleRow,
      headers: globalResult.headers
    },
    recentOddsFeed: {
      since: recentSince,
      rowCount: recentSummary.rowCount,
      totalCount: recentResult.data.count ?? null,
      markets: recentSummary.markets,
      sampleRow: recentSummary.sampleRow,
      recentEventChecks,
      headers: recentResult.headers
    },
    historicalMatchCheck,
    rateLimit: latestHeaders.rateLimit,
    rateLimitPolicy: latestHeaders.rateLimitPolicy
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({
    authenticated: true,
    upcomingMatchesChecked: checked.length,
    pricedUpcomingMatchFound: Boolean(priced),
    globalOddsRows: globalSummary.rowCount,
    recentOddsRows: recentSummary.rowCount,
    recentEventChecks,
    rateLimit: latestHeaders.rateLimit
  }, null, 2));
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
