const fs = require("node:fs");

function read(file) {
  if (!fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
const latest = read("data/latest.json");
const availability = read("data/market-availability.json");
const odds = read("data/market-odds.json");
const providerHealth = read("data/provider-health.json");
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
const archive = read("data/match-archive.json");
const archiveMatches = archive.matches || [];
const archiveWithStats = archiveMatches.filter(match => match.statistics?.available === true);
const archiveWithoutStats = archiveMatches.filter(match => match.statistics?.available !== true);
const archiveByLeague = {};
for (const match of archiveMatches) {
  const slug = match.leagueSlug || "unknown";
  if (!archiveByLeague[slug]) archiveByLeague[slug] = { total: 0, withStats: 0, withoutStats: 0 };
  archiveByLeague[slug].total++;
  if (match.statistics?.available === true) archiveByLeague[slug].withStats++;
  else archiveByLeague[slug].withoutStats++;
}
const statsHistory = latest.stats_history || {};
const statsMetricFields = {
  halfTimeScore: ["ht_home", "ht_away"],
  shots: ["home_shots", "away_shots"],
  shotsOnTarget: ["home_target", "away_target"],
  fouls: ["home_fouls", "away_fouls"],
  corners: ["home_corners", "away_corners"],
  yellowCards: ["home_yellow", "away_yellow"],
  redCards: ["home_red", "away_red"]
};
const summarizeStatsRows = rows => {
  const validRows = Array.isArray(rows) ? rows : [];
  const metrics = {};
  for (const [metric, fields] of Object.entries(statsMetricFields)) {
    const available = validRows.filter(row =>
      fields.every(field => row[field] !== null && row[field] !== undefined && row[field] !== "")
    ).length;
    metrics[metric] = {
      available,
      missing: validRows.length - available,
      coveragePercent: validRows.length
        ? Number((available * 100 / validRows.length).toFixed(2))
        : 0
    };
  }
  const rowsWithAnyMatchStats = validRows.filter(row =>
    Object.values(statsMetricFields).some(fields =>
      fields.every(field => row[field] !== null && row[field] !== undefined && row[field] !== "")
    )
  ).length;
  return {
    total: validRows.length,
    rowsWithAnyMatchStats,
    rowsWithAnyMatchStatsPercent: validRows.length
      ? Number((rowsWithAnyMatchStats * 100 / validRows.length).toFixed(2))
      : 0,
    metrics
  };
};
const statsHistoryByLeague = Object.fromEntries(
  Object.entries(statsHistory).map(([slug, rows]) => [slug, summarizeStatsRows(rows)])
);
const allStatsHistoryRows = Object.values(statsHistory).flatMap(rows =>
  Array.isArray(rows) ? rows : []
);
const statsHistoryCoverage = {
  totalRows: allStatsHistoryRows.length,
  leaguesWithHistory: Object.values(statsHistory).filter(rows => Array.isArray(rows) && rows.length).length,
  byMetric: summarizeStatsRows(allStatsHistoryRows).metrics,
  byLeague: statsHistoryByLeague
};

const archiveKeys = archiveMatches.map(match => [match.leagueSlug || "", String(match.home || "").toLowerCase(), String(match.away || "").toLowerCase(), String(match.date || "").slice(0,10)].join("|"));
const archiveDuplicates = archiveKeys.length - new Set(archiveKeys).size;
const archiveDates = archiveMatches.map(match => Date.parse(match.date)).filter(Number.isFinite);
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
const providerCoverage = {};
for (const row of oddsResults) {
  const provider = row.sourceProvider || "Bilinmeyen";
  const slug = row.league || "unknown";
  if (!providerCoverage[provider]) providerCoverage[provider] = { records: 0, byLeague: {} };
  providerCoverage[provider].records++;
  providerCoverage[provider].byLeague[slug] = (providerCoverage[provider].byLeague[slug] || 0) + 1;
}
const leagueCoverage = Object.fromEntries(leagues.map(league => {
  const slug = league.slug;
  const leagueFixtures = fixtures.filter(match => match.leagueSlug === slug);
  const leagueOdds = oddsResults.filter(row => row.league === slug);
  const historyRows = Array.isArray(statsHistory[slug]) ? statsHistory[slug] : [];
  const providers = {};
  for (const row of leagueOdds) {
    const provider = row.sourceProvider || "Bilinmeyen";
    providers[provider] = (providers[provider] || 0) + 1;
  }
  return [slug, {
    country: league.country,
    name: league.name,
    fixturesNext30Days: leagueFixtures.length,
    oddsRecords: leagueOdds.length,
    oddsProviders: providers,
    historicalMatches: historyRows.length,
    status: {
      fixtures: leagueFixtures.length ? "available" : "no_fixture_in_30d",
      odds: leagueOdds.length ? "available" : "missing",
      history: historyRows.length ? "available" : "missing"
    }
  }];
}));
const report = {
  generatedAt: new Date().toISOString(),
  leaguesConfigured: leagues.filter(x => x.enabled !== false).length,
  fixturesNext30Days: fixtures.length,
  fixturesNext72Hours: fixtures72.length,
  leaguesWithFixturesNext30Days: Object.keys(fixtureCounts).length,
  leaguesWithoutFixturesNext30Days: leagues.filter(x => x.enabled !== false && !fixtureCounts[x.slug]).map(x => ({ slug:x.slug, name:x.name })),
  fixturesByLeague: fixtureCounts,
  leagueCoverage,
  oddsProviderCoverage: providerCoverage,
  providerHealth: providerHealth.providers || {},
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
  statsHistoryCoverage,
  archive: {
    total: archiveMatches.length,
    withStatistics: archiveWithStats.length,
    withoutStatistics: archiveWithoutStats.length,
    statisticsCoveragePercent: archiveMatches.length ? Number((archiveWithStats.length * 100 / archiveMatches.length).toFixed(2)) : 0,
    duplicateKeys: archiveDuplicates,
    firstMatchDate: archiveDates.length ? new Date(Math.min(...archiveDates)).toISOString() : null,
    lastMatchDate: archiveDates.length ? new Date(Math.max(...archiveDates)).toISOString() : null,
    byLeague: archiveByLeague
  }
};
console.log("TAHMİNSEL VERİ KAPSAM RAPORU");
console.log(JSON.stringify(report, null, 2));
