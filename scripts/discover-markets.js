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
  console.log("Sayfa alındı:", html.length, "karakter");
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
  for (const url of allScripts) {
    try { const source = await fetchText(url); scanned++; inspect(source, new URL(url).pathname.split("/").pop()); }
    catch (error) { console.log("JS okunamadı:", url, error.message); }
  }
  console.log("İncelenen JS:", scanned);
  console.log("OLASI BAHİS API ROTALARI:", candidates.size);
  for (const item of [...candidates].slice(0, 160)) console.log(item);
  if (!candidates.size) console.log("Açık API rotası bulunamadı; ağ çağrısı keşfi gerekiyor.");
}
main().catch(error => { console.error("NESİNE KEŞİF HATASI:", error.message); process.exitCode = 1; });
