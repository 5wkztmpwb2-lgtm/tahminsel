"use strict";

// Future-match commentary adapter for the independent shadow engine.
// It never creates a pick without a matching, fresh bookmaker price.
const MARKET_LABELS = {
  btts_h1: "İlk yarı karşılıklı gol",
  btts_h2: "İkinci yarı karşılıklı gol",
  both_halves_btts: "Her iki yarıda karşılıklı gol",
  home_scores_h1: "İlk yarı ev sahibi golü",
  away_scores_h1: "İlk yarı deplasman golü",
  total_goals_6_plus: "+6 gol",
  total_goals_h1_1_plus: "İlk yarı 1+ gol",
  total_goals_h1_2_plus: "İlk yarı 2+ gol",
  total_goals_h1_3_plus: "İlk yarı 3+ gol",
  total_goals_h2_1_plus: "İkinci yarı 1+ gol",
  total_goals_h2_2_plus: "İkinci yarı 2+ gol",
  total_goals_h2_3_plus: "İkinci yarı 3+ gol",
  home_scores_h2: "İkinci yarı ev sahibi golü",
  away_scores_h2: "İkinci yarı deplasman golü",
  total_corners_9_plus: "Maç toplam korner 9+",
  total_corners_10_plus: "Maç toplam korner 10+",
  total_corners_12_plus: "Maç toplam korner 12+",
  total_corners_h1_5_plus: "İlk yarı korner 5+",
  total_corners_h1_7_plus: "İlk yarı korner 7+",
  total_corners_h2_5_plus: "İkinci yarı korner 5+",
  total_corners_h2_7_plus: "İkinci yarı korner 7+",
  total_yellow_cards_4_plus: "Toplam sarı kart 4+",
  total_yellow_cards_5_plus: "Toplam sarı kart 5+",
  total_red_cards_1_plus: "Toplam kırmızı kart 1+",
  total_shots_20_plus: "Toplam şut 20+",
  total_shots_22_plus: "Toplam şut 22+",
  total_shots_on_target_8_plus: "İsabetli şut 8+",
  total_fouls_23_plus: "Toplam faul 23+",
  total_fouls_25_plus: "Toplam faul 25+",
  total_offsides_3_plus: "Toplam ofsayt 3+",
  total_offsides_4_plus: "Toplam ofsayt 4+",
  total_throw_ins_35_plus: "Toplam taç 35+",
  total_throw_ins_40_plus: "Toplam taç 40+",
  total_goal_kicks_20_plus: "Toplam kale vuruşu 20+",
  total_goal_kicks_22_plus: "Toplam kale vuruşu 22+"
};
const MARKET_MEANINGS = {
  btts_h1: "İlk yarıda iki takımın da gol atması",
  btts_h2: "İkinci yarıda iki takımın da gol atması",
  both_halves_btts: "İki takımın hem ilk hem ikinci yarıda gol atması",
  home_scores_h1: "Ev sahibinin ilk yarıda en az bir gol atması",
  away_scores_h1: "Deplasmanın ilk yarıda en az bir gol atması",
  total_goals_6_plus: "Maçta toplam en az 6 gol olması",
  total_goals_h1_1_plus: "İlk yarıda toplam en az 1 gol olması",
  total_goals_h1_2_plus: "İlk yarıda toplam en az 2 gol olması",
  total_goals_h1_3_plus: "İlk yarıda toplam en az 3 gol olması",
  total_goals_h2_1_plus: "İkinci yarıda toplam en az 1 gol olması",
  total_goals_h2_2_plus: "İkinci yarıda toplam en az 2 gol olması",
  total_goals_h2_3_plus: "İkinci yarıda toplam en az 3 gol olması",
  home_scores_h2: "Ev sahibinin ikinci yarıda en az bir gol atması",
  away_scores_h2: "Deplasmanın ikinci yarıda en az bir gol atması",
  total_corners_9_plus: "İki takımın toplam en az 9 korner kullanması",
  total_corners_10_plus: "İki takımın toplam en az 10 korner kullanması",
  total_corners_12_plus: "İki takımın toplam en az 12 korner kullanması",
  total_corners_h1_5_plus: "İlk yarıda toplam en az 5 korner olması",
  total_corners_h1_7_plus: "İlk yarıda toplam en az 7 korner olması",
  total_corners_h2_5_plus: "İkinci yarıda toplam en az 5 korner olması",
  total_corners_h2_7_plus: "İkinci yarıda toplam en az 7 korner olması",
  total_yellow_cards_4_plus: "Maçta toplam en az 4 sarı kart çıkması",
  total_yellow_cards_5_plus: "Maçta toplam en az 5 sarı kart çıkması",
  total_red_cards_1_plus: "Maçta en az bir kırmızı kart çıkması",
  total_shots_20_plus: "İki takımın toplam en az 20 şut çekmesi",
  total_shots_22_plus: "İki takımın toplam en az 22 şut çekmesi",
  total_shots_on_target_8_plus: "İki takımın toplam en az 8 isabetli şut çekmesi",
  total_fouls_23_plus: "İki takımın toplam en az 23 faul yapması",
  total_fouls_25_plus: "İki takımın toplam en az 25 faul yapması",
  total_offsides_3_plus: "Maçta toplam en az 3 ofsayt olması",
  total_offsides_4_plus: "Maçta toplam en az 4 ofsayt olması",
  total_throw_ins_35_plus: "Maçta toplam en az 35 taç atışı olması",
  total_throw_ins_40_plus: "Maçta toplam en az 40 taç atışı olması",
  total_goal_kicks_20_plus: "Maçta toplam en az 20 kale vuruşu olması",
  total_goal_kicks_22_plus: "Maçta toplam en az 22 kale vuruşu olması"
};
const ALIASES = {
  btts_h1: ["btts_h1", "first_half_btts", "ilk yari karsilikli gol", "1 yari karsilikli gol"],
  btts_h2: ["btts_h2", "second_half_btts", "ikinci yari karsilikli gol", "2 yari karsilikli gol"],
  both_halves_btts: ["both_halves_btts", "her iki yarida karsilikli gol", "1 yari ve 2 yari karsilikli gol olur"],
  home_scores_h1: ["home_scores_h1", "first_half_home_goal", "first_half_home_total_goals", "ilk yari ev sahibi golu", "ev sahibi 1 yari alt ust"],
  away_scores_h1: ["away_scores_h1", "first_half_away_goal", "first_half_away_total_goals", "ilk yari deplasman golu", "deplasman 1 yari alt ust"],
  total_goals_6_plus: ["total_goals_6_plus", "over_5_5", "alternate_totals", "+6 gol", "6+ gol", "toplam gol"],
  total_goals_h1_1_plus: ["alternate_totals_h1", "first_half_total_goals", "1 yari alt ust"],
  total_goals_h1_2_plus: ["alternate_totals_h1", "first_half_total_goals", "1 yari alt ust"],
  total_goals_h1_3_plus: ["alternate_totals_h1", "first_half_total_goals", "1 yari alt ust"],
  total_goals_h2_1_plus: ["alternate_totals_h2", "second_half_total_goals", "2 yari alt ust"],
  total_goals_h2_2_plus: ["alternate_totals_h2", "second_half_total_goals", "2 yari alt ust"],
  total_goals_h2_3_plus: ["alternate_totals_h2", "second_half_total_goals", "2 yari alt ust"],
  home_scores_h2: ["home_scores_h2", "ev sahibi 2 yari alt ust"],
  away_scores_h2: ["away_scores_h2", "deplasman 2 yari alt ust"],
  total_corners_9_plus: ["alternate_totals_corners", "total_corners", "toplam korner sayisi alt ust"],
  total_corners_10_plus: ["alternate_totals_corners", "total_corners", "toplam korner sayisi alt ust"],
  total_corners_12_plus: ["alternate_totals_corners", "total_corners", "toplam korner sayisi alt ust"],
  total_corners_h1_5_plus: ["first_half_corners", "1 yari toplam korner sayisi alt ust"],
  total_corners_h1_7_plus: ["first_half_corners", "1 yari toplam korner sayisi alt ust"],
  total_corners_h2_5_plus: ["second_half_corners", "2 yari toplam korner sayisi alt ust"],
  total_corners_h2_7_plus: ["second_half_corners", "2 yari toplam korner sayisi alt ust"],
  total_yellow_cards_4_plus: ["alternate_totals_cards", "total_cards"],
  total_yellow_cards_5_plus: ["alternate_totals_cards", "total_cards"],
  total_red_cards_1_plus: ["total_red_cards", "red_cards", "toplam kirmizi kart", "kirmizi kart sayisi alt ust"],
  total_shots_20_plus: ["total_shots", "shots_total", "toplam sut sayisi alt ust"],
  total_shots_22_plus: ["total_shots", "shots_total", "toplam sut sayisi alt ust"],
  total_shots_on_target_8_plus: ["shots_on_target", "shotsontarget", "isabetli sut sayisi alt ust"],
  total_fouls_23_plus: ["total_fouls", "fouls_total", "toplam faul sayisi alt ust"],
  total_fouls_25_plus: ["total_fouls", "fouls_total", "toplam faul sayisi alt ust"],
  total_offsides_3_plus: ["total_offsides", "offsides_total", "toplam ofsayt sayisi alt ust"],
  total_offsides_4_plus: ["total_offsides", "offsides_total", "toplam ofsayt sayisi alt ust"],
  total_throw_ins_35_plus: ["total_throw_ins", "throw_ins", "toplam tac sayisi alt ust"],
  total_throw_ins_40_plus: ["total_throw_ins", "throw_ins", "toplam tac sayisi alt ust"],
  total_goal_kicks_20_plus: ["total_goal_kicks", "goal_kicks", "toplam kale vurusu sayisi alt ust"],
  total_goal_kicks_22_plus: ["total_goal_kicks", "goal_kicks", "toplam kale vurusu sayisi alt ust"]
};
const MARKET_LINES = {
  total_goals_6_plus: 5.5,
  total_goals_h1_1_plus: 0.5,
  total_goals_h1_2_plus: 1.5,
  total_goals_h1_3_plus: 2.5,
  total_goals_h2_1_plus: 0.5,
  total_goals_h2_2_plus: 1.5,
  total_goals_h2_3_plus: 2.5,
  home_scores_h1: 0.5,
  away_scores_h1: 0.5,
  home_scores_h2: 0.5,
  away_scores_h2: 0.5,
  total_corners_9_plus: 8.5,
  total_corners_10_plus: 9.5,
  total_corners_12_plus: 11.5,
  total_yellow_cards_4_plus: 3.5,
  total_yellow_cards_5_plus: 4.5,
  total_corners_h1_5_plus: 4.5,
  total_corners_h1_7_plus: 6.5,
  total_corners_h2_5_plus: 4.5,
  total_corners_h2_7_plus: 6.5,
  total_red_cards_1_plus: 0.5,
  total_shots_20_plus: 19.5,
  total_shots_22_plus: 21.5,
  total_shots_on_target_8_plus: 7.5,
  total_fouls_23_plus: 22.5,
  total_fouls_25_plus: 24.5,
  total_offsides_3_plus: 2.5,
  total_offsides_4_plus: 3.5,
  total_throw_ins_35_plus: 34.5,
  total_throw_ins_40_plus: 39.5,
  total_goal_kicks_20_plus: 19.5,
  total_goal_kicks_22_plus: 21.5
};
const MARKET_VALIDATION = {
  // Latest chronological 70/30 validation (run 46794468775).
  // Live engine currently uses raw probabilities, so this gate uses raw holdout Brier skill.
  // Selection gate: at least 1000 resolved validation outcomes and Brier skill >= 0.005.
  btts_h1: { samples: 1060, brierSkill: 0.0022 },
  btts_h2: { samples: 1060, brierSkill: -0.0058 },
  both_halves_btts: { samples: 1060, brierSkill: 0.0112 },
  home_scores_h1: { samples: 1060, brierSkill: -0.0051 },
  away_scores_h1: { samples: 1060, brierSkill: 0.0119 },
  total_goals_6_plus: { samples: 1060, brierSkill: 0.0147 },
  total_goals_h1_1_plus: { samples: 1060, brierSkill: -0.0033 },
  total_goals_h1_2_plus: { samples: 1060, brierSkill: -0.0081 },
  total_goals_h1_3_plus: { samples: 1060, brierSkill: 0.0119 },
  total_goals_h2_1_plus: { samples: 1060, brierSkill: -0.0016 },
  total_goals_h2_2_plus: { samples: 1060, brierSkill: 0.0002 },
  total_goals_h2_3_plus: { samples: 1060, brierSkill: 0.0027 },
  home_scores_h2: { samples: 1060, brierSkill: 0.0096 },
  away_scores_h2: { samples: 1060, brierSkill: 0.0097 },
  total_corners_9_plus: { samples: 1936, brierSkill: 0.0078 },
  total_corners_10_plus: { samples: 1936, brierSkill: 0.0032 },
  total_corners_12_plus: { samples: 1936, brierSkill: 0.0047 },
  total_corners_h1_5_plus: { samples: 226, brierSkill: -0.0028 },
  total_corners_h1_7_plus: { samples: 226, brierSkill: -0.0007 },
  total_corners_h2_5_plus: { samples: 226, brierSkill: 0.0172 },
  total_corners_h2_7_plus: { samples: 226, brierSkill: 0.0246 },
  total_yellow_cards_4_plus: { samples: 1995, brierSkill: 0.0055 },
  total_yellow_cards_5_plus: { samples: 1995, brierSkill: 0.0019 },
  total_red_cards_1_plus: { samples: 1995, brierSkill: -0.0174 },
  total_shots_20_plus: { samples: 1936, brierSkill: 0.0209 },
  total_shots_22_plus: { samples: 1936, brierSkill: 0.0271 },
  total_shots_on_target_8_plus: { samples: 1936, brierSkill: 0.0058 },
  total_fouls_23_plus: { samples: 1936, brierSkill: 0.0469 },
  total_fouls_25_plus: { samples: 1936, brierSkill: 0.0455 }
};
const MIN_VALIDATION_SAMPLES = 1000;
const MIN_BRIER_SKILL = 0.005;
function isSelectionValidated(key) {
  const result = MARKET_VALIDATION[key];
  return Boolean(result && result.samples >= MIN_VALIDATION_SAMPLES &&
    result.brierSkill >= MIN_BRIER_SKILL);
}
function norm(value) {
  return String(value || "").toLocaleLowerCase("tr").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i")
    .replace(/[^a-z0-9+]+/g, " ").trim().replace(/\s+/g, " ");
}
function findOddsMarket(markets, key, point) {
  const accepted = (ALIASES[key] || []).map(norm).filter(Boolean);
  if (!accepted.length) return null;
  const wantedPoint = point === undefined ? null : Number(point);
  return (Array.isArray(markets) ? markets : []).find(m => {
    const identities = [m.key, m.marketKey, m.name, m.description]
      .filter(Boolean).map(norm);
    const aliasMatch = identities.some(identity =>
      accepted.some(alias => identity === alias || identity.includes(alias))
    );
    if (!aliasMatch) return false;
    if (wantedPoint === null || !Number.isFinite(wantedPoint)) return true;
    return (m.outcomes || []).some(outcome => {
      const actual = Number(outcome.point ?? outcome.line ?? m.point ?? m.line);
      return Number.isFinite(actual) && Math.abs(actual - wantedPoint) < 0.000001;
    });
  }) || null;
}
function findOutcome(market, selection, point) {
  if (!market) return null;
  const wanted = norm(selection);
  return (market.outcomes || []).find(o => {
    if (norm(o.name || o.selection || o.label) !== wanted) return false;
    if (point === undefined) return true;
    const actualPoint = Number(o.point ?? o.line ?? market.point ?? market.line);
    return Number.isFinite(actualPoint) && Math.abs(actualPoint - point) < 0.000001;
  }) || null;
}
function assessOne(prediction, key, markets) {
  const rawProbability = prediction?.markets?.[key];
  if (!Number.isFinite(rawProbability)) return null;
  const probability = Math.max(0, Math.min(1, rawProbability > 1 ? rawProbability / 100 : rawProbability));
  const point = MARKET_LINES[key];
  const market = findOddsMarket(markets, key, point);
  const isOver = key === "total_goals_6_plus" ||
    key.startsWith("total_goals_h1_") ||
    key.startsWith("total_goals_h2_") ||
    key.startsWith("total_corners_") ||
    key.startsWith("total_yellow_cards_") ||
    key.startsWith("total_shots_") ||
    key.startsWith("total_fouls_") ||
    key.startsWith("total_offsides_") ||
    key.startsWith("total_throw_ins_") ||
    key.startsWith("total_goal_kicks_") ||
    key === "total_red_cards_1_plus" ||
    ["home_scores_h1", "away_scores_h1", "home_scores_h2", "away_scores_h2"].includes(key);
  const selection = isOver || key === "home_scores_h1" || key === "away_scores_h1" ||
    key === "home_scores_h2" || key === "away_scores_h2" ? "over" : "yes";
  const outcome = findOutcome(market, selection, point) ||
    (market?.outcomes || []).find(o => {
      const n = norm(o.name || o.selection || o.label);
      if (point !== undefined) {
        const actualPoint = Number(o.point ?? o.line);
        if (!Number.isFinite(actualPoint) || Math.abs(actualPoint - point) >= 0.000001) return false;
      }
      return isOver ? /over|ust|5 5|6\+/.test(n) : /yes|var|evet/.test(n);
    });
  const odds = Number(outcome?.price ?? outcome?.odds);
  const oddsTimestamp = outcome?.updatedAt || market?.updatedAt || null;
  const oddsTime = oddsTimestamp ? Date.parse(oddsTimestamp) : null;
  const oddsFresh = oddsTime === null ||
    (Number.isFinite(oddsTime) && Date.now() - oddsTime >= -5 * 60 * 1000 &&
      Date.now() - oddsTime <= 24 * 60 * 60 * 1000);
  const validOdds = Number.isFinite(odds) && odds > 1 && oddsFresh;
  const implied = validOdds ? 1 / odds : null;
  const edge = implied === null ? null : (probability - implied) * 100;
  const ev = validOdds ? (probability * odds - 1) * 100 : null;
  const validation = MARKET_VALIDATION[key] || null;
  const selectionValidated = isSelectionValidated(key);
  let verdict = "Oran veya pazar eşleşmesi yok; yorum yalnızca istatistiksel.";
  if (!selectionValidated) {
    verdict = "Geçmiş doğrulama eşiği karşılanmadı; bu pazarda seçim üretimi kapalı.";
  } else if (validOdds) {
    verdict = ev > 2.5 && edge > 2 ? "Model lehine fiyat farkı var; yine de canlı doğrulama gerekli." :
      ev < 0 ? "Mevcut oran model olasılığına göre cazip görünmüyor." :
      "Model ve piyasa birbirine yakın; belirgin avantaj yok.";
  }
  return {
    marketKey: key,
    market: MARKET_LABELS[key],
    meaning: MARKET_MEANINGS[key],
    point: point ?? null,
    selection: isOver ? "over" : "yes",
    selectionLabel: isOver ? "Üst" : "Var",
    bookmaker: validOdds ? (outcome?.bookmaker || market?.bookmaker || null) : null,
    sourceProvider: validOdds ? (outcome?.bookmaker || market?.bookmaker || null) : null,
    modelProbability: Number((probability * 100).toFixed(2)),
    bookmakerOdds: validOdds ? odds : null,
    rawImpliedProbability: implied === null ? null : Number((implied * 100).toFixed(2)),
    edgePercentagePoints: edge === null ? null : Number(edge.toFixed(2)),
    expectedValuePercent: ev === null ? null : Number(ev.toFixed(2)),
    validationSamples: validation?.samples ?? 0,
    brierSkillVsLeagueBaseline: validation?.brierSkill ?? null,
    selectionValidated,
    verdict,
    oddsAvailable: Boolean(validOdds),
    selectionAvailable: Boolean(validOdds && selectionValidated),
    valueCandidate: Boolean(validOdds && selectionValidated && ev !== null && ev >= 2.5 && edge !== null && edge >= 2)
  };
}
function explainMatch(prediction, oddsMarkets = []) {
  if (!prediction || prediction.status !== "estimated") {
    return { status: "insufficient_data", commentary: [], note: "Yeterli geçmiş veri olmadığı için yorum üretilmedi." };
  }
  const commentary = Object.keys(MARKET_LABELS)
    .map(key => assessOne(prediction, key, oddsMarkets)).filter(Boolean);
  return {
    status: "commented",
    matchId: prediction.matchId,
    homeTeam: prediction.homeTeam,
    awayTeam: prediction.awayTeam,
    dataCutoff: prediction.dataCutoff,
    commentary,
    note: "Olasılıklar model tahminidir. Ham oran olasılığı marjdan arındırılmamıştır; eşleşmeyen veya eksik oran için bahis önerisi üretilmez."
  };
}
module.exports = { MARKET_LABELS, MARKET_MEANINGS, MARKET_VALIDATION, isSelectionValidated, findOddsMarket, assessOne, explainMatch };
