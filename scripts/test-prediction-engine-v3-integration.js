"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");
for (const path of [
  "scripts/bet-market-rules.js",
  "scripts/prediction-engine-v3.js",
  "scripts/prediction-engine-v3-ui.js",
  "scripts/coupon-engine.js",
  "scripts/coupon-ui.js"
]) assert.ok(html.includes(path), "Missing runtime script: " + path);

for (const legacy of [
  "scripts/bot-decisions.js",
  "scripts/bot-engine-v2.js",
  "scripts/bot-ui.js",
  "TahminselBotV2",
  "TahminselBotUI",
  "v2PredictionData",
  "v2CommentaryData",
  "prediction-engine-shadow.json",
  "prediction-engine-commentary.json"
]) assert.ok(!html.includes(legacy), "Legacy bot runtime still referenced: " + legacy);

assert.ok(html.includes("TahminselPredictionV3.analyze(match, rows, visibleMarkets"));
assert.ok(html.includes("TahminselPredictionV3UI.buildDecisionGroups(v3Result)"));
assert.ok(html.includes("TahminselPredictionV3UI.findPick(v3Result, market, outcome)"));
assert.ok(html.includes("TahminselPredictionV3UI.getOutcomeAnalysis(v3Result, market, outcome)"));

const inlineScripts = [...html.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/gi)]
  .map(match => match[1])
  .filter(source => source.trim());
assert.ok(inlineScripts.length > 0, "No inline application script found.");
for (const source of inlineScripts) new vm.Script(source);
console.log("V3 integration smoke tests passed");
