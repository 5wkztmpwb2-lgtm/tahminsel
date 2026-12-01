"use strict";

// Tahminsel'in mevcut match-features.json çıktısını tüketen bağımsız tahmin zekâsı.
// Bu modül ana botun karar akışına bağlanmaz; ayrı dalda ölçüm ve doğrulama içindir.

const MODEL_VERSION = "independent-multimarket-engine-0.4.0";

// Positive-pick thresholds fitted on the first 70% of history and checked on the final 30%.
// First-half BTTS is intentionally disabled: it did not beat the holdout base rate.
const POSITIVE_THRESHOLDS = Object.freeze({
  // Chronological holdout thresholds: train first 70%, evaluate final 30%.
  // First-half BTTS did not beat the base rate and remains disabled.
  btts_h1: null,
  btts_h2: 46.0,
  both_halves_btts: 13.1,
  first_half_home_goal: 58.4,
  first_half_away_goal: 58.8,
  six_plus_goals: 15.3,
  // Corners
  corners_over_75: 87.9, corners_over_85: 78.3, corners_over_95: 67.1, corners_over_105: 59.6,
  home_corners_over_25: null, home_corners_over_35: 78.9, home_corners_over_45: 66.9,
  away_corners_over_25: 89.9, away_corners_over_35: 77.1, away_corners_over_45: 64.5,
  // Shots
  shots_over_215: 92.5, shots_over_235: 85.1, shots_over_255: 73.6,
  shots_on_target_over_75: null, shots_on_target_over_85: 65.2, shots_on_target_over_95: 54.2,
  // Fouls and cards
  fouls_over_215: 88.9, fouls_over_235: 78.0, fouls_over_255: 65.9,
  cards_over_25: 88.9, cards_over_35: 77.6, cards_over_45: 62.3,
  yellow_cards_over_25: 88.6, yellow_cards_over_35: 74.5, yellow_cards_over_45: 59.4,
  red_card_yes: null,
  // Insufficient chronological training coverage so far; remain observation-only.
  offsides_over_15: null, offsides_over_25: null, offsides_over_35: null,
  saves_over_45: null, saves_over_55: null, saves_over_65: null,
  throw_ins_over_255: null, throw_ins_over_295: null
});
const DEFAULTS = { minSamplesPerSignal: 3, priorStrength: 6, minLeaguePriorSamples: 20 };

const MARKET_DEFINITIONS = [
  { key: "btts_h1", label: "İlk Yarı KG", signals: [["home", "btts1H"], ["away", "btts1H"]], prior: "btts1H" },
  { key: "btts_h2", label: "İkinci Yarı KG", signals: [["home", "btts2H"], ["away", "btts2H"]], prior: "btts2H" },
  { key: "both_halves_btts", label: "Her İki Yarı KG", signals: [["home", "bothHalvesBtts"], ["away", "bothHalvesBtts"]], prior: "bothHalvesBtts" },
  { key: "first_half_home_goal", label: "İlk Yarı Gol Var 1", signals: [["home", "firstHalfScored"], ["away", "firstHalfConceded"]], prior: "firstHalfHomeGoal" },
  { key: "first_half_away_goal", label: "İlk Yarı Gol Var 2", signals: [["away", "firstHalfScored"], ["home", "firstHalfConceded"]], prior: "firstHalfAwayGoal" },
  { key: "six_plus_goals", label: "+6 Gol", signals: [["home", "over55"], ["away", "over55"]], prior: "over55" },
  { key: "corners_over_75", label: "Toplam Korner 7.5 Üst", signals: [["home", "cornersOver75"], ["away", "cornersOver75"]], prior: "cornersOver75" },
  { key: "corners_over_85", label: "Toplam Korner 8.5 Üst", signals: [["home", "cornersOver85"], ["away", "cornersOver85"]], prior: "cornersOver85" },
  { key: "corners_over_95", label: "Toplam Korner 9.5 Üst", signals: [["home", "cornersOver95"], ["away", "cornersOver95"]], prior: "cornersOver95" },
  { key: "corners_over_105", label: "Toplam Korner 10.5 Üst", signals: [["home", "cornersOver105"], ["away", "cornersOver105"]], prior: "cornersOver105" },
  { key: "home_corners_over_25", label: "Ev Sahibi Korner 2.5 Üst", signals: [["home", "cornersForOver25"], ["away", "cornersAgainstOver25"]], prior: "cornersForOver25" },
  { key: "home_corners_over_35", label: "Ev Sahibi Korner 3.5 Üst", signals: [["home", "cornersForOver35"], ["away", "cornersAgainstOver35"]], prior: "cornersForOver35" },
  { key: "home_corners_over_45", label: "Ev Sahibi Korner 4.5 Üst", signals: [["home", "cornersForOver45"], ["away", "cornersAgainstOver45"]], prior: "cornersForOver45" },
  { key: "away_corners_over_25", label: "Deplasman Korner 2.5 Üst", signals: [["away", "cornersForOver25"], ["home", "cornersAgainstOver25"]], prior: "cornersForOver25" },
  { key: "away_corners_over_35", label: "Deplasman Korner 3.5 Üst", signals: [["away", "cornersForOver35"], ["home", "cornersAgainstOver35"]], prior: "cornersForOver35" },
  { key: "away_corners_over_45", label: "Deplasman Korner 4.5 Üst", signals: [["away", "cornersForOver45"], ["home", "cornersAgainstOver45"]], prior: "cornersForOver45" },
  { key: "shots_over_215", label: "Toplam Şut 21.5 Üst", signals: [["home", "shotsOver215"], ["away", "shotsOver215"]], prior: "shotsOver215" },
  { key: "shots_over_235", label: "Toplam Şut 23.5 Üst", signals: [["home", "shotsOver235"], ["away", "shotsOver235"]], prior: "shotsOver235" },
  { key: "shots_over_255", label: "Toplam Şut 25.5 Üst", signals: [["home", "shotsOver255"], ["away", "shotsOver255"]], prior: "shotsOver255" },
  { key: "shots_on_target_over_75", label: "İsabetli Şut 7.5 Üst", signals: [["home", "targetOver75"], ["away", "targetOver75"]], prior: "targetOver75" },
  { key: "shots_on_target_over_85", label: "İsabetli Şut 8.5 Üst", signals: [["home", "targetOver85"], ["away", "targetOver85"]], prior: "targetOver85" },
  { key: "shots_on_target_over_95", label: "İsabetli Şut 9.5 Üst", signals: [["home", "targetOver95"], ["away", "targetOver95"]], prior: "targetOver95" },
  { key: "fouls_over_215", label: "Toplam Faul 21.5 Üst", signals: [["home", "foulsOver215"], ["away", "foulsOver215"]], prior: "foulsOver215" },
  { key: "fouls_over_235", label: "Toplam Faul 23.5 Üst", signals: [["home", "foulsOver235"], ["away", "foulsOver235"]], prior: "foulsOver235" },
  { key: "fouls_over_255", label: "Toplam Faul 25.5 Üst", signals: [["home", "foulsOver255"], ["away", "foulsOver255"]], prior: "foulsOver255" },
  { key: "cards_over_25", label: "Toplam Kart 2.5 Üst", signals: [["home", "cardsOver25"], ["away", "cardsOver25"]], prior: "cardsOver25" },
  { key: "cards_over_35", label: "Toplam Kart 3.5 Üst", signals: [["home", "cardsOver35"], ["away", "cardsOver35"]], prior: "cardsOver35" },
  { key: "cards_over_45", label: "Toplam Kart 4.5 Üst", signals: [["home", "cardsOver45"], ["away", "cardsOver45"]], prior: "cardsOver45" },
  { key: "yellow_cards_over_25", label: "Sarı Kart 2.5 Üst", signals: [["home", "yellowOver25"], ["away", "yellowOver25"]], prior: "yellowOver25" },
  { key: "yellow_cards_over_35", label: "Sarı Kart 3.5 Üst", signals: [["home", "yellowOver35"], ["away", "yellowOver35"]], prior: "yellowOver35" },
  { key: "yellow_cards_over_45", label: "Sarı Kart 4.5 Üst", signals: [["home", "yellowOver45"], ["away", "yellowOver45"]], prior: "yellowOver45" },
  { key: "red_card_yes", label: "Kırmızı Kart Var", signals: [["home", "redCard"], ["away", "redCard"]], prior: "redCard", combination: "union" },
  { key: "offsides_over_15", label: "Toplam Ofsayt 1.5 Üst", signals: [["home", "offsidesOver15"], ["away", "offsidesOver15"]], prior: "offsidesOver15" },
  { key: "offsides_over_25", label: "Toplam Ofsayt 2.5 Üst", signals: [["home", "offsidesOver25"], ["away", "offsidesOver25"]], prior: "offsidesOver25" },
  { key: "offsides_over_35", label: "Toplam Ofsayt 3.5 Üst", signals: [["home", "offsidesOver35"], ["away", "offsidesOver35"]], prior: "offsidesOver35" },
  { key: "saves_over_45", label: "Toplam Kurtarış 4.5 Üst", signals: [["home", "savesOver45"], ["away", "savesOver45"]], prior: "savesOver45" },
  { key: "saves_over_55", label: "Toplam Kurtarış 5.5 Üst", signals: [["home", "savesOver55"], ["away", "savesOver55"]], prior: "savesOver55" },
  { key: "saves_over_65", label: "Toplam Kurtarış 6.5 Üst", signals: [["home", "savesOver65"], ["away", "savesOver65"]], prior: "savesOver65" },
  { key: "throw_ins_over_255", label: "Toplam Taç 25.5 Üst", signals: [["home", "throwInsOver255"], ["away", "throwInsOver255"]], prior: "throwInsOver255" },
  { key: "throw_ins_over_295", label: "Toplam Taç 29.5 Üst", signals: [["home", "throwInsOver295"], ["away", "throwInsOver295"]], prior: "throwInsOver295" }
];

function validRate(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

function getRate(profile, metric, minimumSamples = 3) {
  if (!profile) return null;
  // Blend venue performance with recent overall form instead of selecting one
  // window. The windows overlap, so sample confidence remains the largest
  // observed sample count rather than summing them as if independent.
  const sources = [
    { key: "venueLast10", weight: 0.5 },
    { key: "last5", weight: 0.3 },
    { key: "last10", weight: 0.2 }
  ];
  const usable = sources.map(source => {
    const summary = profile[source.key];
    const rate = validRate(summary?.rates?.[metric]);
    const samples = Number(summary?.rateSamples?.[metric] || 0);
    if (rate === null || !Number.isFinite(samples) || samples < minimumSamples) return null;
    return { rate, samples, windowMatches: Number(summary.matches || 0), weight: source.weight };
  }).filter(Boolean);
  if (!usable.length) {
    const fallback = profile.last15;
    const rate = validRate(fallback?.rates?.[metric]);
    const samples = Number(fallback?.rateSamples?.[metric] || 0);
    return rate === null || !Number.isFinite(samples) || samples < minimumSamples
      ? null : { rate, samples, windowMatches: Number(fallback.matches || 0) };
  }
  const weightTotal = usable.reduce((sum, item) => sum + item.weight, 0);
  const rate = usable.reduce((sum, item) => sum + item.rate * item.weight, 0) / weightTotal;
  return {
    rate: Number(rate.toFixed(2)),
    samples: Math.max(...usable.map(item => item.samples)),
    windowMatches: Math.max(...usable.map(item => item.windowMatches)),
    blendedSources: usable.length
  };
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
    const probability = definition.combination === "union"
      ? (1 - adjusted.reduce((remaining, signal) => remaining * (1 - signal.adjustedRate / 100), 1)) * 100
      : adjusted.reduce((sum, signal) => sum + signal.adjustedRate, 0) / adjusted.length;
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
