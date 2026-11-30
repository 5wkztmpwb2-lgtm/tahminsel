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
  if (!response.ok) {
    const error = new Error(`BSD HTTP ${response.status}: ${data.detail || data.error || "İstek başarısız"}`);
    error.status = response.status;
    throw error;
  }
  return { data, headers: {
    rateLimit: response.headers.get("RateLimit"),
    rateLimitPolicy: response.headers.get("RateLimit-Policy"),
    retryAfter: response.headers.get("Retry-After")
  }};
}

async function main() {
  if (!KEY) throw new Error("BSD_API_KEY GitHub Secret bulunamadı.");
  const now = new Date();
  const from = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const eventsResult = await getJSON(`/events/?date_from=${from}&date_to=${to}&limit=5`);
  const payload = eventsResult.data;
  const events = Array.isArray(payload) ? payload : (payload.results || []);
  const sample = events.find(event => event && event.id);
  let oddsCheck = { attempted: false, available: false, rows: 0, message: "Örnek maç bulunamadı." };
  let oddsHeaders = null;

  if (sample) {
    try {
      const oddsResult = await getJSON(`/events/${encodeURIComponent(sample.id)}/odds/`);
      const oddsData = oddsResult.data;
      const rows = Array.isArray(oddsData) ? oddsData : (oddsData.results || oddsData.odds || []);
      oddsCheck = { attempted: true, available: rows.length > 0, rows: rows.length, message: rows.length ? "Örnek maç oranları alındı." : "Bağlantı başarılı; örnek maçta henüz oran satırı yok." };
      oddsHeaders = oddsResult.headers;
    } catch (error) {
      oddsCheck = { attempted: true, available: false, rows: 0, message: error.message };
    }
  }

  const report = {
    provider: "Bzzoiro Sports Data",
    apiVersion: "v2",
    checkedAt: new Date().toISOString(),
    authenticated: true,
    eventsEndpoint: { success: true, sampleCount: events.length, totalCount: payload.count ?? null, dateFrom: from, dateTo: to, headers: eventsResult.headers },
    sampleMatch: sample ? { id: sample.id, name: sample.name || sample.match || null, home: sample.home_team?.name || sample.home?.name || sample.home_team || null, away: sample.away_team?.name || sample.away?.name || sample.away_team || null } : null,
    oddsEndpoint: oddsCheck,
    oddsHeaders
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ authenticated: true, events: events.length, odds: oddsCheck }, null, 2));
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
