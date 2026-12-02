"use strict";

const fs = require("node:fs");
const path = require("node:path");
const Engine = require("./new-prediction-engine.js");

const root = path.resolve(__dirname, "..");
const input = path.join(root, "data", "match-features.json");
const output = path.join(root, "data", "prediction-engine-shadow.json");

if (!fs.existsSync(input)) {
  console.error("Girdi bulunamadı: data/match-features.json");
  process.exit(1);
}

const document = JSON.parse(fs.readFileSync(input, "utf8"));
const result = Engine.run(document);
fs.writeFileSync(output, JSON.stringify(result, null, 2), "utf8");

const statusCounts = Object.values(result.predictions).reduce((counts, item) => {
  counts[item.status] = (counts[item.status] || 0) + 1;
  return counts;
}, {});

console.log("TAHMİNSEL V2 ÇOKLU PAZAR MOTORU — GÖLGE ÇALIŞMA");
console.log(JSON.stringify({
  version: result.version,
  fixtures: result.fixtureCount,
  estimated: result.estimatedCount,
  statusCounts,
  output
}, null, 2));
