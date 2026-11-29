"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");
const inlineScripts = [...html.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script>/gi)]
  .map(match => match[1])
  .filter(source => source.trim());

assert.ok(inlineScripts.length > 0, "index.html içinde uygulama JavaScript'i bulunamadı.");

for (const [index, source] of inlineScripts.entries()) {
  assert.doesNotThrow(
    () => new vm.Script(source, { filename: `index.html inline script ${index + 1}` }),
    `index.html inline script ${index + 1} JavaScript sözdizimi hatası içeriyor.`
  );
}

assert.match(html, /data\\/match-archive\\.json\\?time=/, "Kalıcı maç arşivi yüklenmiyor.");
assert.match(html, /const archivedMatches = Array\\.isArray\\(archiveDatabase\\.matches\\)/, "Arşiv maçları ana maç listesine katılmıyor.");
assert.match(html, /statistics: match\\.statistics \\|\\| archived\\.statistics \\|\\| null/, "Arşiv istatistikleri korunmuyor.");
assert.match(html, /end\\.setDate\\(end\\.getDate\\(\\) \\+ 3\\)/, "Üç takvim günlük maç penceresi ayarlanmamış.");
assert.match(html, /isWithinUpcomingWindow\\(match\\)/, "Yaklaşan maçlar tarih penceresiyle filtrelenmiyor.");

console.log("BAŞARILI: index.html JavaScript sözdizimi ve arşiv/tarih kontrolleri geçti.");
