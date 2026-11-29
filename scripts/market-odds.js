
const fs = require("node:fs");
const path = require("node:path");

const API = "https://api.the-odds-api.com/v4";

// İlk denemede yalnızca temel ve ek bahis pazarları.
const ALLOWED_MARKETS = [
  "btts",
  "btts_h1",
  "btts_h2",
  "totals_h1",
  "totals_h2",
  "alternate_totals_corners",
  "alternate_totals_cards",
  "alternate_team_totals_corners"
];

async function getOdds(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(25000)
  });

  const body = await response.text();

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${body}`);
  }

  return {
    data: JSON.parse(body),
    remaining: response.headers.get("x-requests-remaining"),
    used: response.headers.get("x-requests-used"),
    lastCost: response.headers.get("x-requests-last")
  };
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

  const availability = JSON.parse(
    fs.readFileSync(availabilityPath, "utf8")
  );

  if (!availability.results?.length) {
    throw new Error("Pazar keşif verisi bulunamadı.");
  }

  // İlk testte yalnızca bir maç kullanılır.
  const selectedMatches = availability.results.slice(0, 1);

  const results = [];
  const failures = [];

  let quota = null;

  for (const item of selectedMatches) {
    try {
      const availableMarkets = ALLOWED_MARKETS.filter(key =>
        item.marketKeys.includes(key)
      );

      if (!availableMarkets.length) {
        console.log(`${item.league}: Uygun ek pazar bulunamadı.`);
        continue;
      }

      const url = new URL(
        `${API}/sports/${item.league === "eng.1"
          ? "soccer_epl"
          : item.league}/events/${item.eventId}/odds`
      );

      // Keşif dosyasındaki gerçek Odds API lig anahtarını kullan.
      const leagueMap = {
        "eng.1": "soccer_epl",
        "esp.1": "soccer_spain_la_liga",
        "ger.1": "soccer_germany_bundesliga",
        "ita.1": "soccer_italy_serie_a",
        "fra.1": "soccer_france_ligue_one",
        "ned.1": "soccer_netherlands_eredivisie",
        "por.1": "soccer_portugal_primeira_liga",
        "bel.1": "soccer_belgium_first_div"
      };

      url.pathname =
        `${API}/sports/${leagueMap[item.league]}/events/${item.eventId}/odds`;

      url.search = new URLSearchParams({
        apiKey,
        regions: "eu",
        markets: availableMarkets.join(","),
        oddsFormat: "decimal",
        dateFormat: "iso"
      }).toString();

      const response = await getOdds(url.toString());
      const event = response.data;

      quota = {
        remaining: response.remaining,
        used: response.used,
        lastCost: response.lastCost
      };

      const bookmakers = (event.bookmakers || []).map(book => ({
        name: book.title,
        key: book.key,
        updatedAt: book.last_update || null,
        markets: (book.markets || []).map(market => ({
          key: market.key,
          updatedAt: market.last_update || null,
          outcomes: (market.outcomes || []).map(outcome => ({
            name: outcome.name,
            price: outcome.price,
            point: outcome.point ?? null,
            description: outcome.description ?? null
          }))
        }))
      }));

      results.push({
        league: item.league,
        match: item.match,
        eventId: item.eventId,
        kickoff: event.commence_time || item.kickoff,
        requestedMarkets: availableMarkets,
        bookmakers
      });

      console.log(
        `${item.match}: ${bookmakers.length} bahis şirketi, ` +
        `${availableMarkets.length} istenen pazar`
      );

    } catch (error) {
      failures.push({
        league: item.league,
        match: item.match,
        error: error.message
      });

      console.log(`${item.league}: ${error.message}`);
    }
  }

  const output = {
    updatedAt: new Date().toISOString(),
    testedMatches: results.length,
    source: "The Odds API",
    quota,
    results,
    failures
  };

  const outputPath = path.join(dataDir, "market-odds.json");

  fs.writeFileSync(
    outputPath,
    JSON.stringify(output, null, 2)
  );

  console.log("Gerçek oran verisi kaydedildi.");
  console.log(`Başarılı maç: ${results.length}`);
  console.log(`Hata: ${failures.length}`);
  console.log("Çıktı: data/market-odds.json");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
