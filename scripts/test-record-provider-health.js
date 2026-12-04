"use strict";

const assert = require("node:assert/strict");
const { buildProviderHealth, providerCounts } = require("./record-provider-health.js");

const row = (sourceProvider, markets = 1, outcomes = 2) => ({
  sourceProvider,
  bookmakers: [{ markets: Array.from({length: markets}, () => ({
    outcomes: Array.from({length: outcomes}, (_, i) => ({name: String(i + 1), price: 2}))
  })) }]
});
const odds = {
  results: [
    row("Nesine", 2, 3),
    row("BSD", 1, 2),
    row("iddaa", 2, 2),
    row("Bilyoner", 1, 4)
  ],
  failures: [],
  nesine: { fetchedAt: "2026-12-04T00:00:00Z", footballEvents: 10 },
  bsd: { fetchedAt: "2026-12-04T00:00:00Z", attemptedMatches: 10 },
  iddaa: { fetchedAt: "2026-12-04T00:00:00Z", footballEvents: 10 },
  bilyoner: { fetchedAt: "2026-12-04T00:00:00Z", matchedFixtures: 10 }
};
assert.deepEqual(providerCounts(odds, {source:"Nesine"}), {matches:1,markets:2,outcomes:6});
assert.deepEqual(providerCounts({
  results: [{ sourceProvider: "Nesine", bookmakers: [{ markets: [{ outcomes: [{ name: "Var", price: null }] }] }] }]
}, {source:"Nesine"}), {matches:0,markets:0,outcomes:0},
  "Oranı bulunmayan seçenekler gerçek veri kapsamı sayılmamalı.");

const healthy = buildProviderHealth({
  odds,
  outcomes: {
    NESINE_OUTCOME: "success",
    BSD_OUTCOME: "success",
    IDDAA_OUTCOME: "success",
    BILYONER_OUTCOME: "success"
  },
  now: new Date("2026-12-04T00:00:00Z")
});
assert.ok(["nesine","bsd","iddaa","bilyoner"].every(key => healthy.providers[key].status === "success"));
assert.equal(healthy.providers.oley.status, "unknown");
assert.equal(healthy.providers.misli.status, "unknown");
assert.match(healthy.providers.oley.detail, /collector etkin değil/);
assert.equal(healthy.providers.nesine.markets, 2);
assert.equal(healthy.providers.bilyoner.outcomes, 4);

const unrecognizedMarkets = buildProviderHealth({
  odds: {...odds, bsd:{...odds.bsd,unrecognizedMarkets:621}},
  outcomes: {BSD_OUTCOME:"success"},
  now: new Date("2026-12-04T00:00:00Z")
});
assert.equal(unrecognizedMarkets.providers.bsd.status,"warning",
  "Anlamlandırılmamış pazarlar bulunan sağlayıcı tam sağlıklı görünmemeli.");
assert.match(unrecognizedMarkets.providers.bsd.detail,/621 pazar anlamlandırma incelemesinde/);


const staleProvider = buildProviderHealth({
  odds,
  outcomes: {NESINE_OUTCOME:"success"},
  now: new Date("2026-12-04T00:46:00Z")
});
assert.equal(staleProvider.providers.nesine.status, "warning",
  "15 dakikalık oran akışında 45 dakikayı aşan sağlayıcı verisi yeşil görünmemeli.");
assert.equal(staleProvider.providers.nesine.ageMinutes, 46);


const failed = buildProviderHealth({
  odds: {...odds, failures:[{sourceProvider:"Bilyoner",error:"HTTP 503"}]},
  outcomes: {...{
    NESINE_OUTCOME:"success", BSD_OUTCOME:"success", IDDAA_OUTCOME:"success", BILYONER_OUTCOME:"failure"
  }},
  previous: healthy,
  now: new Date("2026-12-04T00:15:00Z")
});
assert.equal(failed.providers.bilyoner.status, "warning");
assert.match(failed.providers.bilyoner.detail, /HTTP 503/);
assert.equal(failed.providers.bilyoner.lastSuccessfulAt, healthy.providers.bilyoner.lastSuccessfulAt);

const partialFailure = buildProviderHealth({
  odds: {...odds, failures:[{sourceProvider:"Nesine",error:"Bir fikstürün oranları alınamadı"}]},
  outcomes: {NESINE_OUTCOME:"success"},
  now: new Date("2026-12-04T00:05:00Z")
});
assert.equal(partialFailure.providers.nesine.matches, 1);
assert.equal(partialFailure.providers.nesine.status, "warning",
  "Kısmi veri başarısı, aynı sağlayıcıdaki açık toplama hatasını gizlememeli.");

const bsdPartialFailure = buildProviderHealth({
  odds: {...odds, failures:[{sourceProvider:"BSD",eventId:"bsd-42",error:"HTTP 502 Bad Gateway"}]},
  outcomes: {BSD_OUTCOME:"success"},
  now: new Date("2026-12-04T00:05:00Z")
});
assert.equal(bsdPartialFailure.providers.bsd.status, "warning",
  "BSD kısmi API hataları sağlayıcı sağlık ekranında görünmeli.");

const bsdPendingOdds = buildProviderHealth({
  odds: {
    ...odds,
    failures:[{eventId:"bsd-pending",error:"BSD henüz bu maç için oran yayımlamadı."}],
    bsd:{fetchedAt:"2026-12-04T00:05:00Z",attemptedMatches:10,pendingMatches:2}
  },
  outcomes: {BSD_OUTCOME:"success"},
  now: new Date("2026-12-04T00:05:00Z")
});
assert.equal(bsdPendingOdds.providers.bsd.status, "success",
  "Oranı henüz açılmamış maçlar gerçek BSD API arızası sayılmamalı.");

const emptySuccess = buildProviderHealth({
  odds: {results:[],failures:[],nesine:{fetchedAt:"2026-12-04T00:30:00Z",footballEvents:4}},
  outcomes: {NESINE_OUTCOME:"success"},
  now: new Date("2026-12-04T00:30:00Z")
});
assert.equal(emptySuccess.providers.nesine.status, "warning",
  "HTTP başarılı olsa bile hiç oran kaydı oluşmadıysa kaynak yeşil sayılmamalı.");
assert.equal(emptySuccess.providers.bsd.status, "unknown",
  "Sonuç üretilmeyen sağlayıcı bilinmiyor olarak kalmalı.");
const noFixtureWindow = buildProviderHealth({
  odds: {results:[],failures:[],nesine:{fetchedAt:"2026-12-04T00:45:00Z",footballEvents:0}},
  outcomes: {NESINE_OUTCOME:"success"},
  now: new Date("2026-12-04T00:45:00Z")
});
const unmatchedBilyoner = buildProviderHealth({
  odds: {results:[],failures:[],bilyoner:{fetchedAt:"2026-12-04T00:50:00Z",eventsSeen:12,matchedFixtures:0}},
  outcomes: {BILYONER_OUTCOME:"success"},
  now: new Date("2026-12-04T00:50:00Z")
});
assert.equal(unmatchedBilyoner.providers.bilyoner.status,"warning",
  "Sağlayıcı bülteni döndürse bile hiçbir Tahminsel fikstürüyle eşleşmediyse uyarı verilmeli.");

assert.equal(noFixtureWindow.providers.nesine.status, "success",
  "Sorgulanacak fikstür yoksa kaynak hatalı sayılmamalı.");

console.log("BAŞARILI: Bahis sağlayıcı sağlık ve sonuç kaydı testleri geçti.");
