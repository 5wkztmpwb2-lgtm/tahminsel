"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");

const html = fs.readFileSync("index.html", "utf8");
assert.match(html, /<script src="scripts\/bet-market-catalog-v2\.js"><\/script>/, "Yeni market kataloğu uygulamada yüklenmeli.");
assert.match(html, /<script src="scripts\/prediction-engine-v3\.js"><\/script>/,
  "Ana uygulama V3 tahmin motorunu yüklemeli.");
assert.match(html, /<script src="scripts\/prediction-engine-v3-ui\.js"><\/script>/,
  "Ana uygulama V3 arayüz bağdaştırıcısını yüklemeli.");
assert.match(html, /TahminselPredictionV3\.analyze\(match, rows, visibleMarkets/,
  "Ana uygulama maçın tüm görünür pazarlarını V3 motoruna göndermeli.");
assert.match(html, /TahminselPredictionV3UI\.getOutcomeAnalysis\(v3Result, market, outcome\)/,
  "Her bahis seçeneğinin yorumu V3 motorundan gelmeli.");
const couponUi = fs.readFileSync("scripts/coupon-ui.js", "utf8");
assert.match(couponUi, /TahminselPredictionV3\.analyze\(/,
  "Kupon Yap, aynı V3 tahmin motorunu çalıştırmalı.");
assert.match(couponUi, /market\.isOddsOnly===true/,
  "Kupon adayı yalnızca gerçek sağlayıcı pazarlarından seçilmeli.");
assert.match(couponUi, /fetch\("data\/market-odds\.json",\{cache:"no-store"\}\)/,
  "Kupon Yap, maç detayına girilmesini beklemeden gerçek oran dosyasını kendisi yüklemeli.");
assert.ok(couponUi.indexOf('fetch("data/market-odds.json"') < couponUi.indexOf("const allMatches=getMatches()"),
  "Kupon taraması gerçek oran verisi yüklendikten sonra başlamalı.");
assert.match(couponUi, /marketOddsData=freshOdds/,
  "Kupon taraması yüklenen gerçek oranları ortak maç pazarlarına aktarmalı.");
assert.match(couponUi, /matchesWithRealOdds/ && /actionableSelectionCount/,
  "Kupon bulunamadığında tarama ve V3 eleme sayıları kullanıcıya açıklanmalı.");

assert.match(couponUi, /outcome\.actionable!==true/,
  "Kupon yalnızca V3 değer, olasılık ve güven eşiklerini geçen seçimleri kullanmalı.");
assert.match(couponUi, /modelProbability:outcome\.estimatedProbability/,
  "Kupon olasılığı V3 modelinin piyasa ile birleştirilmiş tahmininden gelmeli.");
assert.doesNotMatch(couponUi, /data\/bot-picks\.json/,
  "Kupon Yap, V3 yerine eski sağlayıcı tahmin dosyasına bağlı kalmamalı.");


for (const legacy of [
  /<script src="scripts\/bot-decisions\.js"><\/script>/,
  /<script src="scripts\/bot-engine-v2\.js"><\/script>/,
  /<script src="scripts\/bot-ui\.js"><\/script>/,
  /TahminselBotV2\.analyzeMatchV2/,
  /TahminselBotUI\.getDecisions/,
  /TAHMİNSEL V2/
]) assert.doesNotMatch(html, legacy, "Eski V1/V2 bot çalışma hattı ana uygulamada bulunmamalı.");

console.log("BAŞARILI: Ana uygulama V3 motorunu kullanıyor; V1/V2 runtime entegrasyonları kaldırıldı.");
