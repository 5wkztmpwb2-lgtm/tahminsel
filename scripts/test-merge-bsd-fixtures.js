"use strict";

const assert = require("node:assert/strict");
const { matchConfiguredLeague, matchesConfiguredLeagueName, enrichMatchLeagueIdentity } = require("./merge-bsd-fixtures");

const turkey = { name: "Süper Lig", slug: "tur.1", country: "Türkiye" };
const norwaySecond = { name: "1. Division", slug: "nor.2", country: "Norveç" };
const norwayThird = { name: "3. Division (gruplar)", slug: "nor.3", country: "Norveç" };
for (const name of ["OBOS-ligaen", "1. divisjon", "1. Division"]) {
  assert.equal(matchesConfiguredLeagueName(norwaySecond, name), true, "Norveç 1. lig adı eşleşmeli: " + name);
}
for (const name of ["2. divisjon", "2. Division", "PostNord-ligaen", "3. Division Group 1"]) {
  assert.equal(matchesConfiguredLeagueName(norwayThird, name), true, "Norveç 3. lig adı eşleşmeli: " + name);
}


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


const bsd = {
  id: "por.1-bsd-123",
  league: "Portekiz · Primeira Liga",
  leagueSlug: "por.1",
  home: "Académica Coimbra",
  away: "Torreense"
};
const fixed = enrichMatchLeagueIdentity(bsd);
assert.equal(fixed.country, "Portekiz");
assert.equal(fixed.leagueName, "Primeira Liga");
assert.equal(fixed.league, "Portekiz · Primeira Liga");
assert.equal(fixed.home, "Académica Coimbra");
assert.equal(fixed.away, "Torreense");

const known = enrichMatchLeagueIdentity({
  leagueSlug: "nor.1", country: "wrong", leagueName: "wrong", league: "wrong",
  home: "Lillestrøm SK", away: "HamKam"
});
assert.equal(known.country, "Norveç");
assert.equal(known.leagueName, "Eliteserien");
assert.equal(known.league, "Norveç · Eliteserien");

const unknown = { leagueSlug: "unmapped.1", home: "A", away: "B" };
assert.deepEqual(enrichMatchLeagueIdentity(unknown), unknown,
  "Eşleştirilemeyen lig için ülke veya lig uydurulmamalı.");

console.log("BAŞARILI: Türkiye, Norveç ve BSD fikstürlerinin ülke/lig eşleştirmesi geçti.");
