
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
    minEdge: 0.02,
    minExpectedValue: 0.025,
    minOdds: 1.20,
    maxOdds: 15
  };

  function number(value) {
    const result = Number(value);
    return Number.isFinite(result) ? result : null;
  }

  function probability(value) {
    const p = number(value);
    if (p === null) return null;

    // Model yüzdesi 0-100 veya olasılık 0-1 olabilir.
    const normalized = p > 1 ? p / 100 : p;

    return normalized >= 0 && normalized <= 1
      ? normalized
      : null;
  }

  function marketIdentity(market) {
    const category = market.category || "Diğer";
    const marketKey = market.market_key || market.name || "unknown";
    const line = market.point ?? market.line ?? "";

    return [category, marketKey, line].join("|");
  }

  function evaluateMarket(market, options) {
    const config = { ...DEFAULTS, ...options };
    const outcomes = Array.isArray(market.outcomes)
      ? market.outcomes
      : [];

    const samples = number(market.samples) || 0;

    if (samples < config.minSamples) {
      return {
        pick: null,
        reason: "Yetersiz geçmiş maç örneği",
        samples
      };
    }

    // Yalnızca gerçek oranı ve model olasılığı bulunan
    // sonuçları değerlendir.
    const valid = outcomes.map(outcome => ({
      ...outcome,
      odds: number(outcome.odds),
      modelP: probability(outcome.model_probability)
    })).filter(outcome =>
      outcome.odds !== null &&
      outcome.odds >= config.minOdds &&
      outcome.odds <= config.maxOdds &&
      outcome.modelP !== null
    );

    if (!valid.length) {
      return {
        pick: null,
        reason: "Gerçek oran veya model olasılığı bulunamadı",
        samples
      };
    }

    // Aynı bahis pazarındaki oranlardan marjı arındırılmış
    // yaklaşık piyasa olasılığı hesaplanır.
    const impliedTotal = valid.reduce(
      (sum, item) => sum + 1 / item.odds,
      0
    );

    const candidates = valid.map(item => {
      const rawImplied = 1 / item.odds;
      const fairProbability = impliedTotal > 0
        ? rawImplied / impliedTotal
        : rawImplied;

      // Az örnekli model tahminine daha az güven.
      const confidence = samples / (samples + 10);

      const adjustedProbability =
        fairProbability +
        (item.modelP - fairProbability) * confidence;

      const edge = adjustedProbability - fairProbability;
      const expectedValue =
        adjustedProbability * item.odds - 1;

      return {
        selection: item.name,
        odds: item.odds,
        modelProbability: Number(
          (adjustedProbability * 100).toFixed(1)
        ),
        marketProbability: Number(
          (fairProbability * 100).toFixed(1)
        ),
        edge: Number((edge * 100).toFixed(2)),
        expectedValue: Number(
          (expectedValue * 100).toFixed(2)
        ),
        bookmaker: market.bookmaker || null,
        samples
      };
    });

    candidates.sort(
      (a, b) => b.expectedValue - a.expectedValue
    );

    const best = candidates[0];

    if (
      best.edge < config.minEdge * 100 ||
      best.expectedValue < config.minExpectedValue * 100
    ) {
      return {
        pick: null,
        reason: "Yeterli oran avantajı bulunamadı",
        samples
      };
    }

    return {
      pick: best,
      reason: "Uygun seçim bulundu",
      samples
    };
  }

  function analyzeMarkets(markets, options) {
    const groups = new Map();

    (Array.isArray(markets) ? markets : []).forEach(market => {
      const key = marketIdentity(market);

      if (!groups.has(key)) {
        groups.set(key, []);
      }

      groups.get(key).push(market);
    });

    const results = [];

    for (const [key, marketRows] of groups) {
      let best = null;
      let reason = "Uygun seçim bulunamadı";
      let samples = 0;

      for (const market of marketRows) {
        const result = evaluateMarket(market, options);
        samples = Math.max(samples, result.samples || 0);

        if (
          result.pick &&
          (!best ||
            result.pick.expectedValue > best.expectedValue)
        ) {
          best = result.pick;
          reason = result.reason;
        } else if (!best) {
          reason = result.reason;
        }
      }

      results.push({
        key,
        category: marketRows[0].category || "Diğer",
        market: marketRows[0].name || "Bahis pazarı",
        pick: best,
        reason,
        samples
      });
    }

    return results;
  }

  return {
    analyzeMarkets,
    evaluateMarket,
    defaults: { ...DEFAULTS }
  };
});
