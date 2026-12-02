"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");

const html = fs.readFileSync("index.html", "utf8");
assert.match(html, /<script src="scripts\/prediction-engine-v3\.js"><\/script>/,
  "Ana uygulama V3 tahmin motorunu yüklemeli.");
assert.match(html, /<script src="scripts\/prediction-engine-v3-ui\.js"><\/script>/,
  "Ana uygulama V3 arayüz bağdaştırıcısını yüklemeli.");
assert.match(html, /TahminselPredictionV3\.analyze\(match, rows, visibleMarkets/,
  "Ana uygulama maçın tüm görünür pazarlarını V3 motoruna göndermeli.");
assert.match(html, /TahminselPredictionV3UI\.getOutcomeAnalysis\(v3Result, market, outcome\)/,
  "Her bahis seçeneğinin yorumu V3 motorundan gelmeli.");

for (const legacy of [
  /<script src="scripts\/bot-decisions\.js"><\/script>/,
  /<script src="scripts\/bot-engine-v2\.js"><\/script>/,
  /<script src="scripts\/bot-ui\.js"><\/script>/,
  /TahminselBotV2\.analyzeMatchV2/,
  /TahminselBotUI\.getDecisions/,
  /TAHMİNSEL V2/
]) assert.doesNotMatch(html, legacy, "Eski V1/V2 bot çalışma hattı ana uygulamada bulunmamalı.");

console.log("BAŞARILI: Ana uygulama V3 motorunu kullanıyor; V1/V2 runtime entegrasyonları kaldırıldı.");
