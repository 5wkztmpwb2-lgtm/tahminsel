(function (root, factory) {
  const api = factory(root);

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.TahminselBotUI = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  function normalize(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/ı/g, "i")
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .replace(/\s+/g, " ");
  }

  function numberIn(value) {
    const match = String(value || "").match(/\d+(?:[.,]\d+)?/);
    return match ? Number(match[0].replace(",", ".")) : null;
  }

  function side(value) {
    const name = normalize(value);

    if (["var", "yes", "evet"].includes(name)) return "yes";
    if (["yok", "no", "hayir"].includes(name)) return "no";
    if (/^(ust|over)(\s|$)/.test(name)) return "over";
    if (/^(alt|under)(\s|$)/.test(name)) return "under";

    return name;
  }


function getOutcomeComment(market, outcome) {
  if (!market || !outcome || !Array.isArray(market.outcomes)) {
    return null;
  }

  const samples = Number(market.samples);

  if (!Number.isFinite(samples) || samples < 8) {
    return null;
  }

  const current = Number(outcome.model_probability);

  if (!Number.isFinite(current) || current < 0 || current > 100) {
    return null;
  }

  const marketName = normalize(market.name);

  if (marketName.includes("dogru skor")) {
    return `Modelin bu skora verdiği olasılık: %${current.toFixed(2)}.`;
  }

  const currentSide = side(outcome.name);
  const currentLine = numberIn(outcome.name);

  const comparable = market.outcomes.filter(item => {
    if (item === outcome) return false;

    const p = Number(item.model_probability);

    if (!Number.isFinite(p) || p < 0 || p > 100) {
      return false;
    }

    if (numberIn(item.name) !== currentLine) return false;

    return side(item.name) !== currentSide;
  });

  if (!comparable.length) return null;

  const opposing = Math.max(
    ...comparable.map(item => Number(item.model_probability))
  );

  const difference = current - opposing;

  if (difference >= 12 && current >= 60) {
    return `Model bu seçeneği güçlü destekliyor (%${current.toFixed(1)}).`;
  }

  if (difference >= 5) {
    return `Model bu seçeneğe sınırlı üstünlük veriyor (%${current.toFixed(1)}).`;
  }

  if (difference <= -12) {
    return `Karşı seçenek daha güçlü. Bu seçeneğin olasılığı %${current.toFixed(1)}.`;
  }

  if (difference <= -5) {
    return `Bu seçenek daha zayıf görünüyor (%${current.toFixed(1)}).`;
  }

  return `İki seçenek birbirine yakın (%${current.toFixed(1)}). Belirgin üstünlük yok.`;
}


  function getDecisions(match, markets, oddsData, options) {
    const engine = root.TahminselBot;

    if (
      !engine ||
      typeof engine.joinModelAndOdds !== "function" ||
      typeof engine.analyzeMarkets !== "function"
    ) {
      return [];
    }

    const joined = engine.joinModelAndOdds(
      markets,
      oddsData,
      match
    );

    return engine.analyzeMarkets(joined, options);
  }

function findPick(decisions, market, outcome) {
  if (!Array.isArray(decisions) || !market || !outcome) {
    return null;
  }

  const marketName = normalize(market.name);

  if (marketName.includes("iy ms") || marketName.includes("halftime fulltime")) {
    for (const decision of decisions) {
      if (!normalize(decision.market).includes("iy ms") && !normalize(decision.market).includes("halftime fulltime")) continue;
      if (!decision.pick) continue;

      if (
        normalize(decision.pick.selection) ===
        normalize(outcome.name)
      ) {
        return decision;
      }
    }

    return null;
  }

  if (marketName.includes("dogru skor")) {
    for (const decision of decisions) {
      if (normalize(decision.market) !== marketName) continue;
      if (!decision.pick) continue;

      if (
        normalize(decision.pick.selection) ===
        normalize(outcome.name)
      ) {
        return decision;
      }
    }

    return null;
  }

  const outcomeSide = side(outcome.name);
  const outcomeLine = numberIn(outcome.name);

  for (const decision of decisions) {
    if (!decision.pick) continue;

    const exactName = normalize(decision.market) === marketName;
    const sameCategory =
      normalize(decision.category) === normalize(market.category);

    if (!exactName && !sameCategory) continue;

    if (decision.point !== null && decision.point !== undefined) {
      if (
        outcomeLine === null ||
        Math.abs(outcomeLine - Number(decision.point)) > 0.000001
      ) {
        continue;
      }
    } else if (outcomeLine !== null) {
      continue;
    }

    if (side(decision.pick.selection) !== outcomeSide) continue;

    return decision;
  }

  return null;
}
return {
    getDecisions,
findPick,
getOutcomeComment,
normalize,
side
  };
});
