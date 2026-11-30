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
  const rows = Array.isArray(data) ? data : (data.results || data.odds_rows || []);
  const validRows = rows.filter(row => {
    const price = Number(row.decimal_odds ?? row.price ?? row.odds);
    return Number.isFinite(price) && price > 1;
  });
  const nested = data.odds && typeof data.odds === "object" ? data.odds : null;
  const nestedMarkets = nested
    ? Object.entries(nested).filter(([, value]) => value !== null && value !== undefined)
    : [];
  const markets = [...new Set(validRows.map(row => row.market || row.market_key || row.market_name).filter(Boolean))];
  return {
    available: validRows.length > 0 || nestedMarkets.length > 0,
    rowCount: validRows.length,
    marketCount: markets.length || nestedMarkets.length,
    markets: markets.slice(0, 30),
    responseKeys: Object.keys(data || {}),
    sampleRowKeys: rows[0] ? Object.keys(rows[0]) : [],
    sampleRow: validRows[0] ? {
      event_id: validRows[0].event_id ?? null,
      market: validRows[0].market ?? validRows[0].market_key ?? null,
      outcome: validRows[0].outcome ?? validRows[0].selection ?? null,
      decimal_odds: validRows[0].decimal_odds ?? validRows[0].price ?? validRows[0].odds ?? null,
      bookmaker_count: validRows[0].bookmaker_count ?? null,
      raw: validRows[0]
    } : (rows[0] || null),
    nestedMarketKeys: nestedMarkets.map(([key]) => key).slice(0, 30)
  };
}

async function main() {
  if (!KEY) throw new Error("BSD_API_KEY GitHub Secret bulunamadı.");
  const now = new Date();
  const from = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const eventsResult = await getJSON(`/events/?date_from=${from}&date_to=${to}&status=upcoming&limit=10`);
  const payload = eventsResult.data;
  const events = Array.isArray(payload) ? payload : (payload.results || []);
  const oddsChecks = [];

  for (const event of events.filter(e => e && e.id).slice(0, 5)) {
    let detailSummary = null;
    let feedSummary = null;
    let feedError = null;
    try {
      const detail = await getJSON(`/events/${encodeURIComponent(event.id)}/odds/`);
      detailSummary = summarizeOdds(detail.data);
    } catch (error) {
      detailSummary = { error: error.message };
    }
    try {
      const feed = await getJSON(`/odds/?event_id=${encodeURIComponent(event.id)}&limit=100`);
      feedSummary = summarizeOdds(feed.data);
    } catch (error) {
      feedError = error.message;
    }
    oddsChecks.push({
      eventId: event.id,
      home: event.home_team?.name || event.home?.name || event.home_team || null,
      away: event.away_team?.name || event.away?.name || event.away_team || null,
      detail: detailSummary,
      oddsFeed: feedSummary,
      oddsFeedError: feedError
    });
    if (detailSummary?.available || feedSummary?.available) break;
  }

  let globalFeed = null;
  let globalFeedError = null;
  try {
    const globalResult = await getJSON("/odds/?limit=100");
    globalFeed = summarizeOdds(globalResult.data);
    globalFeed.count = globalResult.data.count ?? null;
    globalFeed.headers = globalResult.headers;
  } catch (error) {
    globalFeedError = error.message;
  }
  const priced = oddsChecks.find(x => x.detail?.available || x.oddsFeed?.available);
  const report = {
    provider: "Bzzoiro Sports Data",
    apiVersion: "v2",
    checkedAt: new Date().toISOString(),
    authenticated: true,
    eventsEndpoint: { success: true, sampleCount: events.length, totalCount: payload.count ?? null, dateFrom: from, dateTo: to, headers: eventsResult.headers },
    oddsEndpoint: {
      attempted: oddsChecks.length > 0,
      available: Boolean(priced),
      testedMatches: oddsChecks.length,
      source: priced?.oddsFeed?.available ? "GET /odds/?event_id=" : priced?.detail?.available ? "GET /events/{id}/odds/" : null,
      result: priced || oddsChecks[0] || null,
      globalFeed,
      globalFeedError,
      message: priced || globalFeed?.available ? "Gerçek oran satırları alındı." : "Bağlantı başarılı; test edilen örnek maçlarda henüz oran satırı bulunamadı."
    },
    rateLimit: globalFeed?.headers?.rateLimit || null,
    rateLimitPolicy: eventsResult.headers.rateLimitPolicy
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({
    authenticated: true,
    events: events.length,
    odds: { available: report.oddsEndpoint.available || Boolean(globalFeed?.available), testedMatches: report.oddsEndpoint.testedMatches, globalFeedRows: globalFeed?.rowCount ?? null, globalSampleKeys: globalFeed?.sampleRowKeys || [] },
    rateLimitPolicy: report.rateLimitPolicy
  }, null, 2));
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
