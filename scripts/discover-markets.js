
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
    signal: AbortSignal.timeout(20000)
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  }

  return response.json();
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

  const database = JSON.parse(
    fs.readFileSync(dataPath, "utf8")
  );

  const now = Date.now();
  const results = [];
  const failures = [];

  for (const league of LEAGUES) {
    try {
      const fixtures = (database.matches || [])
        .filter(match =>
          match.leagueSlug === league.slug &&
          !match.completed &&
          Date.parse(match.date) >= now
        )
        .sort((a, b) =>
          Date.parse(a.date) - Date.parse(b.date)
        );

      if (!fixtures.length) {
        console.log(`${league.slug}: Yaklaşan maç yok.`);
        continue;
      }

      // Maç listesini ücretsiz endpoint'ten al.
      const events = await getJSON(
        `${API}/sports/${league.oddsKey}/events?` +
        new URLSearchParams({
          apiKey,
          dateFormat: "iso"
        })
      );

      // İlk eşleşen yaklaşan maçı test et.
      let selected = null;

      for (const fixture of fixtures) {
        const event = events.find(item =>
          normalize(item.home_team) === normalize(fixture.home) &&
          normalize(item.away_team) === normalize(fixture.away) &&
          Math.abs(
            Date.parse(item.commence_time) -
            Date.parse(fixture.date)
          ) <= 18 * 60 * 60 * 1000
        );

        if (event) {
          selected = { fixture, event };
          break;
        }
      }

      if (!selected) {
        console.log(`${league.slug}: Eşleşen oran maçı bulunamadı.`);
        continue;
      }

      // Bu endpoint maçta açılmış pazarların listesini verir.
      const marketData = await getJSON(
        `${API}/sports/${league.oddsKey}/events/` +
        `${selected.event.id}/markets?` +
        new URLSearchParams({
          apiKey,
          regions: "eu",
          dateFormat: "iso"
        })
      );

      const bookmakers = (marketData.bookmakers || []).map(book => ({
        name: book.title,
        markets: (book.markets || []).map(market => ({
          key: market.key,
          updatedAt: market.last_update || null
        }))
      }));

      const marketKeys = [
        ...new Set(
          bookmakers.flatMap(book =>
            book.markets.map(market => market.key)
          )
        )
      ];

      results.push({
        league: league.slug,
        match: `${selected.fixture.home} - ${selected.fixture.away}`,
        kickoff: selected.event.commence_time,
        eventId: selected.event.id,
        bookmakerCount: bookmakers.length,
        marketKeys,
        bookmakers
      });

      console.log(
        `${league.slug}: ${marketKeys.length} pazar, ` +
        `${bookmakers.length} bahis şirketi`
      );

    } catch (error) {
      failures.push({
        league: league.slug,
        error: error.message
      });

      console.log(`${league.slug}: Hata - ${error.message}`);
    }
  }

  const output = {
    updatedAt: new Date().toISOString(),
    testedLeagues: results.length,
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

  console.log("Pazar keşfi tamamlandı.");
  console.log(`Kontrol edilen maç: ${results.length}`);
  console.log(`Hata: ${failures.length}`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
