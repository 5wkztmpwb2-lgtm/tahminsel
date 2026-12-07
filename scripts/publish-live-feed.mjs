import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const ALLOWED_LIVE_STATUSES = new Set(["LIVE", "IN", "HT", "1H", "2H", "ET", "PEN", "BREAK", "PLAYING", "IN PROGRESS", "FIRST HALF", "HALF TIME", "SECOND HALF", "EXTRA TIME"]);
const FINISHED_STATUSES = new Set(["FT", "AET", "FINAL", "ENDED", "FULL TIME", "AFTER EXTRA TIME", "AFTER PENALTIES"]);
const NOT_STARTED_STATUSES = new Set(["NS", "NOT STARTED", "SCHEDULED", "UPCOMING"]);
const EXCLUDED_STATUSES = new Set(["POSTPONED", "CANCELLED", "CANCELED", "ABANDONED", "SUSPENDED"]);

export function normalizeTeam(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function getSources(match, globalSources = []) {
  const raw = [
    ...(Array.isArray(match.sourceProviders) ? match.sourceProviders : []),
    match.sourceProvider,
    match.fixtureSource
  ].filter(Boolean).map(value => String(value).trim());
  const sources = [...new Set(raw.filter(value => value.toLowerCase() !== "bsd"))];
  if (sources.length) return sources;
  if (raw.some(value => value.toLowerCase() === "bsd")) return [];
  if (match.mackolikId || match.mackolikUrl) return ["Maçkolik"];
  if (match.nesineEventId) return ["Nesine"];
  if (match.eventId && globalSources.some(value => /espn/i.test(String(value)))) return ["ESPN"];
  return [];
}

function matchOddsRows(match, rows) {
  const ids = new Set([
    match.eventId, match.nesineEventId, match.mackolikId, match.id
  ].filter(value => value !== null && value !== undefined && String(value).trim() !== "").map(String));
  const home = normalizeTeam(match.home);
  const away = normalizeTeam(match.away);
  const kickoff = Date.parse(match.date || match.kickoff || "");
  return rows.filter(row => {
    const rowId = row.eventId === null || row.eventId === undefined ? "" : String(row.eventId);
    if (rowId && ids.has(rowId)) return true;
    if (!home || !away || !Number.isFinite(kickoff)) return false;
    const rowHome = normalizeTeam(row.home);
    const rowAway = normalizeTeam(row.away);
    const rowKickoff = Date.parse(row.kickoff || row.date || "");
    if (!rowHome || !rowAway || !Number.isFinite(rowKickoff)) return false;
    const sameTeams = (home === rowHome && away === rowAway) || (home === rowAway && away === rowHome);
    return sameTeams && Math.abs(kickoff - rowKickoff) <= 6 * 60 * 60 * 1000;
  });
}

function flattenOdds(rows, readinessByMarket = new Map(), nowMs = Date.now()) {
  const markets = [];
  const providers = new Set();
  let latestUpdate = null;
  for (const row of rows) {
    const provider = String(row.sourceProvider || "unknown");
    if (provider.toLowerCase() === "bsd") continue;
    providers.add(provider);
    const updatedAt = row.updatedAt || row.checkedAt || null;
    if (updatedAt && (!latestUpdate || Date.parse(updatedAt) > Date.parse(latestUpdate))) latestUpdate = updatedAt;
    for (const bookmaker of Array.isArray(row.bookmakers) ? row.bookmakers : []) {
      for (const market of Array.isArray(bookmaker.markets) ? bookmaker.markets : []) {
        const key = String(market.key || market.id || "").trim();
        const outcomes = (Array.isArray(market.outcomes) ? market.outcomes : []).map(outcome => {
          const rawPrice = outcome.price ?? outcome.odds ?? outcome.odd;
          const price = rawPrice === null || rawPrice === undefined || rawPrice === "" ? null : Number(rawPrice);
          const rawPoint = outcome.point ?? market.point ?? market.line ?? null;
          const point = rawPoint === null || rawPoint === undefined || rawPoint === "" ? null : Number(rawPoint);
          return {
            name: String(outcome.name || outcome.label || outcome.selection || "").trim(),
            price: Number.isFinite(price) ? price : null,
            point: Number.isFinite(point) ? point : null
          };
        }).filter(outcome => outcome.name);
        if (!key && !market.name) continue;
        markets.push({
          provider,
          bookmaker: String(bookmaker.name || provider),
          key: key || null,
          name: String(market.name || key || "Kaynak pazar adı yok"),
          categoryLabel: readinessByMarket.get(key) || "Kaynak pazar adı",
          period: market.period || null,
          line: market.point ?? market.line ?? null,
          outcomes
        });
      }
    }
  }
  const marketUpdatedMs = latestUpdate ? Date.parse(latestUpdate) : NaN;
  return {
    providers: [...providers].sort(),
    markets,
    marketCount: markets.length,
    selectionCount: markets.reduce((sum, market) => sum + market.outcomes.length, 0),
    updatedAt: latestUpdate,
    fresh: Number.isFinite(marketUpdatedMs) && nowMs - marketUpdatedMs <= 6 * 60 * 60 * 1000 && marketUpdatedMs <= nowMs + 5 * 60 * 1000
  };
}

function scoreOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function buildLiveFeed(latest, oddsDocument, options = {}) {
  const now = options.now instanceof Date ? options.now : new Date(options.now ?? Date.now());
  const nowMs = now.getTime();
  const upcomingHours = Number(options.upcomingHours ?? 72);
  const recentDays = Number(options.recentDays ?? 7);
  const liveGraceHours = Number(options.liveGraceHours ?? 2);
  const globalSources = Array.isArray(latest.source) ? latest.source : [latest.source].filter(Boolean);
  const inputMatches = Array.isArray(latest.matches) ? latest.matches : [];
  const allOdds = Array.isArray(oddsDocument.results) ? oddsDocument.results : [];
  const nonBsdOdds = allOdds.filter(row => String(row.sourceProvider || "").toLowerCase() !== "bsd");
  const droppedBsdOdds = allOdds.length - nonBsdOdds.length;
  const readinessByMarket = new Map(
    (Array.isArray(options.marketReadiness?.markets) ? options.marketReadiness.markets : [])
      .map(market => [String(market.id), String(market.categoryLabel || "Kaynak pazar adı")])
  );

  let droppedBsdMatches = 0;
  let droppedUnknownSourceMatches = 0;
  const output = [];
  for (const match of inputMatches) {
    const sources = getSources(match, globalSources);
    if (!sources.length) {
      if ([...(Array.isArray(match.sourceProviders) ? match.sourceProviders : []), match.sourceProvider, match.fixtureSource]
        .some(value => String(value || "").toLowerCase() === "bsd")) droppedBsdMatches++;
      else droppedUnknownSourceMatches++;
      continue;
    }
    const kickoff = Date.parse(match.date || match.kickoff || "");
    if (!Number.isFinite(kickoff)) continue;
    const status = String(match.status || "").trim().toUpperCase();
    if (EXCLUDED_STATUSES.has(status)) continue;
    const completed = match.completed === true || FINISHED_STATUSES.has(status);
    const explicitLive = ALLOWED_LIVE_STATUSES.has(status);
    const fallbackLive = !status && kickoff <= nowMs && kickoff >= nowMs - liveGraceHours * 60 * 60 * 1000;
    const live = !completed && (explicitLive || fallbackLive);
    const upcoming = !completed && !live && !NOT_STARTED_STATUSES.has(status) &&
      kickoff >= nowMs && kickoff <= nowMs + upcomingHours * 60 * 60 * 1000;
    const scheduled = !completed && !live && NOT_STARTED_STATUSES.has(status) &&
      kickoff >= nowMs && kickoff <= nowMs + upcomingHours * 60 * 60 * 1000;
    const recent = completed && kickoff >= nowMs - recentDays * 24 * 60 * 60 * 1000;
    if (!live && !upcoming && !scheduled && !recent) continue;

    const matchedOdds = matchOddsRows(match, nonBsdOdds);
    const odds = flattenOdds(matchedOdds, readinessByMarket, nowMs);
    output.push({
      id: String(match.id || match.eventId || match.nesineEventId || match.mackolikId),
      eventId: match.eventId ?? null,
      nesineEventId: match.nesineEventId ?? null,
      mackolikId: match.mackolikId ?? null,
      kickoff: new Date(kickoff).toISOString(),
      status: status || (completed ? "FT" : live ? "LIVE" : "NS"),
      kind: live ? "live" : recent ? "recent" : "upcoming",
      completed,
      home: String(match.home || "Ev sahibi bilinmiyor"),
      away: String(match.away || "Deplasman bilinmiyor"),
      homeScore: scoreOrNull(match.homeScore),
      awayScore: scoreOrNull(match.awayScore),
      halfTimeHomeScore: scoreOrNull(match.halfTimeHomeScore),
      halfTimeAwayScore: scoreOrNull(match.halfTimeAwayScore),
      league: String(match.league || match.leagueName || match.competition || "Lig bilgisi yok"),
      country: match.country || null,
      sources,
      fixtureAuthority: "secondary",
      oddsAuthority: odds.providers.length ? "bookmaker_or_aggregator" : "none",
      odds
    });
  }

  const order = { live: 0, upcoming: 1, recent: 2 };
  output.sort((a, b) => order[a.kind] - order[b.kind] ||
    (a.kind === "recent" ? Date.parse(b.kickoff) - Date.parse(a.kickoff) : Date.parse(a.kickoff) - Date.parse(b.kickoff)));

  const counts = {
    total: output.length,
    live: output.filter(match => match.kind === "live").length,
    upcoming: output.filter(match => match.kind === "upcoming").length,
    recent: output.filter(match => match.kind === "recent").length,
    withOdds: output.filter(match => match.odds.marketCount > 0).length,
    markets: output.reduce((sum, match) => sum + match.odds.marketCount, 0),
    selections: output.reduce((sum, match) => sum + match.odds.selectionCount, 0)
  };
  const sources = [...new Set(output.flatMap(match => match.sources))].sort();
  const health = {
    status: "success",
    generatedAt: now.toISOString(),
    sourceUpdatedAt: latest.updated_at || latest.updatedAt || null,
    oddsUpdatedAt: oddsDocument.updatedAt || oddsDocument.updated_at || null,
    sources,
    counts,
    inputMatchCount: inputMatches.length,
    includedMatchCount: output.length,
    droppedBsdMatches,
    droppedUnknownSourceMatches,
    inputOddsRowCount: allOdds.length,
    includedOddsRowCount: nonBsdOdds.length,
    droppedBsdOdds
  };
  return {
    status: "success",
    generatedAt: now.toISOString(),
    sourceUpdatedAt: health.sourceUpdatedAt,
    windowHours: upcomingHours,
    counts,
    matches: output,
    health
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [latestPath, oddsPath, readinessPath] = process.argv.slice(2);
  if (!latestPath || !oddsPath) {
    throw new Error("Usage: node scripts/publish-live-feed.mjs <latest.json> <market-odds.json> [market-readiness.json]");
  }
  const latest = JSON.parse(readFileSync(latestPath, "utf8"));
  const odds = JSON.parse(readFileSync(oddsPath, "utf8"));
  const readiness = readinessPath ? JSON.parse(readFileSync(readinessPath, "utf8")) : null;
  const feed = buildLiveFeed(latest, odds, { marketReadiness: readiness });
  writeFileSync("matches.json", JSON.stringify(feed, null, 2) + "\n");
  writeFileSync("feed-health.json", JSON.stringify(feed.health, null, 2) + "\n");
  console.log(JSON.stringify(feed.counts, null, 2));
  console.log("BSD_MATCHES_DROPPED=" + feed.health.droppedBsdMatches);
  console.log("BSD_ODDS_DROPPED=" + feed.health.droppedBsdOdds);
}
