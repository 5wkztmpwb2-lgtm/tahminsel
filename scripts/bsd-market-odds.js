const fs = require("node:fs");
const path = require("node:path");

const BASE = "https://sports.bzzoiro.com/api/v2";
const API_KEY = process.env.BSD_API_KEY;
const HOURS_AHEAD = 72;
const RETRY_AFTER_MS = 90 * 60 * 1000;

const dataDir = path.join(process.cwd(), "data");
const latestPath = path.join(dataDir, "latest.json");
const oddsPath = path.join(dataDir, "market-odds.json");
const availabilityPath = path.join(dataDir, "market-availability.json");

function read(file, fallback = {}) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
}

function parseQuota(value) {
  const match = String(value || "").match(/r=(\d+)/);
  return match ? Number(match[1]) : null;
}

async function getJSON(endpoint) {
  const response = await fetch(BASE + endpoint, {
    headers: { Authorization: "Token " + API_KEY, Accept: "application/json" },
    signal: AbortSignal.timeout(25000)
  });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); }
  catch { throw new Error("BSD geçersiz JSON döndürdü (HTTP " + response.status + ")."); }
  const quota = {
    remaining: parseQuota(response.headers.get("RateLimit")),
    policy: response.headers.get("RateLimit-Policy"),
    retryAfter: response.headers.get("Retry-After")
  };
  if (!response.ok) {
    const error = new Error("BSD HTTP " + response.status + ": " + (data.detail || data.error || "İstek başarısız"));
    error.quota = quota;
    throw error;
  }
  return { data, quota };
}

function normalizeMarket(row, match) {
  const raw = String(row.market || row.market_key || row.market_name || "").toLowerCase();
  const period = String(row.period || row.time_period || "").toLowerCase();
  const isFirst = /first|1st|half.?1|h1/.test(raw + " " + period);
  const isSecond = /second|2nd|half.?2|h2/.test(raw + " " + period);
  const suffix = isFirst ? "_h1" : isSecond ? "_h2" : "";
  const lineRaw = row.line ?? row.point ?? row.handicap ?? row.total ?? null;
  let key = null;
  let point = lineRaw == null ? null : Number(lineRaw);

  if (/^(1x2|match_result|match_winner)(_|$)/.test(raw)) key = "h2h_3_way" + suffix;
  else if (/double.?chance/.test(raw)) key = "double_chance";
  else if (/btts|both.?teams/.test(raw)) key = "btts" + suffix;
  else if (/over.?under|total.?goals|goals_total/.test(raw)) {
    key = suffix ? "alternate_totals" + suffix : "alternate_totals";
    if (point == null) {
      const match = raw.match(/(?:over_under|total_goals)[_-]?(\d+)(?:_goals)?/);
      if (match) point = Number(match[1]) / 10;
    }
  } else if (/total.?corners|corners_total/.test(raw)) key = "alternate_totals_corners";
  else if (/half.?time.?full.?time|ht.?ft/.test(raw)) key = "halftime_fulltime";

  if (!key) return null;
  if (key === "alternate_totals" && point != null &&
      ![0.5, 1.5, 2.5, 3.5, 5.5].includes(point)) return null;
  if (key === "alternate_totals_h1" || key === "alternate_totals_h2") {
    if (point != null && ![0.5, 1.5, 2.5, 3.5].includes(point)) return null;
  }

  const rawOutcome = String(row.outcome || row.outcome_name || row.selection || "").trim();
  const upper = rawOutcome.toUpperCase();
  let name = rawOutcome;
  if (key === "h2h_3_way" || key === "h2h_3_way_h1" || key === "h2h_3_way_h2") {
    if (["HOME", "1", "HOME_WIN"].includes(upper)) name = match.home;
    else if (["DRAW", "X", "TIE"].includes(upper)) name = "Draw";
    else if (["AWAY", "2", "AWAY_WIN"].includes(upper)) name = match.away;
  } else if (key.startsWith("alternate_totals")) {
    if (/^over$/i.test(rawOutcome)) name = "Over";
    else if (/^under$/i.test(rawOutcome)) name = "Under";
  } else if (key.startsWith("btts")) {
    if (/^(yes|true|var)$/i.test(rawOutcome)) name = "Yes";
    else if (/^(no|false|yok)$/i.test(rawOutcome)) name = "No";
  } else if (key === "double_chance") {
    name = upper.replace(/\s/g, "");
  }

  if (!name) return null;
  const price = Number(row.decimal_odds ?? row.price ?? row.odds);
  if (!Number.isFinite(price) || price <= 1) return null;

  return {
    key,
    point: Number.isFinite(point) ? point : null,
    name,
    price,
    description: row.team || row.description || null,
    bookmakerCount: Number(row.bookmaker_count || 0),
    updatedAt: row.updated_at || null
  };
}

function toBookmakers(rows, match) {
  const groups = new Map();
  for (const row of rows) {
    const normalized = normalizeMarket(row, match);
    if (!normalized) continue;
    const groupKey = normalized.key + "|" + (normalized.point ?? "none") + "|" + (normalized.description || "");
    if (!groups.has(groupKey)) groups.set(groupKey, {
      key: normalized.key,
      point: normalized.point,
      description: normalized.description,
      outcomes: []
    });
    const group = groups.get(groupKey);
    group.outcomes.push({
      name: normalized.name,
      price: normalized.price,
      point: normalized.point,
      description: normalized.description,
      sourceBookmakerCount: normalized.bookmakerCount,
      updatedAt: normalized.updatedAt
    });
  }
  const markets = [...groups.values()].map(group => ({
    key: group.key,
    updatedAt: group.outcomes.map(x => x.updatedAt).filter(Boolean).sort().at(-1) || null,
    outcomes: group.outcomes
  }));
  return markets.length ? [{
    name: "BSD Ortalama Piyasa Oranı",
    key: "bsd-consensus",
    updatedAt: markets.map(x => x.updatedAt).filter(Boolean).sort().at(-1) || null,
    markets
  }] : [];
}

async function main() {
  if (!API_KEY) throw new Error("BSD_API_KEY GitHub Secret bulunamadı.");
  if (!fs.existsSync(latestPath)) throw new Error("data/latest.json bulunamadı.");

  const latest = read(latestPath);
  const previousOdds = read(oddsPath, { results: [], failures: [] });
  const previousAvailability = read(availabilityPath, { results: [], failures: [] });
  const now = Date.now();
  const end = now + HOURS_AHEAD * 60 * 60 * 1000;
  const fixtures = (latest.matches || []).filter(match => {
    const kickoff = Date.parse(match.date);
    return !match.completed && Number.isFinite(kickoff) && kickoff >= now &&
      kickoff <= end && (match.bsdEventId || match.sourceProvider === "BSD" && match.eventId);
  });

  const oldResults = (previousOdds.results || []).filter(row => row.sourceProvider === "BSD");
  const oldFailures = previousOdds.failures || [];
  const resultMap = new Map(oldResults.map(row => [String(row.eventId), row]));
  const failureMap = new Map(oldFailures.map(row => [String(row.eventId || ""), row]));
  const availabilityResults = [];
  const failures = [];
  let quotaRemaining = previousOdds.quota?.remaining ?? previousAvailability.quota?.remaining ?? null;
  let requested = 0;
  let priced = 0;

  for (const match of fixtures) {
    const eventId = String(match.bsdEventId || match.eventId);
    const old = resultMap.get(eventId);
    const priorFailure = failureMap.get(eventId);
    const lastAttempt = Date.parse(priorFailure?.attemptedAt || old?.checkedAt || "");
    const previousAuthFailure = /HTTP 401|Invalid token/i.test(priorFailure?.error || "");
    if (!previousAuthFailure && Number.isFinite(lastAttempt) && now - lastAttempt < RETRY_AFTER_MS) {
      if (old) {
        availabilityResults.push({
          league: match.leagueSlug, match: match.home + " - " + match.away,
          home: match.home, away: match.away, eventId,
          kickoff: match.date, marketKeys: old.returnedMarkets || []
        });
      } else if (priorFailure) {
        failures.push(priorFailure);
      }
      continue;
    }

    requested++;
    try {
      const response = await getJSON("/odds/?event_id=" + encodeURIComponent(eventId) + "&limit=200");
      quotaRemaining = response.quota.remaining;
      const payload = response.data;
      const rows = Array.isArray(payload) ? payload : (payload.results || []);
      const bookmakers = toBookmakers(rows, match);
      const marketKeys = [...new Set(bookmakers.flatMap(book => book.markets.map(market => market.key)))];

      if (bookmakers.length) {
        const record = {
          sourceProvider: "BSD",
          league: match.leagueSlug,
          match: match.home + " - " + match.away,
          home: match.home,
          away: match.away,
          eventId,
          kickoff: match.date,
          updatedAt: new Date().toISOString(),
          checkedAt: new Date().toISOString(),
          bookmakerCount: Math.max(0, ...rows.map(row => Number(row.bookmaker_count || 0))),
          requestedMarkets: marketKeys,
          returnedMarkets: marketKeys,
          bookmakers
        };
        resultMap.set(eventId, record);
        priced++;
        availabilityResults.push({
          league: match.leagueSlug, match: record.match,
          home: match.home, away: match.away, eventId,
          kickoff: match.date, marketKeys
        });
        console.log(match.home + " - " + match.away + ": " + marketKeys.length + " bahis pazarı alındı.");
      } else {
        failures.push({
          eventId, league: match.leagueSlug, match: match.home + " - " + match.away,
          error: "BSD henüz bu maç için oran yayımlamadı.",
          attemptedAt: new Date().toISOString()
        });
        console.log(match.home + " - " + match.away + ": oran henüz açılmamış.");
        if (old) availabilityResults.push({
          league: match.leagueSlug, match: old.match, home: match.home,
          away: match.away, eventId, kickoff: match.date,
          marketKeys: old.returnedMarkets || []
        });
      }
    } catch (error) {
      if (Number.isFinite(Number(error.quota?.remaining))) quotaRemaining = Number(error.quota.remaining);
      failures.push({
        eventId, league: match.leagueSlug, match: match.home + " - " + match.away,
        error: error.message, attemptedAt: new Date().toISOString()
      });
      console.log(match.home + " - " + match.away + ": " + error.message);
      if (old) availabilityResults.push({
        league: match.leagueSlug, match: old.match, home: match.home,
        away: match.away, eventId, kickoff: match.date,
        marketKeys: old.returnedMarkets || []
      });
      if (/taster_exhausted|rate_limited/i.test(error.message)) break;
    }
  }

  const retained = [...resultMap.values()];
  const outputOdds = {
    updatedAt: new Date().toISOString(),
    source: "Bzzoiro Sports Data",
    quota: { remaining: quotaRemaining },
    testedMatches: retained.length,
    attemptedMatches: fixtures.length,
    pendingMatches: failures.length,
    results: retained,
    failures
  };
  const outputAvailability = {
    updatedAt: new Date().toISOString(),
    source: "Bzzoiro Sports Data",
    quota: { remaining: quotaRemaining },
    eligibleFixtures: fixtures.length,
    results: availabilityResults,
    failures
  };

  fs.writeFileSync(oddsPath, JSON.stringify(outputOdds, null, 2) + "\n");
  fs.writeFileSync(availabilityPath, JSON.stringify(outputAvailability, null, 2) + "\n");

  console.log("--------------------------------");
  console.log("BSD GERÇEK ORAN TOPLAMA TAMAMLANDI");
  console.log("72 saat içindeki maç: " + fixtures.length);
  console.log("Bu çalışmada istek: " + requested);
  console.log("Oran bulunan maç: " + retained.length);
  console.log("Bekleyen maç: " + failures.length);
  console.log("BSD günlük kalan istek: " + (quotaRemaining ?? "Yanıtta bildirilmedi"));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
