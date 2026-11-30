
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const API = "https://api.the-odds-api.com/v4";
const LOOKAHEAD_HOURS = 72;

const LEAGUE_CONFIG = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../data/leagues.json"), "utf8")
);
const LEAGUES = LEAGUE_CONFIG.leagues.filter(league => league.enabled !== false && league.oddsKey);

let latestQuota = null;

const TEAM_ALIASES = {
  afcbournemouth: "bournemouth",
  brightonandhovealbion: "brighton",
  manutd: "manchesterunited",
  manchesterunitedfc: "manchesterunited",
  mancity: "manchestercity",
  spurs: "tottenhamhotspur",
  tottenham: "tottenhamhotspur",
  wolves: "wolverhamptonwanderers",
  westham: "westhamunited",
  newcastle: "newcastleunited",
  leeds: "leedsunited",
  ipswich: "ipswichtown",
  coventry: "coventrycity",
  hull: "hullcity",
  nottingham: "nottinghamforest",
  forest: "nottinghamforest",
  inter: "internazionale",
  intermilan: "internazionale",
  bayernmunich: "fcbayernmunchen",
  psg: "parissaintgermain",
  ajaxamsterdam: "ajax",
  psv: "psveindhoven",
  sportinglisbon: "sportingcp",
  benfica: "slbenfica",
  porto: "fcporto",
  athleticbilbao: "athleticclub",
  atleticomadrid: "atleticodemadrid",
  acmilan: "milan",
  asroma: "roma",
  olympiquelyon: "lyon",
  olympiquemarseille: "marseille",
  uslecce: "lecce",
  fclecce: "lecce",
  atalantabc: "atalanta",
  famalicao: "famalicao",
  fcfamalicao: "famalicao"
};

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

async function getJSON(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(30000)
  });

  latestQuota = {
    remaining: response.headers.get("x-requests-remaining"),
    used: response.headers.get("x-requests-used"),
    lastCost: response.headers.get("x-requests-last")
  };
  const body = await response.text();

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${body}`);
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

  if (!home || !away || !Number.isFinite(fixtureTime)) {
    return null;
  }

  const candidates = events
    .filter(event =>
      normalize(event.home_team) === home &&
      normalize(event.away_team) === away
    )
    .map(event => ({
      event,
      difference: Math.abs(
        Date.parse(event.commence_time) - fixtureTime
      )
    }))
    .filter(item =>
      Number.isFinite(item.difference) &&
      item.difference <= 18 * 60 * 60 * 1000
    );

  candidates.sort((a, b) => a.difference - b.difference);

  return candidates[0]?.event || null;
}

async function getLeagueEvents(league, apiKey) {
  const url = new URL(`${API}/sports/${league.oddsKey}/events`);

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

async function getEventMarkets(league, eventId, apiKey) {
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
  const bookmakers = (data.bookmakers || [])
    .map(book => ({
      name: book.title,
      key: book.key,
      markets: (book.markets || []).filter(market => !String(market.key).startsWith("player_")).map(market => ({
        key: market.key,
        updatedAt: market.last_update || null
      }))
    }))
    .filter(book => book.markets.length > 0);

  const marketKeys = [
    ...new Set(
      bookmakers.flatMap(book =>
        book.markets.map(market => market.key)
      )
    )
  ];

  return { bookmakers, marketKeys };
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

  const dataDir = path.join(process.cwd(), "data");
  const availabilityPath = path.join(dataDir, "market-availability.json");
  const priorAvailability = fs.existsSync(availabilityPath)
    ? JSON.parse(fs.readFileSync(availabilityPath, "utf8"))
    : {};
  const oddsPath = path.join(dataDir, "market-odds.json");
  const priorOdds = fs.existsSync(oddsPath)
    ? JSON.parse(fs.readFileSync(oddsPath, "utf8"))
    : {};
  const quotaSnapshots = [priorAvailability, priorOdds]
    .filter(item => item.quota && Number.isFinite(Number(item.quota.remaining)))
    .sort((a, b) => Date.parse(b.updatedAt || 0) - Date.parse(a.updatedAt || 0));
  const priorQuota = quotaSnapshots.length ? Number(quotaSnapshots[0].quota.remaining) : null;
  const apiKeyFingerprint = crypto.createHash("sha256").update(apiKey).digest("hex");
  const sameApiKey = priorAvailability.apiKeyFingerprint === apiKeyFingerprint;
  const lastDiscoveryAt = Date.parse(priorAvailability.updatedAt || "");
  const fixtureDataUpdatedAt = Date.parse(database.updated_at || "");
  const fixturesChangedSinceDiscovery =
    Number.isFinite(fixtureDataUpdatedAt) &&
    (!Number.isFinite(lastDiscoveryAt) || fixtureDataUpdatedAt > lastDiscoveryAt);
  const recentlyCheckedSameKey = sameApiKey &&
    Number.isFinite(lastDiscoveryAt) &&
    Date.now() - lastDiscoveryAt < 5 * 60 * 60 * 1000 &&
    !fixturesChangedSinceDiscovery;
  console.log("API kota ve anahtar değişimi kontrol ediliyor.");

  if (priorQuota !== null && priorQuota <= 0 && (sameApiKey || !priorAvailability.apiKeyFingerprint)) {
    priorAvailability.apiKeyFingerprint = apiKeyFingerprint;
    priorAvailability.updatedAt = new Date().toISOString();
    if (quotaSnapshots[0]?.quota) priorAvailability.quota = quotaSnapshots[0].quota;
    fs.writeFileSync(availabilityPath, JSON.stringify(priorAvailability, null, 2));
    console.log("API kotası tükendi. Aynı anahtarla istekler durduruldu; yeni anahtar eklendiğinde eksikler tamamlanacak.");
    return;
  }

  if (priorQuota !== null && priorQuota <= 50 && !sameApiKey) {
    console.log("Yeni API anahtarı algılandı; eksik maçlar öncelikli tamamlanacak.");
  }

  if (recentlyCheckedSameKey && priorQuota > 0) {
    console.log("Aynı API anahtarı son 5 saat içinde kontrol edildi; ücretsiz kotayı korumak için tarama atlandı.");
    return;
  }

  const now = Date.now();
  const horizon = now + LOOKAHEAD_HOURS * 60 * 60 * 1000;

  // Başarılı pazar keşifleri yeni API anahtarlarında yeniden harcanmaz.
  const previousResults = Array.isArray(priorAvailability.results) ? priorAvailability.results : [];
  const results = [];
  const failures = [];

  let totalUpcomingFixtures = 0;
  let eligibleFixtures = 0;
  let skippedBeyondOddsWindow = 0;

  for (const league of LEAGUES) {
    try {
      const allUpcoming = database.matches
        .filter(match =>
          match.leagueSlug === league.slug &&
          !match.completed &&
          Number.isFinite(Date.parse(match.date)) &&
          Date.parse(match.date) >= now
        )
        .sort((a, b) =>
          Date.parse(a.date) - Date.parse(b.date)
        );

      totalUpcomingFixtures += allUpcoming.length;

      const fixtures = allUpcoming.filter(match =>
        Date.parse(match.date) <= horizon
      );

      skippedBeyondOddsWindow +=
        allUpcoming.length - fixtures.length;

      eligibleFixtures += fixtures.length;

      if (!fixtures.length) {
        console.log(
          `${league.slug}: Önümüzdeki ${LOOKAHEAD_HOURS} saatte maç yok.`
        );
        continue;
      }

      console.log(
        `${league.slug}: ${fixtures.length} uygun maç taranacak.`
      );

      const events = await getLeagueEvents(league, apiKey);

      for (const fixture of fixtures) {
        try {
          if (Number.isFinite(Number(latestQuota?.remaining)) &&
              Number(latestQuota.remaining) <= 0) {
            console.log("API kotası tükendi; yeni pazar isteği durduruldu.");
            break;
          }
          const event = findMatchingEvent(fixture, events);

          if (!event) {
            failures.push({
              league: league.slug,
              match: `${fixture.home} - ${fixture.away}`,
              kickoff: fixture.date,
              error: "Güncel API maç eşleşmesi bulunamadı."
            });

            console.log(
              `${fixture.home} - ${fixture.away}: Eşleşme yok.`
            );
            continue;
          }

          const cached = previousResults.find(previous =>
            previous.league === league.slug &&
            normalize(previous.home) === normalize(event.home_team) &&
            normalize(previous.away) === normalize(event.away_team) &&
            Array.isArray(previous.marketKeys) &&
            previous.marketKeys.length > 0
          );

          if (cached) {
            results.push({
              ...cached,
              match: `${event.home_team} - ${event.away_team}`,
              home: event.home_team,
              away: event.away_team,
              kickoff: event.commence_time,
              eventId: event.id
            });
            console.log(`${fixture.home} - ${fixture.away}: önceki pazar keşfi korundu (${cached.marketKeys.length} pazar).`);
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
              kickoff: fixture.date,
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
            kickoff: fixture.date,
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

      console.log(`${league.slug}: ${error.message}`);
    }
  }

  const output = {
    updatedAt: new Date().toISOString(),
    apiKeyFingerprint,
    totalUpcomingFixtures,
    eligibleFixtures,
    skippedBeyondOddsWindow,
    lookaheadHours: LOOKAHEAD_HOURS,
    testedMatches: results.length,
    failedMatches: failures.length,
    source: "The Odds API",
    quota: latestQuota,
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
  console.log(`Toplam yaklaşan maç: ${totalUpcomingFixtures}`);
  console.log(`48 saatlik tarama adayı: ${eligibleFixtures}`);
  console.log(`İleri tarih nedeniyle atlanan: ${skippedBeyondOddsWindow}`);
  console.log(`Başarılı tarama: ${results.length}`);
  console.log(`Gerçek tarama hatası: ${failures.length}`);
  console.log(`Kalan API kotası: ${latestQuota?.remaining ?? "Bilinmiyor"}`);
  console.log("Çıktı: data/market-availability.json");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
