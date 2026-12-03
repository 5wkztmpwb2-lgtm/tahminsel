"use strict";
const assert = require("node:assert/strict");
const { buildProviderHealth } = require("./record-provider-health.js");

const now = new Date("2026-12-04T12:00:00.000Z");
const result = buildProviderHealth({
  now,
  outcomes: { nesine: "success", bsd: "success", iddaa: "failure", bilyoner: "success" },
  odds: {
    results: [
      { sourceProvider: "Nesine", bookmakers: [{ markets: [{ key: "h2h" }, { key: "btts" }] }] },
      { sourceProvider: "BSD", bookmakers: [{ markets: [{ key: "totals" }] }] },
      { sourceProvider: "Bilyoner", bookmakers: [{ markets: [{ key: "corners" }] }] }
    ],
    failures: []
  },
  previous: { providers: { iddaa: { lastSuccessAt: "2026-12-04T10:00:00.000Z" } } }
});
assert.equal(result.providers.nesine.status, "success");
assert.equal(result.providers.nesine.records, 1);
assert.equal(result.providers.nesine.markets, 2);
assert.equal(result.providers.bsd.status, "success");
assert.equal(result.providers.iddaa.status, "warning");
assert.equal(result.providers.iddaa.lastSuccessAt, "2026-12-04T10:00:00.000Z");
assert.equal(result.providers.bilyoner.status, "success");

const swallowedBilyonerError = buildProviderHealth({
  now,
  outcomes: { bilyoner: "success" },
  odds: { results: [], failures: [
    { sourceProvider: "Bilyoner", attemptedAt: "2026-12-04T11:55:00.000Z", error: "HTTP 503" }
  ] }
});
assert.equal(swallowedBilyonerError.providers.bilyoner.status, "warning",
  "Bilyoner'ın kendi içinde yakaladığı ağ hatası başarılı adım gibi gösterilmemeli.");
assert.equal(swallowedBilyonerError.providers.bilyoner.error, "HTTP 503");

console.log("Bahis sağlayıcı sağlık testleri başarılı.");
