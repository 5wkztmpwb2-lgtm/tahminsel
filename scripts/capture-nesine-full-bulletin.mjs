import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { extractNesineMarketPeriodLine } from "./nesine-market-reference-normalizer.mjs";

const HEADERS = {
  Accept: "application/json, text/plain, */*",
  Origin: "https://www.nesine.com",
  Referer: "https://www.nesine.com/iddaa/futbol",
  "User-Agent": "Mozilla/5.0 (compatible; TahminselBulletinCapture/1.0)"
};
const BULLETIN_URL = "https://bulten.nesine.com/api/bulten/getprebultenfull";
const FILTERS_URL = "https://bulten.nesine.com/api/bulten/GetOutcomeGroupFilters?sportId=1";

function text(value) {
  return value === undefined || value === null ? null : String(value).trim() || null;
}
function clean(value) {
  return String(value ?? "")
    .replace(/\s*\(\{\{\s*(?:SOV|AH)\s*\}\}\)\s*/gi, "")
    .replace(/\{\{\s*(?:SOV|AH)\s*\}\}/gi, "")
    .trim();
}
async function getJson(url) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(45000) });
      if (!response.ok) throw new Error("Nesine endpoint HTTP " + response.status);
      return { data: await response.json(), fetchedAt: new Date().toISOString() };
    } catch (error) {
      lastError = error;
      if (attempt === 3) throw error;
      await new Promise(resolve => setTimeout(resolve, attempt * 1200));
    }
  }
  throw lastError;
}
function indexGroups(root) {
  const byKey = new Map();
  const byLiveKey = new Map();
  const signature = group => JSON.stringify({
    key: String(group.key ?? ""),
    liveKey: String(group.liveKey ?? ""),
    masks: (Array.isArray(group.outcomeMasks) ? group.outcomeMasks : [])
      .map(mask => [String(mask.outcomeID ?? ""), Boolean(mask.handicap), mask.handicapType ?? null])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
  });
  const add = (map, id, group) => {
    if (id === undefined || id === null || !String(id).trim() || String(id) === "-1") return;
    const key = String(id);
    const existing = map.get(key);
    if (existing === undefined) {
      map.set(key, { ...group, aliases: group.title ? [group.title] : [] });
      return;
    }
    if (!existing) return;
    if (signature(existing) !== signature(group)) {
      map.set(key, null);
      return;
    }
    const aliases = [...new Set([...(existing.aliases ?? []), group.title].filter(Boolean))];
    const title = [existing.title, group.title].filter(Boolean).sort((a, b) => String(b).length - String(a).length)[0];
    const category = [existing.ctitle, group.ctitle].filter(Boolean).sort((a, b) => String(b).length - String(a).length)[0];
    const outcomeMasks = (existing.outcomeMasks ?? []).map(mask => {
      const peer = (group.outcomeMasks ?? []).find(candidate => String(candidate.outcomeID ?? "") === String(mask.outcomeID ?? ""));
      if (!peer) return mask;
      const maskTitle = [mask.title, peer.title].filter(Boolean).sort((a, b) => String(b).length - String(a).length)[0];
      return { ...mask, title: maskTitle };
    });
    map.set(key, { ...existing, title, ctitle: category, aliases, outcomeMasks });
  };
  const queue = [root];
  const seen = new Set();
  while (queue.length) {
    const item = queue.shift();
    if (!item || typeof item !== "object" || seen.has(item)) continue;
    seen.add(item);
    if (Array.isArray(item)) { queue.push(...item); continue; }
    if (Array.isArray(item.outcomeGroups)) {
      for (const group of item.outcomeGroups) {
        if (!group || typeof group !== "object") continue;
        add(byKey, group.key, group);
        add(byLiveKey, group.liveKey, group);
      }
    }
    queue.push(...Object.values(item).filter(value => value && typeof value === "object"));
  }
  return { byKey, byLiveKey };
}
function resolveGroup(market, groups) {
  const marketTypeId = market?.MTID;
  if (marketTypeId !== undefined && marketTypeId !== null) {
    const match = groups.byKey.get(String(marketTypeId));
    if (match) return match;
  }
  const liveKey = market?.MST;
  if (liveKey !== undefined && liveKey !== null) {
    const match = groups.byLiveKey.get(String(liveKey));
    if (match) return match;
  }
  return null;
}
function oddsState(value) {
  if (value === "-" || value === null || value === undefined || value === "") return "not_opened";
  const number = Number(value);
  if (number === 1) return "not_opened";
  return Number.isFinite(number) && number > 1 ? "open" : "invalid";
}

const [bulletin, filters] = await Promise.all([getJson(BULLETIN_URL), getJson(FILTERS_URL)]);
const feed = bulletin.data;
const allEvents = Array.isArray(feed?.sg?.EA) ? feed.sg.EA : [];
const leagues = Array.isArray(feed?.sg?.LA) ? feed.sg.LA : [];
if (!allEvents.length) throw new Error("Nesine football bulletin contains no events; refusing to publish an empty snapshot.");

const leagueById = new Map(leagues.map(league => [String(league.LID), league]));
const groups = indexGroups(filters.data);
const footballEvents = allEvents.filter(event => Number(event?.TYPE) === 1);
if (!footballEvents.length) throw new Error("No football events (TYPE=1) found; refusing to publish an empty snapshot.");

let marketCount = 0;
let selectionCount = 0;
const fixtures = footballEvents.map(event => {
  const league = leagueById.get(String(event?.LC)) ?? null;
  const sourceMarkets = Array.isArray(event?.MA) && event.MA.length
    ? event.MA
    : Array.isArray(event?.MSA) ? event.MSA : [];
  const markets = sourceMarkets.map(market => {
    const group = resolveGroup(market, groups);
    const sourceSelections = Array.isArray(market?.OCA) ? market.OCA : [];
    const masks = new Map((Array.isArray(group?.outcomeMasks) ? group.outcomeMasks : [])
      .filter(mask => mask?.outcomeID !== undefined && mask?.outcomeID !== null)
      .map(mask => [String(mask.outcomeID), mask]));
    const { line, period } = extractNesineMarketPeriodLine(market);
    const selections = sourceSelections.map(selection => {
      const outcomeId = text(selection?.N ?? selection?.ID ?? selection?.OID);
      const rawName = clean(selection?.ON ?? masks.get(String(selection?.N))?.title ?? selection?.N ?? "");
      const rawOdds = selection?.O ?? selection?.OD ?? null;
      selectionCount++;
      return {
        sourceSelectionId: outcomeId,
        name: rawName || null,
        odds: rawOdds,
        oddsAvailability: oddsState(rawOdds),
        rawProviderSelection: selection
      };
    });
    marketCount++;
    return {
      sourceMarketId: text(market?.MTID ?? market?.MSTID ?? market?.GROUPID ?? market?.GROUP_ID ?? market?.MST ?? market?.MT ?? market?.NO ?? market?.ID),
      sourceMarketTypeId: text(market?.MST),
      sourceMarketRecordId: text(market?.ID),
      sourceMarketNumber: text(market?.NO),
      name: clean(group?.title ?? group?.name ?? group?.marketName ?? group?.label ?? market?.MN ?? group?.ctitle) || null,
      rawMarketName: clean(market?.MN) || null,
      outcomeGroupName: clean(group?.title ?? group?.name ?? group?.marketName ?? group?.label) || null,
      outcomeGroupAliases: Array.isArray(group?.aliases) ? group.aliases : [],
      category: clean(group?.ctitle),
      period,
      line,
      rawSOV: text(market?.SOV),
      rawSOV2: text(market?.SOV2),
      rawSOV3: text(market?.SOV3),
      rawProviderMarket: market,
      selections
    };
  });
  return {
    sourceEventId: text(event?.C),
    eventName: text(event?.ENO),
    date: text(event?.D),
    kickoff: text(event?.T),
    homeTeam: text(event?.HN),
    awayTeam: text(event?.AN),
    league: {
      sourceLeagueId: text(league?.LID ?? event?.LC),
      name: text(league?.N),
      country: text(league?.CN ?? league?.COUNTRY ?? league?.country)
    },
    markets,
    rawProviderEvent: event
  };
});

const snapshot = {
  schemaVersion: 1,
  source: "Nesine public football bulletin",
  sourceEndpoints: { bulletin: BULLETIN_URL, outcomeGroupFilters: FILTERS_URL },
  capturedAt: new Date().toISOString(),
  bulletinFetchedAt: bulletin.fetchedAt,
  filtersFetchedAt: filters.fetchedAt,
  bulletinPayloadSha256: createHash("sha256").update(JSON.stringify(feed)).digest("hex"),
  filtersPayloadSha256: createHash("sha256").update(JSON.stringify(filters.data)).digest("hex"),
  outcomeGroupFilters: filters.data,
  fixtureCount: fixtures.length,
  marketCount,
  selectionCount,
  leagueCount: new Set(fixtures.map(fixture => fixture.league.sourceLeagueId).filter(Boolean)).size,
  fixtures
};

await mkdir("artifacts", { recursive: true });
await writeFile("artifacts/nesine-football-bulletin.json", JSON.stringify(snapshot, null, 2) + "\n", "utf8");
console.log(JSON.stringify({
  status: "success",
  output: "artifacts/nesine-football-bulletin.json",
  fixtureCount: snapshot.fixtureCount,
  leagueCount: snapshot.leagueCount,
  marketCount: snapshot.marketCount,
  selectionCount: snapshot.selectionCount,
  bsdApiCalls: 0,
  supabaseCalls: 0
}));
