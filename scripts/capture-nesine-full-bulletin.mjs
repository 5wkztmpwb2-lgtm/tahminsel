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

async function getText(url) {
  const response = await fetch(url, { headers: { ...HEADERS, Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "User-Agent": "Mozilla/5.0 (compatible; TahminselMarketCatalogAudit/1.0)" }, signal: AbortSignal.timeout(45000) });
  if (!response.ok) throw new Error("Nesine catalog HTTP " + response.status + " for " + url);
  return response.text();
}
function extractBalanced(source, start, openChar = "{", closeChar = "}") {
  let depth = 0, quote = null, escaped = false;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) { escaped = false; continue; }
      if (ch === "\\") { escaped = true; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === openChar) depth++;
    else if (ch === closeChar && --depth === 0) return source.slice(start, i + 1);
  }
  return null;
}
function readJsString(source, key) {
  const marker = key + ':"', at = source.indexOf(marker);
  if (at < 0) return null;
  let value = "", escaped = false;
  for (let i = at + marker.length; i < source.length; i++) {
    const ch = source[i];
    if (escaped) { value += ch === "n" ? "\\n" : ch === "t" ? "\\t" : ch; escaped = false; continue; }
    if (ch === "\\") { escaped = true; continue; }
    if (ch === '"') return value;
    value += ch;
  }
  return null;
}
function parseOfficialValues(entry, key) {
  const at = entry.indexOf(key + ":[");
  if (at < 0) return [];
  const start = entry.indexOf("[", at), array = extractBalanced(entry, start, "[", "]");
  if (!array) return [];
  const values = [];
  for (const match of array.slice(1, -1).matchAll(/\\{[^{}]*\\}/g)) {
    const id = match[0].match(/\\bid:([^,}]+)/)?.[1]?.trim().replace(/^["']|["']$/g, "");
    if (id) values.push({ id, title: readJsString(match[0], "title"), couponTitle: readJsString(match[0], "couponTitle") });
  }
  return values;
}
function parseOfficialOutcomeGroups(script) {
  const markerAt = script.indexOf("OutcomeGroups:");
  if (markerAt < 0) throw new Error("Official Nesine CCAll bundle has no OutcomeGroups dictionary");
  const rootStart = script.indexOf("{", markerAt), root = extractBalanced(script, rootStart);
  if (!root) throw new Error("Could not parse official Nesine OutcomeGroups");
  const sportMarker = root.indexOf("1:");
  if (sportMarker < 0) throw new Error("Nesine football OutcomeGroups[1] is missing");
  const sportStart = root.indexOf("{", sportMarker + 2), sport = extractBalanced(root, sportStart);
  if (!sport) throw new Error("Could not parse Nesine football OutcomeGroups[1]");
  const result = new Map();
  let cursor = 1;
  while (cursor < sport.length - 1) {
    while (cursor < sport.length && /[,\\s]/.test(sport[cursor])) cursor++;
    const key = /^(\\d+):\\{/.exec(sport.slice(cursor));
    if (!key) break;
    const id = key[1], start = cursor + key[0].length - 1, entry = extractBalanced(sport, start);
    if (!entry) throw new Error("Could not parse Nesine official market " + id);
    result.set(id, {
      title: readJsString(entry, "Title"),
      couponTitle: readJsString(entry, "CouponTitle"),
      bultenTitle: readJsString(entry, "BultenTitle"),
      values: parseOfficialValues(entry, "Value"),
      bultenValues: parseOfficialValues(entry, "BultenValue")
    });
    cursor = start + entry.length;
  }
  if (result.size < 150) throw new Error("Nesine official market catalog unexpectedly small: " + result.size);
  return result;
}
function parseMarketTypeCategories(script) {
  const markerAt = script.indexOf("MoreOddsTabs:");
  if (markerAt < 0) throw new Error("BetListConstants bundle has no MoreOddsTabs dictionary");
  const groupsAt = script.indexOf("Groups:[", markerAt);
  if (groupsAt < 0) throw new Error("Nesine football MoreOddsTabs.Groups is missing");
  const arrayStart = script.indexOf("[", groupsAt), groupsArray = extractBalanced(script, arrayStart, "[", "]");
  if (!groupsArray) throw new Error("Could not parse Nesine MoreOddsTabs.Groups");
  const result = new Map();
  const pattern = /Title:"((?:\\.|[^"\\])*)",Id:\\d+,TypeIds:\\[([^\\]]*)\\]/g;
  for (const match of groupsArray.matchAll(pattern)) {
    const title = readJsString(match[0], "Title");
    if (!title) continue;
    for (const id of match[2].match(/\\d+/g) ?? []) {
      const existing = result.get(id);
      if (existing === undefined) result.set(id, title);
      else if (existing !== title) result.set(id, null);
    }
  }
  if (result.size < 100) throw new Error("Nesine market category dictionary unexpectedly small: " + result.size);
  return result;
}
function formatOfficialMarketTitle(value, line) {
  if (!value) return null;
  let result = value;
  if (line && line !== "0") result = result.replace(/\\{\\{\\s*(?:handicap|SOV|AH)\\s*\\}\\}/gi, line);
  else result = result.replace(/\\{\\{\\s*(?:handicap|SOV|AH)\\s*\\}\\}/gi, "");
  return result.replace(/\\s{2,}/g, " ").trim();
}
async function fetchOfficialMarketDictionary() {
  const pageUrl = "https://www.nesine.com/iddaa/futbol", html = await getText(pageUrl);
  const cc = html.match(/<script\\b[^>]*src=["']([^"']*CCAll\\.min\\.js[^"']*)["'][^>]*>/i);
  const constants = html.match(/<script\\b[^>]*src=["']([^"']*BetListConstants\\.min\\.js[^"']*)["'][^>]*>/i);
  if (!cc?.[1] || !constants?.[1]) throw new Error("Official Nesine market dictionary bundle URLs are missing");
  const scriptUrl = new URL(cc[1], pageUrl).href, constantsUrl = new URL(constants[1], pageUrl).href;
  const [script, constantsScript] = await Promise.all([getText(scriptUrl), getText(constantsUrl)]);
  const groups = parseOfficialOutcomeGroups(script), categories = parseMarketTypeCategories(constantsScript);
  const sha = createHash("sha256").update(script + constantsScript).digest("hex");
  return { groups, categories, scriptUrl, constantsUrl, sha };
}

async function getText(url) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { ...HEADERS, Accept: "text/html,application/javascript,*/*" },
        signal: AbortSignal.timeout(45000)
      });
      if (!response.ok) throw new Error("Nesine catalog HTTP " + response.status);
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt === 3) throw error;
      await new Promise(resolve => setTimeout(resolve, attempt * 1200));
    }
  }
  throw lastError;
}
function extractBalanced(source, start, openChar = "{", closeChar = "}") {
  let depth = 0, quote = null, escaped = false;
  let lineComment = false, blockComment = false;
  for (let i = start; i < source.length; i++) {
    const ch = source[i], next = source[i + 1];
    if (lineComment) { if (ch === "\n") lineComment = false; continue; }
    if (blockComment) { if (ch === "*" && next === "/") { blockComment = false; i++; } continue; }
    if (quote) {
      if (escaped) { escaped = false; continue; }
      if (ch === "\\") { escaped = true; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "/" && next === "/") { lineComment = true; i++; continue; }
    if (ch === "/" && next === "*") { blockComment = true; i++; continue; }
    if (ch === "'" || ch === '"' || ch === String.fromCharCode(96)) { quote = ch; continue; }
    if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) return { value: source.slice(start, i + 1), end: i + 1 };
    }
  }
  return null;
}
function readJsString(source, key) {
  const marker = key + ':"';
  const at = source.indexOf(marker);
  if (at < 0) return null;
  let value = "", escaped = false;
  for (let i = at + marker.length; i < source.length; i++) {
    const ch = source[i];
    if (escaped) {
      value += ch === "n" ? "\n" : ch === "t" ? "\t" : ch;
      escaped = false;
      continue;
    }
    if (ch === "\\") { escaped = true; continue; }
    if (ch === '"') return value;
    value += ch;
  }
  return null;
}
function parseOutcomeOptions(entry, key) {
  const marker = key + ":[";
  const at = entry.indexOf(marker);
  if (at < 0) return [];
  const start = entry.indexOf("[", at);
  const array = extractBalanced(entry, start, "[", "]");
  if (!array) return [];
  const result = [];
  for (const match of array.value.slice(1, -1).matchAll(/\{[^{}]*\}/g)) {
    const object = match[0];
    const idMatch = object.match(/\bid:([^,}]+)/);
    if (!idMatch) continue;
    const id = idMatch[1].trim().replace(/^["']|["']$/g, "");
    result.push({ id, title: readJsString(object, "title"), couponTitle: readJsString(object, "couponTitle") });
  }
  return result;
}
function parseNesineOutcomeGroups(script) {
  const marker = "OutcomeGroups:";
  const markerAt = script.indexOf(marker);
  if (markerAt < 0) throw new Error("CCAll bundle has no OutcomeGroups dictionary");
  const objectStart = script.indexOf("{", markerAt + marker.length);
  const allGroups = extractBalanced(script, objectStart);
  if (!allGroups) throw new Error("Could not parse Nesine OutcomeGroups object");
  const sportMarker = allGroups.value.indexOf("1:");
  if (sportMarker < 0) throw new Error("Nesine football OutcomeGroups[1] is missing");
  const sportStart = allGroups.value.indexOf("{", sportMarker + 2);
  const sportGroups = extractBalanced(allGroups.value, sportStart);
  if (!sportGroups) throw new Error("Could not parse Nesine football OutcomeGroups[1]");
  const result = new Map();
  let cursor = 1;
  while (cursor < sportGroups.value.length - 1) {
    while (cursor < sportGroups.value.length && /[,\s]/.test(sportGroups.value[cursor])) cursor++;
    const keyMatch = /^(\d+):\{/.exec(sportGroups.value.slice(cursor));
    if (!keyMatch) break;
    const marketId = keyMatch[1];
    const entryStart = cursor + keyMatch[0].length - 1;
    const entry = extractBalanced(sportGroups.value, entryStart);
    if (!entry) throw new Error("Could not parse Nesine market type " + marketId);
    result.set(marketId, {
      title: readJsString(entry.value, "Title"),
      couponTitle: readJsString(entry.value, "CouponTitle"),
      bultenTitle: readJsString(entry.value, "BultenTitle"),
      values: parseOutcomeOptions(entry.value, "Value"),
      bultenValues: parseOutcomeOptions(entry.value, "BultenValue")
    });
    cursor = entry.end;
  }
  if (result.size < 150) throw new Error("Nesine OutcomeGroups dictionary unexpectedly small: " + result.size);
  return result;
}
function parseMarketTypeCategories(script) {
  const markerAt = script.indexOf("MoreOddsTabs:");
  if (markerAt < 0) throw new Error("BetListConstants bundle has no MoreOddsTabs dictionary");
  const groupsAt = script.indexOf("Groups:[", markerAt);
  if (groupsAt < 0) throw new Error("Nesine football MoreOddsTabs.Groups is missing");
  const arrayStart = script.indexOf("[", groupsAt);
  const groupsArray = extractBalanced(script, arrayStart, "[", "]");
  if (!groupsArray) throw new Error("Could not parse Nesine MoreOddsTabs.Groups");
  const result = new Map();
  const pattern = /Title:"((?:\\.|[^"\\])*)",Id:\d+,TypeIds:\[([^\]]*)\]/g;
  for (const match of groupsArray.value.matchAll(pattern)) {
    const title = readJsString(match[0], "Title");
    if (!title) continue;
    for (const id of match[2].match(/\d+/g) ?? []) {
      const existing = result.get(id);
      if (existing === undefined) result.set(id, title);
      else if (existing !== title) result.set(id, null);
    }
  }
  if (result.size < 100) throw new Error("Nesine market category dictionary unexpectedly small: " + result.size);
  return result;
}
async function fetchNesineOutcomeGroups() {
  const pageUrl = "https://www.nesine.com/iddaa/futbol";
  const html = await getText(pageUrl);
  const ccMatch = html.match(/<script\b[^>]*src=["']([^"']*CCAll\.min\.js[^"']*)["'][^>]*>/i);
  const constantsMatch = html.match(/<script\b[^>]*src=["']([^"']*BetListConstants\.min\.js[^"']*)["'][^>]*>/i);
  if (!ccMatch?.[1]) throw new Error("Could not find official Nesine CCAll.min.js URL");
  if (!constantsMatch?.[1]) throw new Error("Could not find official Nesine BetListConstants.min.js URL");
  const scriptUrl = new URL(ccMatch[1], pageUrl).href;
  const constantsUrl = new URL(constantsMatch[1], pageUrl).href;
  const [script, constantsScript] = await Promise.all([getText(scriptUrl), getText(constantsUrl)]);
  return {
    groups: parseNesineOutcomeGroups(script),
    categories: parseMarketTypeCategories(constantsScript),
    scriptUrl,
    constantsUrl,
    sha256: createHash("sha256").update(script + constantsScript).digest("hex")
  };
}
function formatMarketName(value, line) {
  if (!value) return null;
  let result = value;
  if (line && line !== "0") {
    result = result.replace(/\{\{\s*(?:handicap|SOV|AH)\s*\}\}/gi, line);
  } else {
    result = result.replace(/\s*\(\s*\{\{\s*(?:handicap|SOV|AH)\s*\}\}\s*\)/gi, "");
    result = result.replace(/\{\{\s*(?:handicap|SOV|AH)\s*\}\}/gi, "");
  }
  return result.replace(/\s{2,}/g, " ").trim();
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

const [bulletin, filters, marketDictionary] = await Promise.all([getJson(BULLETIN_URL), getJson(FILTERS_URL), fetchNesineOutcomeGroups()]);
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
    const marketTypeId = text(market?.MTID);
    const typeInfo = marketTypeId ? marketDictionary.groups.get(marketTypeId) ?? null : null;
    const sourceSelections = Array.isArray(market?.OCA) ? market.OCA : [];
    const masks = new Map((Array.isArray(group?.outcomeMasks) ? group.outcomeMasks : [])
      .filter(mask => mask?.outcomeID !== undefined && mask?.outcomeID !== null)
      .map(mask => [String(mask.outcomeID), mask]));
    const { line, period } = extractNesineMarketPeriodLine(market);
    const selections = sourceSelections.map(selection => {
      const outcomeId = text(selection?.N ?? selection?.ID ?? selection?.OID);
      const outcomeOption = typeInfo?.bultenValues.find(option => option.id === String(selection?.N)) ??
        typeInfo?.values.find(option => option.id === String(selection?.N)) ?? null;
      const rawName = clean(selection?.ON ?? outcomeOption?.title ?? masks.get(String(selection?.N))?.title ?? selection?.N ?? "");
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
      name: clean(typeInfo?.title ?? market?.MN ?? group?.title ?? group?.name ?? group?.marketName ?? group?.label ?? group?.ctitle) || null,
      marketDisplayName: formatMarketName(clean(typeInfo?.title ?? market?.MN ?? group?.title ?? group?.name ?? group?.marketName ?? group?.label ?? group?.ctitle), line),
      marketCouponTitle: formatMarketName(typeInfo?.couponTitle ?? null, line),
      marketBultenTitle: formatMarketName(typeInfo?.bultenTitle ?? null, line),
      marketNameSource: typeInfo ? "nesine_coupon_constants" : market?.MN ? "nesine_event_market" : group ? "nesine_outcome_group_filter" : "unresolved",
      marketTypeGroup: marketDictionary.categories.get(marketTypeId ?? "") ?? null,
      rawMarketName: clean(market?.MN) || null,
      outcomeGroupName: clean(group?.title ?? group?.name ?? group?.marketName ?? group?.label) || null,
      outcomeGroupAliases: Array.isArray(group?.aliases) ? group.aliases : [],
      category: clean(group?.ctitle) ?? marketDictionary.categories.get(marketTypeId ?? "") ?? null,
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
  sourceEndpoints: { bulletin: BULLETIN_URL, outcomeGroupFilters: FILTERS_URL, marketDictionary: marketDictionary.scriptUrl, marketTypeGroups: marketDictionary.constantsUrl },
  capturedAt: new Date().toISOString(),
  bulletinFetchedAt: bulletin.fetchedAt,
  filtersFetchedAt: filters.fetchedAt,
  marketDictionarySha256: marketDictionary.sha,
  marketTypeCount: marketDictionary.groups.size,
  marketCategoryCount: marketDictionary.categories.size,
  bulletinPayloadSha256: createHash("sha256").update(JSON.stringify(feed)).digest("hex"),
  filtersPayloadSha256: createHash("sha256").update(JSON.stringify(filters.data)).digest("hex"),
  marketDictionarySha256: marketDictionary.sha256,
  marketTypeCount: marketDictionary.groups.size,
  marketTypeGroupCount: marketDictionary.categories.size,
  outcomeGroupFilters: filters.data,
  fixtureCount: fixtures.length,
  marketCount,
  selectionCount,
  namedMarketCount: fixtures.reduce((sum, fixture) => sum + fixture.markets.filter(market => market.name).length, 0),
  namedSelectionCount: fixtures.reduce((sum, fixture) => sum + fixture.markets.reduce((marketSum, market) => marketSum + market.selections.filter(selection => selection.name).length, 0), 0),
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
