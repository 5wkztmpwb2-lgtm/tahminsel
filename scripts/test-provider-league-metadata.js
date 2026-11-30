"use strict";
const assert = require("node:assert/strict");
const Nesine = require("./nesine-market-odds");
const Iddaa = require("./iddaa-market-odds");

assert.equal(Nesine.countryOf({ COUNTRYNAME: "Türkiye" }), "Türkiye");
assert.equal(Nesine.countryOf({ COUNTRY: "ENG" }), "İngiltere");
assert.equal(Nesine.countryOf({ meta: { country: { name: "Norway" } } }), "Norveç");
assert.equal(Nesine.leagueNameOf({ LN: "1", LEAGUE: "Nesine Futbol", COMPETITIONNAME: "Premier League" }), "Premier League");
assert.equal(Nesine.leagueNameOf({ LN: "2", LEAGUE: "3" }), null);
assert.equal(Iddaa.countryOfCompetition({ country: { name: "Denmark" } }), "Danimarka");
assert.equal(Iddaa.countryOfCompetition({ cid: "MK", n: "First League" }), "Kuzey Makedonya");
assert.equal(Iddaa.countryOfCompetition({ cid: "INT", ic: "https://i.iddaa.com/i/iddaa/90/mk.png", n: "North Macedonia First League" }), "Kuzey Makedonya");
assert.equal(Iddaa.countryOfCompetition({ cid: "INT", n: "International Friendly" }), "Uluslararası");
assert.equal(Iddaa.countryOfCompetition({ cid: "INT", ic: "https://i.iddaa.com/i/iddaa/90/mk.png" }), "Kuzey Makedonya");
assert.equal(Iddaa.countryOfCompetition({ nation: { code: "ENG" } }), "İngiltere");
assert.equal(Iddaa.countryOfCompetition({ n: "Championship" }), null);
console.log("BAŞARILI: Nesine ve iddaa ülke/lig metadata çıkarımı testleri geçti.");
