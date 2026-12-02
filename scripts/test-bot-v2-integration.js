"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const BetRules = require("./bet-market-rules.js");

const engineSource = fs.readFileSync("scripts/bot-engine-v2.js", "utf8");
const browserContext = { TahminselBetRules: BetRules };
browserContext.globalThis = browserContext;
vm.runInNewContext(engineSource, browserContext, { filename: "bot-engine-v2.js" });
assert.equal(typeof browserContext.TahminselBotV2?.analyzeMatchV2, "function",
  "V2 motoru tarayıcıda global API olarak yüklenmeli.");

const predictionSource = fs.readFileSync("scripts/new-prediction-engine.js", "utf8");
vm.runInNewContext(predictionSource, browserContext, { filename: "new-prediction-engine.js" });
assert.equal(typeof browserContext.TahminselPredictionEngine?.estimateMatch, "function",
  "Bağımsız V2 tahmin motoru tarayıcıda erişilebilir olmalı.");

const commentarySource = fs.readFileSync("scripts/prediction-commentary.js", "utf8");
vm.runInNewContext(commentarySource, browserContext, { filename: "prediction-commentary.js" });
assert.equal(typeof browserContext.TahminselPredictionCommentary?.explainMatch, "function",
  "V2 pazar yorumlama adaptörü tarayıcıda erişilebilir olmalı.");

const html = fs.readFileSync("index.html", "utf8");
assert.match(html, /<script src="scripts\/bot-engine-v2\.js"><\/script>/,
  "Ana uygulama V2 motorunu yüklemeli.");
assert.match(html, /<script src="scripts\/new-prediction-engine\.js"><\/script>/,
  "Ana uygulama bağımsız çoklu pazar motorunu yüklemeli.");
assert.match(html, /<script src="scripts\/prediction-commentary\.js"><\/script>/,
  "Ana uygulama V2 pazar yorumlama adaptörünü yüklemeli.");
assert.match(html, /TahminselPredictionEngine\.estimateMatch\(v2Feature\)/,
  "Seçilen maçın geçmiş özellikleri yeni V2 motoruna aktarılmalı.");
assert.match(html, /TAHMİNSEL V2 · YENİ TAHMİN MOTORU/,
  "Yeni V2 tahminleri maç ayrıntısında ayrı gösterilmeli.");
assert.match(html, /data\/match-features\.json/,
  "V2 özellik verisi maç ayrıntısı açıldığında yüklenmeli.");
assert.match(html, /TahminselBotV2\.analyzeMatchV2\(v2ShadowMarkets/,
  "Ana uygulama V2 analizini gölge modda çalıştırmalı.");
assert.match(html, /TAHMİNSEL V2 · GÖLGE TESTİ/,
  "Ana uygulama V2 sonuçlarını ayrı bir test alanında göstermeli.");
assert.match(html, /const visibleBotDecisions = botDecisions;/,
  "V2 gölge testi mevcut botun canlı kararlarını değiştirmemeli.");
assert.match(html, /TahminselBotUI\.getDecisions\(/,
  "Mevcut bot karar hattı V2 gölge denemesi sırasında korunmalı.");

console.log("BAŞARILI: V2 tarayıcı entegrasyonu gölge modda yüklendi; mevcut bot kararları korunuyor.");
