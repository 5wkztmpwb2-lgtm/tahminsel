
const fs = require("node:fs");
const path = require("node:path");

const BASE =
  "https://site.api.espn.com/apis/site/v2/sports/soccer";

const CATALOG =
  "https://sports.core.api.espn.com/v2/sports/soccer/leagues?limit=500";

const DAYS_AHEAD = 7;
const CONCURRENCY = 6;

async function getJSON(url) {
  let lastError;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "Tahminsel/5.0" },
        signal: AbortSignal.timeout(20000)
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      lastError = error;
      await new Promise(resolve =>
        setTimeout(resolve, 1000 * (attempt + 1))
      );
    }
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

async function discoverLeagues() {
  const catalog = await getJSON(CATALOG);
  const items = catalog.items || [];

  const leagues = items
    .map(item => ({
      slug: getSlug(item),
      name: item.name || item.abbreviation || getSlug(item)
    }))
    .filter(item => item.slug);

  if (!leagues.length) {
    throw new Error("ESPN lig kataloğu okunamadı.");
  }

  return leagues;
}

async function getMatches(league, dates) {
  const url =
    `${BASE}/${encodeURIComponent(league.slug)}` +
    `/scoreboard?dates=${dates}`;

  const data = await getJSON(url);

  return (data.events || []).map(event => {
    const competition = event.competitions?.[0];
    const competitors = competition?.competitors || [];

    const home = competitors.find(
      team => team.homeAway === "home"
    );

    const away = competitors.find(
      team => team.homeAway === "away"
    );

    if (!home || !away) return null;

    return {
      id: `${league.slug}-${event.id}`,
      league: data.leagues?.[0]?.name || league.name,
      home: home.team?.displayName || home.team?.name || "",
      away: away.team?.displayName || away.team?.name || "",
      date: event.date || "",
      status: event.status?.type?.description || "",
      markets: []
    };
  }).filter(match => match.home && match.away);
}

async function runPool(items, worker) {
  const results = [];
  let index = 0;

  async function runWorker() {
    while (index < items.length) {
      const current = items[index++];
      try {
        results.push(...await worker(current));
      } catch (error) {
        console.log(
          `Atlandı: ${current.name} (${error.message})`
        );
      }
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(CONCURRENCY, items.length) },
      () => runWorker()
    )
  );

  return results;
}

async function main() {
  console.log("Lig kataloğu taranıyor...");

  const leagues = await discoverLeagues();

  console.log(`Bulunan lig sayısı: ${leagues.length}`);

  const start = new Date();
  const end = new Date();

  end.setUTCDate(end.getUTCDate() + DAYS_AHEAD);

  const dates = `${dateCode(start)}-${dateCode(end)}`;

  console.log("Fikstürler alınıyor...");

  const matches = await runPool(
    leagues,
    league => getMatches(league, dates)
  );

  const uniqueMatches = [
    ...new Map(
      matches.map(match => [match.id, match])
    ).values()
  ].sort((a, b) => a.date.localeCompare(b.date));

  const output = {
    updated_at: new Date().toISOString(),
    source: "ESPN public soccer API",
    discovered_leagues: leagues.length,
    matches_count: uniqueMatches.length,
    matches: uniqueMatches
  };

  const file = path.join(
    process.cwd(),
    "data",
    "latest.json"
  );

  fs.mkdirSync(path.dirname(file), { recursive: true });

  fs.writeFileSync(
    file,
    JSON.stringify(output, null, 2)
  );

  console.log(`Tamamlandı: ${uniqueMatches.length} maç`);
}

main().catch(error => {
  console.error("Tahminsel veri güncelleme hatası:", error);
  process.exit(1);
});
