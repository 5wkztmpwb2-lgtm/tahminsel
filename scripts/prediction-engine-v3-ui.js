"use strict";

(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TahminselPredictionV3UI = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function normalize(value) {
    return String(value || "").trim().toLocaleLowerCase("tr")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/ı/g, "i").replace(/[^a-z0-9]+/g, " ").trim()
      .replace(/\s+/g, " ");
  }

  function finite(value) {
    if (value === null || value === undefined || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function sameLine(a, b) {
    const left = finite(a), right = finite(b);
    return left === null || right === null ? left === right : Math.abs(left - right) < 0.000001;
  }

  function marketRows(result) {
    return (Array.isArray(result?.tabs) ? result.tabs : [])
      .flatMap(tab => Array.isArray(tab.markets) ? tab.markets : []);
  }

  function findMarket(result, market) {
    if (!market) return null;
    const key = String(market.market_key || market.marketKey || market.key || "");
    const name = normalize(market.name || market.category || market.market);
    const provider = normalize(market.sourceProvider || market.provider || "");
    const bookmaker = normalize(market.bookmaker || "");
    const point = market.point ?? market.line ?? null;
    const rows = marketRows(result);
    return rows.find(row => {
      const rowKey = String(row.marketKey || "");
      const keyMatch = key ? rowKey === key : normalize(row.market) === name;
      if (!keyMatch || !sameLine(row.line, point)) return false;
      if (provider && normalize(row.provider) !== provider) return false;
      if (bookmaker && normalize(row.bookmaker) !== bookmaker) return false;
      return true;
    }) || null;
  }

  function findOutcome(result, market, outcome) {
    const row = findMarket(result, market);
    if (!row || !outcome) return null;
    const selection = normalize(outcome.name || outcome.selection || outcome.description);
    return (row.outcomes || []).find(item => normalize(item.selection) === selection) || null;
  }

  function getOutcomeAnalysis(result, market, outcome) {
    const item = findOutcome(result, market, outcome);
    if (!item) {
      return {
        grade: "grade-black",
        stars: "★",
        label: "V3 VERİSİ YOK",
        comment: "Bu seçenek için doğrulanmış model olasılığı bulunamadı; tahmin üretilmedi.",
        edge: null,
        expectedValue: null,
        actionable: false
      };
    }
    const probability = item.estimatedProbability ?? item.probability;
    const fmt = value => value === null || value === undefined ? "—" : Number(value).toFixed(1);
    let label = "V3 İZLEME";
    let grade = "grade-black";
    if (item.actionable) {
      label = "V3 DEĞER ADAYI";
      grade = "grade-green";
    } else if (item.status === "insufficient_data") {
      label = "VERİ YETERSİZ";
    } else if (item.edge !== null && item.edge < 0 && item.marketProbability !== null) {
      label = "ZAYIF TERCİH";
      grade = "grade-red";
    } else if (!item.oddsFresh) {
      label = "MODEL TAHMİNİ · ORAN YOK";
    }
    const comment = probability === null
      ? "Geçmiş veri veya pazar anlamı yeterli değil; olasılık uydurulmadı."
      : item.marketProbability === null
        ? "Model olasılığı %" + fmt(probability) + ". Tam ve güncel oran seti olmadığı için değer adayı oluşturulmadı."
        : "Model %" + fmt(probability) + " · Piyasa %" + fmt(item.marketProbability) +
          " · Avantaj " + (item.edge > 0 ? "+" : "") + fmt(item.edge) +
          " puan · Beklenen değer " + (item.expectedValue > 0 ? "+" : "") +
          fmt(item.expectedValue) + "% · Güven " + item.confidence + "/100.";
    return {
      grade,
      stars: item.actionable ? "★★★" : "★",
      label,
      comment,
      edge: item.edge,
      expectedValue: item.expectedValue,
      actionable: Boolean(item.actionable),
      probability,
      marketProbability: item.marketProbability,
      confidence: item.confidence
    };
  }

  function preferredOutcome(row) {
    const outcomes = Array.isArray(row?.outcomes) ? row.outcomes : [];
    const actionable = outcomes.filter(outcome => outcome.actionable);
    if (actionable.length) return null;
    return outcomes
      .filter(outcome => finite(outcome.estimatedProbability ?? outcome.probability) !== null)
      .sort((a, b) =>
        finite(b.estimatedProbability ?? b.probability) -
        finite(a.estimatedProbability ?? a.probability)
      )[0] || null;
  }

  function findPick(result, market, outcome) {
    const row = findMarket(result, market);
    const item = findOutcome(result, market, outcome);
    if (!row || !item) return null;
    if (item.actionable) return item;
    const preferred = preferredOutcome(row);
    return preferred === item ? item : null;
  }

  function buildDecisionGroups(result) {
    return (Array.isArray(result?.tabs) ? result.tabs : [])
      .map(tab => ({
        category: tab.name,
        decisions: (tab.markets || []).flatMap(market => {
          const outcomes = Array.isArray(market.outcomes) ? market.outcomes : [];
          const actionable = outcomes.filter(outcome => outcome.actionable);
          const selections = actionable.length ? actionable : [preferredOutcome(market)].filter(Boolean);
          return selections.map(outcome => ({
            category: tab.name,
            market: market.market,
            pick: { selection: outcome.selection },
            point: market.line,
            probability: outcome.estimatedProbability ?? outcome.probability,
            edge: outcome.edge,
            expectedValue: outcome.expectedValue,
            confidence: outcome.confidence,
            actionable: Boolean(outcome.actionable),
            status: outcome.actionable ? "value_candidate" : "model_preference"
          }));
        })
      }))
      .filter(group => group.decisions.length > 0);
  }

  return { normalize, findMarket, findOutcome, getOutcomeAnalysis, findPick, buildDecisionGroups };
});
