
(function (root, factory) {
  const api = factory();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.TahminselBot = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULTS = {
    minSamples: 8,
    minEdge: 2,
    minExpectedValue: 2.5,
    minOdds: 1.2,
    maxOdds: 15,
    maxAgeHours: 24
  };

  function num(value) {
    if (value === null || value === undefined || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function probability(value) {
    const p = num(value);
    if (p === null) return null;
    const result = p > 1 ? p / 100 : p;
    return result >= 0 && result <= 1 ? result : null;
  }

  function normalize(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replaceAll("ı", "i")
      .replaceAll("ş", "s")
      .replaceAll("ğ", "g")
      .replaceAll("ü", "u")
      .replaceAll("ö", "o")
      .replaceAll("ç", "c")
      .replace(/\s+/g, " ");
  }

  function lineOf(item) {
    return num(item.point ?? item.line);
  }

  function sameLine(a, b) {
    const x = lineOf(a);
    const y = lineOf(b);
    return x === null && y === null ? true : x === y;
  }

  function sameSelection(a, b) {
    return normalize(a.name) === normalize(b.name) &&
      normalize(a.description) === normalize(b.description) &&
      sameLine(a, b);
  }

  function marketKey(market) {
    return market.market_key || market.key || null;
  }

  function isFresh(market, config) {
    const stamp = market.updatedAt || market.last_update;
    if (!stamp) return true;

    const age = Date.now() - Date.parse(stamp);
    if (!Number.isFinite(age)) return false;

    return age >= 0 && age <= config.maxAgeHours * 3600000;
  }

  function evaluateMarket(market, options) {
    const config = { ...DEFAULTS, ...(options || {}) };
    const samples = num(market.samples) || 0;

    if (samples < config.minSamples) {
      return { pick: null, reason: "Yetersiz geçmiş maç örneği", samples };
    }

    if (!isFresh(market, config)) {
      return { pick: null, reason: "Oran verisi güncel değil", samples };
    }

    const outcomes = Array.isArray(market.outcomes) ? market.outcomes : [];

    const valid = outcomes.map(item => ({
      ...item,
      odds: num(item.odds ?? item.price),
      modelP: probability(item.model_probability)
    })).filter(item =>
      item.odds !== null &&
      item.odds >= config.minOdds &&
      item.odds <= config.maxOdds &&
      item.modelP !== null
    );

    if (valid.length < 2) {
      return {
        pick: null,
        reason: "Karşılaştırma için gerçek oran ve model tahmini eksik",
        samples
      };
    }

    const impliedTotal = valid.reduce(
      (sum, item) => sum + 1 / item.odds,
      0
    );

    const candidates = valid.map(item => {
      const marketP = (1 / item.odds) / impliedTotal;
      const confidence = samples / (samples + 10);

      const adjustedP =
        marketP + (item.modelP - marketP) * confidence;

      const edge = (adjustedP - marketP) * 100;
      const ev = (adjustedP * item.odds - 1) * 100;

      return {
        selection: item.name,
        point: lineOf(item),
        description: item.description || null,
        odds: item.odds,
        modelProbability: Number((adjustedP * 100).toFixed(2)),
        rawModelProbability: Number((item.modelP * 100).toFixed(2)),
        marketProbability: Number((marketP * 100).toFixed(2)),
        edge: Number(edge.toFixed(2)),
        expectedValue: Number(ev.toFixed(2)),
        bookmaker: market.bookmaker || null,
        samples
      };
    });

    candidates.sort((a, b) => b.expectedValue - a.expectedValue);
    const best = candidates[0];

    if (best.edge < config.minEdge) {
      return { pick: null, reason: "Oran avantajı yetersiz", samples };
    }

    if (best.expectedValue < config.minExpectedValue) {
      return { pick: null, reason: "Beklenen değer yetersiz", samples };
    }

    return { pick: best, reason: "Uygun seçim bulundu", samples };
  }

  function joinModelAndOdds(modelMarkets, oddsData) {
    const models = Array.isArray(modelMarkets) ? modelMarkets : [];
    const matches = Array.isArray(oddsData) ? oddsData : [];
    const joined = [];

    for (const model of models) {
      const modelOutcomes = Array.isArray(model.outcomes)
        ? model.outcomes
        : [];

      const modelKey = marketKey(model);
      if (!modelKey) continue;

      for (const bookmaker of matches) {
        const books = Array.isArray(bookmaker.bookmakers)
          ? bookmaker.bookmakers
          : [];

        for (const book of books) {
          for (const realMarket of book.markets || []) {
            if (realMarket.key !== modelKey) continue;

            const realOutcomes = realMarket.outcomes || [];

            const outcomes = modelOutcomes
              .map(prediction => {
                const real = realOutcomes.find(item =>
                  sameSelection(prediction, item)
                );

                if (!real) return null;

                return {
                  name: prediction.name,
                  description: real.description || null,
                  point: lineOf(real),
                  odds: num(real.price),
                  model_probability: prediction.model_probability
                };
              })
              .filter(Boolean);

            if (!outcomes.length) continue;

            joined.push({
              category: model.category,
              name: model.name,
              market_key: modelKey,
              point: model.point ?? null,
              samples: model.samples,
              bookmaker: book.name,
              updatedAt: realMarket.updatedAt,
              outcomes
            });
          }
        }
      }
    }

    return joined;
  }

  function analyzeMarkets(markets, options) {
    const groups = new Map();

    for (const market of Array.isArray(markets) ? markets : []) {
      const key = [
        market.category || "Diğer",
        market.market_key || "unknown",
        market.point ?? "",
        normalize(market.name || "")
      ].join("|");

      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(market);
    }

    return Array.from(groups.entries()).map(([key, rows]) => {
      let best = null;
      let reason = "Uygun seçim bulunamadı";
      let samples = 0;

      for (const market of rows) {
        const result = evaluateMarket(market, options);
        samples = Math.max(samples, result.samples || 0);

        if (
          result.pick &&
          (!best || result.pick.expectedValue > best.expectedValue)
        ) {
          best = result.pick;
          reason = result.reason;
        } else if (!best) {
          reason = result.reason;
        }
      }

      return {
        key,
        category: rows[0].category || "Diğer",
        market: rows[0].name || "Bahis pazarı",
        pick: best,
        reason,
        samples
      };
    });
  }

  return {
    analyzeMarkets,
    evaluateMarket,
    joinModelAndOdds,
    defaults: { ...DEFAULTS }
  };
});
