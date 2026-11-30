"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const config = JSON.parse(fs.readFileSync("data/leagues.json", "utf8"));
const source = fs.readFileSync("scripts/update-data.js", "utf8");
const context = { LEAGUE_CONFIG: config };
vm.createContext(context);
vm.runInContext(
  'const LEAGUES = LEAGUE_CONFIG.leagues.filter(league => league.enabled !== false);' +
  'const ESPN_FIXTURE_LEAGUES = LEAGUES.filter(league => league.espnFixtures !== false);' +
  'this.allLeagues = LEAGUES; this.espnLeagues = ESPN_FIXTURE_LEAGUES;',
  context
);

for (const slug of ["ger.3", "por.2"]) {
  assert.ok(context.allLeagues.some(league => league.slug === slug),
    slug + " lig kataloğunda ve alternatif sağlayıcı eşleştirmesinde korunmalı.");
  assert.ok(!context.espnLeagues.some(league => league.slug === slug),
    slug + " ESPN'de doğrulanmış 400 yanıtı verdiği için gereksiz istek almamalı.");
}
assert.ok(context.espnLeagues.some(league => league.slug === "eng.1"),
  "ESPN destekli liglerin fikstür çağrıları devam etmeli.");
assert.match(source, /for \(const league of ESPN_FIXTURE_LEAGUES\)/,
  "ESPN fikstür görevleri desteklenen lig listesiyle oluşturulmalı.");
assert.match(source, /LEAGUES\.map\(async league =>/,
  "İstatistik geçmişi ve arşiv metadata kataloğu tüm ligleri korumalı.");

console.log("BAŞARILI: ESPN'de desteklenmeyen ligler çağrılmıyor, lig kataloğunda korunuyor.");
