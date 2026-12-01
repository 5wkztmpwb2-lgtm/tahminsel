"use strict";
const assert = require("node:assert/strict");
const { buildStatus, ageStatus } = require("./system-status.js");
const now = new Date("2026-12-01T00:00:00.000Z");
assert.deepEqual(ageStatus("2026-11-30T23:00:00.000Z", 2, now), { status: "success", ageMinutes: 60 });
assert.equal(ageStatus("2026-11-30T20:00:00.000Z", 2, now).status, "stale");
const result = buildStatus({
  now,
  data: {
    latest: { updated_at: "2026-11-30T23:00:00.000Z" },
    odds: { updatedAt: "2026-11-30T23:30:00.000Z" },
    performance: { generatedAt: "2026-11-30T23:45:00.000Z" },
    coupons: { generatedAt: "2026-11-30T23:50:00.000Z" },
    providerAudit: { generatedAt: "2026-11-30T22:00:00.000Z" }
  },
  runs: [
    { id: 1, name: "Tahminsel Bot Başarı Takibi", head_branch: "main", status: "completed", conclusion: "success", created_at: "2026-11-30T23:00:00Z", updated_at: "2026-11-30T23:01:00Z", html_url: "https://github.com/example/run/1" },
    { id: 5, name: "Tahminsel Bot Başarı Takibi", head_branch: "main", status: "completed", conclusion: "failure", created_at: "2026-11-30T21:00:00Z", updated_at: "2026-11-30T21:01:00Z" },
    { id: 2, name: "Tahminsel Otomatik Veri Güncelleme", head_branch: "main", status: "completed", conclusion: "failure", created_at: "2026-11-30T22:00:00Z", updated_at: "2026-11-30T22:01:00Z" },
    { id: 3, name: "Tahminsel Sistem Durumu Güncellemesi", head_branch: "main", status: "completed", conclusion: "success" },
    { id: 4, name: "Tahminsel Bot Başarı Takibi", head_branch: "feature", status: "completed", conclusion: "failure" }
  ]
});
assert.equal(result.overallStatus, "warning");
assert.equal(result.operations.length, 2);
assert.equal(result.operations[0].label, "Bot tahminleri ve sonuçları");
assert.equal(result.operations[0].url, "https://github.com/example/run/1");
assert.equal(result.operations[1].conclusion, "failure");

const fallbackHealthy = buildStatus({
  now,
  data: {
    latest: { updated_at: "2026-11-30T23:00:00.000Z" },
    odds: { updatedAt: "2026-11-30T23:30:00.000Z" },
    performance: { generatedAt: "2026-11-30T23:45:00.000Z" },
    coupons: { generatedAt: "2026-11-30T23:50:00.000Z" },
    mackolik: { status: "blocked", httpStatus: 403, checkedAt: "2026-11-30T23:55:00.000Z", fallbackActive: true }
  },
  runs: [
    { id: 6, name: "Tahminsel BSD Oran ve Pazar Güncelleme", head_branch: "main", status: "completed", conclusion: "cancelled", created_at: "2026-11-30T23:55:00Z", updated_at: "2026-11-30T23:56:00Z" },
    { id: 5, name: "Tahminsel Otomatik Veri Güncelleme", head_branch: "main", status: "completed", conclusion: "success", created_at: "2026-11-30T23:00:00Z", updated_at: "2026-11-30T23:01:00Z" }
  ]
});
assert.equal(fallbackHealthy.overallStatus, "success", "Maçkolik 403 olursa sağlıklı fallback genel sistemi durdurmamalı.");
assert.equal(fallbackHealthy.sources[0].status, "warning");
assert.match(fallbackHealthy.sources[0].detail, /403/);
assert.equal(fallbackHealthy.sources[1].status, "success");
assert.equal(fallbackHealthy.operations.some(item => ["cancelled", "skipped"].includes(item.conclusion)), false, "İptal edilen ve atlanan işlemler son durum listesini kirletmemeli.");

console.log("Tahminsel sistem durumu testleri başarılı.");
