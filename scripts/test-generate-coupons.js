"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const engine = require("./coupon-engine.js");
const source = fs.readFileSync("scripts/generate-coupons.js","utf8");
assert.match(source,/Europe\/Istanbul/);
assert.match(source,/timeZone: "Europe\/Istanbul"/,"Günlük kupon saati İstanbul saat dilimine göre hesaplanmalı.");
assert.match(source,/istanbulClock >= "06:00"/,"Günlük kupon 06:00'dan önce üretilmemeli.");
assert.match(source,/store\.activeBatchId !== batchId/,"Aynı gün ikinci kez yeni kupon partisi oluşturulmamalı.");
assert.match(source,/coupon\.status = "expired"/,"Önceki günün hazır kuponları geçmişe alınmalı.");
assert.match(source,/dailyGenerationTime = "06:00 Europe\/Istanbul"/);
assert.match(source,/COUPON_RULES_VERSION = 4/,"Kural düzeltmesi aynı günün eski kupon partisini yenilemeli.");
assert.match(source,/couponRulesVersion = COUPON_RULES_VERSION/);
assert.doesNotMatch(source,/COUPON_REFRESH_MS|refreshEveryHours = 12/,"12 saatlik yenileme kaldırılmalı.");
const batchFn = source.match(/function couponBatchId\(date\) \{[\s\S]*?\n\}/)?.[0];
assert.ok(batchFn,"Günlük parti kimliği fonksiyonu bulunmalı.");
const getBatch = vm.runInNewContext("(" + batchFn + ")", { COUPON_RULES_VERSION: 4 });
assert.equal(getBatch("2026-12-02"),"d2026-12-02-r4");
assert.notEqual(getBatch("2026-12-02"),getBatch("2026-12-03"));
assert.match(source,/performance-storage\.js/,"Kupon motoru sıkıştırılmış performans geçmişini okuyabilmeli.");
assert.match(source,/const snapshotsByMatchId = new Map\(\)/,"Kupon adayları maç kimliği indeksinden okunmalı.");
assert.match(source,/const settledSnapshotByPickKey = new Map\(\)/,"Kupon sonuçları tahmin anahtarı indeksinden okunmalı.");
assert.doesNotMatch(source,/return snapshots\.filter\(row =>/,"Her maç için tüm geçmiş tahminler yeniden taranmamalı.");
assert.match(source,/status === "pending"/);
assert.match(source,/status === "settled"/);
assert.match(source,/Math\.abs\(Date\.parse\(row\.kickoff\) - Date\.parse\(match\.date\)\) <= 4 \* 60 \* 60 \* 1000/,"Aynı maçın saat dilimi biçimleri farklıysa model tercihi kupon adayından düşmemeli.");
assert.match(source,/TAHMİNSEL KUPON ADAY TEŞHİSİ/);
assert.match(source,/classifiedMarketTypes/,"Adayların pazar türü dağılımı teşhis edilmeli.");
assert.match(source,/candidateDetails/,"Kupona giren seçimlerin gerekçesi ve oranı denetlenebilmeli.");
assert.match(source,/modelBothHalvesRows/,"Var/Var model pazarının odds eşleşmesi ayrıca raporlanmalı.");
assert.match(source,/nesine-popularity\.json/,"Nesine popülerlik sinyali günlük kupon üretiminde okunmalı.");
assert.match(source,/popularity-signals\\.json/,"Çoklu sağlayıcı popülerlik akışı okunmalı.");
assert.match(source,/popularitySignals\\.buildIndex/,"Kaynaklar tek popülerlik indeksinde birleştirilmeli.");
assert.match(source,/popularitySignals\\.annotateCandidates\\(rawCandidates, popularityIndex\\)/,"Popülerlik Var/Var model adaylarına sınırlı sinyal olarak eklenmeli.");
assert.match(source,/popularityMatchKeys/,"Popülerlik verisi eşleşme teşhisinde raporlanmalı.");
assert.match(source,/function countryFromLeague\(/,"Kupon ülke etiketi lig bilgisinden çözülebilmeli.");
assert.match(source,/function leagueWithoutCountry\(/,"Kupon lig adı ülke önekinden ayrılmalı.");
const countryFn = source.match(/function countryFromLeague\(league\) \{[\s\S]*?\n\}/)?.[0];
const leagueFn = source.match(/function leagueWithoutCountry\(league, country\) \{[\s\S]*?\n\}/)?.[0];
assert.equal(vm.runInNewContext("(" + countryFn + ")")("İspanya · La Liga"), "İspanya");
assert.equal(vm.runInNewContext("(" + leagueFn + ")")("İspanya · La Liga", "İspanya"), "La Liga");
assert.match(source,/for \(const collection of \[store\.coupons, store\.archive\]\)/,"Hazır ve arşiv kuponlarının eksik ülke metadatası seçimleri değiştirmeden tamamlanmalı.");
assert.match(source,/const dayEnd = Date\.parse\(today \+ "T23:59:59\.999\+03:00"\)/,"Günlük kupon yalnızca Türkiye saatine göre bugünün maçlarından hazırlanmalı.");
assert.match(source,/kickoff > now && kickoff <= dayEnd/,"Gelecek günlerin maçları bugünkü kupona eklenmemeli.");
assert.match(source,/candidatesByDate\.get\(day\)/,"Her kupon aynı günün maçlarından oluşturulmalı.");
assert.match(source,/generateDailyCoupons\(dayCandidates, day, batchId\)/);
assert.match(source,/if \(isNewBatch\) \{/,"Kuponlar 06:00 sonrasında günde yalnızca bir kez üretilmeli.");
assert.match(source,/if \(isNewBatch && created\.length\)/,"Yeterli aday yoksa günlük parti kilitlenmemeli; sonraki veri yenilemesinde tekrar denenmeli.");
assert.match(source,/dailyGenerationTime: "06:00 Europe\/Istanbul"/);
assert.match(source,/horizonDays: 1/);


assert.match(source,/archivePreviousMonths/);
const picks=[
 {matchId:"a",probability:.8,odds:2},
 {matchId:"b",probability:.8,odds:2},
 {matchId:"c",probability:.7,odds:2}
];
const coupon=engine.makeCoupon(picks,"2026-12-01","test");
const dailyCandidates = Array.from({length:5},(_,i)=>({
  matchId:"day-one-"+i,home:"Home "+i,away:"Away "+i,league:"Test League",
  type:"halftime_fulltime",market:"İY/MS",selection:"1/1",
  probability:.9-i*.05,odds:1.5+i*.5,expectedValue:(.9-i*.05)*(1.5+i*.5)-1,
  sourceProvider:"Nesine"
}));
const dayOneCoupons=engine.generateDailyCoupons(dailyCandidates,"2026-12-01");
const expandedSystemCoupons=engine.generateDailyCoupons(dailyCandidates,"2026-12-01","b-five");
assert.equal(expandedSystemCoupons.length,5,"Yeterli maç ve sistem seçeneği varsa günlük kupon sayısı beşe tamamlanmalı.");
assert.ok(new Set(expandedSystemCoupons.map(item=>item.system.join("-"))).size>=3,"Ek kuponlar farklı sistem kombinasyonları içermeli.");
assert.ok(expandedSystemCoupons.every(item=>item.stakeAmount===1000&&item.played),"Ek sistem kuponları da 1.000 TL simülasyonla oynanmış sayılmalı.");

const dayTwoCoupons=engine.generateDailyCoupons(dailyCandidates.map(item=>({...item,matchId:item.matchId.replace("day-one","day-two")})),"2026-12-02");
assert.ok(dayOneCoupons.length>0);
assert.ok(dayTwoCoupons.length>0);
assert.ok(dayOneCoupons.every(item=>item.date==="2026-12-01"));
assert.ok(dayTwoCoupons.every(item=>item.date==="2026-12-02"));

const settled=engine.settleFromPickResults(coupon,{a:"correct",b:"correct",c:"correct"});
assert.equal(settled.status,"settled");
assert.equal(settled.outcome,"won");
assert.ok(settled.simulatedReturnUnits>settled.simulatedStakeUnits);
console.log("Tahminsel kupon üretim hattı testleri başarılı.");
