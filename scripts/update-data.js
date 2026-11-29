
const fs = require("node:fs");
const path = require("node:path");

const BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const CATALOG = "https://sports.core.api.espn.com/v2/sports/soccer/leagues?limit=500";

const DAYS_BACK = 30;
const DAYS_AHEAD = 7;
const CONCURRENCY = 8;

const ODDS_LEAGUES = [
  { key: "soccer_epl", name: "Premier League" },
  { key: "soccer_spain_la_liga", name: "La Liga" },
  { key: "soccer_germany_bundesliga", name: "Bundesliga" },
  { key: "soccer_italy_serie_a", name: "Serie A" },
  { key: "soccer_france_ligue_one", name: "Ligue 1" },
  { key: "soccer_netherlands_eredivisie", name: "Eredivisie" },
  { key: "soccer_portugal_primeira_liga", name: "Primeira Liga" },
  { key: "soccer_belgium_first_div", name: "Belgian Pro League" }
];

async function getJSON(url) {
  let lastError;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "Tahminsel/5.2" },
        signal: AbortSignal.timeout(20000)
      });

      if (!response.ok) {
        const error = new Error(`HTTP ${response.status}`);
        if (response.status < 500 && response.status !== 429) throw error;
        lastError = error;
      } else {
        return await response.json();
      }
    } catch (error) {
      if (/HTTP 4\d\d/.test(error.message) && !/HTTP 429/.test(error.message)) {
        throw error;
      }
      lastError = error;
    }

    await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
  }

  throw lastError;
}

function dateCode(date) {
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}

function getSlug(item) {
  const ref = item.$ref || item.href || "";
  const match = ref.match(/\/leagues\/([^/?]+)/);
  return match ? match[1] : null;
}

function numericScore(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

async function discoverLeagues() {
  const catalog = await getJSON(CATALOG);

  return (catalog.items || [])
    .map(item => ({
      slug: getSlug(item),
      name: item.name || item.abbreviation || getSlug(item)
    }))
    .filter(item => item.slug);
}

async function getMatches(league, date) {
  const url =
    `${BASE}/${encodeURIComponent(league.slug)}` +
    `/scoreboard?dates=${date}`;

  const data = await getJSON(url);

  return (data.events || []).map(event => {
    const competition = event.competitions?.[0];
    const competitors = competition?.competitors || [];

    const home = competitors.find(t => t.homeAway === "home");
    const away = competitors.find(t => t.homeAway === "away");

    if (!home || !away) return null;

    const homeScore = numericScore(home.score);
    const awayScore = numericScore(away.score);
    const statusType = event.status?.type || {};

    const completed =
      statusType.completed === true ||
      statusType.state === "post";

    return {
      id: `${league.slug}-${event.id}`,
      eventId: String(event.id),
      league: data.leagues?.[0]?.name || league.name,
      leagueSlug: league.slug,
      home: home.team?.displayName || home.team?.name || "",
      away: away.team?.displayName || away.team?.name || "",
      homeTeamId: home.team?.id || null,
      awayTeamId: away.team?.id || null,
      date: event.date || "",
      status: statusType.description || "",
      completed,
      homeScore,
      awayScore,
      winner:
        completed && homeScore !== null && awayScore !== null
          ? homeScore > awayScore
            ? "home"
            : awayScore > homeScore
              ? "away"
              : "draw"
          : null,
      markets: []
    };
  }).filter(match => match && match.home && match.away);
}

async function runPool(items, worker) {
  const results = [];
  const failures = [];
  let index = 0;

  async function runWorker() {
    while (index < items.length) {
      const item = items[index++];

      try {
        results.push(...await worker(item));
      } catch (error) {
        failures.push({
          league: item.league.name,
          date: item.date,
          error: error.message
        });
      }
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(CONCURRENCY, items.length) },
      () => runWorker()
    )
  );

  return { results, failures };
}

function normalizeTeamName(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

async function getOddsForLeague(league, apiKey) {
  const params = new URLSearchParams({
    apiKey,
    regions: "eu",
    markets: "h2h,totals",
    oddsFormat: "decimal",
    dateFormat: "iso"
  });

  const url =
    `https://api.the-odds-api.com/v4/sports/${league.key}/odds?` +
    params.toString();

  const response = await fetch(url, {
    headers: { "User-Agent": "Tahminsel/5.2" },
    signal: AbortSignal.timeout(20000)
  });

  if (!response.ok) {
    throw new Error(`Odds API HTTP ${response.status}`);
  }

  return {
    events: await response.json(),
    remaining: response.headers.get("x-requests-remaining"),
    used: response.headers.get("x-requests-used"),
    cost: response.headers.get("x-requests-last")
  };
}

function buildOddsMarkets(event) {
  const markets = [];

  for (const bookmaker of event.bookmakers || []) {
    for (const market of bookmaker.markets || []) {
      if (market.key === "h2h") {
        const outcomes = (market.outcomes || []).map(item => ({
          name:
            item.name === event.home_team ? "Ev Sahibi" :
            item.name === event.away_team ? "Deplasman" :
            item.name === "Draw" ? "Beraberlik" : item.name,
          odds: Number(item.price),
          model_probability: null
        }));

        if (outcomes.length) {
          markets.push({
            category: "Oranlar",
            name: bookmaker.title + " · Maç Sonucu",
            bookmaker: bookmaker.title,
            market_key: "h2h",
            outcomes
          });
        }
      }

      if (market.key === "totals") {
        const outcomes = (market.outcomes || [])
          .filter(item => Number(item.point) === 2.5)
          .map(item => ({
            name: String(item.name).toLowerCase() === "over"
              ? "Üst 2.5"
              : "Alt 2.5",
            odds: Number(item.price),
            model_probability: null
          }));

        if (outcomes.length) {
          markets.push({
            category: "Oranlar",
            name: bookmaker.title + " · 2.5 Gol Alt / Üst",
            bookmaker: bookmaker.title,
            market_key: "totals",
            outcomes
          });
        }
      }
    }
  }

  return markets;
}

function attachOddsToMatches(matches, events) {
  let matched = 0;

  for (const event of events) {
    const home = normalizeTeamName(event.home_team);
    const away = normalizeTeamName(event.away_team);
    const kickoff = Date.parse(event.commence_time || "");

    const match = matches.find(item => {
      if (
        normalizeTeamName(item.home) !== home ||
        normalizeTeamName(item.away) !== away
      ) return false;

      const matchTime = Date.parse(item.date || "");

      return !Number.isFinite(kickoff) ||
        !Number.isFinite(matchTime) ||
        Math.abs(kickoff - matchTime) <= 18 * 60 * 60 * 1000;
    });

    if (!match) continue;

    const markets = buildOddsMarkets(event);

    if (markets.length) {
      match.markets.push(...markets);
      matched++;
    }
  }

  return matched;
}

async function main() {
  console.log("Tahminsel veri toplama başlatıldı...");

  const leagues = await discoverLeagues();
  console.log(`Bulunan lig sayısı: ${leagues.length}`);

  const dates = [];

  for (let i = -DAYS_BACK; i <= DAYS_AHEAD; i++) {
    const day = new Date();
    day.setUTCDate(day.getUTCDate() + i);
    dates.push(dateCode(day));
  }

  const tasks = [];

  for (const league of leagues) {
    for (const date of dates) {
      tasks.push({ league, date });
    }
  }

  console.log(`Toplam ESPN isteği: ${tasks.length}`);

  const { results, failures } = await runPool(
    tasks,
    task => getMatches(task.league, task.date)
  );

  const uniqueMatches = [
    ...new Map(results.map(match => [match.id, match])).values()
  ].sort((a, b) => a.date.localeCompare(b.date));

  let oddsCalls = 0;
  let oddsEvents = 0;
  let oddsMatched = 0;
  let oddsRemaining = null;
  const oddsFailures = [];

  const apiKey = process.env.ODDS_API_KEY;

  if (apiKey) {
    console.log("Odds API anahtarı bulundu.");

    for (const league of ODDS_LEAGUES) {
      try {
        const result = await getOddsForLeague(league, apiKey);

        oddsCalls++;
        oddsEvents += result.events.length;
        oddsMatched += attachOddsToMatches(uniqueMatches, result.events);

        if (result.remaining !== null) {
          oddsRemaining = result.remaining;
        }

        console.log(
          `${league.name}: ${result.events.length} maç; kalan kredi: ${result.remaining ?? "bilinmiyor"}`
        );
      } catch (error) {
        oddsFailures.push({
          league: league.name,
          error: error.message
        });

        console.log(`${league.name} oran hatası: ${error.message}`);
      }
    }
  } else {
    console.log("ODDS_API_KEY bulunamadı; oran verisi atlandı.");
  }

  const history = uniqueMatches.filter(
    match =>
      match.completed &&
      match.homeScore !== null &&
      match.awayScore !== null
  );

  const output = {
    updated_at: new Date().toISOString(),
    source: "ESPN public soccer API + The Odds API",
    discovered_leagues: leagues.length,
    days_back: DAYS_BACK,
    days_ahead: DAYS_AHEAD,
    requests_total: tasks.length,
    requests_failed: failures.length,
    odds_leagues: ODDS_LEAGUES.map(league => league.key),
    odds_calls: oddsCalls,
    odds_events_count: oddsEvents,
    odds_matched_matches: oddsMatched,
    odds_credits_remaining: oddsRemaining,
    odds_failures: oddsFailures,
    matches_count: uniqueMatches.length,
    completed_matches_count: history.length,
    matches: uniqueMatches,
    history
  };

  const file = path.join(process.cwd(), "data", "latest.json");

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(output, null, 2));

  console.log(`Başarılı ESPN isteği: ${tasks.length - failures.length}`);
  console.log(`Başarısız ESPN isteği: ${failures.length}`);
  console.log(`Toplam maç: ${uniqueMatches.length}`);
  console.log(`Geçmiş sonuç verisi: ${history.length}`);
  console.log(`Odds API çağrısı: ${oddsCalls}`);
  console.log(`Oran eşleşen maç: ${oddsMatched}`);
  console.log(`Kalan Odds kredisi: ${oddsRemaining ?? "bilinmiyor"}`);

  if (failures.length) {
    console.log("İlk ESPN hata örnekleri:", failures.slice(0, 10));
  }

  if (oddsFailures.length) {
    console.log("Odds API hata örnekleri:", oddsFailures);
  }
}

main().catch(error => {
  console.error("Tahminsel hata:", error);
  process.exit(1);
});
