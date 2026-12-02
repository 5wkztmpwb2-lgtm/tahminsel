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
    homeOffsides: number(row.home_offsides),
    awayOffsides: number(row.away_offsides),
    homeSaves: number(row.home_saves),
    awaySaves: number(row.away_saves),
    homePossession: number(row.home_possession),
    awayPossession: number(row.away_possession),
    homePasses: number(row.home_passes),
    awayPasses: number(row.away_passes),
    homeCrosses: number(row.home_crosses),
    awayCrosses: number(row.away_crosses),
    homeTackles: number(row.home_tackles),
    awayTackles: number(row.away_tackles),
    homeInterceptions: number(row.home_interceptions),
    awayInterceptions: number(row.away_interceptions),
    homeClearances: number(row.home_clearances),
    awayClearances: number(row.away_clearances),
    homeBlockedShots: number(row.home_blocked_shots),
    awayBlockedShots: number(row.away_blocked_shots),
    homeXg: number(row.home_xg),
    awayXg: number(row.away_xg),
    homeThrowIns: number(row.home_throwins),
    awayThrowIns: number(row.away_throwins)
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
  const savesFor = isHome ? match.homeSaves : match.awaySaves;
  const savesAgainst = isHome ? match.awaySaves : match.homeSaves;
  const possession = isHome ? match.homePossession : match.awayPossession;
  const passesFor = isHome ? match.homePasses : match.awayPasses;
  const crossesFor = isHome ? match.homeCrosses : match.awayCrosses;
  const tacklesFor = isHome ? match.homeTackles : match.awayTackles;
  const interceptionsFor = isHome ? match.homeInterceptions : match.awayInterceptions;
  const clearancesFor = isHome ? match.homeClearances : match.awayClearances;
  const blockedShotsFor = isHome ? match.homeBlockedShots : match.awayBlockedShots;
  const xgFor = isHome ? match.homeXg : match.awayXg;
  const throwInsFor = isHome ? match.homeThrowIns : match.awayThrowIns;
  const totalCorners = match.homeCorners !== null && match.awayCorners !== null ? match.homeCorners + match.awayCorners : null;
  const totalCorners1H = corners1For !== null && corners1Against !== null ? corners1For + corners1Against : null;
  const totalCorners2H = corners2For !== null && corners2Against !== null ? corners2For + corners2Against : null;
  const totalShots = match.homeShots !== null && match.awayShots !== null ? match.homeShots + match.awayShots : null;
  const totalTarget = match.homeTarget !== null && match.awayTarget !== null ? match.homeTarget + match.awayTarget : null;
  const totalFouls = match.homeFouls !== null && match.awayFouls !== null ? match.homeFouls + match.awayFouls : null;
  const totalYellow = match.homeYellow !== null && match.awayYellow !== null ? match.homeYellow + match.awayYellow : null;
  const totalRed = match.homeRed !== null && match.awayRed !== null ? match.homeRed + match.awayRed : null;
  const totalOffsides = match.homeOffsides !== null && match.awayOffsides !== null ? match.homeOffsides + match.awayOffsides : null;
  const totalSaves = match.homeSaves !== null && match.awaySaves !== null ? match.homeSaves + match.awaySaves : null;
  const totalThrowIns = match.homeThrowIns !== null && match.awayThrowIns !== null ? match.homeThrowIns + match.awayThrowIns : null;
  const cardsFor = yellow !== null && red !== null ? yellow + red : null;
  const totalCards = totalYellow !== null && totalRed !== null ? totalYellow + totalRed : null;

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
    totalCorners1H, totalCorners2H,
    corners1Over45: totalCorners1H !== null ? totalCorners1H > 4.5 : null,
    corners1Over55: totalCorners1H !== null ? totalCorners1H > 5.5 : null,
    corners1Over65: totalCorners1H !== null ? totalCorners1H > 6.5 : null,
    corners2Over45: totalCorners2H !== null ? totalCorners2H > 4.5 : null,
    corners2Over55: totalCorners2H !== null ? totalCorners2H > 5.5 : null,
    corners2Over65: totalCorners2H !== null ? totalCorners2H > 6.5 : null,
    shotsFor, shotsAgainst, targetFor, targetAgainst,
    foulsFor, foulsAgainst, yellow, red, cardsFor, redCard: red !== null ? red > 0 : null,
    offsidesFor, offsidesAgainst, savesFor, savesAgainst, possession,
    passesFor, crossesFor, tacklesFor, interceptionsFor, clearancesFor,
    blockedShotsFor, xgFor, throwInsFor,
    totalCorners, totalShots, totalTarget, totalFouls, totalYellow, totalRed,
    totalCards, totalOffsides, totalSaves, totalThrowIns,
    cornersOver75: totalCorners !== null ? totalCorners > 7.5 : null,
    cornersOver85: totalCorners !== null ? totalCorners > 8.5 : null,
    cornersOver95: totalCorners !== null ? totalCorners > 9.5 : null,
    cornersOver105: totalCorners !== null ? totalCorners > 10.5 : null,
    shotsOver215: totalShots !== null ? totalShots > 21.5 : null,
    shotsOver235: totalShots !== null ? totalShots > 23.5 : null,
    shotsOver255: totalShots !== null ? totalShots > 25.5 : null,
    targetOver75: totalTarget !== null ? totalTarget > 7.5 : null,
    targetOver85: totalTarget !== null ? totalTarget > 8.5 : null,
    targetOver95: totalTarget !== null ? totalTarget > 9.5 : null,
    foulsOver215: totalFouls !== null ? totalFouls > 21.5 : null,
    foulsOver235: totalFouls !== null ? totalFouls > 23.5 : null,
    foulsOver255: totalFouls !== null ? totalFouls > 25.5 : null,
    cornersForOver25: cornersFor !== null ? cornersFor > 2.5 : null,
    cornersForOver35: cornersFor !== null ? cornersFor > 3.5 : null,
    cornersForOver45: cornersFor !== null ? cornersFor > 4.5 : null,
    cornersAgainstOver25: cornersAgainst !== null ? cornersAgainst > 2.5 : null,
    cornersAgainstOver35: cornersAgainst !== null ? cornersAgainst > 3.5 : null,
    cornersAgainstOver45: cornersAgainst !== null ? cornersAgainst > 4.5 : null,
    shotsForOver85: shotsFor !== null ? shotsFor > 8.5 : null,
    shotsForOver105: shotsFor !== null ? shotsFor > 10.5 : null,
    shotsForOver125: shotsFor !== null ? shotsFor > 12.5 : null,
    targetForOver25: targetFor !== null ? targetFor > 2.5 : null,
    targetForOver35: targetFor !== null ? targetFor > 3.5 : null,
    targetForOver45: targetFor !== null ? targetFor > 4.5 : null,
    foulsForOver85: foulsFor !== null ? foulsFor > 8.5 : null,
    foulsForOver105: foulsFor !== null ? foulsFor > 10.5 : null,
    foulsForOver125: foulsFor !== null ? foulsFor > 12.5 : null,
    cardsForOver05: cardsFor !== null ? cardsFor > 0.5 : null,
    cardsForOver15: cardsFor !== null ? cardsFor > 1.5 : null,
    cardsForOver25: cardsFor !== null ? cardsFor > 2.5 : null,
    yellowForOver05: yellow !== null ? yellow > 0.5 : null,
    yellowForOver15: yellow !== null ? yellow > 1.5 : null,
    yellowForOver25: yellow !== null ? yellow > 2.5 : null,
    offsidesForOver05: offsidesFor !== null ? offsidesFor > 0.5 : null,
    offsidesForOver15: offsidesFor !== null ? offsidesFor > 1.5 : null,
    offsidesForOver25: offsidesFor !== null ? offsidesFor > 2.5 : null,
    savesForOver15: savesFor !== null ? savesFor > 1.5 : null,
    savesForOver25: savesFor !== null ? savesFor > 2.5 : null,
    savesForOver35: savesFor !== null ? savesFor > 3.5 : null,
    cardsOver25: totalCards !== null ? totalCards > 2.5 : null,
    cardsOver35: totalCards !== null ? totalCards > 3.5 : null,
    cardsOver45: totalCards !== null ? totalCards > 4.5 : null,
    yellowOver25: totalYellow !== null ? totalYellow > 2.5 : null,
    yellowOver35: totalYellow !== null ? totalYellow > 3.5 : null,
    yellowOver45: totalYellow !== null ? totalYellow > 4.5 : null,
    offsidesOver15: totalOffsides !== null ? totalOffsides > 1.5 : null,
    offsidesOver25: totalOffsides !== null ? totalOffsides > 2.5 : null,
    offsidesOver35: totalOffsides !== null ? totalOffsides > 3.5 : null,
    savesOver45: totalSaves !== null ? totalSaves > 4.5 : null,
    savesOver55: totalSaves !== null ? totalSaves > 5.5 : null,
    savesOver65: totalSaves !== null ? totalSaves > 6.5 : null,
    throwInsOver255: totalThrowIns !== null ? totalThrowIns > 25.5 : null,
    throwInsOver295: totalThrowIns !== null ? totalThrowIns > 29.5 : null,
    throwInsForOver125: throwInsFor !== null ? throwInsFor > 12.5 : null,
    throwInsForOver145: throwInsFor !== null ? throwInsFor > 14.5 : null,
    throwInsForOver165: throwInsFor !== null ? throwInsFor > 16.5 : null,
    points: gf === null || ga === null ? null : gf > ga ? 3 : gf === ga ? 1 : 0,
    win: gf !== null && ga !== null ? gf > ga : null,
    draw: gf !== null && ga !== null ? gf === ga : null,
    loss: gf !== null && ga !== null ? gf < ga : null,
    btts: gf !== null && ga !== null ? gf > 0 && ga > 0 : null,
    btts1H: htFor !== null && htAgainst !== null ? htFor > 0 && htAgainst > 0 : null,
    btts2H: gf !== null && ga !== null && htFor !== null && htAgainst !== null
      ? gf - htFor > 0 && ga - htAgainst > 0 : null,
    bothHalvesBtts: gf !== null && ga !== null && htFor !== null && htAgainst !== null
      ? htFor > 0 && htAgainst > 0 && gf - htFor > 0 && ga - htAgainst > 0 : null,
    firstHalfScored: htFor !== null ? htFor > 0 : null,
    firstHalfConceded: htAgainst !== null ? htAgainst > 0 : null,
    firstHalfOver15: htFor !== null && htAgainst !== null ? htFor + htAgainst > 1.5 : null,
    firstHalfOver25: htFor !== null && htAgainst !== null ? htFor + htAgainst > 2.5 : null,
    secondHalfScored: gf !== null && htFor !== null ? gf - htFor > 0 : null,
    secondHalfConceded: ga !== null && htAgainst !== null ? ga - htAgainst > 0 : null,
    secondHalfOver15: gf !== null && ga !== null && htFor !== null && htAgainst !== null
      ? (gf - htFor) + (ga - htAgainst) > 1.5 : null,
    secondHalfOver25: gf !== null && ga !== null && htFor !== null && htAgainst !== null
      ? (gf - htFor) + (ga - htAgainst) > 2.5 : null,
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
    sixPlusGoals: gf !== null && ga !== null ? gf + ga >= 6 : null,
    cornersOver75: cornersFor !== null && cornersAgainst !== null ? cornersFor + cornersAgainst > 7.5 : null,
    cornersOver85: cornersFor !== null && cornersAgainst !== null ? cornersFor + cornersAgainst > 8.5 : null
  };
}

const AVERAGE_FIELDS = [
  "gf", "ga", "htFor", "htAgainst", "secondFor", "secondAgainst",
  "cornersFor", "cornersAgainst", "corners1For", "corners1Against",
  "corners2For", "corners2Against", "totalCorners1H", "totalCorners2H",
  "shotsFor", "shotsAgainst",
  "targetFor", "targetAgainst", "foulsFor", "foulsAgainst", "yellow", "red", "cardsFor",
  "offsidesFor", "offsidesAgainst", "savesFor", "savesAgainst", "possession",
  "passesFor", "crossesFor", "tacklesFor", "interceptionsFor", "clearancesFor",
  "blockedShotsFor", "xgFor", "throwInsFor",
  "totalGoals", "totalCorners", "totalShots", "totalTarget", "totalFouls",
  "totalYellow", "totalRed", "totalCards", "totalOffsides", "totalSaves", "totalThrowIns"
];
const RATE_FIELDS = [
  "win", "draw", "loss", "btts", "btts1H", "btts2H", "bothHalvesBtts",
  "firstHalfScored", "firstHalfConceded", "firstHalfOver15", "firstHalfOver25",
  "secondHalfScored", "secondHalfConceded", "secondHalfOver15", "secondHalfOver25",
  "scored", "failedToScore", "cleanSheet", "firstHalfOver05", "secondHalfOver05",
  "over15", "over25", "over35", "over45", "over55", "sixPlusGoals",
  "redCard", "cornersForOver25", "cornersForOver35", "cornersForOver45",
  "cornersAgainstOver25", "cornersAgainstOver35", "cornersAgainstOver45",
  "corners1Over45", "corners1Over55", "corners1Over65",
  "corners2Over45", "corners2Over55", "corners2Over65",
  "shotsForOver85", "shotsForOver105", "shotsForOver125",
  "targetForOver25", "targetForOver35", "targetForOver45",
  "foulsForOver85", "foulsForOver105", "foulsForOver125",
  "cardsForOver05", "cardsForOver15", "cardsForOver25",
  "yellowForOver05", "yellowForOver15", "yellowForOver25",
  "offsidesForOver05", "offsidesForOver15", "offsidesForOver25",
  "savesForOver15", "savesForOver25", "savesForOver35",
  "throwInsForOver125", "throwInsForOver145", "throwInsForOver165",
  "cornersOver75", "cornersOver85", "cornersOver95", "cornersOver105",
  "shotsOver215", "shotsOver235", "shotsOver255", "targetOver75", "targetOver85", "targetOver95",
  "foulsOver215", "foulsOver235", "foulsOver255", "cardsOver25", "cardsOver35", "cardsOver45",
  "yellowOver25", "yellowOver35", "yellowOver45", "offsidesOver15", "offsidesOver25", "offsidesOver35",
  "savesOver45", "savesOver55", "savesOver65", "throwInsOver255", "throwInsOver295"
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
  const rateSamples = {};
  for (const field of AVERAGE_FIELDS) averages[field] = average(selected.map(row => row[field]));
  for (const field of RATE_FIELDS) {
    const values = selected.map(row => row[field]);
    rates[field] = rate(values);
    rateSamples[field] = values.filter(value => typeof value === "boolean").length;
  }
  const points = selected.map(row => row.points).filter(value => value !== null);
  return {
    matches: selected.length,
    averagePoints: average(points),
    averages,
    rates,
    rateSamples,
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
  const extendedRecords = matches.flatMap(row => [toTeamRecord(row, true), toTeamRecord(row, false)]);
  const extendedRates = {};
  const extendedRateSamples = {};
  const existingLeagueRates = new Set([
    "btts","btts1H","btts2H","bothHalvesBtts",
    "firstHalfHomeGoal","firstHalfAwayGoal","over15","over25","over35","over55"
  ]);
  for (const field of RATE_FIELDS.filter(item => !existingLeagueRates.has(item))) {
    const values = extendedRecords.map(row => row[field]);
    extendedRates[field] = rateOf(values);
    extendedRateSamples[field] = values.filter(value => typeof value === "boolean").length;
  }
  return {
    matches: matches.length,
    averages: {
      homeGoals: average(matches.map(row => row.homeGoals)),
      awayGoals: average(matches.map(row => row.awayGoals)),
      totalGoals: average(totalGoals),
      firstHalfGoals: average(firstHalfGoals),
      secondHalfGoals: average(secondHalfGoals),
      totalCorners: average(totalCorners)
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
      bothHalvesBtts: rateOf(matches.map(row =>
        row.homeHT !== null && row.awayHT !== null &&
        row.homeHT > 0 && row.awayHT > 0 &&
        row.homeGoals - row.homeHT > 0 && row.awayGoals - row.awayHT > 0
      )),
      firstHalfHomeGoal: rateOf(matches.map(row => row.homeHT !== null && row.homeHT > 0)),
      firstHalfAwayGoal: rateOf(matches.map(row => row.awayHT !== null && row.awayHT > 0)),
      over15: rateOf(totalGoals.map(value => value > 1.5)),
      over25: rateOf(totalGoals.map(value => value > 2.5)),
      over35: rateOf(totalGoals.map(value => value > 3.5)),
      over55: rateOf(totalGoals.map(value => value >= 6)),
      ...extendedRates
    },
    rateSamples: {
      btts: matches.length,
      btts1H: matches.filter(row => row.homeHT !== null && row.awayHT !== null).length,
      btts2H: matches.filter(row => row.homeHT !== null && row.awayHT !== null).length,
      bothHalvesBtts: matches.filter(row => row.homeHT !== null && row.awayHT !== null).length,
      firstHalfHomeGoal: matches.filter(row => row.homeHT !== null).length,
      firstHalfAwayGoal: matches.filter(row => row.awayHT !== null).length,
      over55: totalGoals.length,
      ...extendedRateSamples
    }
  };
}

function buildLeagueContext(leagueSlug, historyByLeague, archive) {
  const leagueHistory = Array.isArray(historyByLeague[leagueSlug])
    ? historyByLeague[leagueSlug] : [];
  const archiveRows = (archive.matches || []).filter(item =>
    item.leagueSlug === leagueSlug && item.completed &&
    item.home && item.away && item.homeScore !== null && item.awayScore !== null
  ).map(item => {
    const teams = item.statistics?.teamStatistics || [];
    const homeStats = teams.find(team => normalizeTeam(team.team) === normalizeTeam(item.home));
    const awayStats = teams.find(team => normalizeTeam(team.team) === normalizeTeam(item.away));
    const statValue = (team, name) => {
      const stat = (team?.statistics || []).find(value => value.name === name);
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
      home_offsides: statValue(homeStats, "offsides"),
      away_offsides: statValue(awayStats, "offsides"),
      home_saves: statValue(homeStats, "saves"),
      away_saves: statValue(awayStats, "saves"),
      home_possession: statValue(homeStats, "possessionPct"),
      away_possession: statValue(awayStats, "possessionPct"),
      home_passes: statValue(homeStats, "totalPasses"),
      away_passes: statValue(awayStats, "totalPasses"),
      home_crosses: statValue(homeStats, "totalCrosses"),
      away_crosses: statValue(awayStats, "totalCrosses"),
      home_tackles: statValue(homeStats, "totalTackles"),
      away_tackles: statValue(awayStats, "totalTackles"),
      home_interceptions: statValue(homeStats, "interceptions"),
      away_interceptions: statValue(awayStats, "interceptions"),
      home_clearances: statValue(homeStats, "totalClearance"),
      away_clearances: statValue(awayStats, "totalClearance"),
      home_blocked_shots: statValue(homeStats, "blockedShots"),
      away_blocked_shots: statValue(awayStats, "blockedShots"),
      home_xg: statValue(homeStats, "expectedGoals") ?? statValue(homeStats, "xG"),
      away_xg: statValue(awayStats, "expectedGoals") ?? statValue(awayStats, "xG"),
      home_throwins: statValue(homeStats, "throwIns"),
      away_throwins: statValue(awayStats, "throwIns")
    };
  });
  const mergedHistory = [...leagueHistory, ...archiveRows];
  const dedupe = new Map();
  for (const row of mergedHistory) {
    const rowDateMs = dateValue(row.date);
    const dayKey = Number.isFinite(rowDateMs)
      ? new Date(rowDateMs).toISOString().slice(0, 10)
      : String(row.date || "").slice(0, 10);
    const key = [
      dayKey,
      normalizeTeam(row.home),
      normalizeTeam(row.away)
    ].join("|");
    if (!dedupe.has(key)) dedupe.set(key, row);
    else {
      const old = dedupe.get(key);
      const quality = item => [
        "ht_home","ht_away","home_corners","away_corners","home_shots","away_shots",
        "home_target","away_target","home_fouls","away_fouls","home_yellow","away_yellow",
        "home_red","away_red","home_offsides","away_offsides","home_saves","away_saves",
        "home_possession","away_possession","home_passes","away_passes","home_crosses","away_crosses",
        "home_tackles","away_tackles","home_interceptions","away_interceptions",
        "home_clearances","away_clearances","home_blocked_shots","away_blocked_shots",
        "home_xg","away_xg","home_throwins","away_throwins"
      ].filter(field => number(item[field]) !== null).length;
      if (quality(row) > quality(old)) dedupe.set(key, row);
    }
  }
  const rows = [...dedupe.values()];
  return { rows, teamIndex: buildTeamIndex(rows) };
}

function loadMatchPoolRows(directory = path.join(DATA, "match-pool")) {
  if (!fs.existsSync(directory)) return [];
  const rows = [];
  for (const leagueEntry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (!leagueEntry.isDirectory()) continue;
    const leagueDir = path.join(directory, leagueEntry.name);
    for (const file of fs.readdirSync(leagueDir)) {
      if (!file.endsWith(".json")) continue;
      try {
        const item = JSON.parse(fs.readFileSync(path.join(leagueDir, file), "utf8"));
        if (item.completed !== true || !item.home || !item.away || !item.date ||
            item.homeScore === null || item.homeScore === undefined ||
            item.awayScore === null || item.awayScore === undefined) continue;
        rows.push(item);
      } catch {
        // A malformed pool item must not block the full feature build.
      }
    }
  }
  return rows;
}

function buildFeatures(latest, archive, matchPoolRows = []) {
  const featureArchive = {
    ...(archive || {}),
    matches: [...((archive && archive.matches) || []), ...(Array.isArray(matchPoolRows) ? matchPoolRows : [])]
  };
  const historyByLeague = latest.stats_history || {};
  const fixtures = (latest.matches || []).filter(match =>
    !match.completed && match.home && match.away && Number.isFinite(dateValue(match.date))
  );
  const result = {};
  const coverage = {};
  const contexts = new Map();
  for (const match of fixtures) {
    if (!contexts.has(match.leagueSlug)) {
      contexts.set(match.leagueSlug, buildLeagueContext(match.leagueSlug, historyByLeague, featureArchive));
    }
  }
  for (const match of fixtures) {
    const context = contexts.get(match.leagueSlug);
    const dedupeRows = context.rows;
    const teamIndex = context.teamIndex;
    const kickoffMs = dateValue(match.date);
    const home = teamProfile(teamIndex, match.home, kickoffMs, "home");
    const away = teamProfile(teamIndex, match.away, kickoffMs, "away");
    const h2h = dedupeRows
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
      kickoff: new Date(kickoffMs).toISOString(),
      homeTeam: match.home,
      awayTeam: match.away,
      calculatedAt: new Date().toISOString(),
      source: "Tahminsel historical match feature engine",
      // The feature builder only consumes rows strictly before kickoff.
      // Record the last admissible millisecond so downstream models can verify this.
      dataCutoff: new Date(kickoffMs - 1).toISOString(),
      home,
      away,
      leagueBaseline: buildLeagueBaseline(dedupeRows, kickoffMs),
      elo: buildEloRating(dedupeRows, kickoffMs, match.home, match.away),
      headToHead: h2h,
      dataQuality: {
        homeHistoricalMatches: home.totalHistoricalMatches,
        awayHistoricalMatches: away.totalHistoricalMatches,
        homeHomeMatches: home.venueLast10.matches,
        awayAwayMatches: away.venueLast10.matches,
        leagueHistoryRows: dedupeRows.length,
        historicalDataAvailable: home.totalHistoricalMatches > 0 && away.totalHistoricalMatches > 0
      }
    };
    coverage[match.leagueSlug] = (coverage[match.leagueSlug] || 0) + 1;
  }
  return {
    generatedAt: new Date().toISOString(),
    engineVersion: "1.8.1-half-goal-null-guard",
    fixtureCount: fixtures.length,
    leagues: Object.keys(coverage).length,
    fixturesByLeague: coverage,
    features: result
  };
}

function run() {
  const latest = readJSON(LATEST_FILE, {});
  const archive = readJSON(ARCHIVE_FILE, { matches: [] });
  const output = buildFeatures(latest, archive, loadMatchPoolRows());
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
  buildLeagueBaseline,
  buildEloRating,
  buildFeatures,
  loadMatchPoolRows
};
