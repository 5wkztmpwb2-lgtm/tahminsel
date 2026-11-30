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

function oddsCount(data) {
  if (Array.isArray(data)) return data.length;
  if (Array.isArray(data.results)) return data.results.length;
  if (Array.isArray(data.odds)) return data.odds.length;
  if (data.odds && typeof data.odds === "object") return Object.values(data.odds).filter(v => v !== null && v !== undefined).length;
  return Object.keys(data).filter(k => !["event_id", "last_update_at", "next_update_at", "update_interval_seconds", "update_reason"].includes(k) && data[k] !== null && data[k] !== undefined).length;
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
    try {
      const result = await getJSON(`/events/${encodeURIComponent(event.id)}/odds/`);
      const count = oddsCount(result.data);
      oddsChecks.push({
        eventId: event.id,
        home: event.home_team?.name || event.home?.name || event.home_team || null,
        away: event.away_team?.name || event.away?.name || event.away_team || null,
        available: count > 0,
        quotedMarkets: count,
        lastUpdateAt: result.data.last_update_at || null,
        nextUpdateAt: result.data.next_update_at || null,
        headers: result.headers
      });
      if (count > 0) break;
    } catch (error) {
      oddsChecks.push({ eventId: event.id, available: false, quotedMarkets: 0, error: error.message });
    }
  }
  const priced = oddsChecks.find(x => x.available);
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
      quotedMarkets: priced?.quotedMarkets || 0,
      sampleMatch: priced || oddsChecks[0] || null,
      message: priced ? "Gerçek oran satırları alındı." : "Kimlik doğrulama ve oran endpoint bağlantısı başarılı; test edilen örnek maçlarda henüz oran bulunamadı."
    },
    rateLimit: oddsChecks.at(-1)?.headers?.rateLimit || eventsResult.headers.rateLimit,
    rateLimitPolicy: eventsResult.headers.rateLimitPolicy
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({
    authenticated: true,
    events: events.length,
    odds: { available: report.oddsEndpoint.available, testedMatches: report.oddsEndpoint.testedMatches, quotedMarkets: report.oddsEndpoint.quotedMarkets },
    rateLimit: report.rateLimit
  }, null, 2));
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
