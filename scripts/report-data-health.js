const fs = require("node:fs");

function read(file) {
  if (!fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
const latest = read("data/latest.json");
const availability = read("data/market-availability.json");
const odds = read("data/market-odds.json");
const leagues = read("data/leagues.json").leagues || [];
const now = Date.now();
const in30 = now + 30 * 86400000;
const in72 = now + 72 * 3600000;
const fixtures = (latest.matches || []).filter(m =>
  !m.completed && Number.isFinite(Date.parse(m.date)) &&
  Date.parse(m.date) >= now && Date.parse(m.date) <= in30
);
const fixtures72 = fixtures.filter(m => Date.parse(m.date) <= in72);
const fixtureCounts = {};
for (const match of fixtures) fixtureCounts[match.leagueSlug] = (fixtureCounts[match.leagueSlug] || 0) + 1;
const oddsResults = odds.results || [];
const oddsFailures = odds.failures || [];
const marketResults = availability.results || [];
const marketFailures = availability.failures || [];
const oddsKey = row => [
  row.league || "",
  String(row.home || "").toLowerCase().replace(/[^a-z0-9]/g, ""),
  String(row.away || "").toLowerCase().replace(/[^a-z0-9]/g, "")
].join("|");
const oddsSet = new Set(oddsResults.map(oddsKey));
const marketSet = new Set(marketResults.map(oddsKey));
const oddsFor72 = fixtures72.filter(m => {
  const key = [m.leagueSlug || "", String(m.home || "").toLowerCase().replace(/[^a-z0-9]/g, ""), String(m.away || "").toLowerCase().replace(/[^a-z0-9]/g, "")].join("|");
  return oddsSet.has(key);
});
const report = {
  generatedAt: new Date().toISOString(),
  leaguesConfigured: leagues.filter(x => x.enabled !== false).length,
  fixturesNext30Days: fixtures.length,
  fixturesNext72Hours: fixtures72.length,
  leaguesWithFixturesNext30Days: Object.keys(fixtureCounts).length,
  leaguesWithoutFixturesNext30Days: leagues.filter(x => x.enabled !== false && !fixtureCounts[x.slug]).map(x => ({ slug:x.slug, name:x.name })),
  fixturesByLeague: fixtureCounts,
  fixtureSource: latest.fixture_sources || null,
  marketDiscovery: {
    updatedAt: availability.updatedAt,
    eligible72h: availability.eligibleFixtures,
    found: marketResults.length,
    failed: marketFailures.length,
    failedDetails: marketFailures.map(x => ({ league:x.league, match:x.match, error:x.error }))
  },
  actualOdds: {
    updatedAt: odds.updatedAt,
    records: oddsResults.length,
    pending: oddsFailures.length,
    recordsMatchedTo72hFixtures: oddsFor72.length,
    quotaRemaining: odds.quota?.remaining ?? availability.quota?.remaining ?? null,
    pendingDetails: oddsFailures.map(x => ({ league:x.league, match:x.match, error:x.error }))
  },
  archivedMatches: (read("data/match-archive.json").matches || []).length
};
console.log("TAHMİNSEL VERİ KAPSAM RAPORU");
console.log(JSON.stringify(report, null, 2));
