"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { predictMarkets, MODEL_VERSION } = require("./independent-prediction-engine.js");

const DATA_DIR = path.join(process.cwd(), "data");
const INPUT_FILE = path.join(DATA_DIR, "match-features.json");
const OUTPUT_FILE = path.join(DATA_DIR, "independent-bot-forecasts.json");

function buildForecasts(featureRows, createdAt = new Date().toISOString()) {
  const rows = Array.isArray(featureRows)
    ? featureRows
    : Object.values(featureRows || {});
  const forecasts = [];
  const rejected = { invalidFeature: 0, insufficientSamples: 0, belowPositiveThreshold: 0, disabledMarket: 0 };

  for (const feature of rows) {
    const prediction = predictMarkets(feature);
    if (prediction.status !== "ready") {
      rejected.invalidFeature++;
      continue;
    }
    for (const market of prediction.markets) {
      if (!market.eligible || market.probability === null) {
        rejected.insufficientSamples++;
        continue;
      }
      if (market.positiveThreshold === null || market.positiveThreshold === undefined) {
        rejected.disabledMarket++;
        continue;
      }
      if (!market.positiveEligible) {
        rejected.belowPositiveThreshold++;
        continue;
      }
      const overSix = market.marketKey === "six_plus_goals";
      const redCardMarket = market.marketKey === "red_card_yes";
      const selection = overSix ? "6+" : redCardMarket ? "Var" :
        market.marketKey.startsWith("btts") || market.marketKey.includes("goal") || market.marketKey === "both_halves_btts"
          ? "Var" : "Üst";
      const selectedProbability = market.probability;

      forecasts.push({
        matchId: String(feature.matchId),
        home: feature.homeTeam,
        away: feature.awayTeam,
        kickoff: feature.kickoff,
        market_key: market.marketKey,
        market: market.market,
        selection,
        positiveThreshold: market.positiveThreshold,
        probability: Number((selectedProbability / 100).toFixed(4)),
        modelProbability: Number((market.probability / 100).toFixed(4)),
        confidence: market.confidence,
        createdAt,
        modelVersion: MODEL_VERSION
      });
    }
  }
  return { forecasts, rejected };
}

function buildOutput(featureDocument, createdAt = new Date().toISOString()) {
  const featureRows = featureDocument?.features || {};
  const built = buildForecasts(featureRows, createdAt);
  const byMarket = {};
  for (const row of built.forecasts) {
    byMarket[row.market_key] = (byMarket[row.market_key] || 0) + 1;
  }
  return {
    version: 1,
    generatedAt: createdAt,
    modelVersion: MODEL_VERSION,
    fixtureCount: Object.keys(featureRows).length,
    forecastCount: built.forecasts.length,
    forecasts: built.forecasts,
    forecastsByMarket: byMarket,
    rejected: built.rejected
  };
}

function run() {
  if (!fs.existsSync(INPUT_FILE)) {
    throw new Error("Maç özellik dosyası bulunamadı: data/match-features.json");
  }
  const featureDocument = JSON.parse(fs.readFileSync(INPUT_FILE, "utf8"));
  const output = buildOutput(featureDocument);
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2), "utf8");
  console.log("BAĞIMSIZ TAHMİN BOTU");
  console.log(JSON.stringify({
    modelVersion: output.modelVersion,
    fixtures: output.fixtureCount,
    forecasts: output.forecastCount,
    forecastsByMarket: output.forecastsByMarket,
    rejected: output.rejected,
    output: "data/independent-bot-forecasts.json"
  }, null, 2));
  return output;
}

if (require.main === module) run();

module.exports = { buildForecasts, buildOutput, run };
