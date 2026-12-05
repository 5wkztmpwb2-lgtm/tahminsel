"use strict";
const assert = require("node:assert/strict");
const { buildStatus, ageStatus } = require("./system-status.js");
const now = new Date("2026-12-01T00:00:00.000Z");
assert.deepEqual(ageStatus("2026-11-30T23:00:00.000Z", 2, now), { status: "success", ageMinutes: 60 });
assert.equal(ageStatus("2026-11-30T20:00:00.000Z", 2, now).status, "stale");

const healthyData = {
  latest: {
    updated_at: "2026-11-30T23:50:00.000Z",
    requests_total: 1200,
    requests_failed: 0,
    fixture_sources: { fallback_checked_at: "2026-11-30T23:55:00.000Z" }
  },
  odds: { updatedAt: "2026-11-30T23:30:00.000Z" },
  performance: { generatedAt: "2026-11-30T23:45:00.000Z" },
  coupons: { generatedAt: "2026-11-30T23:50:00.000Z" },
  mackolik: { status: "healthy", checkedAt: "2026-11-30T23:55:00.000Z", matchesMapped: 120 },
  mackolikFeed: { updatedAt: "2026-11-30T23:55:00.000Z" },
  bsd: { checkedAt: "2026-11-30T23:40:00.000Z", authenticated: true, eventsEndpoint: { success: true } }
};

const result = buildStatus({
  now,
  data: healthyData,
  runs: [
    { id: 1, name: "Tahminsel Bot Başarı Takibi", head_branch: "main", status: "completed", conclusion: "success", created_at: "2026-11-30T23:00:00Z", updated_at: "2026-11-30T23:01:00Z", html_url: "https://github.com/example/run/1" },
    { id: 5, name: "Tahminsel Bot Başarı Takibi", head_branch: "main", status: "completed", conclusion: "failure", created_at: "2026-11-30T21:00:00Z", updated_at: "2026-11-30T21:01:00Z" },
    { id: 2, name: "Tahminsel Otomatik Veri Güncelleme", head_branch: "main", status: "completed", conclusion: "failure", created_at: "2026-11-30T22:00:00Z", updated_at: "2026-11-30T22:01:00Z" },
    { id: 3, name: "Tahminsel Sistem Durumu Güncellemesi", head_branch: "main", status: "completed", conclusion: "success" },
    { id: 4, name: "Tahminsel Bot Başarı Takibi", head_branch: "feature", status: "completed", conclusion: "failure" }
  ]
});
assert.equal(result.overallStatus, "warning", "Son 24 saatte başarısız bir işlem varsa genel durum uyarı vermeli.");
assert.equal(result.operations.length, 2);
assert.equal(result.operations[0].label, "Bot tahminleri ve sonuçları");
assert.equal(result.operations[0].url, "https://github.com/example/run/1");
assert.equal(result.operations[1].conclusion, "failure");
assert.equal(result.sources[0].status, "success");
assert.equal(result.sources[1].status, "success", "ESPN yedek maç kaynağı yeşil olmalı.");
assert.equal(result.sources[2].status, "success", "BSD veri kaynağı yeşil olmalı.");
assert.equal(result.sources[2].label, "BSD veri ve istatistik kaynağı");
const pagesStatus = buildStatus({
  now,
  data: healthyData,
  runs: [
    { id: 11, name: "pages build and deployment", head_branch: "main", status: "in_progress", conclusion: null, created_at: "2026-11-30T23:59:00Z" },
    { id: 12, name: "pages build and deployment", head_branch: "main", status: "completed", conclusion: "success", created_at: "2026-11-30T23:30:00Z", updated_at: "2026-11-30T23:31:00Z" }
  ]
});
assert.equal(pagesStatus.operations.length, 1);
assert.equal(pagesStatus.operations[0].status, "completed", "Sistem durumu devam eden Pages işini değil son tamamlanan dağıtımı göstermeli.");
assert.equal(pagesStatus.operations[0].conclusion, "success");

const fallbackUnavailable = buildStatus({
  now,
  data: {
    ...healthyData,
    mackolik: { status: "blocked", httpStatus: 403, checkedAt: "2026-11-30T23:55:00.000Z", fallbackActive: true },
    bsd: { checkedAt: "2026-11-30T23:40:00.000Z", authenticated: true, eventsEndpoint: { success: true } }
  }
});
assert.equal(fallbackUnavailable.sources[0].status, "warning");
assert.equal(fallbackUnavailable.sources[1].status, "success", "ESPN yedek maç kaynağı çalışıyorsa yeşil kalmalı.");
assert.equal(fallbackUnavailable.sources[2].status, "success", "BSD veri kaynağı çalışıyorsa yeşil kalmalı.");
assert.equal(fallbackUnavailable.overallStatus, "warning", "Ana kaynak arızası sistem durumunda görünür kalmalı.");

const staleEspn = buildStatus({
  now,
  data: {
    ...healthyData,
    latest: { ...healthyData.latest, updated_at: "2026-11-30T21:00:00.000Z" }
  }
});
assert.equal(staleEspn.sources[1].status, "warning", "ESPN verisi eskiyse yedek maç kaynağı uyarısı görünmeli.");

const failedBsd = buildStatus({
  now,
  data: {
    ...healthyData,
    bsd: { checkedAt: "2026-11-30T10:00:00.000Z", authenticated: false, eventsEndpoint: { success: false } }
  }
});
assert.equal(failedBsd.sources[2].status, "warning", "BSD veri kaynağı bağlantısı başarısızsa uyarı görünmeli.");

const providerStatusData = {
  ...healthyData,
  providerHealth: {
    providers: {
      nesine: { label: "Nesine", status: "success", checkedAt: "2026-11-30T23:59:00Z", detail: "18 maç kaydı." },
      bsd: { label: "BSD", status: "success", checkedAt: "2026-11-30T23:59:00Z", detail: "12 maç kaydı." },
      iddaa: { label: "İddaa", status: "success", checkedAt: "2026-11-30T23:59:00Z", detail: "8 maç kaydı." },
      bilyoner: { label: "Bilyoner", status: "success", checkedAt: "2026-11-30T23:59:00Z", detail: "5 maç kaydı." }
    }
  }
};
const providerStatus = buildStatus({ now, data: providerStatusData, runs: [] });
assert.equal(providerStatus.sources.filter(item => item.id.startsWith("odds_")).length, 1,
  "Only Nesine may appear as an active bookmaker.");
assert.equal(providerStatus.sources.some(item => item.id === "bsd" && item.label === "BSD veri ve istatistik kaynağı"), true,
  "BSD must be displayed separately as a data source, never as a bookmaker.");
assert.equal(providerStatus.sources.find(item => item.id === "odds_nesine").status, "success");
assert.equal(providerStatus.sources.some(item => ["odds_iddaa","odds_bilyoner","odds_oley","odds_misli"].includes(item.id)), false,
  "Disabled bookmakers must be hidden even if stale health records remain.");
const missingProviderStatus = buildStatus({ now, data: healthyData, runs: [] });
assert.equal(missingProviderStatus.sources.find(item => item.id === "odds_nesine").status, "unknown");
assert.equal(missingProviderStatus.overallStatus, "unknown",
  "Sağlayıcı sağlık dosyası hiç oluşmadıysa sistem başarı göstermemeli.");

const failedProviderStatus = buildStatus({
  now,
  data: {
    ...providerStatusData,
    providerHealth: {
      providers: {
        ...providerStatusData.providerHealth.providers,
        iddaa: { label: "İddaa", status: "warning", checkedAt: "2026-11-30T23:59:00Z", detail: "HTTP 503" }
      }
    }
  },
  runs: []
});
assert.equal(failedProviderStatus.sources.find(item => item.id === "odds_nesine").status, "success");
assert.equal(failedProviderStatus.sources.some(item => item.id === "odds_iddaa"), false,
  "Disabled iddaa must not affect system health.");

const staleFixtures = buildStatus({
  now,
  data: {
    ...healthyData,
    latest: { ...healthyData.latest, updated_at: "2026-11-30T22:00:00.000Z", fixture_sources: {} },
    mackolik: { status: "healthy", checkedAt: "2026-11-30T23:55:00.000Z", matchesMapped: 120 },
    mackolikFeed: { updatedAt: "2026-11-30T23:55:00.000Z" }
  }
});
assert.equal(staleFixtures.freshness.find(item => item.id === "fixtures").status, "success",
  "Fikstür tazeliği Maçkolik ve BSD senkron zamanlarını dikkate almalı.");

console.log("Tahminsel sistem durumu testleri başarılı.");
