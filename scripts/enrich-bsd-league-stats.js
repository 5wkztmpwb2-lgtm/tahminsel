"use strict";

const fs = require("node:fs");
const path = require("node:path");

const BASE = "https://sports.bzzoiro.com/api/v2";
const KEY = process.env.BSD_API_KEY;
const DATA = path.join(process.cwd(), "data");
const TARGETS = ["den.1", "nor.1", "nor.2", "nor.3", "swe.2", "ned.2", "por.2"];
const RETRY_MS = 24 * 60 * 60 * 1000;

const FIELD_DEFS = [
  ["home_shots", "home", "total_shots", "S"],
  ["away_shots", "away", "total_shots", "S"],
  ["home_target", "home", "shots_on_target", "SOT"],
  ["away_target", "away", "shots_on_target", "SOT"],
  ["home_fouls", "home", "fouls", "F"],
  ["away_fouls", "away", "fouls", "F"],
  ["home_corners", "home", "corner_kicks", "COR"],
  ["away_corners", "away", "corner_kicks", "COR"],
  ["home_yellow", "home", "yellow_cards", "YC"],
  ["away_yellow", "away", "yellow_cards", "YC"],
  ["home_red", "home", "red_cards", "RC"],
  ["away_red", "away", "red_cards", "RC"],
  ["home_possession", "home", "ball_possession", "POS"],
  ["away_possession", "away", "ball_possession", "POS"],
  ["home_xg", "home", "xg.actual", "xG"],
  ["away_xg", "away", "xg.actual", "xG"],
  ["home_corners_1h", "first_half.home", "corner_kicks", "COR1H"],
  ["away_corners_1h", "first_half.away", "corner_kicks", "COR1H"],
  ["home_corners_2h", "second_half.home", "corner_kicks", "COR2H"],
  ["away_corners_2h", "second_half.away", "corner_kicks", "COR2H"]
];

function read(file, fallback) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
}
function write(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n", "utf8");
}
function normalize(value) {
  return String(value || "").toLowerCase().replace(/[ø]/g, "o").replace(/[æ]/g, "ae").replace(/[å]/g, "aa").replace(/[ä]/g, "a").replace(/[ö]/g, "o").replace(/[ð]/g, "d").replace(/[þ]/g, "th").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i")
    .replace(/[^a-z0-9]/g, "");
}
function number(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function getPath(value, pathText) {
  return pathText.split(".").reduce((current, key) => current == null ? null : current[key], value);
}
function eventTeam(event, side) {
  const value = event[side + "_team"] || event[side];
  return typeof value === "object"
    ? value.name || value.display_name || value.short_name || ""
    : String(value || "");
}
function eventTeamId(event, side) {
  const value = event[side + "_team"] || event[side];
  return value && typeof value === "object"
    ? value.id ?? value.team_id ?? null
    : event[side + "_team_id"] ?? null;
}
function eventDate(event) {
  return String(event.event_date || event.date || event.kickoff || event.start_time || "").slice(0, 10);
}
function extractFinalScore(event) {
  if (!event || typeof event !== "object") return null;
  const root = event.event || event;
  const pairs = [
    [root.home_score, root.away_score],
    [root.homeScore, root.awayScore],
    [root.home_goals, root.away_goals],
    [root.score?.home, root.score?.away],
    [root.scores?.full_time?.home, root.scores?.full_time?.away],
    [root.scores?.ft?.home, root.scores?.ft?.away],
    [root.full_time_score?.home, root.full_time_score?.away],
    [root.fullTimeScore?.home, root.fullTimeScore?.away],
    [root.final_score?.home, root.final_score?.away],
    [root.finalScore?.home, root.finalScore?.away],
    [root.ft_score?.home, root.ft_score?.away],
    [root.result?.home, root.result?.away],
    [root.home?.score, root.away?.score]
  ];
  for (const [homeRaw, awayRaw] of pairs) {
    const home = number(homeRaw);
    const away = number(awayRaw);
    if (home !== null && away !== null) return { ft_home: home, ft_away: away };
  }
  const textScore = String(root.score || root.result || "").trim().match(/^(\d+)\s*[-:]\s*(\d+)$/);
  return textScore ? { ft_home: Number(textScore[1]), ft_away: Number(textScore[2]) } : null;
}
function ensureHistoryRow(rows, event) {
  const existing = rows.find(item => sameFixture(item, event));
  if (existing) return existing;
  const score = extractFinalScore(event);
  const home = eventTeam(event, "home");
  const away = eventTeam(event, "away");
  const date = eventDate(event);
  if (!score || !home || !away || !date) return null;
  const row = { date, home, away, ...score };
  rows.push(row);
  return row;
}
function sameTeam(a, b) {
  const left = normalize(a);
  const right = normalize(b);
  return left === right || (
    Math.min(left.length, right.length) >= 4 &&
    (left.includes(right) || right.includes(left))
  );
}
function sameFixture(row, event) {
  const rowDate = Date.parse(String(row.date || "").slice(0, 10));
  const matchDate = Date.parse(eventDate(event));
  return sameTeam(row.home, eventTeam(event, "home")) &&
    sameTeam(row.away, eventTeam(event, "away")) &&
    Number.isFinite(rowDate) && Number.isFinite(matchDate) &&
    Math.abs(rowDate - matchDate) <= 24 * 60 * 60 * 1000;
}
function extractHalfTimeScore(detail) {
  if (!detail || typeof detail !== "object") return null;
  const root = detail.event || detail;
  const pair = value => {
    if (typeof value === "string") {
      const match = value.trim().match(/^(\d+)\s*[-:]\s*(\d+)$/);
      return match ? { ht_home: Number(match[1]), ht_away: Number(match[2]) } : null;
    }
    if (!value || typeof value !== "object") return null;
    const home = number(value.home ?? value.home_score ?? value.homeScore ?? value.home_goals ?? value.homeGoals);
    const away = number(value.away ?? value.away_score ?? value.awayScore ?? value.away_goals ?? value.awayGoals);
    return home !== null && away !== null ? { ht_home: home, ht_away: away } : null;
  };
  const candidates = [
    root.half_time_score, root.halftime_score, root.halfTimeScore, root.ht_score,
    root.half_time, root.halftime, root.scores?.half_time, root.scores?.halftime,
    root.scores?.halfTime, root.scores?.ht, root.score?.half_time, root.score?.ht,
    root.result?.half_time
  ];
  for (const candidate of candidates) {
    const result = pair(candidate);
    if (result) return result;
  }
  const firstHalf = root.first_half || root.firstHalf;
  if (firstHalf?.home && firstHalf?.away) {
    const home = number(firstHalf.home.goals ?? firstHalf.home.score ?? firstHalf.home.goals_scored);
    const away = number(firstHalf.away.goals ?? firstHalf.away.score ?? firstHalf.away.goals_scored);
    if (home !== null && away !== null) return { ht_home: home, ht_away: away };
  }
  if (Array.isArray(root.scores)) {
    const half = root.scores.find(item => /half|ht/i.test(String(item.period || item.type || item.name || "")));
    const result = pair(half);
    if (result) return result;
  }
  const flatHome = number(root.home_score_ht ?? root.home_ht_score ?? root.home_score_half_time ?? root.home_score_halftime ?? root.home_halftime_score ?? root.ht_home);
  const flatAway = number(root.away_score_ht ?? root.away_ht_score ?? root.away_score_half_time ?? root.away_score_halftime ?? root.away_halftime_score ?? root.ht_away);
  return flatHome !== null && flatAway !== null ? { ht_home: flatHome, ht_away: flatAway } : null;
}
function statsFields(payload) {
  const stats = payload?.stats || payload || {};
  const result = {};
  for (const [field, side, key] of FIELD_DEFS) {
    result[field] = number(getPath(stats, side + "." + key));
  }
  const halfTime = extractHalfTimeScore(stats);
  if (halfTime) Object.assign(result, halfTime);
  return result;
}
function enrichHistoryRow(row, values, attemptedAt = new Date().toISOString()) {
  let filled = 0;
  const next = { ...row };
  for (const [field, value] of Object.entries(values || {})) {
    if (value === null || value === undefined) continue;
    if (next[field] !== null && next[field] !== undefined && next[field] !== "") continue;
    next[field] = value;
    filled++;
  }
  next.bsd_stats_attempted_at = attemptedAt;
  if (filled) next.bsd_stats_source = "BSD";
  return { row: next, filled };
}
function buildTeamStats(teamName, teamId, values, side) {
  const fields = FIELD_DEFS.filter(([, fieldSide]) => fieldSide === side);
  const statistics = [];
  for (const [name, , key, abbreviation] of fields) {
    const value = values[name];
    if (value === null || value === undefined) continue;
    statistics.push({
      name: key,
      abbreviation,
      value,
      displayValue: String(value),
      sourceProvider: "BSD"
    });
  }
  return { teamId: teamId ?? null, team: teamName, statistics };
}
function mergeTeamStatistics(existing, incoming) {
  const teams = new Map();
  for (const team of existing || []) {
    teams.set(normalize(team.team) || String(team.teamId || ""), team);
  }
  for (const team of incoming || []) {
    const key = normalize(team.team) || String(team.teamId || "");
    const previous = teams.get(key);
    const stats = new Map((previous?.statistics || []).map(stat => [String(stat.name), stat]));
    for (const stat of team.statistics || []) {
      const old = stats.get(String(stat.name));
      const oldKnown = old && (number(old.value) !== null || (old.displayValue !== null && old.displayValue !== undefined && old.displayValue !== ""));
      if (!oldKnown) stats.set(String(stat.name), stat);
    }
    teams.set(key, {
      ...(previous || {}),
      ...team,
      statistics: [...stats.values()]
    });
  }
  return [...teams.values()];
}
function mergeArchiveStatistics(match, event, values, fetchedAt) {
  const existing = match.statistics || {};
  const incoming = [
    buildTeamStats(eventTeam(event, "home"), eventTeamId(event, "home"), values, "home"),
    buildTeamStats(eventTeam(event, "away"), eventTeamId(event, "away"), values, "away")
  ].filter(team => team.statistics.length);
  if (!incoming.length) return false;
  const teamStatistics = mergeTeamStatistics(existing.teamStatistics, incoming);
  const hasTeamStats = teamStatistics.some(team => (team.statistics || []).some(stat => number(stat.value) !== null));
  match.statistics = {
    ...existing,
    source: existing.source ? existing.source.includes("BSD") ? existing.source : existing.source + " + BSD" : "BSD",
    sourceProviders: [...new Set([...(existing.sourceProviders || []), "BSD"])],
    fetchedAt,
    available: existing.available === true || hasTeamStats,
    statisticsStatus: hasTeamStats ? "available" : (existing.statisticsStatus || "not_returned"),
    teamStatistics,
    playerStatistics: existing.playerStatistics || [],
    playerEvents: existing.playerEvents || []
  };
  match.bsdEventId = String(event.id);
  match.lastBsdStatisticsAttemptAt = fetchedAt;
  return true;
}
async function getJSON(pathname, params = {}) {
  const url = new URL(BASE + pathname);
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== "") url.searchParams.set(key, String(value));
  }
  const response = await fetch(url, {
    headers: { Authorization: "Token " + KEY, Accept: "application/json" },
    signal: AbortSignal.timeout(25000)
  });
  const body = await response.text();
  let payload;
  try { payload = JSON.parse(body); } catch { throw new Error("BSD JSON geçersiz: HTTP " + response.status); }
  if (!response.ok) throw new Error("BSD HTTP " + response.status + ": " + (payload.detail || payload.error || "İstek başarısız"));
  return payload;
}
async function getPages(pathname, params = {}) {
  const rows = [];
  for (let offset = 0; ; offset += 200) {
    const payload = await getJSON(pathname, { ...params, limit: 200, offset });
    const page = Array.isArray(payload) ? payload : payload.results || [];
    rows.push(...page);
    if (Array.isArray(payload) || !payload.next || !page.length) break;
  }
  return rows;
}
function providerLeagueMatch(provider, config) {
  const country = provider.country?.name || provider.country_name || provider.country || "";
  const name = provider.name || provider.display_name || "";
  const c = normalize(country);
  const n = normalize(name);
  if (config.slug === "den.1") return c.includes("denmark") && n.includes("superliga");
  if (config.slug === "nor.1") return c.includes("norway") && n === "eliteserien";
  if (config.slug === "nor.2") return c.includes("norway") && (n.includes("obosligaen") || n.includes("1division") || n.includes("1divisjon") || n.includes("division1") || n.includes("firstdivision"));
  if (config.slug === "nor.3") return c.includes("norway") && (n.includes("2division") || n.includes("2divisjon") || n.includes("division2") || n.includes("seconddivision") || n.includes("postnordligaen") || n.includes("3division") || n.includes("3rddivision") || n.includes("thirddivision"));
  if (config.slug === "swe.2") return c.includes("sweden") && n.includes("superettan");
  if (config.slug === "ned.2") return c.includes("netherlands") && (n.includes("eerstedivisie") || n.includes("keukenkampioendivisie"));
  if (config.slug === "por.2") return c.includes("portugal") && (n.includes("ligaportugal2") || n.includes("segundaliga") || n.includes("segunda"));
  return false;
}
function hasArchiveStatsGap(match) {
  const teams = match?.statistics?.teamStatistics || [];
  const findTeam = name => teams.find(team => normalize(team.team) === normalize(name));
  const home = findTeam(match.home);
  const away = findTeam(match.away);
  if (!home || !away) return true;
  const statNames = [...new Set(FIELD_DEFS
    .filter(([, side]) => side === "home" || side === "away")
    .map(([, , name]) => name))];
  return [home, away].some(team => statNames.some(name => {
    const stat = (team.statistics || []).find(item => String(item.name) === name);
    return !stat || number(stat.value) === null;
  }));
}
async function runPool(items, worker, concurrency = 4) {
  const results = [];
  const failures = [];
  let index = 0;
  async function runWorker() {
    while (index < items.length) {
      const item = items[index++];
      try { results.push(await worker(item)); }
      catch (error) { failures.push({ id: item.id, error: error.message }); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, runWorker));
  return { results, failures };
}
function hasRecentAttempt(row, now = Date.now(), storedAttempt = null) {
  const stamp = Date.parse(storedAttempt?.attemptedAt || row?.bsd_stats_attempted_at || "");
  return Number.isFinite(stamp) && now - stamp < RETRY_MS;
}
function hasRecentDetailAttempt(storedAttempt, now = Date.now()) {
  const stamp = Date.parse(storedAttempt?.detailAttemptedAt || "");
  return Number.isFinite(stamp) && now - stamp < RETRY_MS;
}
async function main() {
  if (!KEY) {
    console.log("BSD_API_KEY bulunamadı; Danimarka/Norveç istatistik zenginleştirmesi atlandı.");
    return;
  }
  const latestPath = path.join(DATA, "latest.json");
  const archivePath = path.join(DATA, "match-archive.json");
  const litePath = path.join(DATA, "match-archive-lite.json");
  const attemptsPath = path.join(DATA, "bsd-stats-attempts.json");
  const attemptsStore = read(attemptsPath, { updated_at: null, events: {} });
  const attempts = attemptsStore.events || {};
  const latest = read(latestPath, {});
  const archive = read(archivePath, { matches: [] });
  const config = read(path.join(DATA, "leagues.json"), { leagues: [] });
  const statsHistory = latest.stats_history || {};
  const archiveMatches = Array.isArray(archive.matches) ? archive.matches : [];
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const from = "2026-01-01";
  const providerLeagues = await getPages("/leagues/");
  const summaries = [];

  for (const slug of TARGETS) {
    const league = (config.leagues || []).find(item => item.slug === slug);
    if (!league) continue;
    const providerLeagueMatches = providerLeagues.filter(item => providerLeagueMatch(item, league) && item.id != null);
    if (!providerLeagueMatches.length) {
      const candidates = ["nor.2", "nor.3"].includes(slug)
        ? providerLeagues.filter(item => {
            const country = item.country?.name || item.country_name || item.country || "";
            const searchable = normalize([country, item.name, item.slug, item.code].join(" "));
            return /norway|norwegian|obos|divisjon|postnord|nor/.test(searchable);
          }).map(item => ({
            id: item.id,
            country: item.country?.name || item.country_name || item.country || null,
            name: item.name || null,
            slug: item.slug || null,
            code: item.code || null
          }))
        : [];
      summaries.push({ league: slug, status: "provider_league_not_found", providerLeagueCandidates: candidates });
      continue;
    }
    const eventPages = await Promise.all(providerLeagueMatches.map(providerLeague => getPages("/events/", {
      league_id: providerLeague.id,
      status: "finished",
      date_from: from,
      date_to: today
    })));
    const events = [...new Map(eventPages.flat().map(event => [String(event.id), event])).values()];
    const rows = Array.isArray(statsHistory[slug]) ? statsHistory[slug] : [];
    // CSV arşivi bulunmayan liglerde bitmiş maç satırlarını BSD fikstür geçmişinden oluştur.
    for (const event of events) ensureHistoryRow(rows, event);
    let rowsEnriched = 0;
    let archiveEnriched = 0;
    // Reapply cached BSD values after update-data rebuilds the CSV-backed history.
    // The persistent event ledger prevents duplicate API calls on every six-hour refresh.
    for (const event of events) {
      const cached = attempts[String(event.id)];
      if (cached?.status !== "success" || !cached.values) continue;
      const row = rows.find(item => sameFixture(item, event));
      if (row) {
        const replayed = enrichHistoryRow(row, cached.values, cached.attemptedAt);
        Object.assign(row, replayed.row);
        rowsEnriched += replayed.filled;
      }
      const archiveMatch = archiveMatches.find(match => match.leagueSlug === slug && sameFixture(match, event));
      if (archiveMatch && mergeArchiveStatistics(archiveMatch, event, cached.values, cached.attemptedAt)) archiveEnriched++;
    }
    const candidates = events.filter(event => {
      const row = rows.find(item => sameFixture(item, event));
      const archiveMatch = archiveMatches.find(match => match.leagueSlug === slug && sameFixture(match, event));
      const rowNeedsStats = row && FIELD_DEFS.some(([field]) =>
        row[field] === null || row[field] === undefined || row[field] === ""
      );
      const archiveNeedsStats = archiveMatch && hasArchiveStatsGap(archiveMatch);
      return (rowNeedsStats || archiveNeedsStats) &&
        !hasRecentAttempt(row, Date.now(), attempts[String(event.id)]);
    });
    const { results, failures } = await runPool(candidates, async event => {
      const payload = await getJSON("/events/" + encodeURIComponent(event.id) + "/stats/");
      return { event, values: statsFields(payload) };
    }, 4);
    const fetchedAt = new Date().toISOString();
    for (const result of results) {
      attempts[String(result.event.id)] = {
        ...(attempts[String(result.event.id)] || {}),
        league: slug, attemptedAt: fetchedAt, status: "success",
        fieldsReturned: Object.values(result.values).filter(value => value !== null).length,
        values: { ...(attempts[String(result.event.id)]?.values || {}), ...result.values },
        home: eventTeam(result.event, "home"), away: eventTeam(result.event, "away"), date: eventDate(result.event)
      };
      const row = rows.find(item => sameFixture(item, result.event));
      if (row) {
        const updated = enrichHistoryRow(row, result.values, fetchedAt);
        Object.assign(row, updated.row);
        rowsEnriched += updated.filled;
      }
      const archiveMatch = archiveMatches.find(match =>
        match.leagueSlug === slug && sameFixture(match, result.event)
      );
      if (archiveMatch) {
        if (mergeArchiveStatistics(archiveMatch, result.event, result.values, fetchedAt)) archiveEnriched++;
      }
    }
    const detailCandidates = events.filter(event => {
      const row = rows.find(item => sameFixture(item, event));
      const archiveMatch = archiveMatches.find(match => match.leagueSlug === slug && sameFixture(match, event));
      const rowNeedsHalfTime = row && (
        row.ht_home === null || row.ht_home === undefined || row.ht_home === "" ||
        row.ht_away === null || row.ht_away === undefined || row.ht_away === ""
      );
      const archiveNeedsHalfTime = archiveMatch && (
        archiveMatch.ht_home === null || archiveMatch.ht_home === undefined ||
        archiveMatch.ht_away === null || archiveMatch.ht_away === undefined
      );
      return (rowNeedsHalfTime || archiveNeedsHalfTime) &&
        !hasRecentDetailAttempt(attempts[String(event.id)]);
    });
    const detailRun = await runPool(detailCandidates, async event => ({
      event,
      detail: await getJSON("/events/" + encodeURIComponent(event.id) + "/")
    }), 4);
    let halfTimeScoresFound = 0;
    const detailFetchedAt = new Date().toISOString();
    for (const result of detailRun.results) {
      const halfTime = extractHalfTimeScore(result.detail);
      const key = String(result.event.id);
      const cached = attempts[key] || {
        league: slug, home: eventTeam(result.event, "home"), away: eventTeam(result.event, "away"), date: eventDate(result.event)
      };
      cached.detailAttemptedAt = detailFetchedAt;
      cached.detailStatus = halfTime ? "available" : "not_returned";
      if (halfTime) {
        cached.values = { ...(cached.values || {}), ...halfTime };
        const row = rows.find(item => sameFixture(item, result.event));
        if (row) {
          const updated = enrichHistoryRow(row, halfTime, detailFetchedAt);
          Object.assign(row, updated.row);
          rowsEnriched += updated.filled;
        }
        const archiveMatch = archiveMatches.find(match => match.leagueSlug === slug && sameFixture(match, result.event));
        if (archiveMatch) {
          if (archiveMatch.ht_home === null || archiveMatch.ht_home === undefined) archiveMatch.ht_home = halfTime.ht_home;
          if (archiveMatch.ht_away === null || archiveMatch.ht_away === undefined) archiveMatch.ht_away = halfTime.ht_away;
          archiveMatch.halfTimeScoreSource = "BSD";
        }
        halfTimeScoresFound++;
      }
      attempts[key] = cached;
    }
    for (const failure of detailRun.failures) {
      const event = detailCandidates.find(item => String(item.id) === String(failure.id));
      if (event) {
        const key = String(event.id);
        attempts[key] = {
          ...(attempts[key] || {}),
          league: slug, detailAttemptedAt: detailFetchedAt, detailStatus: "error", detailError: failure.error
        };
      }
    }
    for (const failure of failures) {
      const event = candidates.find(item => String(item.id) === String(failure.id));
      if (event) attempts[String(event.id)] = {
        league: slug, attemptedAt: fetchedAt, status: "error", error: failure.error,
        home: eventTeam(event, "home"), away: eventTeam(event, "away"), date: eventDate(event)
      };
    }
    statsHistory[slug] = rows;
    summaries.push({
      league: slug,
      providerLeagueIds: providerLeagueMatches.map(item => item.id),
      finishedEvents: events.length,
      matchedRows: candidates.length,
      statsRequests: results.length + failures.length,
      rowsEnriched,
      archiveMatchesEnriched: archiveEnriched,
      failures: failures.length,
      detailRequests: detailRun.results.length + detailRun.failures.length,
      halfTimeScoresFound,
      detailFailures: detailRun.failures.length,
      detailSample: detailRun.results[0] ? { keys: Object.keys(detailRun.results[0].detail || {}), scores: detailRun.results[0].detail?.scores || null, half_time_score: detailRun.results[0].detail?.half_time_score || null } : null
    });
  }

  attemptsStore.updated_at = new Date().toISOString();
  attemptsStore.events = attempts;
  write(attemptsPath, attemptsStore);
  latest.stats_history = statsHistory;
  latest.stats_history_sources = {
    ...(latest.stats_history_sources || {}),
    BSD: { updatedAt: new Date().toISOString(), leagues: TARGETS, summaries }
  };
  write(latestPath, latest);
  archive.updated_at = new Date().toISOString();
  archive.matches = archiveMatches;
  archive.total_matches = archiveMatches.length;
  archive.matches_with_statistics = archiveMatches.filter(match => match.statistics?.available === true).length;
  write(archivePath, archive);

  const lite = read(litePath, { matches: [] });
  const fullById = new Map(archiveMatches.map(match => [String(match.id), match]));
  lite.matches = (lite.matches || []).map(match => {
    const full = fullById.get(String(match.id));
    if (!full?.statistics) return match;
    return {
      ...match,
      statistics: {
        available: full.statistics.available === true,
        statisticsStatus: full.statistics.statisticsStatus || null,
        source: full.statistics.source || null,
        fetchedAt: full.statistics.fetchedAt || null,
        teamStatistics: (full.statistics.teamStatistics || []).map(team => ({
          teamId: team.teamId || null,
          team: team.team || "",
          statistics: (team.statistics || []).map(stat => ({
            name: stat.name || "",
            abbreviation: stat.abbreviation || null,
            displayValue: stat.displayValue ?? null,
            value: stat.value ?? null,
            sourceProvider: stat.sourceProvider || null
          }))
        }))
      }
    };
  });
  write(litePath, lite);

  const poolDir = path.join(DATA, "match-pool");
  const poolIndexPath = path.join(poolDir, "index.json");
  const poolIndex = read(poolIndexPath, { matches: [] });
  const poolById = new Map((poolIndex.matches || []).map(item => [String(item.id), item]));
  for (const match of archiveMatches) {
    if (!TARGETS.includes(match.leagueSlug)) continue;
    const folder = String(match.leagueSlug).replace(/[^a-z0-9._-]/gi, "_");
    const file = String(match.id).replace(/[^a-z0-9._-]/gi, "_") + ".json";
    write(path.join(poolDir, folder, file), match);
    const item = poolById.get(String(match.id));
    if (item) {
      item.statisticsAvailable = match.statistics?.available === true;
      item.teamStatisticsCount = (match.statistics?.teamStatistics || []).length;
      item.playerStatisticsCount = (match.statistics?.playerStatistics || []).length;
      item.playerEventsCount = (match.statistics?.playerEvents || []).length;
    }
  }
  poolIndex.updated_at = new Date().toISOString();
  poolIndex.matches = [...poolById.values()];
  poolIndex.matches_with_statistics = poolIndex.matches.filter(item => item.statisticsAvailable).length;
  write(poolIndexPath, poolIndex);

  console.log("BSD LİG İSTATİSTİK ZENGİNLEŞTİRMESİ");
  console.log(JSON.stringify(summaries, null, 2));
}
if (require.main === module) {
  main().catch(error => { console.error("BSD istatistik zenginleştirme hatası:", error); process.exit(1); });
}
module.exports = {
  normalize, number, getPath, eventDate, sameFixture, providerLeagueMatch, hasArchiveStatsGap, statsFields,
  enrichHistoryRow, buildTeamStats, mergeTeamStatistics, mergeArchiveStatistics, hasRecentAttempt, hasRecentDetailAttempt, extractHalfTimeScore,
  extractFinalScore, ensureHistoryRow
};
