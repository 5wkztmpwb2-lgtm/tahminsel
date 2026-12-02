"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ROOT = process.cwd();
const DATA = path.join(ROOT, "data");
const LATEST_FILE = path.join(DATA, "latest.json");
const ARCHIVE_FILE = path.join(DATA, "match-archive.json");
const OUTPUT_FILE = path.join(DATA, "match-features.json");

function readJSON(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function number(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(String(value).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function dateValue(value) {
  if (!value) return NaN;
  const raw = String(value).trim();

  // Parse DD/MM/YY explicitly before Date.parse (which is locale-dependent).
  const dayFirst = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
  if (dayFirst) {
    let year = Number(dayFirst[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    return Date.UTC(year, Number(dayFirst[2]) - 1, Number(dayFirst[1]), 12);
  }

  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : NaN;
}

function normalizeTeam(value) {
  const name = String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");
  const aliases = {
    liverpoolfc: "liverpool", barrowafc: "barrow", falkirkfc: "falkirk",
    dundeefc: "dundee", stlouiscity: "stlouiscitysc", houstondynamo: "houstondynamofc",
    sgdynamodresden: "dynamodresden", redbullsalzburg: "fcredbullsalzburg",
    almerecityfc: "almerecity", jongazalkmaar: "jongaz", usboulognecotedopale: "usboulogne",
    dijon: "dijonfco", sochaux: "fcsochaux", annecyfc: "annecy", stadelavallois: "laval",
    sctelstar: "telstar", athleticopr: "athleticoparanaense",
    kaagentreserveu23: "kaagentu23", ksclokeren: "lokeren"
  };
  return aliases[name] || name;
}

function metricRow(row) {
  const hg = number(row.ft_home);
  const ag = number(row.ft_away);
  const hh = number(row.ht_home);
  const ah = number(row.ht_away);
  const hc = number(row.home_corners);
  const ac = number(row.away_corners);
  const hc1 = number(row.home_corners_1h);
  const ac1 = number(row.away_corners_1h);
  const hc2 = number(row.home_corners_2h);
  const ac2 = number(row.away_corners_2h);
  const ho = number(row.home_offsides);
  const ao = number(row.away_offsides);
  const hti = number(row.home_throw_ins);
  const ati = number(row.away_throw_ins);
  const hgk = number(row.home_goal_kicks);
  const agk = number(row.away_goal_kicks);
  return {
    dateMs: dateValue(row.date),
    home: normalizeTeam(row.home),
    away: normalizeTeam(row.away),
    homeName: row.home,
    awayName: row.away,
    homeGoals: hg,
    awayGoals: ag,
    homeHT: hh,
    awayHT: ah,
    homeCorners: hc,
    awayCorners: ac,
    homeCorners1H: hc1,
    awayCorners1H: ac1,
    homeCorners2H: hc2,
    awayCorners2H: ac2,
    homeShots: number(row.home_shots),
    awayShots: number(row.away_shots),
    homeTarget: number(row.home_target),
    awayTarget: number(row.away_target),
    homeFouls: number(row.home_fouls),
    awayFouls: number(row.away_fouls),
    homeYellow: number(row.home_yellow),
    awayYellow: number(row.away_yellow),
    homeRed: number(row.home_red),
    awayRed: number(row.away_red),
    homeOffsides: ho,
    awayOffsides: ao,
    homeThrowIns: hti,
    awayThrowIns: ati,
    homeGoalKicks: hgk,
    awayGoalKicks: agk
  };
}

function toTeamRecord(match, isHome) {
  const gf = isHome ? match.homeGoals : match.awayGoals;
  const ga = isHome ? match.awayGoals : match.homeGoals;
  const htFor = isHome ? match.homeHT : match.awayHT;
  const htAgainst = isHome ? match.awayHT : match.homeHT;
  const cornersFor = isHome ? match.homeCorners : match.awayCorners;
  const cornersAgainst = isHome ? match.awayCorners : match.homeCorners;
  const corners1For = isHome ? match.homeCorners1H : match.awayCorners1H;
  const corners1Against = isHome ? match.awayCorners1H : match.homeCorners1H;
  const corners2For = isHome ? match.homeCorners2H : match.awayCorners2H;
  const corners2Against = isHome ? match.awayCorners2H : match.homeCorners2H;
  const shotsFor = isHome ? match.homeShots : match.awayShots;
  const shotsAgainst = isHome ? match.awayShots : match.homeShots;
  const targetFor = isHome ? match.homeTarget : match.awayTarget;
  const targetAgainst = isHome ? match.awayTarget : match.homeTarget;
  const foulsFor = isHome ? match.homeFouls : match.awayFouls;
  const foulsAgainst = isHome ? match.awayFouls : match.homeFouls;
  const yellow = isHome ? match.homeYellow : match.awayYellow;
  const red = isHome ? match.homeRed : match.awayRed;
  const offsidesFor = isHome ? match.homeOffsides : match.awayOffsides;
  const offsidesAgainst = isHome ? match.awayOffsides : match.homeOffsides;
  const throwInsFor = isHome ? match.homeThrowIns : match.awayThrowIns;
  const throwInsAgainst = isHome ? match.awayThrowIns : match.homeThrowIns;
  const goalKicksFor = isHome ? match.homeGoalKicks : match.awayGoalKicks;
  const goalKicksAgainst = isHome ? match.awayGoalKicks : match.homeGoalKicks;

  return {
    dateMs: match.dateMs,
    venue: isHome ? "home" : "away",
    gf, ga,
    htFor, htAgainst,
    secondFor: gf !== null && htFor !== null ? gf - htFor : null,
    secondAgainst: ga !== null && htAgainst !== null ? ga - htAgainst : null,
    cornersFor, cornersAgainst,
    corners1For, corners1Against,
    corners2For, corners2Against,
    shotsFor, shotsAgainst, targetFor, targetAgainst,
    foulsFor, foulsAgainst, yellow, red,
    yellowAgainst: isHome ? match.awayYellow : match.homeYellow,
    redAgainst: isHome ? match.awayRed : match.homeRed,
    offsidesFor, offsidesAgainst, throwInsFor, throwInsAgainst,
    goalKicksFor, goalKicksAgainst,
    points: gf === null || ga === null ? null : gf > ga ? 3 : gf === ga ? 1 : 0,
    win: gf !== null && ga !== null ? gf > ga : null,
    draw: gf !== null && ga !== null ? gf === ga : null,
    loss: gf !== null && ga !== null ? gf < ga : null,
    btts: gf !== null && ga !== null ? gf > 0 && ga > 0 : null,
    btts1H: htFor !== null && htAgainst !== null ? htFor > 0 && htAgainst > 0 : null,
    btts2H: gf !== null && ga !== null && htFor !== null && htAgainst !== null
      ? gf - htFor > 0 && ga - htAgainst > 0 : null,
    scored: gf !== null ? gf > 0 : null,
    failedToScore: gf !== null ? gf === 0 : null,
    cleanSheet: ga !== null ? ga === 0 : null,
    firstHalfOver05: htFor !== null && htAgainst !== null ? htFor + htAgainst > 0 : null,
    secondHalfOver05: gf !== null && ga !== null && htFor !== null && htAgainst !== null
      ? (gf - htFor) + (ga - htAgainst) > 0 : null,
    totalGoals: gf !== null && ga !== null ? gf + ga : null,
    totalCorners: cornersFor !== null && cornersAgainst !== null ? cornersFor + cornersAgainst : null,
    over15: gf !== null && ga !== null ? gf + ga > 1.5 : null,
    over25: gf !== null && ga !== null ? gf + ga > 2.5 : null,
    over35: gf !== null && ga !== null ? gf + ga > 3.5 : null,
    over45: gf !== null && ga !== null ? gf + ga > 4.5 : null,
    over55: gf !== null && ga !== null ? gf + ga > 5.5 : null,
    cornersOver75: cornersFor !== null && cornersAgainst !== null ? cornersFor + cornersAgainst > 7.5 : null,
    cornersOver85: cornersFor !== null && cornersAgainst !== null ? cornersFor + cornersAgainst > 8.5 : null
  };
}

const AVERAGE_FIELDS = [
  "gf", "ga", "htFor", "htAgainst", "secondFor", "secondAgainst",
  "cornersFor", "cornersAgainst", "corners1For", "corners1Against",
  "corners2For", "corners2Against", "shotsFor", "shotsAgainst",
  "targetFor", "targetAgainst", "foulsFor", "foulsAgainst",
  "yellow", "red", "yellowAgainst", "redAgainst",
  "offsidesFor", "offsidesAgainst", "throwInsFor", "throwInsAgainst",
  "goalKicksFor", "goalKicksAgainst",
  "totalGoals", "totalCorners"
];
const RATE_FIELDS = [
  "win", "draw", "loss", "btts", "btts1H", "btts2H",
  "scored", "failedToScore", "cleanSheet", "firstHalfOver05", "secondHalfOver05",
  "over15", "over25", "over35", "over45", "over55", "cornersOver75", "cornersOver85"
];

function average(values) {
  const valid = values.filter(value => typeof value === "number" && Number.isFinite(value));
  if (!valid.length) return null;
  return Number((valid.reduce((sum, value) => sum + value, 0) / valid.length).toFixed(3));
}

function rate(values) {
  const valid = values.filter(value => typeof value === "boolean");
  if (!valid.length) return null;
  return Number((valid.filter(Boolean).length * 100 / valid.length).toFixed(1));
}

function summarize(records, sampleSize) {
  const selected = records.slice(0, sampleSize);
  const averages = {};
  const rates = {};
  for (const field of AVERAGE_FIELDS) averages[field] = average(selected.map(row => row[field]));
  for (const field of RATE_FIELDS) rates[field] = rate(selected.map(row => row[field]));
  const points = selected.map(row => row.points).filter(value => value !== null);
  const coverage = Object.fromEntries(AVERAGE_FIELDS.map(field => [
    field,
    selected.filter(row => row[field] !== null).length
  ]));
  return {
    matches: selected.length,
    averagePoints: average(points),
    averages,
    rates,
    coverage,
    goalCoverage: selected.length ? Number((Math.min(
      ...["gf", "ga", "htFor", "htAgainst", "secondFor", "secondAgainst"]
        .map(field => selected.filter(row => row[field] !== null).length)
    ) / selected.length).toFixed(2)) : 0,
    statisticsCoverage: selected.length ? Number((
      AVERAGE_FIELDS.reduce((sum, field) =>
        sum + selected.filter(row => row[field] !== null).length, 0
      ) / (selected.length * AVERAGE_FIELDS.length)
    ).toFixed(2)) : 0
  };
}

function buildTeamIndex(history) {
  const index = new Map();
  for (const sourceRow of history) {
    const row = metricRow(sourceRow);
    if (!Number.isFinite(row.dateMs) || !row.home || !row.away ||
        row.homeGoals === null || row.awayGoals === null) continue;
    for (const [team, isHome] of [[row.home, true], [row.away, false]]) {
      if (!index.has(team)) index.set(team, []);
      index.get(team).push(toTeamRecord(row, isHome));
    }
  }
  for (const records of index.values()) records.sort((a, b) => b.dateMs - a.dateMs);
  return index;
}

function teamProfile(index, teamName, kickoffMs, venue) {
  const all = (index.get(normalizeTeam(teamName)) || [])
    .filter(row => row.dateMs < kickoffMs);
  const selectedVenue = venue ? all.filter(row => row.venue === venue) : all;
  return {
    last5: summarize(all, 5),
    last10: summarize(all, 10),
    last15: summarize(all, 15),
    venueLast10: summarize(selectedVenue, 10),
    lastMatchDate: all.length ? new Date(all[0].dateMs).toISOString() : null,
    totalHistoricalMatches: all.length
  };
}

function buildEloRating(rows, kickoffMs, homeTeam, awayTeam) {
  const matches = rows.map(metricRow)
    .filter(row => row.dateMs < kickoffMs && row.homeGoals !== null && row.awayGoals !== null)
    .sort((a, b) => a.dateMs - b.dateMs);
  const ratings = new Map();
  const counts = new Map();
  const getRating = team => ratings.has(team) ? ratings.get(team) : 1500;
  for (const match of matches) {
    const home = match.home;
    const away = match.away;
    const homeRating = getRating(home);
    const awayRating = getRating(away);
    const expectedHome = 1 / (1 + Math.pow(10, (awayRating - (homeRating + 60)) / 400));
    const actualHome = match.homeGoals > match.awayGoals ? 1 : match.homeGoals === match.awayGoals ? 0.5 : 0;
    const goalDifference = Math.abs(match.homeGoals - match.awayGoals);
    const marginMultiplier = goalDifference
      ? Math.log(goalDifference + 1) * (2.2 / (2.2 + 0.001 * Math.abs(homeRating - awayRating)))
      : 1;
    const change = 24 * marginMultiplier * (actualHome - expectedHome);
    ratings.set(home, homeRating + change);
    ratings.set(away, awayRating - change);
    counts.set(home, (counts.get(home) || 0) + 1);
    counts.set(away, (counts.get(away) || 0) + 1);
  }
  const homeKey = normalizeTeam(homeTeam);
  const awayKey = normalizeTeam(awayTeam);
  const homeId = [...ratings.keys()].find(team => team === homeKey) || homeKey;
  const awayId = [...ratings.keys()].find(team => team === awayKey) || awayKey;
  const homeRating = getRating(homeId);
  const awayRating = getRating(awayId);
  const adjustedDifference = homeRating + 60 - awayRating;
  return {
    homeRating: Number(homeRating.toFixed(1)),
    awayRating: Number(awayRating.toFixed(1)),
    homeAdvantagePoints: 60,
    adjustedDifference: Number(adjustedDifference.toFixed(1)),
    expectedHomeScore: Number((1 / (1 + Math.pow(10, -adjustedDifference / 400))).toFixed(4)),
    homeSamples: counts.get(homeId) || 0,
    awaySamples: counts.get(awayId) || 0,
    historicalMatches: matches.length
  };
}

function buildLeagueBaseline(rows, kickoffMs) {
  const matches = rows.map(metricRow).filter(row =>
    row.dateMs < kickoffMs && row.homeGoals !== null && row.awayGoals !== null
  );
  const totalGoals = matches.map(row => row.homeGoals + row.awayGoals);
  const firstHalfGoals = matches
    .filter(row => row.homeHT !== null && row.awayHT !== null)
    .map(row => row.homeHT + row.awayHT);
  const secondHalfGoals = matches
    .filter(row => row.homeHT !== null && row.awayHT !== null)
    .map(row => (row.homeGoals - row.homeHT) + (row.awayGoals - row.awayHT));
  const totalCorners = matches
    .filter(row => row.homeCorners !== null && row.awayCorners !== null)
    .map(row => row.homeCorners + row.awayCorners);
  const rateOf = values => {
    const valid = values.filter(value => typeof value === "boolean");
    return valid.length
      ? Number((valid.filter(Boolean).length * 100 / valid.length).toFixed(1))
      : null;
  };
  return {
    matches: matches.length,
    averages: {
      homeGoals: average(matches.map(row => row.homeGoals)),
      awayGoals: average(matches.map(row => row.awayGoals)),
      totalGoals: average(totalGoals),
      firstHalfGoals: average(firstHalfGoals),
      secondHalfGoals: average(secondHalfGoals),
      totalCorners: average(totalCorners),
      totalCornersFirstHalf: average(matches
        .filter(row => row.homeCorners1H !== null && row.awayCorners1H !== null)
        .map(row => row.homeCorners1H + row.awayCorners1H)),
      totalCornersSecondHalf: average(matches
        .filter(row => row.homeCorners2H !== null && row.awayCorners2H !== null)
        .map(row => row.homeCorners2H + row.awayCorners2H)),
      totalShots: average(matches
        .filter(row => row.homeShots !== null && row.awayShots !== null)
        .map(row => row.homeShots + row.awayShots)),
      totalShotsOnTarget: average(matches
        .filter(row => row.homeTarget !== null && row.awayTarget !== null)
        .map(row => row.homeTarget + row.awayTarget)),
      totalFouls: average(matches
        .filter(row => row.homeFouls !== null && row.awayFouls !== null)
        .map(row => row.homeFouls + row.awayFouls)),
      totalYellowCards: average(matches
        .filter(row => row.homeYellow !== null && row.awayYellow !== null)
        .map(row => row.homeYellow + row.awayYellow)),
      totalRedCards: average(matches
        .filter(row => row.homeRed !== null && row.awayRed !== null)
        .map(row => row.homeRed + row.awayRed)),
      totalOffsides: average(matches
        .filter(row => row.homeOffsides !== null && row.awayOffsides !== null)
        .map(row => row.homeOffsides + row.awayOffsides)),
      totalThrowIns: average(matches
        .filter(row => row.homeThrowIns !== null && row.awayThrowIns !== null)
        .map(row => row.homeThrowIns + row.awayThrowIns)),
      totalGoalKicks: average(matches
        .filter(row => row.homeGoalKicks !== null && row.awayGoalKicks !== null)
        .map(row => row.homeGoalKicks + row.awayGoalKicks))
    },
    rates: {
      btts: rateOf(matches.map(row => row.homeGoals > 0 && row.awayGoals > 0)),
      btts1H: rateOf(matches.map(row =>
        row.homeHT !== null && row.awayHT !== null && row.homeHT > 0 && row.awayHT > 0
      )),
      btts2H: rateOf(matches.map(row =>
        row.homeHT !== null && row.awayHT !== null &&
        row.homeGoals - row.homeHT > 0 && row.awayGoals - row.awayHT > 0
      )),
      over15: rateOf(totalGoals.map(value => value > 1.5)),
      over25: rateOf(totalGoals.map(value => value > 2.5)),
      over35: rateOf(totalGoals.map(value => value > 3.5))
    }
  };
}

function buildFeatures(latest, archive) {
  const historyByLeague = latest.stats_history || {};
  const fixtures = (latest.matches || []).filter(match =>
    !match.completed && match.home && match.away && Number.isFinite(dateValue(match.date))
  );
  const result = {};
  const coverage = {};
  for (const match of fixtures) {
    const leagueHistory = Array.isArray(historyByLeague[match.leagueSlug])
      ? historyByLeague[match.leagueSlug] : [];
    const archiveRows = (archive.matches || []).filter(item =>
      item.leagueSlug === match.leagueSlug && item.completed &&
      item.home && item.away && item.homeScore !== null && item.awayScore !== null
    ).map(item => {
      const teams = item.statistics?.teamStatistics || [];
      const homeStats = teams.find(team => normalizeTeam(team.team) === normalizeTeam(item.home));
      const awayStats = teams.find(team => normalizeTeam(team.team) === normalizeTeam(item.away));
      const statValue = (team, ...names) => {
        const stat = (team?.statistics || []).find(value => names.includes(value.name));
        return stat ? number(stat.displayValue ?? stat.value) : null;
      };
      return {
        date: item.date,
        home: item.home,
        away: item.away,
        ft_home: item.homeScore,
        ft_away: item.awayScore,
        ht_home: item.halfTimeHomeScore ?? item.htHomeScore ?? null,
        ht_away: item.halfTimeAwayScore ?? item.htAwayScore ?? null,
        home_shots: statValue(homeStats, "totalShots"),
        away_shots: statValue(awayStats, "totalShots"),
        home_target: statValue(homeStats, "shotsOnTarget"),
        away_target: statValue(awayStats, "shotsOnTarget"),
        home_fouls: statValue(homeStats, "foulsCommitted"),
        away_fouls: statValue(awayStats, "foulsCommitted"),
        home_corners: statValue(homeStats, "wonCorners"),
        away_corners: statValue(awayStats, "wonCorners"),
        home_yellow: statValue(homeStats, "yellowCards"),
        away_yellow: statValue(awayStats, "yellowCards"),
        home_red: statValue(homeStats, "redCards"),
        away_red: statValue(awayStats, "redCards"),
        home_offsides: statValue(homeStats, "offsides", "totalOffsides"),
        away_offsides: statValue(awayStats, "offsides", "totalOffsides"),
        home_throw_ins: statValue(homeStats, "throwIns", "totalThrowIns"),
        away_throw_ins: statValue(awayStats, "throwIns", "totalThrowIns"),
        home_goal_kicks: statValue(homeStats, "goalKicks", "totalGoalKicks"),
        away_goal_kicks: statValue(awayStats, "goalKicks", "totalGoalKicks")
      };
    });
    const mergedHistory = [...leagueHistory, ...archiveRows];
    const dedupe = new Map();
    for (const row of mergedHistory) {
      const key = [
        String(row.date || "").slice(0, 10),
        normalizeTeam(row.home),
        normalizeTeam(row.away)
      ].join("|");
      if (!dedupe.has(key)) dedupe.set(key, row);
      else {
        const old = dedupe.get(key);
        if (number(old.home_corners) === null && number(row.home_corners) !== null) dedupe.set(key, row);
      }
    }
    const teamIndex = buildTeamIndex([...dedupe.values()]);
    const kickoffMs = dateValue(match.date);
    const home = teamProfile(teamIndex, match.home, kickoffMs, "home");
    const away = teamProfile(teamIndex, match.away, kickoffMs, "away");
    const h2h = [...dedupe.values()]
      .map(metricRow)
      .filter(row => row.dateMs < kickoffMs &&
        ((row.home === normalizeTeam(match.home) && row.away === normalizeTeam(match.away)) ||
         (row.home === normalizeTeam(match.away) && row.away === normalizeTeam(match.home))))
      .sort((a, b) => b.dateMs - a.dateMs)
      .slice(0, 10)
      .map(row => ({
        date: new Date(row.dateMs).toISOString(),
        home: row.homeName,
        away: row.awayName,
        homeGoals: row.homeGoals,
        awayGoals: row.awayGoals
      }));
    result[String(match.id)] = {
      matchId: String(match.id),
      leagueSlug: match.leagueSlug,
      kickoff: match.date,
      homeTeam: match.home,
      awayTeam: match.away,
      calculatedAt: new Date().toISOString(),
      source: "Tahminsel historical match feature engine",
      dataCutoff: new Date(kickoffMs).toISOString(),
      home,
      away,
      leagueBaseline: buildLeagueBaseline([...dedupe.values()], kickoffMs),
      elo: buildEloRating([...dedupe.values()], kickoffMs, match.home, match.away),
      headToHead: h2h,
      dataQuality: {
        homeHistoricalMatches: home.totalHistoricalMatches,
        awayHistoricalMatches: away.totalHistoricalMatches,
        homeHomeMatches: home.venueLast10.matches,
        awayAwayMatches: away.venueLast10.matches,
        leagueHistoryRows: dedupe.size,
        historicalDataAvailable: home.totalHistoricalMatches > 0 && away.totalHistoricalMatches > 0
      }
    };
    coverage[match.leagueSlug] = (coverage[match.leagueSlug] || 0) + 1;
  }
  return {
    generatedAt: new Date().toISOString(),
    engineVersion: "1.6.0-elo-strength",
    fixtureCount: fixtures.length,
    leagues: Object.keys(coverage).length,
    fixturesByLeague: coverage,
    features: result
  };
}

function run() {
  const latest = readJSON(LATEST_FILE, {});
  const archive = readJSON(ARCHIVE_FILE, { matches: [] });
  const output = buildFeatures(latest, archive);
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2), "utf8");
  console.log("TAHMİNSEL İSTATİSTİK ÖZELLİK MOTORU");
  console.log(JSON.stringify({
    generatedAt: output.generatedAt,
    engineVersion: output.engineVersion,
    upcomingFixtures: output.fixtureCount,
    leagues: output.leagues,
    fixturesByLeague: output.fixturesByLeague,
    output: "data/match-features.json"
  }, null, 2));
  return output;
}

if (require.main === module) run();

module.exports = {
  dateValue,
  normalizeTeam,
  metricRow,
  toTeamRecord,
  summarize,
  buildTeamIndex,
  teamProfile,
  buildLeagueBaseline,
  buildEloRating,
  buildFeatures
};
