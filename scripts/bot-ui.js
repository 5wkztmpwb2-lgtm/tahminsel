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


function getOutcomeAnalysis(market, outcome) {
  const samples = Number(market?.samples);
  const odds = Number(outcome?.odds ?? outcome?.price);
  const rawProbability =
    outcome?.model_probability === null ||
    outcome?.model_probability === undefined ||
    outcome?.model_probability === ""
      ? NaN
      : Number(outcome.model_probability);
  const modelP = Number.isFinite(rawProbability)
    ? (rawProbability > 1 ? rawProbability / 100 : rawProbability)
    : null;

  const neutral = (label, comment) => ({
    grade: "grade-black", stars: "★", label, comment,
    edge: null, expectedValue: null
  });

  if (market?.marketOddsFallback === true) {
    return neutral("PİYASA TERCİHİ", "Bu pazar için bağımsız istatistik modeli bulunmuyor; tercih aynı sağlayıcının oranlarından normalize edilerek oluşturuldu.");
  }
  if (market?.marketOddsFallback === true) {
    return neutral("PİYASA TERCİHİ", "Bu seçenekte bağımsız istatistik modeli yok; piyasa olasılığı aynı sağlayıcının oranlarından hesaplandı.");
  }
  if (!Number.isFinite(samples) || samples < 1) {
    return neutral("GEÇMİŞ VERİ YOK", "Bu iki takım için kullanılabilir geçmiş maç verisi bulunamadı.");
  }
  if (modelP === null || modelP < 0 || modelP > 1) {
    return neutral("MODEL VERİSİ YOK", "Bu seçeneğe ait yeterli istatistiksel model olasılığı bulunmuyor; tahmin uydurulmadı.");
  }
  if (!Number.isFinite(odds) || odds <= 1) {
    return {
      grade: "grade-black",
      stars: "★",
      label: "MODEL TAHMİNİ · ORAN YOK",
      comment: `Model bu seçeneğe %${(modelP * 100).toFixed(1)} olasılık veriyor. Gerçek oran gelmediği için değer analizi yapılamıyor.`,
      edge: null,
      expectedValue: null
    };
  }

  const outcomes = Array.isArray(market.outcomes) ? market.outcomes : [];
  const impliedTotal = outcomes.reduce((sum, item) => {
    const price = Number(item.odds ?? item.price);
    return Number.isFinite(price) && price > 1 ? sum + 1 / price : sum;
  }, 0);
  if (!impliedTotal) {
    return neutral("PİYASA VERİSİ YOK", "Karşılaştırma için yeterli gerçek oran bulunmuyor.");
  }

  const marketP = (1 / odds) / impliedTotal;
  const confidence = samples / (samples + 10);
  const adjustedP = marketP + (modelP - marketP) * confidence;
  const edge = (adjustedP - marketP) * 100;
  const expectedValue = (adjustedP * odds - 1) * 100;
  const modelPercent = (adjustedP * 100).toFixed(1);
  const marketPercent = (marketP * 100).toFixed(1);

  if (edge >= 3 && expectedValue >= 4) {
    return {
      grade: "grade-green", stars: "★", label: "GÜÇLÜ TERCİH",
      comment: `Model %${modelPercent} olasılık hesaplıyor; piyasa karşılığı %${marketPercent}. Değer avantajı olumlu.`,
      edge: Number(edge.toFixed(2)),
      expectedValue: Number(expectedValue.toFixed(2))
    };
  }
  if (edge >= -1 && expectedValue >= -1) {
    return {
      grade: "grade-black", stars: "★", label: "DENGELİ · TEMKİNLİ",
      comment: `Model %${modelPercent}, piyasa %${marketPercent}. Belirgin bir avantaj yok; temkinli değerlendirilmelidir.`,
      edge: Number(edge.toFixed(2)),
      expectedValue: Number(expectedValue.toFixed(2))
    };
  }
  return {
    grade: "grade-red", stars: "★", label: "ZAYIF TERCİH",
    comment: `Model %${modelPercent}, piyasa %${marketPercent}. Oran/model dengesi bu seçeneği desteklemiyor.`,
    edge: Number(edge.toFixed(2)),
    expectedValue: Number(expectedValue.toFixed(2))
  };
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
  const forDisplay = decision => decision.pick ? decision : decision.preferred ? { ...decision, pick: decision.preferred } : null;
  const sameProviderMarket = decision =>
    (!decision.market_key || !market.market_key || decision.market_key === market.market_key) &&
    (!decision.sourceProvider || !market.sourceProvider || decision.sourceProvider === market.sourceProvider) &&
    (!decision.bookmaker || !market.bookmaker || decision.bookmaker === market.bookmaker) &&
    (!decision.description || !outcome.description || normalize(decision.description) === normalize(outcome.description));

  if (marketName.includes("iy ms") || marketName.includes("halftime fulltime")) {
    for (const decision of decisions) {
      const candidate = forDisplay(decision);
      if (!candidate || !sameProviderMarket(candidate)) continue;
      if (!normalize(candidate.market).includes("iy ms") && !normalize(candidate.market).includes("halftime fulltime")) continue;

      if (
        normalize(candidate.pick.selection) ===
        normalize(outcome.name)
      ) {
        return candidate;
      }
    }

    return null;
  }

  if (marketName.includes("dogru skor")) {
    for (const decision of decisions) {
      const candidate = forDisplay(decision);
      if (!candidate || !sameProviderMarket(candidate)) continue;
      if (normalize(candidate.market) !== marketName) continue;

      if (
        normalize(candidate.pick.selection) ===
        normalize(outcome.name)
      ) {
        return candidate;
      }
    }

    return null;
  }

  const outcomeSide = side(outcome.name);
  const directPoint = outcome.point !== null && outcome.point !== undefined && outcome.point !== ""
    ? Number(outcome.point)
    : null;
  const outcomeLine = directPoint !== null && Number.isFinite(directPoint)
    ? directPoint
    : numberIn(outcome.name);

  for (const decision of decisions) {
    const candidate = forDisplay(decision);
    if (!candidate || !sameProviderMarket(candidate)) continue;

    const exactName = normalize(candidate.market) === marketName;
    const sameCategory =
      normalize(candidate.category) === normalize(market.category);

    if (!exactName && !sameCategory) continue;

    if (candidate.point !== null && candidate.point !== undefined) {
      if (
        outcomeLine === null ||
        Math.abs(outcomeLine - Number(candidate.point)) > 0.000001
      ) {
        continue;
      }
    } else if (outcomeLine !== null) {
      continue;
    }

    if (side(candidate.pick.selection) !== outcomeSide) continue;

    return candidate;
  }

  return null;
}
return {
    getDecisions,
findPick,
getOutcomeAnalysis,
normalize,
side
  };
});
