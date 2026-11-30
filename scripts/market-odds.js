
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const API = "https://api.the-odds-api.com/v4";

const LEAGUE_CONFIG = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../data/leagues.json"), "utf8")
);
const LEAGUES = Object.fromEntries(
  LEAGUE_CONFIG.leagues
    .filter(league => league.enabled !== false && league.slug && league.oddsKey)
    .map(league => [league.slug, league.oddsKey])
);

const ALLOWED_MARKETS = [
  "h2h",
  "h2h_3_way",
  "double_chance",
  "draw_no_bet",
  "halftime_fulltime",
  "h2h_h1",
  "h2h_3_way_h1",
  "h2h_3_way_h2",
  "totals",
  "alternate_totals",
  "totals_h1",
  "alternate_totals_h1",
  "alternate_totals_h2",
  "btts",
  "btts_h1",
  "btts_h2",
  "correct_score",
  "correct_score_h1",
  "odd_even",
  "odd_even_h1",
  "spreads",
  "spreads_h1",
  "alternate_spreads",
  "alternate_spreads_h1",
  "alternate_spreads_h2",
  "team_totals",
  "alternate_totals_corners",
  "alternate_totals_cards",
  "alternate_team_totals_corners"
];

function normalize(value) {
  let name = String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
  name = name.replace(/^(afc|fc|cf|rc|us|ac|as|sc)/, "");
  name = name.replace(/(fc|cf|sk|srl|afc)$/, "");
  const aliases = {
    liverpoolfc: "liverpool",
    afcbournemouth: "bournemouth",
    brightonandhovealbion: "brighton",
    blackpoolfc: "blackpool",
    fcbarcelona: "barcelona",
    atleticomadrid: "atleticodemadrid",
    avellino1912: "avellino",
    lillestromsk: "lillestrom",
    hamarkameratene: "hamkam",
    odenseboldklub: "odense",
    fcnordsjaelland: "nordsjaelland",
    heartofmidlothian: "hearts",
    hearts: "hearts",
    athleticopr: "athleticoparanaense",
    athletico: "athleticoparanaense",
    athleticoparanaense: "athleticoparanaense",
    atleticomg: "atleticomineiro",
    atleticomineiro: "atleticomineiro",
    redbullbragantino: "bragantino",
    bragantino: "bragantino",
    uslecce: "lecce",
    fclecce: "lecce",
    atalantabc: "atalanta",
    famalicao: "famalicao",
    fcfamalicao: "famalicao",
    benfica: "slbenfica",
    slbenfica: "slbenfica"
  };
  return aliases[name] || name;
}
function parseMatchName(value) {
  const parts = String(value || "").split(" - ");

  if (parts.length < 2) {
    return { home: "", away: "" };
  }

  return {
    home: parts[0].trim(),
    away: parts.slice(1).join(" - ").trim()
  };
}

function updateQuota(headers) {
  return {
    remaining: headers.get("x-requests-remaining"),
    used: headers.get("x-requests-used"),
    lastCost: headers.get("x-requests-last")
  };
}

async function requestJSON(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(30000)
  });

  const quota = updateQuota(response.headers);
  const body = await response.text();

  if (!response.ok) {
    const error = new Error(
      `HTTP ${response.status}: ${body}`
    );

    error.quota = quota;
    throw error;
  }

  let data;

  try {
    data = JSON.parse(body);
  } catch {
    throw new Error("API geçersiz JSON yanıtı döndürdü.");
  }

  return { data, quota };
}

function findCurrentEvent(item, events) {
  const names = parseMatchName(item.match);

  const home = normalize(names.home);
  const away = normalize(names.away);

  if (!home || !away) return null;

  const targetTime = Date.parse(item.kickoff);

  const candidates = events.filter(event =>
    normalize(event.home_team) === home &&
    normalize(event.away_team) === away
  );

  if (!candidates.length) return null;

  if (!Number.isFinite(targetTime)) {
    return candidates[0];
  }

  return candidates
    .map(event => ({
      event,
      difference: Math.abs(
        Date.parse(event.commence_time) - targetTime
      )
    }))
    .filter(item =>
      Number.isFinite(item.difference) &&
      item.difference <= 18 * 60 * 60 * 1000
    )
    .sort((a, b) => a.difference - b.difference)[0]?.event || null;
}

async function getLeagueEvents(leagueKey, apiKey) {
  const url = new URL(
    `${API}/sports/${leagueKey}/events`
  );

  url.search = new URLSearchParams({
    apiKey,
    dateFormat: "iso"
  }).toString();

  const response = await requestJSON(url.toString());

  return {
    events: Array.isArray(response.data)
      ? response.data
      : [],
    quota: response.quota
  };
}

async function getEventOdds(
  leagueKey,
  eventId,
  markets,
  apiKey
) {
  const url = new URL(
    `${API}/sports/${leagueKey}/events/${eventId}/odds`
  );

  url.search = new URLSearchParams({
    apiKey,
    regions: "eu",
    markets: markets.join(","),
    oddsFormat: "decimal",
    dateFormat: "iso"
  }).toString();

  return requestJSON(url.toString());
}

function cleanBookmakers(event) {
  const sourceBooks = event.bookmakers || [];
  const latestUpdate = sourceBooks
    .flatMap(book => [book.last_update, ...(book.markets || []).map(market => market.last_update)])
    .filter(Boolean)
    .sort((a, b) => Date.parse(b) - Date.parse(a))[0] || null;
  const groupedMarkets = new Map();

  for (const book of sourceBooks) {
    for (const market of book.markets || []) {
      for (const outcome of market.outcomes || []) {
        const point = outcome.point ?? null;
        if (point !== null && Math.abs(point * 2 - Math.round(point * 2)) > 0.000001) continue;
        if (["totals", "alternate_totals"].includes(market.key) && ![0.5, 1.5, 2.5, 3.5, 5.5].includes(Number(point))) continue;
        if (["totals_h1", "alternate_totals_h1", "alternate_totals_h2"].includes(market.key) && ![0.5, 1.5, 2.5, 3.5].includes(Number(point))) continue;
        const marketKey = `${market.key}|${point ?? "none"}|${outcome.description ?? ""}`;
        if (!groupedMarkets.has(marketKey)) groupedMarkets.set(marketKey, { key: market.key, point, description: outcome.description ?? null, updatedAt: market.last_update || book.last_update || null, outcomes: new Map() });
        const group = groupedMarkets.get(marketKey);
        const outcomeKey = String(outcome.name || "").toLowerCase();
        if (!group.outcomes.has(outcomeKey)) group.outcomes.set(outcomeKey, []);
        const prices = group.outcomes.get(outcomeKey);
        if (!prices.some(item => item.bookmaker === book.key)) prices.push({ bookmaker: book.key, price: Number(outcome.price) });
      }
    }
  }

  const markets = new Map();
  for (const group of groupedMarkets.values()) {
    if (!markets.has(group.key)) markets.set(group.key, []);
    for (const [name, prices] of group.outcomes) {
      const valid = prices.map(item => item.price).filter(price => Number.isFinite(price) && price > 1);
      if (!valid.length) continue;
      markets.get(group.key).push({
        name: name,
        price: Number((valid.reduce((sum, price) => sum + price, 0) / valid.length).toFixed(3)),
        point: group.point,
        description: group.description,
        sourceBookmakerCount: valid.length
      });
    }
  }

  return [{
    name: "Ortalama piyasa oranı",
    key: "market_average",
    updatedAt: latestUpdate,
    markets: [...markets.entries()].map(([key, outcomes]) => ({
      key,
      updatedAt: latestUpdate,
      outcomes
    }))
  }];

  /* Original bookmaker feed normalization retained below for reference.
  return (event.bookmakers || []).map(book => ({
    name: book.title,
    key: book.key,
    updatedAt: book.last_update || null,

    markets: (book.markets || []).map(market => ({
      key: market.key,
      updatedAt: market.last_update || null,

      outcomes: (market.outcomes || []).map(outcome => ({
        name: outcome.name,
        price: Number(outcome.price),
        point: outcome.point ?? null,
        description: outcome.description ?? null
      })).filter(outcome =>
        Number.isFinite(outcome.price) &&
        outcome.price > 1
      )
    })).filter(market =>
      market.outcomes.length > 0
    )
  })).filter(book =>
    book.markets.length > 0
  );
  */
}

async function main() {
  const apiKey = process.env.ODDS_API_KEY;
  if (!apiKey) throw new Error("ODDS_API_KEY bulunamadı.");

  const dataDir = path.join(process.cwd(), "data");
  const availabilityPath = path.join(dataDir, "market-availability.json");
  const outputPath = path.join(dataDir, "market-odds.json");
  if (!fs.existsSync(availabilityPath)) throw new Error("Pazar keşif dosyası bulunamadı.");

  const availability = JSON.parse(fs.readFileSync(availabilityPath, "utf8"));
  const previous = fs.existsSync(outputPath)
    ? JSON.parse(fs.readFileSync(outputPath, "utf8"))
    : { results: [], failures: [] };

  const selectedMatches = Array.isArray(availability.results) ? availability.results : [];
  const previousResults = Array.isArray(previous.results) ? previous.results : [];
  const previousFailures = Array.isArray(previous.failures) ? previous.failures : [];
  const apiKeyFingerprint = crypto.createHash("sha256").update(apiKey).digest("hex");
  const sameApiKey = previous.apiKeyFingerprint === apiKeyFingerprint;
  const results = [...previousResults];
  const failures = [];
  const quotaSnapshots = [availability, previous]
    .filter(data => data.quota && Number.isFinite(Number(data.quota.remaining)))
    .sort((a, b) => Date.parse(b.updatedAt || 0) - Date.parse(a.updatedAt || 0));
  let quota = quotaSnapshots[0]?.quota || null;
  const blockedByQuotaForSameKey =
    previous.apiKeyFingerprint === apiKeyFingerprint &&
    Number(quota?.remaining) <= 0 &&
    previousFailures.some(row => /OUT_OF_USAGE_CREDITS|quota has been reached/i.test(row.error || ""));

  if (blockedByQuotaForSameKey) {
    previous.updatedAt = new Date().toISOString();
    previous.quota = quota;
    previous.pendingMatches = previousFailures.length;
    fs.writeFileSync(outputPath, JSON.stringify(previous, null, 2));
    console.log("Bu API anahtarıyla kalan kredi eksik maçın pazar maliyetini karşılamıyor; aynı anahtarla tekrar denenmedi. Yeni anahtar girildiğinde devam edilecek.");
    return;
  }

  const matchKey = item => {
    const parsed = parseMatchName(item.match);
    return [
      item.league || "",
      normalize(item.home || parsed.home),
      normalize(item.away || parsed.away)
    ].join("|");
  };
  const findPrevious = item => previousResults.find(row => matchKey(row) === matchKey(item));

  function mergeBookmakers(oldBooks, newBooks) {
    const merged = new Map();
    for (const book of [...(oldBooks || []), ...(newBooks || [])]) {
      const bookKey = book.key || book.name;
      if (!merged.has(bookKey)) merged.set(bookKey, { ...book, markets: [] });
      const target = merged.get(bookKey);
      const marketMap = new Map(target.markets.map(market => [market.key, market]));
      for (const market of book.markets || []) {
        if (!marketMap.has(market.key)) {
          const copy = { ...market, outcomes: [...(market.outcomes || [])] };
          target.markets.push(copy);
          marketMap.set(market.key, copy);
          continue;
        }
        const existingMarket = marketMap.get(market.key);
        const outcomeMap = new Set((existingMarket.outcomes || []).map(outcome =>
          `${outcome.name}|${outcome.point ?? ""}|${outcome.description ?? ""}`
        ));
        for (const outcome of market.outcomes || []) {
          const key = `${outcome.name}|${outcome.point ?? ""}|${outcome.description ?? ""}`;
          if (!outcomeMap.has(key)) {
            existingMarket.outcomes.push(outcome);
            outcomeMap.add(key);
          }
        }
      }
    }
    return [...merged.values()];
  }

  const work = selectedMatches.map(item => {
    const old = findPrevious(item);
    const available = [...new Set((item.marketKeys || []).filter(key => ALLOWED_MARKETS.includes(key)))];
    const oldReturned = new Set(
      old?.returnedMarkets ||
      (old?.bookmakers || []).flatMap(book => (book.markets || []).map(market => market.key))
    );
    const missing = available.filter(key => !oldReturned.has(key));
    const priorFailure = previousFailures.find(row => matchKey(row) === matchKey(item));
    const lastAttemptAt = Date.parse(priorFailure?.attemptedAt || previous.updatedAt || "");
    const coolingDown =
      sameApiKey &&
      Boolean(priorFailure) &&
      /API bu maç için kullanılabilir gerçek oran döndürmedi/i.test(priorFailure.error || "") &&
      Number.isFinite(lastAttemptAt) &&
      Date.now() - lastAttemptAt < 6 * 60 * 60 * 1000 &&
      missing.every(key => (priorFailure.missingMarkets || missing).includes(key));
    return { item, old, available, missing, coolingDown };
  }).filter(task => (task.missing.length > 0 || !task.old) && !task.coolingDown);

  work.sort((a, b) => {
    if (Boolean(a.old) !== Boolean(b.old)) return a.old ? 1 : -1;
    return Date.parse(a.item.kickoff || 0) - Date.parse(b.item.kickoff || 0);
  });

  console.log(`Toplam maç: ${selectedMatches.length}; eksik oran işi: ${work.length}`);
  console.log(`Önceden alınmış maç verisi korunuyor: ${previousResults.length}`);

  for (let index = 0; index < work.length; index++) {
    const { item, old, available, missing } = work[index];
    const leagueKey = LEAGUES[item.league];

    if (!leagueKey) {
      failures.push({ league: item.league, match: item.match, error: `Desteklenmeyen lig: ${item.league}` });
      continue;
    }
    if (!item.eventId) {
      failures.push({ league: item.league, match: item.match, error: "Maçın API kimliği bulunamadı; pazar verisi beklemede." });
      continue;
    }
    if (Number.isFinite(Number(quota?.remaining)) && Number(quota.remaining) <= 0) {
      failures.push({ league: item.league, match: item.match, error: "API kotası tükendi; yeni anahtarla tekrar denenecek." });
      for (const pending of work.slice(index + 1)) {
        failures.push({ league: pending.item.league, match: pending.item.match, error: "API kotası tükendi; yeni anahtarla tekrar denenecek." });
      }
      break;
    }
    if (!missing.length) continue;

    try {
      const response = await getEventOdds(leagueKey, item.eventId, missing, apiKey);
      quota = response.quota;
      const event = response.data;
      const freshBooks = cleanBookmakers(event);
      const freshMarkets = [...new Set(freshBooks.flatMap(book => book.markets.map(market => market.key)))];

      if (!freshBooks.length || !freshBooks[0].markets.length) {
        throw new Error("API bu maç için kullanılabilir gerçek oran döndürmedi.");
      }

      const mergedBooks = mergeBookmakers(old?.bookmakers || [], freshBooks);
      const returnedMarkets = [...new Set([...(old?.returnedMarkets || []), ...freshMarkets])];
      const record = {
        ...(old || {}),
        league: item.league,
        match: `${event.home_team || item.home} - ${event.away_team || item.away}`,
        home: event.home_team || item.home,
        away: event.away_team || item.away,
        eventId: item.eventId,
        kickoff: event.commence_time || item.kickoff,
        requestedMarkets: [...new Set([...(old?.requestedMarkets || []), ...available])],
        returnedMarkets,
        bookmakerCount: Math.max(Number(old?.bookmakerCount || 0), Number(event.bookmakers?.length || 0)),
        bookmakers: mergedBooks
      };

      const existingIndex = results.findIndex(row => matchKey(row) === matchKey(record));
      if (existingIndex >= 0) results[existingIndex] = record;
      else results.push(record);

      console.log(`${item.match}: ${freshMarkets.length} yeni pazar alındı; toplam ${returnedMarkets.length}.`);
    } catch (error) {
      if (error.quota) quota = error.quota;
      failures.push({
        league: item.league,
        match: item.match,
        error: error.message,
        attemptedAt: new Date().toISOString(),
        missingMarkets: missing
      });
      console.log(`${item.match}: ${error.message}`);

      if (/OUT_OF_USAGE_CREDITS|quota has been reached/i.test(error.message) ||
          (Number.isFinite(Number(quota?.remaining)) && Number(quota.remaining) <= 0)) {
        for (const pending of work.slice(index + 1)) {
          failures.push({ league: pending.item.league, match: pending.item.match, error: "API kotası tükendi; yeni anahtarla tekrar denenecek." });
        }
        break;
      }
    }
  }

  const attemptedKeys = new Set(work.map(task => matchKey(task.item)));
  for (const oldFailure of previousFailures) {
    if (!attemptedKeys.has(matchKey(oldFailure)) &&
        !failures.some(row => matchKey(row) === matchKey(oldFailure))) {
      failures.push(oldFailure);
    }
  }

  const output = {
    updatedAt: new Date().toISOString(),
    apiKeyFingerprint,
    testedMatches: results.length,
    attemptedMatches: selectedMatches.length,
    pendingMatches: failures.length,
    source: "The Odds API",
    quota,
    results,
    failures
  };
  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));

  console.log("--------------------------------");
  console.log("GERÇEK ORAN TOPLAMA TAMAMLANDI");
  console.log(`Toplam kayıtlı maç: ${results.length}`);
  console.log(`Bekleyen/başarısız maç: ${failures.length}`);
  console.log(`Kalan API kotası: ${quota?.remaining ?? "Bilinmiyor"}`);
  console.log("Eski oranlar korundu; yalnızca eksik pazarlar istendi.");
}

if (require.main === module) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { cleanBookmakers };
