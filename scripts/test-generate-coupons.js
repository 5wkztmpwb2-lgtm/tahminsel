"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const engine = require("./coupon-engine.js");
const source = fs.readFileSync("scripts/generate-coupons.js","utf8");
assert.match(source,/Europe\/Istanbul/);
assert.match(source,/status === "pending"/);
assert.match(source,/status === "settled"/);
assert.match(source,/Math\.abs\(Date\.parse\(row\.kickoff\) - Date\.parse\(match\.date\)\) <= 4 \* 60 \* 60 \* 1000/,"Aynı maçın saat dilimi biçimleri farklıysa model tercihi kupon adayından düşmemeli.");
assert.match(source,/TAHMİNSEL KUPON ADAY TEŞHİSİ/);
assert.match(source,/7 \* 24 \* 60 \* 60 \* 1000/,"Kuponlar sadece bugüne değil, sonraki yedi günlük fikstür penceresine de hazırlanmalı.");
assert.match(source,/candidatesByDate\.get\(day\)/,"Her kupon aynı günün maçlarından oluşturulmalı.");
assert.match(source,/generateDailyCoupons\(dayCandidates, day\)/);


assert.match(source,/archivePreviousMonths/);
const picks=[
 {matchId:"a",probability:.8,odds:2},
 {matchId:"b",probability:.8,odds:2},
 {matchId:"c",probability:.7,odds:2}
];
const coupon=engine.makeCoupon(picks,"2026-12-01","test");
const settled=engine.settleFromPickResults(coupon,{a:"correct",b:"correct",c:"correct"});
assert.equal(settled.status,"settled");
assert.equal(settled.outcome,"won");
assert.ok(settled.simulatedReturnUnits>settled.simulatedStakeUnits);
console.log("Tahminsel kupon üretim hattı testleri başarılı.");
