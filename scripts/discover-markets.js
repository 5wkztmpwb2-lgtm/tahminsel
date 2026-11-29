
const fs = require("node:fs");
const path = require("node:path");

const API = "https://api.the-odds-api.com/v4";

const LEAGUES = [
  { slug: "eng.1", oddsKey: "soccer_epl" },
  { slug: "esp.1", oddsKey: "soccer_spain_la_liga" },
  { slug: "ger.1", oddsKey: "soccer_germany_bundesliga" },
  { slug: "ita.1", oddsKey: "soccer_italy_serie_a" },
  { slug: "fra.1", oddsKey: "soccer_france_ligue_one" },
  { slug: "ned.1", oddsKey: "soccer_netherlands_eredivisie" },
  { slug: "por.1", oddsKey: "soccer_portugal_primeira_liga" },
  { slug: "bel.1", oddsKey: "soccer_belgium_first_div" }
];

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

async function getJSON(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(30000)
  });

  const body = await response.text();

  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status}: ${body}`
    );
  }

  try {
    return JSON.parse(body);
  } catch {
    throw new Error("API geçersiz JSON yanıtı döndürdü.");
  }
}

function findMatchingEvent(fixture, events) {
  const home = normalize(fixture.home);
  const away = normalize(fixture.away);
  const fixtureTime = Date.parse(fixture.date);

  if (!home || !away) return null;

  const candidates = events.filter(event =>
    normalize(event.home_team) === home &&
    normalize(event.away_team) === away
  );

  if (!candidates.length) return null;

  return candidates
    .map(event => ({
      event,
      difference: Math.abs(
        Date.parse(event.commence_time) - fixtureTime
      )
    }))
    .filter(item =>
      Number.isFinite(item.difference) &&
      (
        !Number.isFinite(fixtureTime) ||
        item.difference <= 18 * 60 * 60 * 1000
      )
    )
    .sort((a, b) =>
      a.difference - b.difference
    )[0]?.event || null;
}

async function getLeagueEvents(league, apiKey) {
  const url = new URL(
    `${API}/sports/${league.oddsKey}/events`
  );

  url.search = new URLSearchParams({
    apiKey,
    dateFormat: "iso"
  }).toString();

  const events = await getJSON(url.toString());

  if (!Array.isArray(events)) {
    throw new Error("API maç listesi geçersiz.");
  }

  return events;
}

async function getEventMarkets(
  league,
  eventId,
  apiKey
) {
  const url = new URL(
    `${API}/sports/${league.oddsKey}/events/${eventId}/markets`
  );

  url.search = new URLSearchParams({
    apiKey,
    regions: "eu",
    dateFormat: "iso"
  }).toString();

  return getJSON(url.toString());
}

function extractMarkets(data) {
  const bookmakers = (data.bookmakers || []).map(book => ({
    name: book.title,
    key: book.key,
    markets: (book.markets || []).map(market => ({
      key: market.key,
      updatedAt: market.last_update || null
    }))
  })).filter(book =>
    book.markets.length > 0
  );

  const marketKeys = [
    ...new Set(
      bookmakers.flatMap(book =>
        book.markets.map(market => market.key)
      )
    )
  ];

  return {
    bookmakers,
    marketKeys
  };
}

async function main() {
  const apiKey = process.env.ODDS_API_KEY;

  if (!apiKey) {
    throw new Error("ODDS_API_KEY bulunamadı.");
  }

  const dataPath = path.join(
    process.cwd(),
    "data",
    "latest.json"
  );

  if (!fs.existsSync(dataPath)) {
    throw new Error("data/latest.json bulunamadı.");
  }

  const database = JSON.parse(
    fs.readFileSync(dataPath, "utf8")
  );

  if (!Array.isArray(database.matches)) {
    throw new Error("Maç verisi okunamadı.");
  }

  const now = Date.now();
  const results = [];
  const failures = [];

  let totalFixtures = 0;

  for (const league of LEAGUES) {
    try {
      const fixtures = database.matches
        .filter(match =>
          match.leagueSlug === league.slug &&
          !match.completed &&
          Number.isFinite(Date.parse(match.date)) &&
          Date.parse(match.date) >= now
        )
        .sort((a, b) =>
          Date.parse(a.date) - Date.parse(b.date)
        );

      if (!fixtures.length) {
        console.log(
          `${league.slug}: Yaklaşan maç bulunamadı.`
        );
        continue;
      }

      totalFixtures += fixtures.length;

      console.log(
        `${league.slug}: ${fixtures.length} yaklaşan maç bulundu.`
      );

      // Her lig için güncel maç listesini bir kez al.
      const events = await getLeagueEvents(
        league,
        apiKey
      );

      for (const fixture of fixtures) {
        try {
          const event = findMatchingEvent(
            fixture,
            events
          );

          if (!event) {
            failures.push({
              league: league.slug,
              match: `${fixture.home} - ${fixture.away}`,
              error: "Güncel API maç eşleşmesi bulunamadı."
            });

            console.log(
              `${fixture.home} - ${fixture.away}: Eşleşme yok.`
            );

            continue;
          }

          const marketData = await getEventMarkets(
            league,
            event.id,
            apiKey
          );

          const extracted = extractMarkets(marketData);

          if (!extracted.marketKeys.length) {
            failures.push({
              league: league.slug,
              match: `${fixture.home} - ${fixture.away}`,
              error: "Bahis şirketlerinden kullanılabilir pazar dönmedi."
            });

            continue;
          }

          results.push({
            league: league.slug,
            match: `${event.home_team} - ${event.away_team}`,
            home: event.home_team,
            away: event.away_team,
            kickoff: event.commence_time,
            eventId: event.id,
            bookmakerCount: extracted.bookmakers.length,
            marketKeys: extracted.marketKeys,
            bookmakers: extracted.bookmakers
          });

          console.log(
            `${fixture.home} - ${fixture.away}: ` +
            `${extracted.marketKeys.length} pazar, ` +
            `${extracted.bookmakers.length} bahis şirketi`
          );

        } catch (error) {
          failures.push({
            league: league.slug,
            match: `${fixture.home} - ${fixture.away}`,
            error: error.message
          });

          console.log(
            `${fixture.home} - ${fixture.away}: ${error.message}`
          );
        }
      }

    } catch (error) {
      failures.push({
        league: league.slug,
        error: error.message
      });

      console.log(
        `${league.slug}: ${error.message}`
      );
    }
  }

  const output = {
    updatedAt: new Date().toISOString(),
    totalUpcomingFixtures: totalFixtures,
    testedMatches: results.length,
    failedMatches: failures.length,
    source: "The Odds API",
    results,
    failures
  };

  const outputPath = path.join(
    process.cwd(),
    "data",
    "market-availability.json"
  );

  fs.writeFileSync(
    outputPath,
    JSON.stringify(output, null, 2)
  );

  console.log("--------------------------------");
  console.log("PAZAR KEŞFİ TAMAMLANDI");
  console.log(`Yaklaşan maç: ${totalFixtures}`);
  console.log(`Başarılı tarama: ${results.length}`);
  console.log(`Hatalı tarama: ${failures.length}`);
  console.log("Çıktı: data/market-availability.json");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
