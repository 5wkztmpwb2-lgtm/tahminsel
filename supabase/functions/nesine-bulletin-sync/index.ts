import { createClient } from "npm:@supabase/supabase-js@2";

const BULLETIN_URL = "https://bulten.nesine.com/api/bulten/getprebultenfull";
const FILTERS_URL = "https://bulten.nesine.com/api/bulten/GetOutcomeGroupFilters?sportId=1";
const HEADERS = {
  Accept: "application/json, text/plain, */*",
  Origin: "https://www.nesine.com",
  Referer: "https://www.nesine.com/iddaa/futbol",
  "User-Agent": "Mozilla/5.0 (compatible; TahminselNesineSync/1.0)"
};
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

function text(value: unknown): string | null {
  return value === undefined || value === null ? null : String(value).trim() || null;
}
function clean(value: unknown): string | null {
  const result = String(value ?? "")
    .replace(/\s*\(\{\{\s*(?:SOV|AH)\s*\}\}\)\s*/gi, "")
    .replace(/\{\{\s*(?:SOV|AH)\s*\}\}/gi, "")
    .trim();
  return result || null;
}
function lineAndPeriod(market: Record<string, unknown>) {
  const sov3 = text(market.SOV3);
  const sov = text(market.SOV);
  const sov3Number = sov3 === null ? NaN : Number(sov3);
  const sovNumber = sov === null ? NaN : Number(sov);
  const rawLabel = text(market.MN);
  const labelLine = rawLabel?.match(/(?:^|\s)(\d+[,.]\d+)(?=\s|$)/)?.[1]?.replace(",", ".") ?? null;
  const line = Number.isFinite(sov3Number) && sov3Number > 0
    ? sov3
    : Number.isFinite(sovNumber) && sovNumber > 0 ? sov : labelLine ?? sov;
  const period = text(market.PERIOD ?? market.period ?? market.periodName ?? market.period_name ?? market.SOV2);
  return { line, period };
}
function oddsAvailability(value: unknown): "open" | "not_opened" | "invalid" {
  if (value === null || value === undefined || value === "" || value === "-") return "not_opened";
  const n = Number(value);
  if (n === 1) return "not_opened";
  return Number.isFinite(n) && n > 1 ? "open" : "invalid";
}
async function sha256(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(v => v.toString(16).padStart(2, "0")).join("");
}
async function getJson(url: string) {
  let lastError: unknown;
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

async function getText(url: string) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { ...HEADERS, Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "User-Agent": "Mozilla/5.0 (compatible; TahminselMarketCatalogAudit/1.0)" },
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
function extractBalanced(source: string, start: number, openChar = "{", closeChar = "}") {
  let depth = 0, quote: string | null = null, escaped = false;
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
function readJsString(source: string, key: string): string | null {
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
function parseOutcomeOptions(entry: string, key: string) {
  const marker = key + ":[";
  const at = entry.indexOf(marker);
  if (at < 0) return [] as Array<{ id: string; title: string | null; couponTitle: string | null }>;
  const start = entry.indexOf("[", at);
  const array = extractBalanced(entry, start, "[", "]");
  if (!array) return [] as Array<{ id: string; title: string | null; couponTitle: string | null }>;
  const result: Array<{ id: string; title: string | null; couponTitle: string | null }> = [];
  for (const match of array.value.slice(1, -1).matchAll(/\{[^{}]*\}/g)) {
    const object = match[0];
    const idMatch = object.match(/\bid:([^,}]+)/);
    if (!idMatch) continue;
    const id = idMatch[1].trim().replace(/^["']|["']$/g, "");
    result.push({ id, title: readJsString(object, "title"), couponTitle: readJsString(object, "couponTitle") });
  }
  return result;
}
function parseNesineOutcomeGroups(script: string) {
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
  const result = new Map<string, {
    title: string | null;
    couponTitle: string | null;
    bultenTitle: string | null;
    values: Array<{ id: string; title: string | null; couponTitle: string | null }>;
    bultenValues: Array<{ id: string; title: string | null; couponTitle: string | null }>;
  }>();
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
function parseMarketTypeCategories(script: string) {
  const markerAt = script.indexOf("MoreOddsTabs:");
  if (markerAt < 0) throw new Error("BetListConstants bundle has no MoreOddsTabs dictionary");
  const groupsAt = script.indexOf("Groups:[", markerAt);
  if (groupsAt < 0) throw new Error("Nesine football MoreOddsTabs.Groups is missing");
  const arrayStart = script.indexOf("[", groupsAt);
  const groupsArray = extractBalanced(script, arrayStart, "[", "]");
  if (!groupsArray) throw new Error("Could not parse Nesine MoreOddsTabs.Groups");
  const result = new Map<string, string | null>();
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
  const groups = parseNesineOutcomeGroups(script);
  const categories = parseMarketTypeCategories(constantsScript);
  return {
    groups,
    categories,
    scriptUrl,
    constantsUrl,
    sha256: await sha256(script + constantsScript)
  };
}
function formatMarketName(value: string | null, line: string | null) {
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

function buildGroupIndex(root: unknown) {
  const byKey = new Map<string, Record<string, unknown> | null>();
  const byLiveKey = new Map<string, Record<string, unknown> | null>();
  const signature = (group: Record<string, unknown>) => JSON.stringify({
    key: String(group.key ?? ""),
    liveKey: String(group.liveKey ?? ""),
    masks: (Array.isArray(group.outcomeMasks) ? group.outcomeMasks as Record<string, unknown>[] : [])
      .map(mask => [String(mask.outcomeID ?? ""), Boolean(mask.handicap), mask.handicapType ?? null])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
  });
  const add = (map: Map<string, Record<string, unknown> | null>, id: unknown, group: Record<string, unknown>) => {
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
    const aliases = [...new Set([...(Array.isArray(existing.aliases) ? existing.aliases as string[] : []), group.title].filter(Boolean))];
    const title = [existing.title, group.title].filter(Boolean).sort((a, b) => String(b).length - String(a).length)[0];
    const category = [existing.ctitle, group.ctitle].filter(Boolean).sort((a, b) => String(b).length - String(a).length)[0];
    const outcomeMasks = (Array.isArray(existing.outcomeMasks) ? existing.outcomeMasks as Record<string, unknown>[] : []).map(mask => {
      const peer = (Array.isArray(group.outcomeMasks) ? group.outcomeMasks as Record<string, unknown>[] : [])
        .find(candidate => String(candidate.outcomeID ?? "") === String(mask.outcomeID ?? ""));
      if (!peer) return mask;
      const maskTitle = [mask.title, peer.title].filter(Boolean).sort((a, b) => String(b).length - String(a).length)[0];
      return { ...mask, title: maskTitle };
    });
    map.set(key, { ...existing, title, ctitle: category, aliases, outcomeMasks });
  };
  const queue: unknown[] = [root];
  const visited = new Set<object>();
  while (queue.length) {
    const current = queue.shift();
    if (!current || typeof current !== "object" || visited.has(current as object)) continue;
    visited.add(current as object);
    if (Array.isArray(current)) { queue.push(...current); continue; }
    const row = current as Record<string, unknown>;
    if (Array.isArray(row.outcomeGroups)) {
      for (const value of row.outcomeGroups) {
        if (!value || typeof value !== "object") continue;
        const group = value as Record<string, unknown>;
        add(byKey, group.key, group);
        add(byLiveKey, group.liveKey, group);
      }
    }
    queue.push(...Object.values(row).filter(value => value && typeof value === "object"));
  }
  return { byKey, byLiveKey };
}
function resolveGroup(market: Record<string, unknown>, groups: ReturnType<typeof buildGroupIndex>) {
  const marketTypeId = market.MTID;
  if (marketTypeId !== undefined && marketTypeId !== null) {
    const match = groups.byKey.get(String(marketTypeId));
    if (match) return match;
  }
  const liveKey = market.MST;
  if (liveKey !== undefined && liveKey !== null) {
    const match = groups.byLiveKey.get(String(liveKey));
    if (match) return match;
  }
  return null;
}
function groupTitle(group: Record<string, unknown> | null): string | null {
  if (!group) return null;
  return clean(group.title ?? group.name ?? group.marketName ?? group.label ?? group.ctitle);
}
async function insertBatches(client: ReturnType<typeof createClient>, table: string, rows: Record<string, unknown>[], batchSize = 500) {
  for (let start = 0; start < rows.length; start += batchSize) {
    const { error } = await client.from(table).insert(rows.slice(start, start + batchSize));
    if (error) throw new Error(table + " insert failed at row " + start + ": " + error.message);
  }
}

const secretMap = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? secretMap.default;
if (!supabaseUrl || !serviceKey) throw new Error("Supabase server credentials are not available in the Edge Function runtime");
const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "POST required" }), { status: 405, headers: corsHeaders });

  let snapshotId: string | null = null;
  try {
    const { data: latest } = await admin.from("nesine_bulletin_snapshots")
      .select("captured_at").eq("status", "complete")
      .order("captured_at", { ascending: false }).limit(1).maybeSingle();
    if (latest?.captured_at && Date.now() - new Date(latest.captured_at).getTime() < 10 * 60 * 1000) {
      return new Response(JSON.stringify({ status: "cooldown", latestCapturedAt: latest.captured_at }), { status: 429, headers: corsHeaders });
    }

    const [bulletin, filters, marketDictionary] = await Promise.all([getJson(BULLETIN_URL), getJson(FILTERS_URL), fetchNesineOutcomeGroups()]);
    const feed = bulletin.data as Record<string, any>;
    const events: Record<string, any>[] = Array.isArray(feed?.sg?.EA) ? feed.sg.EA.filter((event: any) => Number(event?.TYPE) === 1) : [];
    const leagues: Record<string, any>[] = Array.isArray(feed?.sg?.LA) ? feed.sg.LA : [];
    if (!events.length) throw new Error("Nesine football bulletin returned zero football events; previous snapshot is preserved.");

    const leagueById = new Map(leagues.map(league => [String(league.LID), league]));
    const groups = buildGroupIndex(filters.data);
    const fixtureRows: Record<string, unknown>[] = [];
    const marketRows: Record<string, unknown>[] = [];
    const selectionRows: Record<string, unknown>[] = [];
    const seenEventIds = new Set<string>();

    for (const event of events) {
      const eventId = text(event.C);
      if (!eventId) throw new Error("A football event has no source event ID; refusing partial ingestion.");
      if (seenEventIds.has(eventId)) throw new Error("Duplicate source event ID in Nesine bulletin: " + eventId);
      seenEventIds.add(eventId);
      const league = leagueById.get(String(event.LC)) ?? null;
      const { MA, MSA, ...eventMetadata } = event;
      fixtureRows.push({
        source_event_id: eventId,
        event_name: text(event.ENO),
        fixture_date: text(event.D),
        kickoff: text(event.T),
        home_team: text(event.HN),
        away_team: text(event.AN),
        league_source_id: text(league?.LID ?? event.LC),
        league_name: text(league?.N),
        country: text(league?.CN ?? league?.COUNTRY ?? league?.country),
        raw_event_metadata: eventMetadata
      });

      const sourceMarkets: Record<string, any>[] = Array.isArray(MA) && MA.length ? MA : Array.isArray(MSA) ? MSA : [];
      for (let marketIndex = 0; marketIndex < sourceMarkets.length; marketIndex++) {
        const market = sourceMarkets[marketIndex]!;
        const group = resolveGroup(market, groups);
        const { OCA, ...marketMetadata } = market;
        const marketTypeId = text(market.MTID);
        const typeInfo = marketTypeId ? marketDictionary.groups.get(marketTypeId) ?? null : null;
        const { line, period } = lineAndPeriod(market);
        const marketName = clean(market.MN) ?? clean(typeInfo?.title) ?? groupTitle(group);
        const marketDisplayName = formatMarketName(marketName, line);
        const marketCouponTitle = formatMarketName(typeInfo?.couponTitle ?? null, line);
        const marketBultenTitle = formatMarketName(typeInfo?.bultenTitle ?? null, line);
        const marketNameSource = clean(market.MN) ? "nesine_event_market" : typeInfo ? "nesine_official_outcome_groups" : group ? "nesine_outcome_group_filter" : "unresolved";
        marketRows.push({
          source_event_id: eventId,
          market_index: marketIndex,
          source_market_id: text(market.MTID ?? market.MSTID ?? market.GROUPID ?? market.GROUP_ID ?? market.MST ?? market.MT ?? market.NO ?? market.ID),
          source_market_type_id: text(market.MST),
          source_market_record_id: text(market.ID),
          source_market_number: text(market.NO),
          market_name: marketName,
          market_display_name: marketDisplayName,
          market_coupon_title: marketCouponTitle,
          market_bulten_title: marketBultenTitle,
          market_name_source: marketNameSource,
          raw_market_name: clean(market.MN),
          outcome_group_name: groupTitle(group),
          outcome_group_aliases: Array.isArray(group?.aliases) ? group!.aliases : [],
          category: clean(group?.ctitle) ?? marketDictionary.categories.get(marketTypeId ?? "") ?? null,
          market_type_group: marketDictionary.categories.get(marketTypeId ?? "") ?? null,
          period,
          line,
          raw_sov: text(market.SOV),
          raw_sov2: text(market.SOV2),
          raw_sov3: text(market.SOV3),
          raw_market_metadata: marketMetadata
        });

        const sourceSelections: Record<string, any>[] = Array.isArray(OCA) ? OCA : [];
        const masks = new Map(
          (Array.isArray(group?.outcomeMasks) ? group!.outcomeMasks as Record<string, unknown>[] : [])
            .filter(mask => mask.outcomeID !== undefined && mask.outcomeID !== null)
            .map(mask => [String(mask.outcomeID), mask])
        );
        for (let selectionIndex = 0; selectionIndex < sourceSelections.length; selectionIndex++) {
          const selection = sourceSelections[selectionIndex]!;
          const outcomeId = text(selection.N ?? selection.ID ?? selection.OID);
          const outcomeOption = typeInfo?.bultenValues.find(option => option.id === String(selection.N)) ??
            typeInfo?.values.find(option => option.id === String(selection.N)) ?? null;
          const name = clean(selection.ON ?? outcomeOption?.title ?? masks.get(String(selection.N))?.title ?? selection.N);
          const rawOdds = selection.O ?? selection.OD ?? null;
          const availability = oddsAvailability(rawOdds);
          const parsedOdds = Number(rawOdds);
          selectionRows.push({
            source_event_id: eventId,
            market_index: marketIndex,
            selection_index: selectionIndex,
            source_selection_id: outcomeId,
            selection_name: name,
            raw_odds: rawOdds === null || rawOdds === undefined ? null : String(rawOdds),
            decimal_odds: availability === "open" && Number.isFinite(parsedOdds) ? parsedOdds : null,
            odds_availability: availability,
            raw_selection: selection
          });
        }
      }
    }

    const leagueCount = new Set(fixtureRows.map(row => row.league_source_id).filter(Boolean)).size;
    const [bulletinHash, filtersHash] = await Promise.all([sha256(feed), sha256(filters.data)]);
    const { data: snapshot, error: snapshotError } = await admin.from("nesine_bulletin_snapshots")
      .insert({
        status: "capturing",
        captured_at: new Date().toISOString(),
        bulletin_fetched_at: bulletin.fetchedAt,
        filters_fetched_at: filters.fetchedAt,
        bulletin_payload_sha256: bulletinHash,
        filters_payload_sha256: filtersHash,
        fixture_count: fixtureRows.length,
        market_count: marketRows.length,
        selection_count: selectionRows.length,
        league_count: leagueCount,
        outcome_group_filters: filters.data
      }).select("id").single();
    if (snapshotError || !snapshot?.id) throw new Error("Could not create snapshot: " + (snapshotError?.message ?? "missing ID"));
    snapshotId = snapshot.id;

    const withSnapshot = (rows: Record<string, unknown>[]) => rows.map(row => ({ ...row, snapshot_id: snapshotId }));
    await insertBatches(admin, "nesine_fixtures", withSnapshot(fixtureRows), 500);
    await insertBatches(admin, "nesine_markets", withSnapshot(marketRows), 500);
    await insertBatches(admin, "nesine_selections", withSnapshot(selectionRows), 500);

    const { error: completeError } = await admin.from("nesine_bulletin_snapshots")
      .update({ status: "complete" }).eq("id", snapshotId);
    if (completeError) throw new Error("Could not mark snapshot complete: " + completeError.message);

    const { data: olderSnapshots, error: listError } = await admin.from("nesine_bulletin_snapshots")
      .select("id").eq("status", "complete").order("captured_at", { ascending: false }).range(2, 10000);
    if (listError) throw new Error("Could not list old snapshots for retention: " + listError.message);
    const oldIds = (olderSnapshots ?? []).map(row => row.id);
    if (oldIds.length) {
      const { error: deleteError } = await admin.from("nesine_bulletin_snapshots").delete().in("id", oldIds);
      if (deleteError) throw new Error("Snapshot retention cleanup failed: " + deleteError.message);
    }

    return new Response(JSON.stringify({
      status: "success",
      snapshotId,
      fixtureCount: fixtureRows.length,
      leagueCount,
      marketCount: marketRows.length,
      selectionCount: selectionRows.length,
      openSelections: selectionRows.filter(row => row.odds_availability === "open").length,
      notOpenedSelections: selectionRows.filter(row => row.odds_availability === "not_opened").length,
      invalidSelections: selectionRows.filter(row => row.odds_availability === "invalid").length,
      marketTypeCount: marketDictionary.groups.size,
      marketDictionaryUrl: marketDictionary.scriptUrl,
      marketCategoryDictionaryUrl: marketDictionary.constantsUrl,
      marketDictionarySha256: marketDictionary.sha256,
      marketTypeGroupCount: marketDictionary.categories.size,
      bsdApiCalls: 0
    }), { status: 200, headers: corsHeaders });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (snapshotId) {
      await admin.from("nesine_bulletin_snapshots").update({ status: "failed", error_message: message }).eq("id", snapshotId);
    }
    return new Response(JSON.stringify({ status: "failed", snapshotId, error: message, bsdApiCalls: 0 }), { status: 500, headers: corsHeaders });
  }
});
