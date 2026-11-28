
const fs = require("node:fs");
const path = require("node:path");

const BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const CATALOG = "https://sports.core.api.espn.com/v2/sports/soccer/leagues?limit=500";

const DAYS_BACK = 30;
const DAYS_AHEAD = 7;
const CONCURRENCY = 8;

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
      event_id: String(event.id),
      league: data.leagues?.[0]?.name || league.name,
      league_slug: league.slug,
      home: home.team?.displayName || home.team?.name || "",
      away: away.team?.displayName || away.team?.name || "",
      home_team_id: home.team?.id || null,
      away_team_id: away.team?.id || null,
      date: event.date || "",
      status: statusType.description || "",
      completed,
      home_score: homeScore,
      away_score: awayScore,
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

  console.log(`Toplam istek: ${tasks.length}`);

  const { results, failures } = await runPool(
    tasks,
    task => getMatches(task.league, task.date)
  );

  const uniqueMatches = [
    ...new Map(results.map(match => [match.id, match])).values()
  ].sort((a, b) => a.date.localeCompare(b.date));

  const completedMatches = uniqueMatches.filter(
    match =>
      match.completed &&
      match.home_score !== null &&
      match.away_score !== null
  );

  const output = {
    updated_at: new Date().toISOString(),
    source: "ESPN public soccer API",
    discovered_leagues: leagues.length,
    days_back: DAYS_BACK,
    days_ahead: DAYS_AHEAD,
    requests_total: tasks.length,
    requests_failed: failures.length,
    matches_count: uniqueMatches.length,
    completed_matches_count: completedMatches.length,
    matches_with_scores_count: completedMatches.length,
    matches: uniqueMatches
  };

  const file = path.join(process.cwd(), "data", "latest.json");

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(output, null, 2));

  console.log(`Başarılı istek: ${tasks.length - failures.length}`);
  console.log(`Başarısız istek: ${failures.length}`);
  console.log(`Toplam maç: ${uniqueMatches.length}`);
  console.log(`Skorlu tamamlanmış maç: ${completedMatches.length}`);

  if (failures.length) {
    console.log("İlk hata örnekleri:", failures.slice(0, 10));
  }
}

main().catch(error => {
  console.error("Tahminsel hata:", error);
  process.exit(1);
});
