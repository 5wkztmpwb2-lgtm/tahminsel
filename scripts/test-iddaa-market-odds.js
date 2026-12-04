"use strict";

const assert = require("node:assert/strict");
const { clearProviderFailures, recordProviderFailure } = require("./iddaa-market-odds");

const odds = {
  failures: [
    { sourceProvider: "iddaa", eventId: "old-1", error: "Geçici hata" },
    { sourceProvider: "Bilyoner", error: "Başka sağlayıcı hatası" }
  ]
};

clearProviderFailures(odds, "iddaa");
assert.deepEqual(odds.failures, [
  { sourceProvider: "Bilyoner", error: "Başka sağlayıcı hatası" }
], "IDDAA başarılı yenilemede kendi eski hatalarını temizlemeli, diğer sağlayıcıları korumalı.");

const recorded = recordProviderFailure(odds, "iddaa", {
  eventId: "event-42",
  match: "Ev Sahibi - Deplasman",
  attemptedAt: "2026-12-04T00:00:00.000Z",
  error: "Detay pazarı isteği zaman aşımına uğradı",
  fallbackUsed: true
});
assert.equal(recorded.sourceProvider, "iddaa");
assert.equal(recorded.eventId, "event-42");
assert.equal(recorded.fallbackUsed, true);
assert.equal(odds.failures.length, 2,
  "Kısmi detay isteği hatası sağlayıcı sağlık denetimine aktarılmalı.");

clearProviderFailures(odds, "iddaa");
assert.deepEqual(odds.failures, [
  { sourceProvider: "Bilyoner", error: "Başka sağlayıcı hatası" }
], "Sonraki başarılı IDDAA yenilemesi geçici hatayı kaldırmalı.");

console.log("IDDAA partial provider failure health tests: PASS");
