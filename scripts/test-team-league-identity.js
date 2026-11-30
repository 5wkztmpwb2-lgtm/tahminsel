"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");
const start = html.indexOf("function getLeagueCountryFromName(value)");
const end = html.indexOf("function getArchiveStatsRows(match)", start);
assert.ok(start >= 0 && end > start, "Takım/lig çözümleyici kaynak bloğu bulunamadı.");

const context = {
  LEAGUE_META: {
    "eng.1": { country: "İngiltere", name: "Premier League" },
    "nor.1": { country: "Norveç", name: "Eliteserien" },
    "eng.cup": { country: "İngiltere", name: "FA Cup" }
  },
  database: { matches: [] },
  archiveDatabase: { matches: [] },
  marketOddsData: { results: [] },
};
vm.createContext(context);
context.getMatches = () => context.database.matches;
vm.runInContext(
  html.slice(start, end) +
  "\nthis.identityApi = { getDirectMatchIdentity, getTeamLeagueIdentity, getMatchCountry, normalizeTeam };",
  context
);

const api = context.identityApi;
const known = [
  { id: "known-eng", leagueSlug: "eng.1", home: "Arsenal", away: "Manchester City" },
  { id: "known-nor", leagueSlug: "nor.1", home: "Rosenborg", away: "Molde" }
];
context.database.matches = known;

assert.equal(api.getDirectMatchIdentity(known[0]).country, "İngiltere");
assert.equal(api.getDirectMatchIdentity(known[0]).league, "Premier League");

const women'sWorldCup = api.getDirectMatchIdentity({
  leagueSlug: "nesine-futbolgenel-kadinlardunyakuponelemegr",
  country: "FUTBOL-GENEL",
  leagueName: "Kadınlar Dünya Kup. Ön Eleme Gr.",
  home: "Özbekistan (K)",
  away: "Gana (K)"
});
assert.equal(women'sWorldCup.country, "Uluslararası",
  "Dünya Kupası eleme grupları tek bir ülkeye ait lig gibi gösterilmemeli.");
assert.equal(api.normalizeTeam("Liverpool FC"), "liverpool");
assert.equal(api.normalizeTeam("Dundee FC"), "dundee");
assert.equal(api.normalizeTeam("St.Louis City"), "stlouiscitysc");

const afc = api.getDirectMatchIdentity({
  leagueSlug: "nesine-futbolgenel-afcasyasampiyonlarligidogu",
  country: "FUTBOL-GENEL",
  leagueName: "AFC Asya Şampiyonlar Ligi Doğu",
  home: "Al Hilal",
  away: "Al Sadd"
});
assert.equal(afc.country, "Asya", "AFC organizasyonları FUTBOL-GENEL diye ülke olarak gösterilmemeli.");
const international = api.getDirectMatchIdentity({
  leagueSlug: "nesine-futbolgenel-uluslararasi-hazirlik-kadinlar",
  country: "FUTBOL-GENEL",
  leagueName: "Uluslararası Hazırlık Kadınlar",
  home: "Takım A",
  away: "Takım B"
});
assert.equal(international.country, "Uluslararası", "Uluslararası maçlar sahte bir ülke altında gruplanmamalı.");
assert.deepEqual(
  JSON.parse(JSON.stringify(api.getTeamLeagueIdentity({ home: "Arsenal", away: "Chelsea" }))),
  { country: "İngiltere", league: "Premier League", key: "İngiltere|Premier League" },
  "Tek bir tarafın tek ve doğrulanmış lig kimliği, eksik fikstür bilgisini tamamlamalı."
);
assert.equal(api.getMatchCountry({ leagueSlug: "nor.1", home: "Rosenborg", away: "Brann" }), "Norveç");

context.database.matches = [
  ...known,
  { id: "ambiguous", leagueSlug: "eng.cup", home: "Arsenal", away: "Liverpool" }
];
assert.equal(
  api.getTeamLeagueIdentity({ home: "Arsenal", away: "Chelsea" }),
  null,
  "Bir takım birden fazla lig kimliğinde görünüyorsa belirsiz eşleştirme yapılmamalı."
);

context.database.matches = known;
const beforeRefresh = api.getTeamLeagueIdentity({ home: "Arsenal", away: "Chelsea" });
assert.equal(beforeRefresh.league, "Premier League");
context.database.matches = [
  ...known,
  { id: "new-source", leagueSlug: "nor.1", home: "Viking", away: "Bodo/Glimt" }
];
const afterRefresh = api.getTeamLeagueIdentity({ home: "Viking", away: "Tromso" });
assert.equal(afterRefresh.country, "Norveç", "Yeni veri dizisi geldiğinde takım kimliği önbelleği yenilenmeli.");

console.log("BAŞARILI: Takım adı → ülke/lig çözümleme ve önbellek yenileme testleri geçti.");
