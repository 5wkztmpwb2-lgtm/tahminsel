"use strict";

const assert = require("node:assert/strict");
const { matchConfiguredLeague, matchesConfiguredLeagueName } = require("./merge-bsd-fixtures");

const turkey = { name: "Süper Lig", slug: "tur.1", country: "Türkiye" };

for (const providerName of [
  "Süper Lig",
  "Super Lig",
  "Trendyol Süper Lig",
  "Turkish Super Lig",
  "Turkish Super League"
]) {
  assert.equal(
    matchesConfiguredLeagueName(turkey, providerName),
    true,
    "Türkiye Süper Lig sağlayıcı adı eşleşmeli: " + providerName
  );
  assert.equal(
    matchConfiguredLeague(
      { league: { id: "tr-1", name: providerName, country: { name: "Turkey" } } },
      new Map()
    )?.slug,
    "tur.1",
    "Sağlayıcı ligi Türkiye Süper Lig'e bağlanmalı: " + providerName
  );
}

assert.equal(
  matchesConfiguredLeagueName(turkey, "1. Lig"),
  false,
  "Türkiye 1. Lig yanlışlıkla Süper Lig olarak eşleşmemeli."
);

console.log("BAŞARILI: Türkiye Süper Lig sağlayıcı adları eşleştirildi.");
