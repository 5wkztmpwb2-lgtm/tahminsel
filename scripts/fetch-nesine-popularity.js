"use strict";
const fs = require("node:fs");
const path = require("node:path");
const popularity = require("./nesine-popularity.js");

const URL = "https://www.nesine.com/iddaa/populer-kuponlar";
const DATA = path.join(process.cwd(), "data");
const OUTPUT = path.join(DATA, "nesine-popularity.json");

async function main() {
  const response = await fetch(URL, {
    headers: {
      "Accept": "text/html,application/xhtml+xml",
      "User-Agent": "Mozilla/5.0 (compatible; TahminselBot/1.0)",
      "Accept-Language": "tr-TR,tr;q=0.9"
    },
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error("Nesine popüler kupon sayfası HTTP " + response.status);
  const html = await response.text();
  const scriptSources = html.split("<script").slice(1).map(part => part.split(">")[0]).map(tag => {
    const marker = 'src="';
    const at = tag.indexOf(marker);
    if (at < 0) return null;
    const rest = tag.slice(at + marker.length);
    return rest.slice(0, rest.indexOf('"'));
  }).filter(Boolean);
  console.log("Nesine popüler sayfa teşhisi:", JSON.stringify({ htmlLength: html.length, hasPlayedCount: html.includes("Kişi") && html.includes("Oynadı"), hasVarVar: html.includes("Evet/Evet") || html.includes("Var/Var"), scriptSources: scriptSources.slice(0, 30) }));
  const result = popularity.parsePopularCouponsHtml(html);
  result.fetchedAt = new Date().toISOString();
  result.page = URL;
  result.method = "Nesine popüler kuponlarındaki Var/Var ayaklarının kupon oynanma sayısıyla ağırlıklandırılmış sıralaması";
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(OUTPUT, JSON.stringify(result, null, 2) + "\n");
  console.log("NESİNE VAR/VAR POPÜLERLİK VERİSİ", JSON.stringify({
    source: result.source,
    matches: result.matches.length,
    topMatches: result.matches.slice(0, 10).map(row => ({
      match: row.home + " - " + row.away,
      playedCount: row.popularBets[0].playedCount,
      couponCount: row.popularBets[0].couponCount
    }))
  }, null, 2));
  if (!result.matches.length) {
    console.warn("Nesine sayfasında ayrıştırılabilir Var/Var ayağı bulunamadı; boş veri kaydedildi, popülerlik bonusu uygulanmayacak.");
  }
}

main().catch(error => {
  console.error("Nesine popülerlik verisi alınamadı:", error.message);
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(OUTPUT, JSON.stringify({ source: "Nesine Popüler Kuponlar", updatedAt: new Date().toISOString(), fetchedAt: new Date().toISOString(), matches: [], error: error.message }, null, 2) + "\\n");
  console.warn("Eski popülerlik verisi kullanılmaması için boş veri kaydedildi.");
});
