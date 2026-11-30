"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("scripts/update-data.js", "utf8");
const start = source.indexOf("function enrichLeagueIdentity(match)");
const end = source.indexOf("\nasync function", start);
assert.ok(start >= 0 && end > start, "Arşiv lig metadata zenginleştiricisi bulunamadı.");
assert.match(source, /const archiveMatches = \[\.\.\.archiveMap\.values\(\)\]\s*\.map\(enrichLeagueIdentity\)/, "Eski arşiv kayıtları arşive yazılmadan önce lig kataloğundan tamamlanmalı.");
assert.match(source, /archive_missing_identity_count:/, "Arşiv metadata eksikliği raporlanmalı.");

const context = {
  LEAGUES: [
    { slug: "ned.2", country: "Hollanda", name: "Eerste Divisie" },
    { slug: "arg.1", country: "Arjantin", name: "Primera División" }
  ]
};
vm.createContext(context);
vm.runInContext(source.slice(start, end) + "\nthis.enrichLeagueIdentity = enrichLeagueIdentity;", context);

const oldArchive = context.enrichLeagueIdentity({
  id: "ned.2-123", league: "Hollanda · Eerste Divisie", leagueSlug: "ned.2",
  home: "FC Dordrecht", away: "Vitesse"
});
assert.equal(oldArchive.country, "Hollanda");
assert.equal(oldArchive.leagueName, "Eerste Divisie");
assert.equal(oldArchive.league, "Hollanda · Eerste Divisie");

const existing = context.enrichLeagueIdentity({
  id: "arg.1-456", leagueSlug: "arg.1", country: "wrong", leagueName: "wrong",
  league: "wrong", home: "Racing Club", away: "Aldosivi"
});
assert.equal(existing.country, "Arjantin");
assert.equal(existing.leagueName, "Primera División");
assert.equal(existing.league, "Arjantin · Primera División");

const unknown = { id: "other-1", leagueSlug: "unknown.1", home: "A", away: "B" };
const preserved = context.enrichLeagueIdentity(unknown);
assert.equal(preserved.country, null);
assert.equal(preserved.leagueName, null);
assert.equal(preserved.home, "A", "Bilinmeyen lig için yanlış kimlik üretilmemeli.");

console.log("BAŞARILI: Eski arşiv maçları ülke ve lig metadata bilgisiyle tamamlanıyor.");
