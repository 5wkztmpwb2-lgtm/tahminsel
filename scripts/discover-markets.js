"use strict";

const PAGE = "https://www.nesine.com/iddaa/futbol";
const HEADERS = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
  "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "accept-language": "tr-TR,tr;q=0.9,en;q=0.8"
};
async function fetchText(url) {
  const response = await fetch(url, { headers: HEADERS, redirect: "follow", signal: AbortSignal.timeout(25000) });
  const body = await response.text();
  if (!response.ok) throw new Error("HTTP " + response.status + " " + url + " · " + body.slice(0, 160));
  return body;
}
async function main() {
  console.log("NESİNE KAYNAK KEŞFİ BAŞLADI");
  const html = await fetchText(PAGE);
  const sgAuthMatch = html.match(/SGAuthKey\s*[:=]\s*["']([^"']+)["']/);
  console.log("NESİNE SG AUTH:", sgAuthMatch ? "public page key found" : "no page key");

  console.log("Sayfa alındı:", html.length, "karakter");
  for (const key of ["FullBultenUrl", "SGBultenUrl", "NewBulletinApiEnabled", "NewBultenApiV2Enabled"]) {
    const at = html.indexOf(key);
    if (at >= 0) console.log("NESİNE HTML CONFIG " + key + ":", html.slice(Math.max(0, at - 180), Math.min(html.length, at + 420)).replace(/\\s+/g, " "));
  }
  const probeEndpoint = async (label, url) => {
    try {
      const response = await fetch(url, { headers: { ...HEADERS, origin: "https://www.nesine.com", referer: PAGE, ...(sgAuthMatch ? { Authorization: sgAuthMatch[1] } : {}), "x-requested-with": "XMLHttpRequest", "sec-fetch-site": "cross-site", "sec-fetch-mode": "cors", accept: "application/json, text/plain, */*" }, signal: AbortSignal.timeout(25000) });
      const body = await response.text();
      let parsed = null;
      try { parsed = JSON.parse(body); } catch {}
      console.log("NESİNE ENDPOINT", label, "HTTP", response.status, "bytes", body.length, "keys", parsed && typeof parsed === "object" ? Object.keys(parsed).join(",") : "non-json");
      if (parsed) {
        console.log("NESİNE ÖRNEK", label, JSON.stringify(parsed).slice(0, 1800));
        if (label === "GetUpcomingEvents" && Array.isArray(parsed.d)) {
          const types = {};
          for (const event of parsed.d) types[event.TYPE] = (types[event.TYPE] || 0) + 1;
          console.log("NESİNE SPOR TİPİ DAĞILIMI:", JSON.stringify(types));
          console.log("NESİNE FUTBOL ÖRNEĞİ:", JSON.stringify(parsed.d.filter(event => Number(event.TYPE) === 1).slice(0, 4)));
          for (const key of ["el", "ml"]) {
            const value = parsed[key];
            console.log("NESİNE UPCOMING " + key + ":", Array.isArray(value) ? "array " + value.length + " " + JSON.stringify(value.slice(0, 3)) : JSON.stringify(value).slice(0, 900));
          }
        }
      } else console.log("NESİNE ÖRNEK", label, body.slice(0, 500));
      return parsed;
    } catch (error) { console.log("NESİNE ENDPOINT HATA", label, error.message); return null; }
  };
  await probeEndpoint("GetPreBultenFull root", "https://bulten.nesine.com/api/bulten/getprebultenfull");
  await probeEndpoint("GetPreBultenFull sportId=1", "https://bulten.nesine.com/api/bulten/getprebultenfull?sportId=1");
  await probeEndpoint("GetPreBultenFull CDN", "https://cdnbulten.nesine.com/api/bulten/getprebultenfull?sportId=1");
  const upcoming = await probeEndpoint("GetUpcomingEvents", "https://bulten.nesine.com/api/bulten/GetUpcomingEvents");
  for (const host of ["https://cdnbulten.nesine.com/api/bulten", "https://bulten.nesine.com/api/bulten"]) {
    await probeEndpoint("GetPreBultenDelta " + host, host + "/v2/Bulten/GetPreBultenDelta?sportId=1&oddVersion=0&eventVersion=0&marketVersion=0&nsnIds=-1");
  }
  const soccerIds = Array.isArray(upcoming && upcoming.d)
    ? upcoming.d.filter(event => Number(event.TYPE) === 1).map(event => event.NID || event.C).slice(0, 25)
    : [];
  console.log("NESİNE FUTBOL EVENT ID:", soccerIds.join("_"));
  if (soccerIds.length) {
    const ids = encodeURIComponent(soccerIds.join("_"));
    await probeEndpoint("GetPreBulten CDN selected events", "https://cdnbulten.nesine.com/api/bulten/v2/Bulten/GetPreBulten?sportId=1&nsnIds=" + ids);
    await probeEndpoint("GetPreBulten SG selected events", "https://bulten.nesine.com/api/bulten/v2/Bulten/GetPreBulten?sportId=1&nsnIds=" + ids);
    const payload = { events: soccerIds.map(eventId => ({ eventId, marketIDs: [], type: 0 })) };
    for (const host of ["https://cdnbulten.nesine.com/api/bulten", "https://bulten.nesine.com/api/bulten"]) {
      try {
        const response = await fetch(host + "/v2/Bulten/GetFilteredEvents", {
          method: "POST",
          headers: { ...HEADERS, origin: "https://www.nesine.com", referer: PAGE, ...(sgAuthMatch ? { Authorization: sgAuthMatch[1] } : {}), "x-requested-with": "XMLHttpRequest", "content-type": "application/json", accept: "application/json, text/plain, */*" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(25000)
        });
        const body = await response.text();
        let parsed = null; try { parsed = JSON.parse(body); } catch {}
        console.log("NESİNE POST GetFilteredEvents", host, "HTTP", response.status, "bytes", body.length, "keys", parsed ? Object.keys(parsed).join(",") : "non-json");
        if (parsed) console.log("NESİNE POST ÖRNEK", JSON.stringify(parsed).slice(0, 2200));
        else console.log("NESİNE POST ÖRNEK", body.slice(0, 400));
      } catch (error) { console.log("NESİNE POST HATA", host, error.message); }
    }
  }
  await probeEndpoint("Legacy GetPreBulten SG", "https://bulten.nesine.com/api/bulten/GetPreBulten?sportId=1&nsnIds=-1");
  await probeEndpoint("Legacy GetPreBulten CDN", "https://cdnbulten.nesine.com/api/bulten/GetPreBulten?sportId=1&nsnIds=-1");
  await probeEndpoint("GetOutcomeGroupFilters", "https://bulten.nesine.com/api/bulten/GetOutcomeGroupFilters?sportId=1");
  const scripts = [...html.matchAll(/<script[^>]+src=["\']([^"\']+)["\']/gi)]
    .map(match => new URL(match[1], PAGE).href)
    .filter((url, index, all) => all.indexOf(url) === index).slice(0, 80);
  // Nesine bülten uygulaması ana sayfadan dinamik yüklenen React paketlerinde.
  const bulletinBundles = [...html.matchAll(/(?:https?:)?\/\/cdnsc\.nesine\.com\/[^"']+\/www\/nsn-react\/public\/js\/[^"']+\.js/gi)]
    .map(match => new URL(match[0].startsWith("//") ? "https:" + match[0] : match[0]).href);
  const allScripts = [...new Set([...scripts, ...bulletinBundles])].slice(0, 120);
  console.log("JavaScript dosyası + bülten paketleri:", allScripts.length);
  const candidates = new Set();
  const routePattern = /["\']([^"\']{0,180}(?:\/api\/|api\/|bulten|bulletin|event|market|odd|coupon|iddaa|sportsbook|prematch)[^"\']{0,180})["\']/gi;
  const inspect = (source, label) => {
    for (const match of source.matchAll(routePattern)) {
      const value = match[1].replace(/\\u002f/gi, "/").replace(/\\\//g, "/");
      if (/^(https?:|\/|[a-z0-9_-]+\/)/i.test(value)) candidates.add(label + " :: " + value.slice(0, 260));
    }
  };
  inspect(html, "HTML");
  let scanned = 0;
  const sourceFiles = [];
  for (const url of allScripts) {
    try {
      const source = await fetchText(url);
      scanned++;
      sourceFiles.push({ url, source });
      inspect(source, new URL(url).pathname.split("/").pop());
    } catch (error) { console.log("JS okunamadı:", url, error.message); }
  }
  // React bülten paketleri react-app-loader içinden dinamik olarak çağrılıyor.
  const dynamicBundles = new Set();
  const bundlePattern = /(?:https?:)?\/\/cdnsc\.nesine\.com\/[^"']+\/www\/nsn-react\/public\/js\/[^"'\s]+\.js/gi;
  for (const item of sourceFiles) {
    for (const match of item.source.matchAll(bundlePattern)) {
      dynamicBundles.add(new URL(match[0].startsWith("//") ? "https:" + match[0] : match[0]).href);
    }
  }
  console.log("Dinamik bülten paketi:", dynamicBundles.size);
  for (const url of [...dynamicBundles].filter(url => /(Bulletin|IddaaPre|NsnBulletinGlobal|LiveOdds)/i.test(url)).slice(0, 12)) {
    if (allScripts.includes(url)) continue;
    try {
      const source = await fetchText(url);
      scanned++;
      sourceFiles.push({ url, source });
      inspect(source, new URL(url).pathname.split("/").pop());
    } catch (error) { console.log("Bülten paketi okunamadı:", url, error.message); }
  }
  console.log("İncelenen JS:", scanned);
  const apiContexts = [];
  for (const item of sourceFiles) {
    const pattern = /(?:fetch\s*\(|axios\.|\.get\s*\(|XMLHttpRequest|baseURL|apiUrl)/gi;
    let match;
    while ((match = pattern.exec(item.source)) && apiContexts.length < 80) {
      const around = item.source.slice(Math.max(0, match.index - 100), Math.min(item.source.length, match.index + 260));
      if (/api|market|event|odd|bulletin|bulten|sport/i.test(around)) {
        apiContexts.push(item.url.split("/").pop() + " :: " + around.replace(/\s+/g, " ").slice(0, 360));
      }
    }
  }
  console.log("API İSTEK KODU ÖRNEKLERİ:", apiContexts.length);
  for (const item of apiContexts) console.log(item);
  const bulletinContexts = [];
  for (const item of sourceFiles.filter(item => /(Bulletin|IddaaPre|NsnBulletinGlobal)/i.test(item.url))) {
    const patterns = /(window\.[A-Za-z0-9_]*(?:ApiUrl|Url)|(?:Get|Load|Fetch)[A-Za-z0-9_]*(?:Event|Market|Odds|Bulletin|Program)[A-Za-z0-9_]*)/gi;
    let match;
    while ((match = patterns.exec(item.source)) && bulletinContexts.length < 100) {
      const around = item.source.slice(Math.max(0, match.index - 180), Math.min(item.source.length, match.index + 420));
      bulletinContexts.push(item.url.split("/").pop() + " :: " + around.replace(/\s+/g, " ").slice(0, 560));
    }
  }
  console.log("BÜLTEN API AYRINTILARI:", bulletinContexts.length);
  for (const item of bulletinContexts) console.log(item);
  const chunk = sourceFiles.find(item => /nsnBulletinGlobalChunk/i.test(item.url));
  if (chunk) {
    const configModuleAt = chunk.source.indexOf("14955:function");
    if (configModuleAt >= 0) {
      console.log("NESİNE API CONFIG MODÜLÜ:", chunk.source.slice(configModuleAt, configModuleAt + 14000));
    }
    for (const term of ["GetPreBulten", "var u=", "GetFilteredEvents"]) {
      const at = chunk.source.indexOf(term);
      if (at >= 0) console.log("NESİNE KOD BLOĞU " + term + ":", chunk.source.slice(Math.max(0, at - 900), Math.min(chunk.source.length, at + 2100)));
    }
  }
  console.log("OLASI BAHİS API ROTALARI:", candidates.size);
  for (const item of [...candidates].slice(0, 160)) console.log(item);
  if (!candidates.size) console.log("Açık API rotası bulunamadı; ağ çağrısı keşfi gerekiyor.");
}
main().catch(error => { console.error("NESİNE KEŞİF HATASI:", error.message); process.exitCode = 1; });
