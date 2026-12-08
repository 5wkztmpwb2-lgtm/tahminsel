import { mkdirSync, writeFileSync } from "node:fs";
import { createProductionBettingMappingRegistry, getProductionMarketMappingReadiness } from "../src/domain/bets/index.js";
import { INITIAL_MARKET_CATALOG } from "../src/domain/bets/catalog.js";
import { readFile } from "node:fs/promises";
import { extractNesineMarketPeriodLine } from "./nesine-market-reference-normalizer.mjs";

const HEADERS = {
  Accept: "application/json, text/plain, */*",
  Origin: "https://www.nesine.com",
  Referer: "https://www.nesine.com/iddaa/futbol",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
};
const BULLETIN_URL = "https://bulten.nesine.com/api/bulten/getprebultenfull";
const FILTERS_URL = "https://bulten.nesine.com/api/bulten/GetOutcomeGroupFilters?sportId=1";

function buildMarketGroupIndex(value: unknown): Map<string, Record<string, unknown>> {
  const index = new Map<string, Record<string, unknown>>();
  const queue: unknown[] = [value];
  const visited = new Set<object>();
  while (queue.length) {
    const current = queue.shift();
    if (!current || typeof current !== "object" || visited.has(current)) continue;
    visited.add(current);
    if (Array.isArray(current)) {
      queue.push(...current);
      continue;
    }
    const record = current as Record<string, unknown>;
    if (Array.isArray(record.outcomeGroups)) {
      for (const item of record.outcomeGroups) {
        if (!item || typeof item !== "object") continue;
        const group = item as Record<string, unknown>;
        const identifiers = [
          group.key, group.id, group.ID, group.MST, group.marketId,
          group.marketID, group.outcomeGroupId, group.outcomeGroupID,
          group.code, group.value,
        ];
        for (const id of identifiers) {
          if (id !== undefined && id !== null && String(id).trim()) index.set(String(id), group);
        }
      }
    }
    for (const child of Object.values(record)) if (child && typeof child === "object") queue.push(child);
  }
  return index;
}

function resolveMarketGroup(market: Record<string, unknown>, groups: Map<string, Record<string, unknown>>) {
  // Never fall back to MST/MT/NO/ID: those are market-type or record
  // identifiers and can resolve to an unrelated outcome group.
  const identifiers = [
    market.MTID, market.GROUPID, market.GROUP_ID,
    market.MKTID, market.OUTCOME_GROUP_ID, market.OUTCOMEGROUPID,
  ];
  for (const id of identifiers) {
    if (id !== undefined && id !== null && groups.has(String(id))) return groups.get(String(id))!;
  }
  return undefined;
}

function clean(value: unknown): string {
  return String(value ?? "")
    .replace(/\s*\(\{\{\s*(?:SOV|AH|handicap)\s*\}\}\)\s*/gi, "")
    .replace(/\{\{\s*(?:SOV|AH|handicap)\s*\}\}/gi, "")
    .trim();
}

function groupTitle(group: Record<string, unknown> | undefined): string {
  for (const value of [group?.title, group?.name, group?.marketName, group?.label, group?.ctitle]) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(45_000) });
  if (!response.ok) throw new Error("Nesine endpoint HTTP " + response.status + " for " + url);
  return response.json();
}

async function getText(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { ...HEADERS, Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "User-Agent": "Mozilla/5.0 (compatible; TahminselMarketCatalogAudit/1.0)" },
    signal: AbortSignal.timeout(45_000)
  });
  if (!response.ok) throw new Error("Nesine catalog HTTP " + response.status + " for " + url);
  return response.text();
}
function extractBalanced(source: string, start: number, openChar = "{", closeChar = "}") {
  let depth = 0, quote: string | null = null, escaped = false;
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
    else if (ch === closeChar && --depth === 0) return { value: source.slice(start, i + 1), end: i + 1 };
  }
  return null;
}
function readJsString(source: string, key: string): string | null {
  const marker = key + ':"';
  const at = source.indexOf(marker);
  if (at < 0) return null;
  let value = "", escaped = false;
  for (let i = at + marker.length; i < source.length; i++) {
    const ch = source[i];
    if (escaped) { value += ch === "n" ? "\n" : ch === "t" ? "\t" : ch; escaped = false; continue; }
    if (ch === "\\") { escaped = true; continue; }
    if (ch === '"') return value;
    value += ch;
  }
  return null;
}
function parseOfficialOutcomeOptions(entry: string, key: string) {
  const at = entry.indexOf(key + ":[");
  if (at < 0) return [] as Array<{ id: string; title: string | null; couponTitle: string | null }>;
  const start = entry.indexOf("[", at);
  const array = extractBalanced(entry, start, "[", "]");
  if (!array) return [] as Array<{ id: string; title: string | null; couponTitle: string | null }>;
  const result: Array<{ id: string; title: string | null; couponTitle: string | null }> = [];
  for (const match of array.value.slice(1, -1).matchAll(/\{[^{}]*\}/g)) {
    const object = match[0], id = object.match(/\bid:([^,}]+)/)?.[1]?.trim().replace(/^["']|["']$/g, "");
    if (id) result.push({ id, title: readJsString(object, "title"), couponTitle: readJsString(object, "couponTitle") });
  }
  return result;
}
function parseNesineOutcomeGroups(script: string) {
  const markerAt = script.indexOf("OutcomeGroups:");
  if (markerAt < 0) throw new Error("Official Nesine CCAll bundle has no OutcomeGroups dictionary");
  const rootStart = script.indexOf("{", markerAt);
  const root = extractBalanced(script, rootStart);
  if (!root) throw new Error("Could not parse official Nesine OutcomeGroups");
  const sportMarker = root.value.indexOf("1:");
  if (sportMarker < 0) throw new Error("Official Nesine football OutcomeGroups[1] is missing");
  const sportStart = root.value.indexOf("{", sportMarker + 2);
  const sport = extractBalanced(root.value, sportStart);
  if (!sport) throw new Error("Could not parse official Nesine football market catalog");
  const result = new Map<string, {
    title: string | null;
    couponTitle: string | null;
    bultenTitle: string | null;
    values: Array<{ id: string; title: string | null; couponTitle: string | null }>;
    bultenValues: Array<{ id: string; title: string | null; couponTitle: string | null }>;
  }>();
  let cursor = 1;
  while (cursor < sport.value.length - 1) {
    while (cursor < sport.value.length && /[,\s]/.test(sport.value[cursor])) cursor++;
    const keyMatch = /^(\d+):\{/.exec(sport.value.slice(cursor));
    if (!keyMatch) break;
    const id = keyMatch[1], entryStart = cursor + keyMatch[0].length - 1;
    const entry = extractBalanced(sport.value, entryStart);
    if (!entry) throw new Error("Could not parse official Nesine market " + id);
    result.set(id, {
      title: readJsString(entry.value, "Title"),
      couponTitle: readJsString(entry.value, "CouponTitle"),
      bultenTitle: readJsString(entry.value, "BultenTitle"),
      values: parseOfficialOutcomeOptions(entry.value, "Value"),
      bultenValues: parseOfficialOutcomeOptions(entry.value, "BultenValue"),
    });
    cursor = entry.end;
  }
  if (result.size < 150) throw new Error("Official Nesine market catalog unexpectedly small: " + result.size);
  return result;
}
async function fetchNesineOutcomeGroups() {
  const pageUrl = "https://www.nesine.com/iddaa/futbol";
  const html = await getText(pageUrl);
  const match = html.match(/<script\b[^>]*src=["']([^"']*CCAll\.min\.js[^"']*)["'][^>]*>/i);
  if (!match?.[1]) throw new Error("Could not find official Nesine CCAll.min.js URL");
  return parseNesineOutcomeGroups(await getText(new URL(match[1], pageUrl).href));
}

const [filters, officialOutcomeGroups] = await Promise.all([getJson(FILTERS_URL), fetchNesineOutcomeGroups()]);
let capturedSnapshot: Record<string, unknown> | undefined;
for (const snapshotPath of ["artifacts/nesine-football-bulletin.json", "nesine-football-bulletin.json"]) {
  try {
    const snapshotText = await readFile(snapshotPath, "utf8");
    const parsedSnapshot: unknown = JSON.parse(snapshotText);
    if (parsedSnapshot && typeof parsedSnapshot === "object" && Array.isArray((parsedSnapshot as Record<string, unknown>).fixtures)) {
      capturedSnapshot = parsedSnapshot as Record<string, unknown>;
      break;
    }
  } catch {
    // Try the next known snapshot path; standalone audits may use the live fallback.
  }
}
const capturedFixtures = Array.isArray(capturedSnapshot?.fixtures) ? capturedSnapshot!.fixtures as Array<Record<string, unknown>> : [];
const snapshotEvents: Array<Record<string, unknown>> = capturedFixtures.map(fixture => ({
  TYPE: 1,
  MA: (Array.isArray(fixture.markets) ? fixture.markets : []).map(marketValue => {
    const market = marketValue as Record<string, unknown>;
    const rawProviderMarket = market.rawProviderMarket && typeof market.rawProviderMarket === "object"
      ? market.rawProviderMarket as Record<string, unknown>
      : {};
    const selections = Array.isArray(market.selections) ? market.selections as Array<Record<string, unknown>> : [];
    return {
      ...rawProviderMarket,
      MN: market.rawMarketName ?? market.name ?? rawProviderMarket.MN,
      MTID: rawProviderMarket.MTID ?? market.sourceMarketTypeId,
      SOV: rawProviderMarket.SOV ?? market.rawSOV ?? market.line,
      OCA: selections.map(selection => {
        const rawProviderSelection = selection.rawProviderSelection && typeof selection.rawProviderSelection === "object"
          ? selection.rawProviderSelection as Record<string, unknown>
          : {};
        return {
          ...rawProviderSelection,
          N: selection.sourceSelectionId ?? rawProviderSelection.N,
          O: selection.odds ?? rawProviderSelection.O,
          ON: selection.name ?? rawProviderSelection.ON,
        };
      }),
    };
  }),
}));
const liveFeedValue = snapshotEvents.length ? null : await getJson(BULLETIN_URL);
const liveFeed = liveFeedValue && typeof liveFeedValue === "object"
  ? liveFeedValue as { sg?: { EA?: unknown[] } }
  : undefined;
const liveEvents = Array.isArray(liveFeed?.sg?.EA) ? liveFeed!.sg!.EA as Array<Record<string, unknown>> : [];
const events = snapshotEvents.length ? snapshotEvents : liveEvents;
if (events.length === 0) throw new Error("Nesine football bulletin returned no events");

const groups = buildMarketGroupIndex(filters);
const registry = createProductionBettingMappingRegistry();
const matched = new Map<string, { marketId: string; selectionId: string; rawMarketName: string; rawSelectionName: string; line?: number }>();
const unknown = new Map<string, {
  rawMarketName: string; rawSelectionName: string; mappingMarketName?: string; formattedMappingMarketName?: string;
  sourceMarketTypeId?: string; sourceMarketName?: string; sourceOutcomeId?: string; sourceOutcomeLabel?: string;
  filterGroupTitle?: string; officialMarketTitle?: string; officialMarketCouponTitle?: string; officialMarketBultenTitle?: string;
  line?: number; reason?: string
}>();
const conflicted = new Map<string, { rawMarketName: string; rawSelectionName: string; line?: number; reason?: string }>();
const blockedRawSelectionDiagnostics: Array<Record<string, unknown>> = [];
let fixtureCount = 0;
let sourceSelectionRows = 0;
let unopenedPlaceholderSelectionCount = 0;

for (const eventValue of events) {
  if (!eventValue || typeof eventValue !== "object") continue;
  const event = eventValue as Record<string, unknown>;
  if (Number(event.TYPE) !== 1) continue;
  fixtureCount++;
  const combinedMarkets = [
    ...(Array.isArray(event.MSA) ? event.MSA : []),
    ...(Array.isArray(event.MA) ? event.MA : []),
  ];
  const uniqueMarkets = new Map();
  for (const market of combinedMarkets) {
    if (!market || typeof market !== "object") continue;
    const record = market;
    const fallbackKey = [record.MTID, record.MN, record.SOV, record.SOV2, record.SOV3].map(value => String(value ?? "")).join("|");
    const marketKey = String(record.ID ?? record.id ?? record.MV ?? record.NO ?? fallbackKey);
    uniqueMarkets.set(marketKey, market);
  }
  const marketRows = [...uniqueMarkets.values()];

  for (const marketValue of marketRows) {
    if (!marketValue || typeof marketValue !== "object") continue;
    const market = marketValue as Record<string, unknown>;
    const group = resolveMarketGroup(market, groups);
    const officialMarket = officialOutcomeGroups.get(String(market.MTID));
    // Use the official outcome-group filter title first: it is the exact label
    // used by the live bulletin UI and by the market-reference inventory.
    const sourceMarketTitle = [groupTitle(group), market.MN, officialMarket?.title]
      .find(value => typeof value === "string" && value.trim()) as string | undefined;
    const templateMarketTitle = [groupTitle(group), market.MN, officialMarket?.title]
      .find(value => typeof value === "string" && /\{\{\s*(?:SOV|AH|handicap)\s*\}\}/i.test(value)) as string | undefined;
    const mappingMarketName = templateMarketTitle
      ? templateMarketTitle.replace(/\{\{\s*(?:SOV|AH|handicap)\s*\}\}/gi, "{{handicap}}").replace(/\s+/g, " ").trim()
      : clean(sourceMarketTitle);
    const rawMarketName = clean(sourceMarketTitle);
    if (!mappingMarketName || !rawMarketName) continue;

    // Nesine's period-market feed may place the actual line in SOV3 rather than SOV.
    // Preserve the official {{handicap}} template for exact mapping and pass the source line separately.
    const sourceLine = extractNesineMarketPeriodLine({
      SOV: typeof market.SOV === "string" || typeof market.SOV === "number" ? market.SOV : null,
      SOV2: typeof market.SOV2 === "string" || typeof market.SOV2 === "number" ? market.SOV2 : null,
      SOV3: typeof market.SOV3 === "string" || typeof market.SOV3 === "number" ? market.SOV3 : null,
    }).line;
    const parsedLine = sourceLine === null ? null : Number(String(sourceLine).replace(",", "."));
    const hasDynamicLineTemplate = templateMarketTitle !== undefined;
    const hasExplicitGoalLine = rawMarketName.endsWith(" Gol Alt/Üst") &&
      rawMarketName.charCodeAt(0) >= 48 && rawMarketName.charCodeAt(0) <= 57;
    const hasTeamGoalLine = (rawMarketName.startsWith("Ev Sahibi ") || rawMarketName.startsWith("Deplasman ")) &&
      rawMarketName.endsWith(" Gol Alt/Üst");
    const hasExplicitCornerLine = rawMarketName.endsWith("Korner Alt/Üst");
    const hasExplicitCardLine = rawMarketName.endsWith("Kart Puanı Alt/Üst");
    const hasExplicitBothHalvesLine = /^İki Yarı da \d+[,.]\d+ (?:Alt|Üst)$/.test(rawMarketName);
    const hasExplicitHandicapLine = rawMarketName === "Handikaplı Maç Sonucu" || /Korner Handikap/.test(rawMarketName);
    const hasExplicitCombinedGoalLine = rawMarketName.startsWith("Maç Sonucu ve ") &&
      /\d+[,.]\d+\s*Alt\/Üst$/.test(rawMarketName);
    const hasExplicitFirstHalfGoalLine = /^1\.Y\s+\d+[,.]\d+\s+Alt\s*\/\s*Üst$/.test(rawMarketName);
    const hasFirstHalfResultTotalLine = /^1\.Y Sonucu ve 1\.Y \d+[,.]\d+\s*Alt\/Üst$/.test(rawMarketName);
    const hasTotalGoalsBttsLine = /^\d+[,.]\d+\s*Alt\/Üst ve Karşılıklı Gol$/.test(rawMarketName);
    const labelLineMatch = /(?:^|\s)(\d+[,.]\d+)\s*(?:Gol Alt\/Üst|Alt\s*\/\s*Üst(?:\s+ve\s+Karşılıklı\s+Gol)?|Alt|Üst)$/.exec(rawMarketName);
    const labelLine = labelLineMatch ? Number(labelLineMatch[1].replace(",", ".")) : undefined;
    const line = (hasDynamicLineTemplate || hasExplicitGoalLine || hasTeamGoalLine || hasExplicitCornerLine || hasExplicitCardLine ||
      hasExplicitHandicapLine || hasExplicitCombinedGoalLine || hasExplicitFirstHalfGoalLine || hasExplicitBothHalvesLine ||
      hasFirstHalfResultTotalLine || hasTotalGoalsBttsLine) &&
      ((parsedLine !== null && Number.isFinite(parsedLine) &&
        (hasExplicitHandicapLine || parsedLine > 0)) ||
        (labelLine !== undefined && Number.isFinite(labelLine) && labelLine > 0))
      ? (parsedLine !== null && Number.isFinite(parsedLine) &&
          (hasExplicitHandicapLine || parsedLine > 0) ? parsedLine : labelLine)
      : undefined;

    const lineLabel = line === undefined
      ? undefined
      : (Number.isInteger(line) ? String(line) : String(line).replace(".", ","));
    const formattedMappingMarketName = templateMarketTitle && lineLabel
      ? templateMarketTitle.replace(/\{\{\s*(?:SOV|AH|handicap)\s*\}\}/gi, lineLabel).replace(/\s+/g, " ").trim()
      : rawMarketName;

    const selections = Array.isArray(market.OCA) ? market.OCA : [];
    const masks = Array.isArray(group?.outcomeMasks) ? group!.outcomeMasks as Array<Record<string, unknown>> : [];
    const maskMap = new Map(masks
      .filter(mask => mask.outcomeID !== undefined && mask.outcomeID !== null)
      .map(mask => [String(mask.outcomeID), mask]));
    for (const selectionValue of selections) {
      if (!selectionValue || typeof selectionValue !== "object") continue;
      const selection = selectionValue as Record<string, unknown>;
      const officialOutcome = officialMarket?.bultenValues.find(option => option.id === String(selection.N)) ??
        officialMarket?.values.find(option => option.id === String(selection.N));
      // Filter-group masks carry the UI label in most markets. When a mask is only
      // the numeric code 1/2, prefer a descriptive official CCAll outcome label (e.g. Alt/Üst).
      const maskSelectionName = clean(maskMap.get(String(selection.N))?.title);
      const officialSelectionName = clean(officialOutcome?.title);
      const numericMask = maskSelectionName !== null && /^[12]$/.test(maskSelectionName);
      const descriptiveOfficial = officialSelectionName !== null && !/^[12]$/.test(officialSelectionName);
      const rawSelectionName = clean(selection.ON ??
        (numericMask && descriptiveOfficial ? officialSelectionName : maskSelectionName ?? officialSelectionName ?? selection.N));
      if (!rawSelectionName) continue;
      sourceSelectionRows++;
      // Nesine includes a dash row at odds 1.00 for unopened player/event options.
      // It is a bulletin placeholder, not a selectable outcome; keep it out of mapping failures.
      if (rawSelectionName === "-" && Number(selection.O) === 1) {
        unopenedPlaceholderSelectionCount++;
        continue;
      }
      if (rawMarketName === "Kart Puanı Alt/Üst" && blockedRawSelectionDiagnostics.length < 120) {
        blockedRawSelectionDiagnostics.push({
          rawMarketName,
          marketKeys: Object.keys(market).sort(),
          marketIdentifiers: Object.fromEntries(Object.entries(market).filter(([key]) => /id|group|market|type|name|mask|outcome/i.test(key))),
          group: group ? { keys: Object.keys(group).sort(), title: groupTitle(group), outcomeMasks: group.outcomeMasks ?? null } : null,
          selection,
        });
      }
      const resolutionNames = [...new Set([mappingMarketName, formattedMappingMarketName, rawMarketName])];
      let result = registry.resolve("nesine", resolutionNames[0], rawSelectionName, line);
      for (const candidateName of resolutionNames.slice(1)) {
        if (result.status !== "unknown") break;
        result = registry.resolve("nesine", candidateName, rawSelectionName, line);
      }
      const sourceMarketTypeId = market.MTID === undefined || market.MTID === null ? undefined : String(market.MTID);
      const sourceMarketName = typeof market.MN === "string" ? clean(market.MN) : undefined;
      const key = [sourceMarketTypeId ?? "", rawMarketName, rawSelectionName, line ?? ""].join("::");
      const item = {
        rawMarketName, rawSelectionName, mappingMarketName, formattedMappingMarketName,
        ...(sourceMarketTypeId ? { sourceMarketTypeId } : {}),
        ...(sourceMarketName ? { sourceMarketName } : {}),
        ...(typeof selection.N !== "undefined" ? { sourceOutcomeId: String(selection.N) } : {}),
        ...(typeof selection.ON === "string" ? { sourceOutcomeLabel: clean(selection.ON) } : {}),
        ...(groupTitle(group) ? { filterGroupTitle: groupTitle(group) } : {}),
        ...(officialMarket?.title ? { officialMarketTitle: officialMarket.title } : {}),
        ...(officialMarket?.couponTitle ? { officialMarketCouponTitle: officialMarket.couponTitle } : {}),
        ...(officialMarket?.bultenTitle ? { officialMarketBultenTitle: officialMarket.bultenTitle } : {}),
        ...(line !== undefined ? { line } : {})
      };
      if (result.status === "matched" && result.marketId && result.selectionId) {
        matched.set(key, { ...item, marketId: result.marketId, selectionId: result.selectionId });
      } else if (result.status === "conflicted") {
        conflicted.set(key, { ...item, reason: result.reason });
      } else {
        unknown.set(key, { ...item, reason: result.reason });
      }
    }
  }
}

// The provider publishes some exact binary football markets in its official
// outcome-group dictionary even when no current fixture offers them. Audit these
// dictionary labels separately; runtime fixture availability remains a separate gate.
let sourceGroupSelectionRows = 0;
for (const group of new Set(groups.values())) {
  const rawMarketName = groupTitle(group);
  if (!["Ev Sahibi Gol Yemez", "Deplasman Gol Yemez", "Kırmızı Kart"].includes(rawMarketName)) continue;
  const masks = Array.isArray(group.outcomeMasks)
    ? group.outcomeMasks as Array<Record<string, unknown>>
    : [];
  for (const mask of masks) {
    const rawSelectionName = clean(mask.title);
    if (!rawSelectionName) continue;
    sourceGroupSelectionRows++;
    const result = registry.resolve("nesine", rawMarketName, rawSelectionName);
    const key = ["filter-group", rawMarketName, rawSelectionName].join("::");
    const item = { rawMarketName, rawSelectionName };
    if (result.status === "matched" && result.marketId && result.selectionId) {
      matched.set(key, { ...item, marketId: result.marketId, selectionId: result.selectionId });
    } else if (result.status === "conflicted") {
      conflicted.set(key, { ...item, reason: result.reason });
    } else {
      unknown.set(key, { ...item, reason: result.reason });
    }
  }
}

// These two composite markets are backed by the official Nesine program page and exact mapping unit tests;
// they are not guaranteed to appear in the current 81-fixture sample, so they are not sample-presence gates.
const expectedMarketIds = [
  "match-result", "double-chance", "both-teams-to-score", "first-half-result",
  "second-half-result", "half-time-full-time", "total-goals-over-under",
  "total-goals-range", "total-goals-odd-even", "first-goal-team", "most-goals-half",
  "first-half-goals-over-under", "total-corners-over-under",
  "first-half-corners-over-under", "most-corners-team",
  "first-half-most-corners-team",
  "handicap-match-result", "home-team-total-goals-over-under",
  "away-team-total-goals-over-under", "both-halves-over", "both-halves-under", "home-full_time-clean-sheet",
  "away-full_time-clean-sheet", "red-card-occurs",
  "total-card-points-over-under", "first-half-card-points-over-under", "team-most-card-points",
  "match-combo",
  // Both-halves raw provider outcome codes remain blocked until their exact source contracts are verified.
];
const intentionallyBlockedSourceMarkets = new Map<string, { marketId: string; reason: string }>([
  ["İlk Yarı Kalanını Kim Kazanır 0:0", {
    marketId: "live-first-half-remainder-result",
    reason: "Live remainder-result market: raw selections 1/2/3 are captured, but their source-specific outcome definitions are not verified; quarantine without mapping.",
  }],
  ["Maçın Geri Kalanını Kim Kazanır 0:0", {
    marketId: "live-match-remainder-result",
    reason: "Live remainder-result market: raw selections 1/2/3 are captured, but their source-specific outcome definitions are not verified; quarantine without mapping.",
  }],
  ["Takım Faul", {
    marketId: "unmapped-first-half-team-fouls",
    reason: "Selections carry the first-half marker (İY) and team/total thresholds. The official rulebook evidence does not verify this first-half team-stat settlement contract; keep quarantined.",
  }],
  ["Takım İsabetli Şut", {
    marketId: "unmapped-first-half-team-shots-on-target",
    reason: "Selections carry the first-half marker (İY). The available team-stat rule defines full-match totals, not this first-half team threshold; keep quarantined.",
  }],
  ["Takım Ofsayt", {
    marketId: "unmapped-first-half-team-offsides",
    reason: "Selections carry the first-half marker (İY). The available offside rule does not verify first-half team threshold settlement; keep quarantined.",
  }],
  ["Takım Şut", {
    marketId: "unmapped-first-half-team-shots",
    reason: "Selections carry the first-half marker (İY). The available team-stat rule defines full-match totals, not this first-half team threshold; keep quarantined.",
  }],
  ["Takım Taç Atışı", {
    marketId: "unmapped-first-half-team-throw-ins",
    reason: "Selections carry the first-half marker (İY). The available throw-in rule defines full-match totals, not this first-half team threshold; keep quarantined.",
  }],
]);
const matchedMarketIds = [...new Set([...matched.values()].map(row => row.marketId))].sort();
const missingExpectedMarketIds = expectedMarketIds.filter(id => !matchedMarketIds.includes(id));
const blockedSourceSelections = [...unknown.values()].filter(row => intentionallyBlockedSourceMarkets.has(row.rawMarketName));
const unexpectedUnknownSelections = [...unknown.values()].filter(row => !intentionallyBlockedSourceMarkets.has(row.rawMarketName));
const blockedMarketSummary = [...intentionallyBlockedSourceMarkets].map(([rawMarketName, detail]) => ({
  marketId: detail.marketId,
  rawMarketName,
  reason: detail.reason,
  selections: [...new Set(blockedSourceSelections.filter(row => row.rawMarketName === rawMarketName).map(row => row.rawSelectionName))].sort(),
  lines: [...new Set(blockedSourceSelections.filter(row => row.rawMarketName === rawMarketName).map(row => String(row.line ?? "")))].filter(Boolean).sort(),
})).filter(group => group.selections.length > 0);
const blockedGroupsByName = new Map(blockedMarketSummary.map(group => [group.rawMarketName, group]));
const blockedSourceCoverageComplete =
  // Live remainder markets are fixture-dependent. If the bulletin contains them, require all three raw outcomes;
  // if no captured fixture offers them, do not fail the entire audit for their absence.
  ["İlk Yarı Kalanını Kim Kazanır 0:0", "Maçın Geri Kalanını Kim Kazanır 0:0"].every(name => {
    const group = blockedGroupsByName.get(name);
    return !group || (group.selections.length === 3 && group.selections.join(",") === "1,2,3");
  });
const readiness = getProductionMarketMappingReadiness(["nesine"]);
const readinessSummary = readiness.reduce((summary, row) => {
  summary[row.status] = (summary[row.status] ?? 0) + 1;
  return summary;
}, {} as Record<string, number>);
const isPlayerMarket = (market: (typeof INITIAL_MARKET_CATALOG)[number]): boolean =>
  market.id.startsWith("player-") ||
  market.family === "player_stats" ||
  market.selectionModel === "player_selection" ||
  market.selectionModel === "player_threshold";
const appScopeCatalog = INITIAL_MARKET_CATALOG.filter(market => !isPlayerMarket(market));
const appScopeMarketIds = new Set(appScopeCatalog.map(market => market.id));
const appScopeReadiness = readiness.filter(row => appScopeMarketIds.has(row.marketId));
const appScopeReadinessSummary = appScopeReadiness.reduce((summary, row) => {
  summary[row.status] = (summary[row.status] ?? 0) + 1;
  return summary;
}, { totalMarkets: appScopeReadiness.length } as Record<string, number>);
const appScopeMissingMarketIds = appScopeReadiness
  .filter(row => row.status === "missing")
  .map(row => row.marketId)
  .sort();
const catalogById = new Map(INITIAL_MARKET_CATALOG.map(market => [market.id, market]));
const nonReadyMarkets = readiness.filter(row => row.status !== "ready").map(row => ({
  marketId: row.marketId,
  label: catalogById.get(row.marketId)?.labelTr ?? row.marketId,
  status: row.status,
  missingSelectionIds: row.missingSelectionIds,
  mappedSelectionIds: row.mappedSelectionIds,
  conflictCount: row.conflictCount,
}));
const unknownReasonCounts = unexpectedUnknownSelections.reduce((counts, row) => {
  const reason = row.reason ?? "unspecified";
  counts[reason] = (counts[reason] ?? 0) + 1;
  return counts;
}, {} as Record<string, number>);
const unknownMarketGroups = unexpectedUnknownSelections.reduce((groups, row) => {
  const key = [row.sourceMarketTypeId ?? "", row.rawMarketName].join("::");
  let group = groups.get(key);
  if (!group) {
    group = {
      rawMarketName: row.rawMarketName, sourceMarketTypeId: row.sourceMarketTypeId,
      sourceMarketNames: new Set<string>(), mappingMarketNames: new Set<string>(), formattedMappingMarketNames: new Set<string>(),
      sourceOutcomeIds: new Set<string>(), sourceOutcomeLabels: new Set<string>(), filterGroupTitles: new Set<string>(),
      officialMarketTitles: new Set<string>(), officialMarketCouponTitles: new Set<string>(), officialMarketBultenTitles: new Set<string>(),
      selections: new Set<string>(), reasons: new Set<string>(), lines: new Set<string>()
    };
    groups.set(key, group);
  }
  if (row.sourceMarketName) group.sourceMarketNames.add(row.sourceMarketName);
  if (row.mappingMarketName) group.mappingMarketNames.add(row.mappingMarketName);
  if (row.formattedMappingMarketName) group.formattedMappingMarketNames.add(row.formattedMappingMarketName);
  if (row.sourceOutcomeId) group.sourceOutcomeIds.add(row.sourceOutcomeId);
  if (row.sourceOutcomeLabel) group.sourceOutcomeLabels.add(row.sourceOutcomeLabel);
  if (row.filterGroupTitle) group.filterGroupTitles.add(row.filterGroupTitle);
  if (row.officialMarketTitle) group.officialMarketTitles.add(row.officialMarketTitle);
  if (row.officialMarketCouponTitle) group.officialMarketCouponTitles.add(row.officialMarketCouponTitle);
  if (row.officialMarketBultenTitle) group.officialMarketBultenTitles.add(row.officialMarketBultenTitle);
  group.selections.add(row.rawSelectionName);
  group.reasons.add(row.reason ?? "unspecified");
  if (row.line !== undefined) group.lines.add(String(row.line));
  return groups;
}, new Map<string, {
  rawMarketName: string; sourceMarketTypeId?: string; sourceMarketNames: Set<string>; mappingMarketNames: Set<string>; formattedMappingMarketNames: Set<string>;
  sourceOutcomeIds: Set<string>; sourceOutcomeLabels: Set<string>; filterGroupTitles: Set<string>;
  officialMarketTitles: Set<string>; officialMarketCouponTitles: Set<string>; officialMarketBultenTitles: Set<string>;
  selections: Set<string>; reasons: Set<string>; lines: Set<string>
}>());
// Preserve unique raw source labels so unresolved selections can be classified without guessing.
const unknownMarketSummary = [...unknownMarketGroups.values()].map(group => ({
  rawMarketName: group.rawMarketName,
  ...(group.sourceMarketTypeId ? { sourceMarketTypeId: group.sourceMarketTypeId } : {}),
  sourceMarketNames: [...group.sourceMarketNames].sort((a, b) => a.localeCompare(b, "tr")),
  mappingMarketNames: [...group.mappingMarketNames].sort((a, b) => a.localeCompare(b, "tr")),
  formattedMappingMarketNames: [...group.formattedMappingMarketNames].sort((a, b) => a.localeCompare(b, "tr")),
  sourceOutcomeIds: [...group.sourceOutcomeIds].sort(),
  sourceOutcomeLabels: [...group.sourceOutcomeLabels].sort((a, b) => a.localeCompare(b, "tr")),
  filterGroupTitles: [...group.filterGroupTitles].sort((a, b) => a.localeCompare(b, "tr")),
  officialMarketTitles: [...group.officialMarketTitles].sort((a, b) => a.localeCompare(b, "tr")),
  officialMarketCouponTitles: [...group.officialMarketCouponTitles].sort((a, b) => a.localeCompare(b, "tr")),
  officialMarketBultenTitles: [...group.officialMarketBultenTitles].sort((a, b) => a.localeCompare(b, "tr")),
  selectionCount: group.selections.size,
  selections: [...group.selections].sort((a, b) => a.localeCompare(b, "tr")),
  reasons: [...group.reasons],
  lines: [...group.lines].sort(),
})).sort((a, b) => a.rawMarketName.localeCompare(b.rawMarketName, "tr"));
const report = {
  status: missingExpectedMarketIds.length === 0 && unexpectedUnknownSelections.length === 0 && conflicted.size === 0 && blockedSourceCoverageComplete ? "success" : "review_required",
  source: "Nesine captured football bulletin snapshot, official outcome-group filters, and official CCAll OutcomeGroups dictionary",
  feedSource: snapshotEvents.length ? "same-run captured snapshot" : "live fallback",
  mappingReadinessSummary: readinessSummary,
  appScope: {
    totalCatalogMarkets: appScopeCatalog.length,
    excludedPlayerMarketCount: INITIAL_MARKET_CATALOG.length - appScopeCatalog.length,
    mappingReadinessSummary: appScopeReadinessSummary,
    missingMarketIds: appScopeMissingMarketIds,
  },
  catalogUnverifiedMarketCount: readinessSummary.catalog_unverified ?? 0,
  missingMarketMappingCount: readinessSummary.missing ?? 0,
  nonReadyMarkets,
  unknownReasonCounts,
  unknownMarketCount: unknownMarketSummary.length,
  unknownMarketSummary,
  blockedMarketCount: blockedMarketSummary.length,
  blockedMarketSummary,
  blockedSourceSelectionCount: blockedSourceSelections.length,
  blockedSourceCoverageComplete,
  capturedAt: new Date().toISOString(),
  bsdApiCalls: 0,
  supabaseCalls: 0,
  fixtureCount,
  sourceSelectionRows,
  unopenedPlaceholderSelectionCount,
  sourceGroupSelectionRows,
  uniqueMappedSourceSelections: matched.size,
  uniqueUnmappedSourceSelections: unexpectedUnknownSelections.length,
  uniqueBlockedSourceSelections: blockedSourceSelections.length,
  uniqueConflictedSourceSelections: conflicted.size,
  matchedCanonicalMarketIds: matchedMarketIds,
  missingExpectedMarketIds,
  mappedSamples: [...matched.values()].slice(0, 50),
  unknownSamples: unexpectedUnknownSelections.slice(0, 30),
  blockedSamples: blockedSourceSelections.slice(0, 30),
  blockedRawSelectionDiagnostics,
  conflictedSamples: [...conflicted.values()].slice(0, 20),
};
mkdirSync("artifacts", { recursive: true });
writeFileSync("artifacts/nesine-production-mapping-audit.json", JSON.stringify(report, null, 2) + "\n");
console.log("NESINE_PRODUCTION_MAPPING_AUDIT=" + JSON.stringify(report));
if (report.status !== "success") process.exitCode = 1;
