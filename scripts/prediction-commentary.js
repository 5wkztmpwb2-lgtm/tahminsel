"use strict";

// Future-match commentary adapter for the independent shadow engine.
// It never creates a pick without a matching, fresh bookmaker price.
const MARKET_LABELS = {
  btts_h1: "İlk yarı karşılıklı gol",
  btts_h2: "İkinci yarı karşılıklı gol",
  both_halves_btts: "Her iki yarıda karşılıklı gol",
  home_scores_h1: "İlk yarı ev sahibi golü",
  away_scores_h1: "İlk yarı deplasman golü",
  total_goals_6_plus: "+6 gol"
};
const MARKET_MEANINGS = {
  btts_h1: "İlk yarıda iki takımın da gol atması",
  btts_h2: "İkinci yarıda iki takımın da gol atması",
  both_halves_btts: "İki takımın hem ilk hem ikinci yarıda gol atması",
  home_scores_h1: "Ev sahibinin ilk yarıda en az bir gol atması",
  away_scores_h1: "Deplasmanın ilk yarıda en az bir gol atması",
  total_goals_6_plus: "Maçta toplam en az 6 gol olması"
};
const ALIASES = {
  btts_h1: ["btts_h1", "first_half_btts", "ilk yari karsilikli gol"],
  btts_h2: ["btts_h2", "second_half_btts", "ikinci yari karsilikli gol"],
  both_halves_btts: ["both_halves_btts", "her iki yarida karsilikli gol"],
  home_scores_h1: ["home_scores_h1", "first_half_home_goal", "first_half_home_total_goals", "ilk yari ev sahibi golu"],
  away_scores_h1: ["away_scores_h1", "first_half_away_goal", "first_half_away_total_goals", "ilk yari deplasman golu"],
  total_goals_6_plus: ["total_goals_6_plus", "over_5_5", "alternate_totals", "+6 gol", "6+ gol"]
};
function norm(value) {
  return String(value || "").toLocaleLowerCase("tr").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i")
    .replace(/[^a-z0-9+]+/g, " ").trim().replace(/\s+/g, " ");
}
function findOddsMarket(markets, key) {
  const accepted = new Set(ALIASES[key].map(norm));
  return (Array.isArray(markets) ? markets : []).find(m =>
    accepted.has(norm(m.key || m.marketKey || m.name))
  ) || null;
}
function findOutcome(market, selection) {
  if (!market) return null;
  const wanted = norm(selection);
  return (market.outcomes || []).find(o =>
    norm(o.name || o.selection || o.label) === wanted
  ) || null;
}
function assessOne(prediction, key, markets) {
  const rawProbability = prediction?.markets?.[key];
  if (!Number.isFinite(rawProbability)) return null;
  const probability = Math.max(0, Math.min(1, rawProbability > 1 ? rawProbability / 100 : rawProbability));
  const market = findOddsMarket(markets, key);
  const selection = ["total_goals_6_plus", "home_scores_h1", "away_scores_h1"].includes(key) ? "over" : "yes";
  const outcome = findOutcome(market, selection) ||
    (market?.outcomes || []).find(o => {
      const n = norm(o.name || o.selection || o.label);
      return key === "total_goals_6_plus" ? /over|ust|5 5|6+/.test(n) : /yes|var|evet/.test(n);
    });
  const odds = Number(outcome?.price ?? outcome?.odds);
  const validOdds = Number.isFinite(odds) && odds > 1;
  const implied = validOdds ? 1 / odds : null;
  const edge = implied === null ? null : (probability - implied) * 100;
  const ev = validOdds ? (probability * odds - 1) * 100 : null;
  let verdict = "Oran veya pazar eşleşmesi yok; yorum yalnızca istatistiksel.";
  if (validOdds) {
    verdict = ev > 2.5 && edge > 2 ? "Model lehine fiyat farkı var; doğrulama gerekli." :
      ev < 0 ? "Mevcut oran model olasılığına göre cazip görünmüyor." :
      "Model ve piyasa birbirine yakın; belirgin avantaj yok.";
  }
  return {
    marketKey: key,
    market: MARKET_LABELS[key],
    meaning: MARKET_MEANINGS[key],
    modelProbability: Number((probability * 100).toFixed(2)),
    bookmakerOdds: validOdds ? odds : null,
    rawImpliedProbability: implied === null ? null : Number((implied * 100).toFixed(2)),
    edgePercentagePoints: edge === null ? null : Number(edge.toFixed(2)),
    expectedValuePercent: ev === null ? null : Number(ev.toFixed(2)),
    verdict,
    selectionAvailable: Boolean(validOdds)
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
module.exports = { MARKET_LABELS, MARKET_MEANINGS, findOddsMarket, assessOne, explainMatch };
