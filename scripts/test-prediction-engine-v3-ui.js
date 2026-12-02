"use strict";
const assert = require("node:assert/strict");
const UI = require("./prediction-engine-v3-ui.js");

const result = {
  tabs: [{
    name: "Taraf",
    markets: [{
      market: "Maç Sonucu",
      marketKey: "h2h_3_way",
      provider: "nesine",
      bookmaker: "Nesine",
      line: null,
      outcomes: [
        { selection: "Ev Sahibi", probability: 54, marketProbability: 42, estimatedProbability: 51, odds: 2.1, oddsFresh: true, edge: 9, expectedValue: 7.1, confidence: 71, actionable: true, status: "value_candidate" },
        { selection: "Beraberlik", probability: 25, marketProbability: 30, estimatedProbability: 26, odds: 3.2, oddsFresh: true, edge: -4, expectedValue: -16.8, confidence: 32, actionable: false, status: "watch" },
        { selection: "Deplasman", probability: 21, marketProbability: 28, estimatedProbability: 23, odds: 3.5, oddsFresh: true, edge: -5, expectedValue: -19.5, confidence: 28, actionable: false, status: "watch" }
      ]
    }]
  }]
};
const market = {
  market_key: "h2h_3_way",
  name: "Maç Sonucu",
  sourceProvider: "nesine",
  bookmaker: "Nesine",
  point: null,
  outcomes: [{ name: "Ev Sahibi" }, { name: "Beraberlik" }, { name: "Deplasman" }]
};
const home = market.outcomes[0];
assert.equal(UI.findMarket(result, market).market, "Maç Sonucu");
assert.equal(UI.findOutcome(result, market, home).probability, 54);
assert.equal(UI.findPick(result, market, home).actionable, true);
assert.equal(UI.findPick(result, market, market.outcomes[1]), null);
const analysis = UI.getOutcomeAnalysis(result, market, home);
assert.equal(analysis.grade, "grade-green");
assert.equal(analysis.label, "V3 DEĞER ADAYI");
assert.ok(analysis.comment.includes("Avantaj +9.0 puan"));
const groups = UI.buildDecisionGroups(result);
assert.equal(groups.length, 1);
assert.equal(groups[0].category, "Taraf");
assert.equal(groups[0].decisions.length, 1);
assert.equal(groups[0].decisions[0].pick.selection, "Ev Sahibi");

const wrongBook = { ...market, bookmaker: "Başka Kitap" };
assert.equal(UI.findMarket(result, wrongBook), null);
const wrongLine = { ...market, point: 2.5 };
assert.equal(UI.findMarket(result, wrongLine), null);
const insufficientResult = {
  tabs: [{
    name: "Genel",
    markets: [{
      market: "Özel Pazar",
      marketKey: "unsupported_market",
      provider: "nesine",
      bookmaker: "Nesine",
      line: null,
      outcomes: [{
        selection: "Var",
        probability: null,
        marketProbability: null,
        estimatedProbability: null,
        odds: 1.8,
        oddsFresh: false,
        edge: null,
        expectedValue: null,
        confidence: 0,
        actionable: false,
        status: "insufficient_data"
      }]
    }]
  }]
};
const insufficientAnalysis = UI.getOutcomeAnalysis(
  insufficientResult,
  { market_key: "unsupported_market", name: "Özel Pazar", sourceProvider: "nesine", bookmaker: "Nesine", outcomes: [{ name: "Var" }] },
  { name: "Var" }
);
assert.equal(insufficientAnalysis.label, "VERİ YETERSİZ");
assert.equal(insufficientAnalysis.actionable, false);

const preferenceResult = {
  tabs: [{
    name: "Goller",
    markets: [{
      market: "Karşılıklı Gol",
      marketKey: "btts",
      provider: "nesine",
      bookmaker: "Nesine",
      line: null,
      outcomes: [
        { selection: "Var", probability: 62, estimatedProbability: 60, marketProbability: null, oddsFresh: false, actionable: false, confidence: 58, status: "watch" },
        { selection: "Yok", probability: 38, estimatedProbability: 40, marketProbability: null, oddsFresh: false, actionable: false, confidence: 42, status: "watch" }
      ]
    }]
  }]
};
const preferenceMarket = {
  market_key: "btts",
  name: "Karşılıklı Gol",
  sourceProvider: "nesine",
  bookmaker: "Nesine",
  outcomes: [{ name: "Var" }, { name: "Yok" }]
};
assert.ok(UI.findPick(preferenceResult, preferenceMarket, preferenceMarket.outcomes[0]),
  "Değer eşiği oluşmasa da en yüksek model olasılığı market tercihi olarak işaretlenmeli.");
assert.equal(UI.findPick(preferenceResult, preferenceMarket, preferenceMarket.outcomes[1]), null);
const preferenceGroups = UI.buildDecisionGroups(preferenceResult);
assert.equal(preferenceGroups.length, 1);
assert.equal(preferenceGroups[0].decisions[0].pick.selection, "Var");
assert.equal(preferenceGroups[0].decisions[0].actionable, false);
assert.equal(preferenceGroups[0].decisions[0].status, "model_preference");

console.log("V3 UI adapter tests passed");
