"use strict";
const fs = require("node:fs");
const path = require("node:path");
const Commentary = require("./prediction-commentary.js");
const root = path.resolve(__dirname, "..");
const read = file => JSON.parse(fs.readFileSync(path.join(root, "data", file), "utf8"));
const write = (file, value) => fs.writeFileSync(path.join(root, "data", file), JSON.stringify(value, null, 2));
function norm(value) {
  return String(value || "").toLocaleLowerCase("tr").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i")
    .replace(/[^a-z0-9]/g, "");
}
function flattenMarkets(result) {
  const priority = ["nesine", "bilyoner", "iddaa"];
  const books = (result.bookmakers || [])
    .filter(book => !/bsd.*ortalama|consensus/i.test(String(book.name || "") + " " + String(book.key || "")))
    .slice()
    .sort((a, b) => {
      const nameA = String(a.name || a.key || "").toLocaleLowerCase("tr");
      const nameB = String(b.name || b.key || "").toLocaleLowerCase("tr");
      const rankA = priority.findIndex(provider => nameA.includes(provider));
      const rankB = priority.findIndex(provider => nameB.includes(provider));
      return (rankA < 0 ? 999 : rankA) - (rankB < 0 ? 999 : rankB);
    });
  return books.flatMap(book =>
    (book.markets || []).map(market => ({
      ...market,
      bookmaker: book.name || book.key || null,
      updatedAt: market.updatedAt || book.updatedAt || result.updatedAt || null
    }))
  );
}
function findOddsResult(results, prediction) {
  return (results || []).find(row => {
    if (norm(row.home) !== norm(prediction.homeTeam) ||
        norm(row.away) !== norm(prediction.awayTeam)) return false;
    const a = Date.parse(row.kickoff || "");
    const b = Date.parse(prediction.kickoff || "");
    return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 4 * 3600000;
  }) || null;
}
function run() {
  const predictions = read("prediction-engine-shadow.json");
  const odds = read("market-odds.json");
  const results = [];
  for (const prediction of Object.values(predictions.predictions || {})) {
    if (prediction.status !== "estimated") continue;
    const oddsResult = findOddsResult(odds.results, prediction);
    const commentary = Commentary.explainMatch(prediction, flattenMarkets(oddsResult || {}));
    results.push({
      ...commentary,
      oddsSource: oddsResult?.sourceProvider || null,
      oddsUpdatedAt: oddsResult?.updatedAt || null
    });
  }
  const output = {
    generatedAt: new Date().toISOString(),
    engineVersion: predictions.version,
    sourceOddsUpdatedAt: odds.updatedAt || null,
    fixtureCount: results.length,
    fixturesWithMatchedOdds: results.filter(row => row.oddsSource).length,
    matches: results
  };
  write("prediction-engine-commentary.json", output);
  console.log("TAHMİNSEL GELECEK MAÇ BAHİS YORUMLARI");
  console.log(JSON.stringify({
    fixtures: output.fixtureCount,
    withMatchedOdds: output.fixturesWithMatchedOdds,
    output: "data/prediction-engine-commentary.json"
  }, null, 2));
  return output;
}
if (require.main === module) run();
module.exports = { norm, flattenMarkets, findOddsResult, run };
