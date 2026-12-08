import { mkdir, writeFile } from "node:fs/promises";

const PAGE_URL = "https://www.nesine.com/iddaa/futbol";
const HEADERS = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "User-Agent": "Mozilla/5.0 (compatible; TahminselMarketCatalogAudit/1.0)"
};
const TOKENS = ["GetOutcomeGroupFilters", "MTID", "MST", "outcomeGroups", "marketType", "MarketType", "marketName", "MarketName", "marketTypes", "marketTypeName"];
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
        const mapMatch = source.match(/sourceMappingURL=([^\s*]+)/);
        return { url, bytes: Buffer.byteLength(source), hits, targetHits, sourceMap: mapMatch?.[1] ?? null };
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
