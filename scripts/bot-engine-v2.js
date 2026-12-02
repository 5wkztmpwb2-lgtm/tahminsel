"use strict";

const BetRules = (typeof globalThis !== "undefined" && globalThis.TahminselBetRules) ||
  (typeof require === "function" ? require("./bet-market-rules.js") : null);
if (!BetRules) throw new Error("Tahminsel bahis pazar sözlüğü yüklenemedi.");

const DEFAULTS = Object.freeze({
  minEdgePct: 2.5,
  minExpectedValuePct: 2,
  minOdds: 1.2,
  maxOdds: 20,
  minModelProbability: 0.03,
  maxModelProbability: 0.97,
  maxOddsAgeHours: 24,
  minSamplesForFullWeight: 80,
  maxModelWeight: 0.72,
  minConfidence: 48
});

function finite(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function probability(value) {
  const parsed = finite(value);
  if (parsed === null) return null;
  const result = parsed > 1 ? parsed / 100 : parsed;
  return result >= 0 && result <= 1 ? result : null;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalize(value) {
  return String(value || "").trim().toLocaleLowerCase("tr")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i").replace(/[^a-z0-9]+/g, " ").trim()
    .replace(/\s+/g, " ");
}

function marketIdentity(market) {
  const key = String(market.market_key || market.marketKey || market.key || "");
  const point = finite(market.point ?? market.line);
  return key + "|" + (point === null ? "na" : point);
}

function selectionIdentity(market, outcome, match) {
  const rule = BetRules.identifyMarket({
    key: market.market_key || market.marketKey || market.key,
    name: market.name
  });
  if (rule) {
    const normalized = BetRules.normalizeSelection(outcome.name, rule.type, match);
    if (normalized) return normalized;
  }
  return normalize(outcome.name) + "|" + normalize(outcome.description);
}

function oddsAgeHours(stamp, now) {
  if (!stamp) return null;
  const time = Date.parse(stamp);
  if (!Number.isFinite(time)) return null;
  const age = (now - time) / 3600000;
  return age >= 0 ? age : null;
}

function noVigProbabilities(outcomes) {
  const raw = outcomes.map(item => {
    const odds = finite(item.odds ?? item.price);
    return odds !== null && odds > 1 ? 1 / odds : null;
  });
  // A partial result set cannot be de-margined safely.
  if (!raw.length || raw.some(value => value === null)) return raw.map(() => null);
  const total = raw.reduce((sum, value) => sum + value, 0);
  if (!Number.isFinite(total) || total <= 0) return raw.map(() => null);
  return raw.map(value => value / total);
}

function confidenceScore({ probabilityValue, edgePct, samples, ageHours, hasMarket }) {
  const probabilityStrength = clamp((probabilityValue - 0.35) / 0.45, 0, 1) * 26;
  const edgeStrength = clamp(edgePct / 10, 0, 1) * 28;
  const sampleStrength = clamp(Math.log1p(samples) / Math.log1p(100), 0, 1) * 24;
  const freshnessStrength = ageHours === null
    ? (hasMarket ? 0 : 8)
    : clamp(1 - ageHours / DEFAULTS.maxOddsAgeHours, 0, 1) * 14;
  const marketStrength = hasMarket ? 8 : 0;
  return Math.round(clamp(probabilityStrength + edgeStrength + sampleStrength +
    freshnessStrength + marketStrength, 0, 100));
}

function analyzeMarketV2(market, options = {}) {
  const config = { ...DEFAULTS, ...(options.config || {}) };
  const now = options.now ?? Date.now();
  const match = options.match || null;
  const outcomes = Array.isArray(market.outcomes) ? market.outcomes : [];
  if (!outcomes.length) return [];

  // Unknown or incomplete markets are never eligible for automatic V2 decisions.
  const rule = BetRules.identifyMarket({
    key: market.market_key || market.marketKey || market.key,
    name: market.name || market.market || market.category
  });
  if (!rule || !BetRules.validateOutcomes(rule, outcomes, match)) return [];

  const samples = Math.max(0, finite(market.samples) || 0);
  const ageHours = oddsAgeHours(market.updatedAt || market.updated_at, now);
  const oddsAreFresh = ageHours !== null && ageHours <= config.maxOddsAgeHours;
  const rawMarketProbabilities = oddsAreFresh
    ? noVigProbabilities(outcomes)
    : outcomes.map(() => null);
  const validModel = outcomes.map(item => probability(
    item.model_probability ?? item.modelProbability ?? item.probability
  ));
  const validModelTotal = validModel.reduce((sum, value) => sum + (value || 0), 0);
  // Do not normalize an incomplete/partial model distribution into false certainty.
  const modelDistributionComplete = validModel.every(value => value !== null) &&
    validModelTotal >= 0.98 && validModelTotal <= 1.02;
  const normalizedModel = validModel.map(value =>
    value === null || !modelDistributionComplete ? null : value / validModelTotal
  );
  const modelWeight = validModelTotal > 0
    ? Math.min(config.maxModelWeight, samples / (samples + config.minSamplesForFullWeight) * config.maxModelWeight)
    : 0;

  return outcomes.map((outcome, index) => {
    const modelP = normalizedModel[index];
    const marketP = rawMarketProbabilities[index];
    const odds = finite(outcome.odds ?? outcome.price);
    const hasUsableMarket = odds !== null && odds >= config.minOdds &&
      odds <= config.maxOdds && oddsAreFresh && marketP !== null;
    const effectiveModelWeight = hasUsableMarket ? modelWeight : 1;
    const estimatedP = modelP === null
      ? marketP
      : marketP === null
        ? modelP
        : modelP * effectiveModelWeight + marketP * (1 - effectiveModelWeight);
    const edgePct = estimatedP !== null && marketP !== null
      ? (estimatedP - marketP) * 100
      : null;
    const expectedValuePct = estimatedP !== null && odds !== null && odds > 1
      ? (estimatedP * odds - 1) * 100
      : null;
    const identity = selectionIdentity(market, outcome, match);
    const confidence = estimatedP === null ? 0 : confidenceScore({
      probabilityValue: estimatedP,
      edgePct: edgePct ?? 0,
      samples,
      ageHours,
      hasMarket: hasUsableMarket
    });
    const reasons = [];
    if (modelP === null) reasons.push("Bu seçim için model olasılığı yok.");
    if (!hasUsableMarket) reasons.push("Güncel ve doğrulanabilir oran bulunamadı.");
    if (samples < 10) reasons.push("Geçmiş örnek sayısı düşük.");
    if (edgePct === null || edgePct < config.minEdgePct) reasons.push("Piyasa karşısında yeterli olasılık avantajı yok.");
    if (expectedValuePct === null || expectedValuePct < config.minExpectedValuePct) reasons.push("Beklenen değer eşiği karşılanmıyor.");

    const actionable = Boolean(
      hasUsableMarket &&
      modelP !== null &&
      estimatedP >= config.minModelProbability &&
      estimatedP <= config.maxModelProbability &&
      edgePct >= config.minEdgePct &&
      expectedValuePct >= config.minExpectedValuePct &&
      confidence >= config.minConfidence
    );

    return {
      marketKey: market.market_key || market.marketKey || market.key || null,
      marketRule: rule.key,
      marketName: market.name || market.category || "Tanımsız pazar",
      category: market.category || "Diğer",
      line: finite(market.point ?? market.line),
      selection: outcome.name,
      selectionKey: identity,
      modelProbability: modelP === null ? null : Number((modelP * 100).toFixed(2)),
      marketProbability: marketP === null ? null : Number((marketP * 100).toFixed(2)),
      estimatedProbability: estimatedP === null ? null : Number((estimatedP * 100).toFixed(2)),
      odds,
      edgePct: edgePct === null ? null : Number(edgePct.toFixed(2)),
      expectedValuePct: expectedValuePct === null ? null : Number(expectedValuePct.toFixed(2)),
      confidence,
      samples,
      oddsAgeHours: ageHours === null ? null : Number(ageHours.toFixed(2)),
      actionable,
      status: actionable ? "value_candidate" : "watch",
      reasons: actionable ? ["Model ve piyasa verisi birlikte değerlendirildi; eşikler karşılandı."] : reasons
    };
  });
}

function analyzeMatchV2(markets, options = {}) {
  const rows = [];
  for (const market of Array.isArray(markets) ? markets : []) {
    rows.push(...analyzeMarketV2(market, options));
  }
  const seen = new Set();
  const unique = rows.filter(row => {
    const key = [row.marketKey, row.line ?? "", row.selectionKey].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  unique.sort((a, b) =>
    Number(b.actionable) - Number(a.actionable) ||
    (b.expectedValuePct ?? -Infinity) - (a.expectedValuePct ?? -Infinity) ||
    b.confidence - a.confidence
  );
  return {
    engineVersion: "2.0.0",
    generatedAt: new Date(options.now ?? Date.now()).toISOString(),
    match: options.match || null,
    marketCount: (Array.isArray(markets) ? markets : []).length,
    candidateCount: unique.length,
    actionableCount: unique.filter(row => row.actionable).length,
    candidates: unique
  };
}

const api = {
  DEFAULTS,
  probability,
  noVigProbabilities,
  confidenceScore,
  analyzeMarketV2,
  analyzeMatchV2
};

if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof globalThis !== "undefined") globalThis.TahminselBotV2 = api;
