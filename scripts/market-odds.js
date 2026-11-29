
const fs = require("node:fs");
const path = require("node:path");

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
  const name = String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");

  const aliases = {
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
        if (["totals", "alternate_totals", "totals_h1", "alternate_totals_h1", "alternate_totals_h2"].includes(market.key) && ![0.5, 1.5, 2.5, 3.5].includes(Number(point))) continue;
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

  if (!apiKey) {
    throw new Error("ODDS_API_KEY bulunamadı.");
  }

  const dataDir = path.join(process.cwd(), "data");

  const availabilityPath = path.join(
    dataDir,
    "market-availability.json"
  );

  if (!fs.existsSync(availabilityPath)) {
    throw new Error("Pazar keşif dosyası bulunamadı.");
  }

  const availability = JSON.parse(
    fs.readFileSync(availabilityPath, "utf8")
  );

  const discoveredRemaining = Number(availability.quota?.remaining);
  if (Number.isFinite(discoveredRemaining) && discoveredRemaining <= 50) {
    const previousPath = path.join(dataDir, "market-odds.json");
    let previous = {
      updatedAt: new Date().toISOString(),
      testedMatches: 0,
      attemptedMatches: 0,
      source: "The Odds API",
      results: [],
      failures: []
    };
    if (fs.existsSync(previousPath)) {
      try { previous = JSON.parse(fs.readFileSync(previousPath, "utf8")); } catch {}
    }
    previous.updatedAt = new Date().toISOString();
    previous.quota = availability.quota;
    fs.writeFileSync(previousPath, JSON.stringify(previous, null, 2));
    console.log("API kotası " + discoveredRemaining + "; gerçek oran istekleri durduruldu. Eski oran verileri korundu.");
    return;
  }

  if (!Array.isArray(availability.results) ||
      !availability.results.length) {
    const previousPath = path.join(dataDir, "market-odds.json");
    if (fs.existsSync(previousPath)) {
      const previous = JSON.parse(fs.readFileSync(previousPath, "utf8"));
      console.log("Yeni pazar sonucu yok; önceki oran ve kota kaydı korunuyor.");
      console.log(`Kalan API kotası: ${previous.quota?.remaining ?? "Bilinmiyor"}`);
      return;
    }
    throw new Error("İşlenecek maç bulunamadı.");
  }

  // Keşif dosyasındaki bütün maçları işle.
  const selectedMatches = availability.results;

  const results = [];
  const failures = [];
  const eventCache = new Map();

  let quota = null;

  console.log(
    `Toplam işlenecek maç: ${selectedMatches.length}`
  );

  for (const item of selectedMatches) {
    try {
      const leagueKey = LEAGUES[item.league];

      if (!leagueKey) {
        throw new Error(
          `Desteklenmeyen lig: ${item.league}`
        );
      }

      // Eski eventId yerine güncel maç listesinden kimlik bul.
      if (!eventCache.has(item.league)) {
        const fresh = await getLeagueEvents(
          leagueKey,
          apiKey
        );

        eventCache.set(item.league, fresh.events);
        quota = fresh.quota;
      }

      const events = eventCache.get(item.league);

      const currentEvent = findCurrentEvent(
        item,
        events
      );

      if (!currentEvent) {
        throw new Error(
          "Maçın güncel API kimliği bulunamadı. Eski kimlik kullanılmadı."
        );
      }

      const availableMarkets = [
        ...new Set(
          (item.marketKeys || []).filter(key =>
            ALLOWED_MARKETS.includes(key)
          )
        )
      ];

      if (!availableMarkets.length) {
        throw new Error(
          "Bu maç için desteklenen bahis pazarı bulunamadı."
        );
      }

      const response = await getEventOdds(
        leagueKey,
        currentEvent.id,
        availableMarkets,
        apiKey
      );

      quota = response.quota;

      const event = response.data;
      const bookmakers = cleanBookmakers(event);

      if (!bookmakers.length || !bookmakers[0].markets.length) {
        throw new Error(
          "API bu maç için kullanılabilir gerçek oran döndürmedi."
        );
      }

      const returnedMarkets = [
        ...new Set(
          bookmakers.flatMap(book =>
            book.markets.map(market => market.key)
          )
        )
      ];

      results.push({
        league: item.league,
        match: `${event.home_team} - ${event.away_team}`,
        home: event.home_team,
        away: event.away_team,
        eventId: event.id,
        kickoff: event.commence_time,
        requestedMarkets: availableMarkets,
        returnedMarkets,
        bookmakerCount: (event.bookmakers || []).length,
        bookmakers
      });

      console.log(
        `${item.match}: ${bookmakers.length} bahis şirketi, ` +
        `${returnedMarkets.length} gerçek pazar`
      );

    } catch (error) {
      if (error.quota) {
        quota = error.quota;
      }

      failures.push({
        league: item.league,
        match: item.match,
        error: error.message
      });

      console.log(
        `${item.match}: ${error.message}`
      );
    }
  }

  const output = {
    updatedAt: new Date().toISOString(),
    testedMatches: results.length,
    attemptedMatches: selectedMatches.length,
    source: "The Odds API",
    quota,
    results,
    failures
  };

  const outputPath = path.join(
    dataDir,
    "market-odds.json"
  );

  fs.writeFileSync(
    outputPath,
    JSON.stringify(output, null, 2)
  );

  console.log("--------------------------------");
  console.log("GERÇEK ORAN TOPLAMA TAMAMLANDI");
  console.log(`Başarılı maç: ${results.length}`);
  console.log(`Hatalı maç: ${failures.length}`);
  console.log(
    `Kalan API kotası: ${quota?.remaining ?? "Bilinmiyor"}`
  );
  console.log("Çıktı: data/market-odds.json");
}

if (require.main === module) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { cleanBookmakers };
