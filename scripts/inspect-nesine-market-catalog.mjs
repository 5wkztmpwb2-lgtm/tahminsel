import { mkdir, writeFile } from "node:fs/promises";

const PAGE_URL = "https://www.nesine.com/iddaa/futbol";
const HEADERS = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "User-Agent": "Mozilla/5.0 (compatible; TahminselMarketCatalogAudit/1.0)"
};
const TOKENS = ["GetOutcomeGroupFilters", "MTID", "MST", "outcomeGroups", "marketType", "MarketType", "marketName", "MarketName", "marketTypes", "marketTypeName", "MobileBulten", "MobileOtherOutcomeMasks", "MarketMappinigTable", "LiveDisplayGroupMap", "NsnMarketTypeId", "GetMobileMaskForMarketTypeId", "MarketTypeInfo", "GetCouponMarketName", "GetMobileMaskByMarketTypeId", "CouponTitle", "OutcomeGroups", "CouponConstants"];
const TARGET_IDS = ["272","455","450","452","599","457","155","256","586","446","414","416","459","587","326","328","212","588","571","779","592","584","585","207","602","299","601","701","702","603","327","716","803","593","805","806","807","808","872","712","740","714","764","709","871","885","713","703","706","704","890","804","802","708","715","705","893","891","892","741"];

function occurrences(source, token, limit = 8) {
  const result = [];
  let from = 0;
  while (result.length < limit) {
    const at = source.indexOf(token, from);
    if (at < 0) break;
    result.push({ offset: at, snippet: source.slice(Math.max(0, at - 180), Math.min(source.length, at + token.length + 260)) });
    from = at + token.length;
  }
  return result;
}
function extractObject(source, marker) {
  const markerAt = source.indexOf(marker);
  if (markerAt < 0) return null;
  const start = source.indexOf("{", markerAt + marker.length);
  if (start < 0) return null;
  let depth = 0, quote = null, escaped = false, lineComment = false, blockComment = false;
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
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return null;
}
async function get(url, accept = "*/*") {
  const response = await fetch(url, { headers: { ...HEADERS, Accept: accept }, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error("HTTP " + response.status + " for " + url);
  return response.text();
}

const report = { capturedAt: new Date().toISOString(), pageUrl: PAGE_URL, pageStatus: null, scriptUrls: [], scripts: [], errors: [] };
try {
  const html = await get(PAGE_URL, HEADERS.Accept);
  report.pageStatus = "ok";
  const refs = new Set();
  for (const match of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) refs.add(match[1]);
  for (const match of html.matchAll(/<link\b[^>]*\bas=["']script["'][^>]*\bhref=["']([^"']+)["'][^>]*>/gi)) refs.add(match[1]);
  report.scriptUrls = [...refs].map(value => new URL(value, PAGE_URL).href).filter(url => /\.m?js(?:\?|$)/i.test(url));
  const inlinePattern = new RegExp('<script\\b(?![^>]*\\bsrc=)[^>]*>([\\s\\S]*?)</script>', 'gi');
  const inlineBlocks = [...html.matchAll(inlinePattern)].map(match => match[1]).filter(value => value.trim());
  report.inlineScripts = inlineBlocks.map((source, index) => {
    const hits = {};
    for (const token of TOKENS) {
      const found = occurrences(source, token, 8);
      if (found.length) hits[token] = found;
    }
    const dictionaries = {};
    for (const marker of ["MobileBulten:", "MobileOtherOutcomeMasks:", "MarketMappinigTable:", "LiveDisplayGroupMap:", "MoreOddsTabs:", "CouponConstants:", "BetListConstants=", "BetListConstants:", "MarketTypeInfo:function", "GetCouponMarketName:function", "OutcomeGroups:"]) {
      const object = extractObject(source, marker);
      if (object) dictionaries[marker] = object;
    }
    return { index, bytes: Buffer.byteLength(source), hits, dictionaries };
  });
  const queue = [...new Set(report.scriptUrls)].slice(0, 40);
  for (let start = 0; start < queue.length; start += 4) {
    const batch = await Promise.all(queue.slice(start, start + 4).map(async url => {
      try {
        const source = await get(url);
        const hits = {};
        for (const token of TOKENS) {
          const found = occurrences(source, token, 8);
          if (found.length) hits[token] = found;
        }
        const targetHits = {};
        for (const id of TARGET_IDS) {
          const found = occurrences(source, id, 3);
          if (found.length) targetHits[id] = found;
        }
        const dictionaries = {};
        for (const marker of ["MobileBulten:", "MobileOtherOutcomeMasks:", "MarketMappinigTable:", "LiveDisplayGroupMap:", "MoreOddsTabs:", "CouponConstants:", "BetListConstants=", "BetListConstants:", "MarketTypeInfo:function", "GetCouponMarketName:function", "GetMobileMaskByMarketTypeId:function", "OutcomeGroups:", "CouponConstants=", "CouponConstants:"]) {
          const object = extractObject(source, marker);
          if (object) dictionaries[marker] = object;
        }
        const mapMatch = source.match(/sourceMappingURL=([^\s*]+)/);
        return { url, bytes: Buffer.byteLength(source), hits, targetHits, dictionaries, sourceMap: mapMatch?.[1] ?? null };
      } catch (error) {
        return { url, error: String(error) };
      }
    }));
    report.scripts.push(...batch);
  }
} catch (error) {
  report.pageStatus = "failed";
  report.errors.push(String(error));
}
await mkdir("artifacts", { recursive: true });
await writeFile("artifacts/nesine-market-catalog-investigation.json", JSON.stringify(report, null, 2) + "\n", "utf8");
console.log(JSON.stringify({
  status: report.pageStatus,
  scriptCount: report.scriptUrls.length,
  fetchedScripts: report.scripts.filter(item => !item.error).length,
  scriptsWithMarketTokens: report.scripts.filter(item => Object.keys(item.hits ?? {}).length).length,
  scriptsWithTargetIds: report.scripts.filter(item => Object.keys(item.targetHits ?? {}).length).length,
  errors: report.errors
}));
