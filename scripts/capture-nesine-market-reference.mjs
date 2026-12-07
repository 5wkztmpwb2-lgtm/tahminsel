const HEADERS = {
  Accept: "application/json, text/plain, */*",
  Origin: "https://www.nesine.com",
  Referer: "https://www.nesine.com/iddaa/futbol",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
};

const BULLETIN_URL = "https://bulten.nesine.com/api/bulten/getprebultenfull";
const FILTERS_URL = "https://bulten.nesine.com/api/bulten/GetOutcomeGroupFilters?sportId=1";

function buildMarketGroupIndex(filterData) {
  const index = new Map();
  const queue = [filterData];
  const visited = new Set();
  while (queue.length) {
    const current = queue.shift();
    if (!current || typeof current !== "object" || visited.has(current)) continue;
    visited.add(current);
    if (Array.isArray(current)) {
      queue.push(...current);
      continue;
    }
    if (Array.isArray(current.outcomeGroups)) {
      for (const group of current.outcomeGroups) {
        if (!group || typeof group !== "object") continue;
        const identifiers = [
          group.key, group.id, group.ID, group.MST, group.marketId,
          group.marketID, group.outcomeGroupId, group.outcomeGroupID,
          group.code, group.value
        ];
        for (const identifier of identifiers) {
          if (identifier !== undefined && identifier !== null && String(identifier).trim()) {
            index.set(String(identifier), group);
          }
        }
      }
    }
    for (const value of Object.values(current)) {
      if (value && typeof value === "object") queue.push(value);
    }
  }
  return index;
}

function marketGroupName(group) {
  // The provider's title is the displayed label; ctitle is only its broad category.
  for (const value of [group?.title, group?.name, group?.marketName, group?.label, group?.ctitle]) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function resolveMarketGroup(market, groups) {
  // Only explicit outcome-group identifiers are valid here. MST is a
  // market-type identifier, not an outcome-group key; falling back to it
  // can silently attach a player market to an unrelated goals market.
  const ids = [
    market?.MTID, market?.GROUPID, market?.GROUP_ID,
    market?.MKTID, market?.OUTCOME_GROUP_ID, market?.OUTCOMEGROUPID
  ];
  for (const id of ids) {
    if (id !== undefined && id !== null && groups.has(String(id))) return groups.get(String(id));
  }
  return null;
}

function clean(value) {
  return String(value ?? "").replace(/\s*\(\{\{\s*SOV\s*\}\}\)\s*/gi, "").replace(/\{\{\s*SOV\s*\}\}/gi, "").trim();
}

function positiveText(value) {
  return value === undefined || value === null ? null : String(value).trim() || null;
}

async function getJson(url) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(45000) });
      if (!response.ok) throw new Error("Nesine endpoint HTTP " + response.status + " for " + url);
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt === 3) throw error;
      await new Promise(resolve => setTimeout(resolve, 1200 * attempt));
    }
  }
  throw lastError;
}

const [feed, filterData] = await Promise.all([
  getJson(BULLETIN_URL),
  getJson(FILTERS_URL)
]);

const events = Array.isArray(feed?.sg?.EA) ? feed.sg.EA : [];
if (events.length === 0) throw new Error("Nesine football bulletin returned no events.");

const groups = buildMarketGroupIndex(filterData);
const collected = new Map();
const bothHalvesProviderDiagnostics = [];
const bothHalvesTargetDiagnostics = [];
let eventMarketRows = 0;

for (const event of events) {
  if (Number(event?.TYPE) !== 1) continue;
  const sourceMarkets = Array.isArray(event?.MA) && event.MA.length
    ? event.MA
    : Array.isArray(event?.MSA) ? event.MSA : [];

  for (const market of sourceMarkets) {
    const providerMarketId = positiveText(market?.MTID ?? market?.MSTID ?? market?.GROUPID ?? market?.GROUP_ID ?? market?.MST ?? market?.MT ?? market?.NO ?? market?.ID);
    const selections = Array.isArray(market?.OCA) ? market.OCA : [];
    if (!providerMarketId || selections.length === 0) continue;

    const group = resolveMarketGroup(market, groups);
    const rawMarketName = marketGroupName(group) || clean(market?.MN);
    const lineText = positiveText(market?.SOV);
    const period = positiveText(market?.PERIOD ?? market?.period ?? market?.periodName ?? market?.period_name);
    const maskMap = new Map(
      (Array.isArray(group?.outcomeMasks) ? group.outcomeMasks : [])
        .filter(mask => mask?.outcomeID !== undefined && mask?.outcomeID !== null)
        .map(mask => [String(mask.outcomeID), mask])
    );
    const outcomes = selections.map(selection => ({
      providerSelectionId: positiveText(selection?.N ?? selection?.ID ?? selection?.OID),
      rawSelectionName: clean(selection?.ON ?? maskMap.get(String(selection?.N))?.title ?? selection?.N ?? "")
    })).filter(item => item.providerSelectionId || item.rawSelectionName);

    if (/^İki Yarı da 1,5 (Alt|Üst)$/.test(rawMarketName ?? "")) {
      if (/Horsens|Kopenhag/i.test(`${event?.HN ?? ""} ${event?.AN ?? ""}`)) {
        bothHalvesTargetDiagnostics.push({
          event: {
            home: event?.HN, away: event?.AN,
            keys: Object.keys(event ?? {}),
            identifiers: Object.fromEntries(Object.entries(event ?? {}).filter(([key, value]) =>
              /id|code|no|event|match/i.test(key) && ["string", "number"].includes(typeof value)
            ))
          },
          rawMarketName,
          market: { MTID: market?.MTID, MST: market?.MST, NO: market?.NO, ID: market?.ID, SOV: market?.SOV },
          selections: selections.map(selection => ({
            N: selection?.N, O: selection?.O, keys: Object.keys(selection ?? {})
          }))
        });
      }
      bothHalvesProviderDiagnostics.push({
        rawMarketName,
        market: {
          MN: market?.MN, SOV: market?.SOV, MTID: market?.MTID, MST: market?.MST,
          MSTID: market?.MSTID, GROUPID: market?.GROUPID, GROUP_ID: market?.GROUP_ID,
          NO: market?.NO, ID: market?.ID
        },
        outcomeGroup: group ? {
          key: group.key, id: group.id, ID: group.ID, title: group.title,
          name: group.name, outcomeMasks: group.outcomeMasks
        } : null,
        selections: selections.map(selection => ({
          N: selection?.N, ID: selection?.ID, OID: selection?.OID,
          ON: selection?.ON, OD: selection?.OD, ODD: selection?.ODD
        }))
      });
    }

    if (!rawMarketName || outcomes.length === 0) continue;
    eventMarketRows++;
    const key = [providerMarketId, rawMarketName, lineText ?? "", period ?? ""].join("|");
    let row = collected.get(key);
    if (!row) {
      row = {
        providerMarketId,
        providerMarketTypeId: positiveText(market?.MST),
        providerMarketNo: positiveText(market?.NO),
        providerMarketRecordId: positiveText(market?.ID),
        rawMarketName,
        line: lineText,
        period,
        eventCount: 0,
        outcomes: new Map(),
        sampleMatch: null
      };
      collected.set(key, row);
    }
    row.eventCount++;
    row.sampleMatch ??= {
      home: positiveText(event?.HN),
      away: positiveText(event?.AN)
    };
    for (const outcome of outcomes) {
      const outcomeKey = [outcome.providerSelectionId ?? "", outcome.rawSelectionName].join("|");
      row.outcomes.set(outcomeKey, outcome);
    }
  }
}

const markets = [...collected.values()]
  .map(row => ({
    providerMarketId: row.providerMarketId,
    providerMarketTypeId: row.providerMarketTypeId,
    providerMarketNo: row.providerMarketNo,
    providerMarketRecordId: row.providerMarketRecordId,
    rawMarketName: row.rawMarketName,
    line: row.line,
    period: row.period,
    eventCount: row.eventCount,
    sampleMatch: row.sampleMatch,
    outcomes: [...row.outcomes.values()].sort((a, b) =>
      (a.providerSelectionId ?? "").localeCompare(b.providerSelectionId ?? "") ||
      a.rawSelectionName.localeCompare(b.rawSelectionName, "tr")
    )
  }))
  .sort((a, b) =>
    a.providerMarketId.localeCompare(b.providerMarketId) ||
    a.rawMarketName.localeCompare(b.rawMarketName, "tr") ||
    String(a.line ?? "").localeCompare(String(b.line ?? ""))
  );

const bothHalvesMarkets = markets.filter(row =>
  row.rawMarketName === "İki Yarı da 1,5 Alt" || row.rawMarketName === "İki Yarı da 1,5 Üst"
);
const report = {
  status: "success",
  source: "Nesine public football bulletin and outcome-group filters",
  capturedAt: new Date().toISOString(),
  bsdApiCalls: 0,
  supabaseCalls: 0,
  fixtureCount: events.filter(event => Number(event?.TYPE) === 1).length,
  eventMarketRows,
  uniqueMarketVariants: markets.length,
  uniqueProviderMarketIds: new Set(markets.map(row => row.providerMarketId)).size,
  uniqueProviderMarketTypeIds: new Set(markets.map(row => row.providerMarketTypeId).filter(Boolean)).size,
  filterGroupCount: new Set(groups.values()).size,
  bothHalvesMarketVariants: bothHalvesMarkets,
  markets
};

const { markets: marketRows, ...metadata } = report;
console.log("NESINE_MARKET_REFERENCE_META=" + JSON.stringify(metadata));
for (let index = 0; index < marketRows.length; index += 15) {
  console.log("NESINE_BOTH_HALVES_PROVIDER_DETAILS=" + JSON.stringify(bothHalvesProviderDiagnostics.slice(0, 6)));
  console.log("NESINE_BOTH_HALVES_TARGET_DETAILS=" + JSON.stringify(bothHalvesTargetDiagnostics));
console.log("NESINE_MARKET_REFERENCE_CHUNK=" + JSON.stringify({
    index: Math.floor(index / 15),
    markets: marketRows.slice(index, index + 15)
  }));
}

const filterGroups = [...new Set(groups.values())].map(group => ({
  providerGroupId: positiveText(group.key ?? group.id ?? group.ID ?? group.MST),
  title: marketGroupName(group),
  category: positiveText(group.ctitle),
  outcomes: (Array.isArray(group.outcomeMasks) ? group.outcomeMasks : []).map(mask => ({
    id: positiveText(mask?.outcomeID),
    label: clean(mask?.title)
  })).filter(outcome => outcome.id || outcome.label)
})).sort((a, b) => (a.providerGroupId ?? "").localeCompare(b.providerGroupId ?? ""));
for (let index = 0; index < filterGroups.length; index += 15) {
  console.log("NESINE_FILTER_GROUPS_CHUNK=" + JSON.stringify({
    index: Math.floor(index / 15),
    groups: filterGroups.slice(index, index + 15)
  }));
}
