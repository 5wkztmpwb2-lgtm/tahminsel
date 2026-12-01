"use strict";

// Tahminsel'in mevcut match-features.json çıktısını tüketen bağımsız tahmin zekâsı.
// Bu modül ana botun karar akışına bağlanmaz; ayrı dalda ölçüm ve doğrulama içindir.

const MODEL_VERSION = "independent-goal-engine-0.2.0";

// Positive-pick thresholds fitted on the first 70% of history and checked on the final 30%.
// First-half BTTS is intentionally disabled: it did not beat the holdout base rate.
const POSITIVE_THRESHOLDS = Object.freeze({
  btts_h1: null,
  btts_h2: 46.0,
  both_halves_btts: 16.3,
  first_half_home_goal: 63.3,
  first_half_away_goal: 62.8,
  six_plus_goals: 16.3
});
const DEFAULTS = { minSamplesPerSignal: 3, priorStrength: 6, minLeaguePriorSamples: 20 };

const MARKET_DEFINITIONS = [
  { key: "btts_h1", label: "İlk Yarı KG", signals: [["home", "btts1H"], ["away", "btts1H"]], prior: "btts1H" },
  { key: "btts_h2", label: "İkinci Yarı KG", signals: [["home", "btts2H"], ["away", "btts2H"]], prior: "btts2H" },
  { key: "both_halves_btts", label: "Her İki Yarı KG", signals: [["home", "bothHalvesBtts"], ["away", "bothHalvesBtts"]], prior: "bothHalvesBtts" },
  { key: "first_half_home_goal", label: "İlk Yarı Gol Var 1", signals: [["home", "firstHalfScored"], ["away", "firstHalfConceded"]], prior: "firstHalfHomeGoal" },
  { key: "first_half_away_goal", label: "İlk Yarı Gol Var 2", signals: [["away", "firstHalfScored"], ["home", "firstHalfConceded"]], prior: "firstHalfAwayGoal" },
  { key: "six_plus_goals", label: "+6 Gol", signals: [["home", "over55"], ["away", "over55"]], prior: "over55" }
];

function validRate(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

function getRate(profile, metric, minimumSamples = 3) {
  if (!profile) return null;
  const sources = [
    profile.venueLast10,
    profile.last10,
    profile.last5,
    profile.last15
  ];
  let best = null;
  for (const source of sources) {
    const rate = validRate(source?.rates?.[metric]);
    const samples = Number(source?.rateSamples?.[metric] || 0);
    if (rate === null || !Number.isFinite(samples) || samples <= 0) continue;
    const candidate = { rate, samples, windowMatches: Number(source.matches || 0) };
    if (!best || candidate.samples > best.samples) best = candidate;
    if (candidate.samples >= minimumSamples) return candidate;
  }
  return best;
}

function getLeaguePrior(feature, metric, minimum) {
  const baseline = feature?.leagueBaseline;
  const rate = validRate(baseline?.rates?.[metric]);
  const samples = Number(baseline?.rateSamples?.[metric] || 0);
  if (rate === null || !Number.isFinite(samples) || samples < minimum) return null;
  return { rate, samples };
}

function shrink(signal, prior, priorStrength) {
  if (!prior) return signal.rate;
  return (signal.rate * signal.samples + prior.rate * priorStrength) /
    (signal.samples + priorStrength);
}

function confidenceFor(signals, prior) {
  const counts = signals.map(signal => signal.samples);
  const minSamples = Math.min(...counts);
  const maxSamples = Math.max(...counts);
  const spread = Math.max(...signals.map(signal => signal.adjustedRate)) -
    Math.min(...signals.map(signal => signal.adjustedRate));
  const sampleScore = Math.min(70, minSamples * 7);
  const leagueScore = prior ? Math.min(20, prior.samples / 5) : 0;
  const agreementScore = Math.max(0, 10 - spread / 5);
  const score = Math.round(Math.min(100, sampleScore + leagueScore + agreementScore));
  return {
    score,
    level: score >= 75 ? "yüksek" : score >= 50 ? "orta" : "düşük",
    minSignalSamples: minSamples,
    maxSignalSamples: maxSamples,
    signalSpread: Number(spread.toFixed(1)),
    leaguePriorSamples: prior?.samples || 0
  };
}

function predictMarkets(feature, options = {}) {
  const config = { ...DEFAULTS, ...options };
  if (!feature || typeof feature !== "object") {
    return { modelVersion: MODEL_VERSION, status: "rejected", reason: "Maç özellik verisi yok", markets: [] };
  }
  const kickoff = Date.parse(feature.kickoff || "");
  const cutoff = Date.parse(feature.dataCutoff || "");
  if (!Number.isFinite(kickoff) || !Number.isFinite(cutoff) || cutoff >= kickoff) {
    return { modelVersion: MODEL_VERSION, status: "rejected", reason: "Maç öncesi veri kesimi doğrulanamadı", markets: [] };
  }
  if (options.home && String(options.home) !== String(feature.homeTeam) ||
      options.away && String(options.away) !== String(feature.awayTeam)) {
    return { modelVersion: MODEL_VERSION, status: "rejected", reason: "Ev sahibi/deplasman eşleşmesi uyuşmuyor", markets: [] };
  }

  const markets = MARKET_DEFINITIONS.map(definition => {
    const signals = definition.signals.map(([team, metric]) => ({
      team,
      metric,
      raw: getRate(feature[team], metric, config.minSamplesPerSignal)
    }));
    if (signals.some(signal => !signal.raw)) {
      return {
        marketKey: definition.key,
        market: definition.label,
        probability: null,
        eligible: false,
        reason: "Gerekli takım geçmişi veya pazar örnek sayısı eksik"
      };
    }

    const prior = getLeaguePrior(feature, definition.prior, config.minLeaguePriorSamples);
    const adjusted = signals.map(signal => ({
      ...signal.raw,
      team: signal.team,
      metric: signal.metric,
      adjustedRate: shrink(signal.raw, prior, config.priorStrength)
    }));
    const probability = adjusted.reduce((sum, signal) => sum + signal.adjustedRate, 0) / adjusted.length;
    const confidence = confidenceFor(adjusted, prior);
    const enoughSamples = adjusted.every(signal => signal.samples >= config.minSamplesPerSignal);
    return {
      marketKey: definition.key,
      market: definition.label,
      probability: Number(probability.toFixed(1)),
      eligible: enoughSamples,
      positiveThreshold: POSITIVE_THRESHOLDS[definition.key],
      positiveEligible: enoughSamples &&
        POSITIVE_THRESHOLDS[definition.key] !== null &&
        probability >= POSITIVE_THRESHOLDS[definition.key],
      reason: !enoughSamples
        ? "Asgari örnek sayısı karşılanmadı"
        : POSITIVE_THRESHOLDS[definition.key] === null
          ? "Pozitif seçim holdout testinde doğrulanmadı"
          : probability < POSITIVE_THRESHOLDS[definition.key]
            ? "Pozitif seçim eşiğinin altında" : null,
      confidence,
      evidence: adjusted.map(signal => ({
        teamSide: signal.team,
        metric: signal.metric,
        observedRate: Number(signal.rate.toFixed(1)),
        samples: signal.samples,
        adjustedRate: Number(signal.adjustedRate.toFixed(1))
      })),
      leaguePrior: prior ? { rate: prior.rate, samples: prior.samples } : null
    };
  });

  return {
    modelVersion: MODEL_VERSION,
    status: "ready",
    match: {
      matchId: String(feature.matchId || ""),
      home: feature.homeTeam,
      away: feature.awayTeam,
      kickoff: feature.kickoff,
      dataCutoff: feature.dataCutoff
    },
    dataQuality: feature.dataQuality || null,
    markets
  };
}

module.exports = { MODEL_VERSION, MARKET_DEFINITIONS, POSITIVE_THRESHOLDS, predictMarkets };
