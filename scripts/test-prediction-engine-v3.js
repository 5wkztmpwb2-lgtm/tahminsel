"use strict";
const assert = require("node:assert/strict");
const Engine = require("./prediction-engine-v3.js");

const rows = [];
for (let i = 0; i < 8; i++) {
  rows.push({
    date: `2026-10-${String(i + 1).padStart(2, "0")}`,
    home: "Alpha", away: "Rival" + i,
    ft_home: 2 + (i % 2), ft_away: 1,
    ht_home: 1, ht_away: i % 2,
    sh_home: 1, sh_away: 1 - (i % 2),
    home_corners: 6, away_corners: 4,
    home_corners_1h: 2, away_corners_1h: 1,
    home_corners_2h: 4, away_corners_2h: 3,
    home_yellow: 2, away_yellow: 2,
    home_red: 0, away_red: 0,
    home_shots: 12, away_shots: 9,
    home_target: 5, away_target: 3,
    home_fouls: 10, away_fouls: 12,
    home_offsides: 1, away_offsides: 1,
    home_throw_ins: 18, away_throw_ins: 17,
    home_goal_kicks: 8, away_goal_kicks: 9
  });
  rows.push({
    date: `2026-10-${String(i + 1).padStart(2, "0")}`,
    home: "Visitor" + i, away: "Beta",
    ft_home: 1, ft_away: 2 + (i % 2),
    ht_home: i % 2, ht_away: 1,
    sh_home: 1 - (i % 2), sh_away: 1,
    home_corners: 4, away_corners: 6,
    home_corners_1h: 1, away_corners_1h: 2,
    home_corners_2h: 3, away_corners_2h: 4,
    home_yellow: 2, away_yellow: 3,
    home_red: 0, away_red: 0,
    home_shots: 8, away_shots: 13,
    home_target: 3, away_target: 6,
    home_fouls: 12, away_fouls: 10,
    home_offsides: 1, away_offsides: 2,
    home_throw_ins: 17, away_throw_ins: 19,
    home_goal_kicks: 9, away_goal_kicks: 8
  });
}
const sameDayEarlier = { ...rows[0], date: "2026-11-01", kickoff: "2026-11-01T10:00:00Z" };
const sameDayLater = { ...rows[1], date: "2026-11-01", kickoff: "2026-11-01T20:00:00Z" };
rows.push(sameDayEarlier, sameDayLater);
const match = { id: "test-1", home: "Alpha", away: "Beta", date: "2026-11-01", kickoff: "2026-11-01T18:00:00Z" };
const markets = [
  { name: "Maç Sonucu", market_key: "h2h_3_way", isOddsOnly: true, outcomes: [
    { name: "Ev Sahibi", odds: 2.1 }, { name: "Beraberlik", odds: 3.2 }, { name: "Deplasman", odds: 3.5 }
  ]},
  { name: "Toplam Gol", market_key: "totals", point: 2.5, isOddsOnly: true, outcomes: [
    { name: "Üst 2.5", odds: 1.9 }, { name: "Alt 2.5", odds: 1.9 }
  ]},
  { name: "Karşılıklı Gol", market_key: "btts", isOddsOnly: true, outcomes: [
    { name: "Var", odds: 1.8 }, { name: "Yok", odds: 2.0 }
  ]},
  { name: "Maç Toplam Korner", market_key: "alternate_totals_corners", point: 9.5, isOddsOnly: true, outcomes: [
    { name: "Üst 9.5", odds: 1.9 }, { name: "Alt 9.5", odds: 1.9 }
  ]},
  { name: "Ev Sahibi Gol Alt/Üst", market_key: "home_team_total_goals", point: 1.5, isOddsOnly: true, outcomes: [
    { name: "Üst 1.5", odds: 2.0 }, { name: "Alt 1.5", odds: 1.8 }
  ]},
  { name: "Oyuncu Gol Atar", market_key: "player_goal", modelOnly: true, outcomes: [
    { name: "Oyuncu Gol Atar", model_probability: 0.6 }, { name: "Gol Atmaz", model_probability: 0.4 }
  ]},
  { name: "Yeni Pazar", market_key: "new_market_x", isNew: true, outcomes: [
    { name: "Var" }, { name: "Yok" }
  ]},
  { name: "Özel Pazar", market_key: "unmapped_special", outcomes: [
    { name: "Seçenek A" }, { name: "Seçenek B" }
  ]},
  { name: "İlk Yarı Karşılıklı Gol", market_key: "btts_h1", outcomes: [
    { name: "Var" }, { name: "Yok" }
  ]},
  { name: "Her İki Yarı Karşılıklı Gol", market_key: "both_halves_btts", outcomes: [
    { name: "Var/Var" }, { name: "Var/Yok" }, { name: "Yok/Var" }, { name: "Yok/Yok" }
  ]},
  { name: "İlk Yarı Sonucu ve Karşılıklı Gol", market_key: "first_half_result_btts", outcomes: [
    { name: "1 Var" }, { name: "1 Yok" }, { name: "X Var" }, { name: "X Yok" }, { name: "2 Var" }, { name: "2 Yok" }
  ]},
  { name: "İlk Yarı / Maç Sonucu", market_key: "halftime_fulltime", outcomes: [
    { name: "1/1" }, { name: "1/X" }, { name: "1/2" }, { name: "X/1" }, { name: "X/X" }, { name: "X/2" }, { name: "2/1" }, { name: "2/X" }, { name: "2/2" }
  ]},
  { name: "İlk Yarı Ev Sahibi Gol", market_key: "first_half_home_goal", outcomes: [
    { name: "Var" }, { name: "Yok" }
  ]},
  { name: "İlk Yarı Deplasman Gol", market_key: "first_half_away_goal", outcomes: [
    { name: "Var" }, { name: "Yok" }
  ]},
  { name: "6+ Gol", market_key: "total_goals_6_plus", outcomes: [
    { name: "6+" }
  ]},
  { name: "İlk Yarı Doğru Skor", market_key: "correct_score_h1", outcomes: [
    { name: "1-0" }, { name: "0-0" }, { name: "Diğer" }
  ]},
  { name: "Maç Toplam Kart", market_key: "alternate_totals_cards", point: 3.5, outcomes: [
    { name: "Üst 3.5" }, { name: "Alt 3.5" }
  ]},
  { name: "İlk Yarı Korner", market_key: "first_half_corners", point: 2.5, outcomes: [
    { name: "Üst 2.5" }, { name: "Alt 2.5" }
  ]},
  { name: "İkinci Yarı Korner", market_key: "second_half_corners", point: 6.5, outcomes: [
    { name: "Üst 6.5" }, { name: "Alt 6.5" }
  ]},
  { name: "Sarı Kart", market_key: "alternate_totals_yellow_cards", point: 3.5, outcomes: [
    { name: "Üst 3.5" }, { name: "Alt 3.5" }
  ]},
  { name: "Kırmızı Kart", market_key: "alternate_totals_red_cards", point: 0.5, outcomes: [
    { name: "Üst 0.5" }, { name: "Alt 0.5" }
  ]},
  { name: "İsabetli Şut", market_key: "shots_on_target", point: 7.5, outcomes: [
    { name: "Üst 7.5" }, { name: "Alt 7.5" }
  ]}
];
const result = Engine.analyze(match, rows, markets, Date.parse("2026-11-01T00:00:00Z"));

const periodMismatchResult = Engine.analyze(match, rows, [{
  name: "İlk Yarı Maç Sonucu",
  market_key: "h2h_3_way_h1",
  period: "MS",
  outcomes: [{ name: "1" }, { name: "X" }, { name: "2" }]
}], Date.parse("2026-11-01T00:00:00Z"));
const periodMismatchMarket = periodMismatchResult.tabs.flatMap(tab => tab.markets)[0];
assert.equal(periodMismatchMarket.marketAudit.valid, false);
assert.equal(periodMismatchMarket.marketAudit.periodMismatch, true);
assert.ok(periodMismatchMarket.outcomes.every(outcome => outcome.probability === null),
  "İlk yarı pazarı MS dönemiyle etiketlendiyse V3 tahmini üretmemeli.");

const genericFirstHalfResult = Engine.analyze(match, rows, [{
  name: "Maç Sonucu",
  market_key: "h2h_3_way",
  period: "IY",
  outcomes: [{name:"1"},{name:"X"},{name:"2"}]
}], Date.parse("2026-11-01T00:00:00Z"));
const genericFirstHalfMarket = genericFirstHalfResult.tabs.flatMap(tab => tab.markets)[0];
assert.equal(genericFirstHalfMarket.marketAudit.ruleKey, "h2h_3_way_h1");
assert.equal(genericFirstHalfMarket.marketAudit.valid, true);
const explicitFirstHalfResult = Engine.analyze(match, rows, [{
  name: "İlk Yarı Maç Sonucu",
  market_key: "h2h_3_way_h1",
  period: "IY",
  outcomes: [{name:"1"},{name:"X"},{name:"2"}]
}], Date.parse("2026-11-01T00:00:00Z"));
const explicitFirstHalfMarket = explicitFirstHalfResult.tabs.flatMap(tab => tab.markets)[0];
assert.deepEqual(
  genericFirstHalfMarket.outcomes.map(item => item.probability),
  explicitFirstHalfMarket.outcomes.map(item => item.probability),
  "Genel anahtar + açık IY dönemi, açık ilk yarı pazarının olasılıklarını üretmeli."
);




// Turkish Üst/Alt normalization must preserve the direction of total-stat markets.
// Venue preference must count usable stat pairs, not fixtures with missing stats.
const venueFallbackRows = [
  ...rows.filter(row => row.home === "Alpha").map(row => ({
    ...row, home_shots: null, away_shots: null, home_fouls: null, away_fouls: null
  })),
  ...rows.filter(row => row.away === "Beta").map(row => ({
    ...row, home_shots: null, away_shots: null, home_fouls: null, away_fouls: null
  })),
  ...Array.from({ length: 4 }, (_, i) => ({
    date: `2026-09-${String(i + 1).padStart(2, "0")}`,
    home: "RivalA" + i, away: "Alpha",
    ft_home: 1, ft_away: 1, ht_home: 0, ht_away: 0, sh_home: 1, sh_away: 1,
    home_shots: 10, away_shots: 15, home_fouls: 12, away_fouls: 11
  })),
  ...Array.from({ length: 4 }, (_, i) => ({
    date: `2026-09-${String(i + 1).padStart(2, "0")}`,
    home: "Beta", away: "RivalB" + i,
    ft_home: 1, ft_away: 1, ht_home: 0, ht_away: 0, sh_home: 1, sh_away: 1,
    home_shots: 14, away_shots: 10, home_fouls: 13, away_fouls: 12
  }))
];
const venueFallbackResult = Engine.analyze(match, venueFallbackRows, [
  { name: "Toplam Şut", market_key: "alternate_totals_shots", point: 20.5,
    outcomes: [{ name: "Üst 20.5" }, { name: "Alt 20.5" }] },
  { name: "Toplam Faul", market_key: "alternate_totals_fouls", point: 24.5,
    outcomes: [{ name: "Üst 24.5" }, { name: "Alt 24.5" }] }
]);
const venueFallbackMarkets = venueFallbackResult.tabs.flatMap(tab => tab.markets);
assert.ok(venueFallbackMarkets.every(market => market.outcomes.every(outcome => outcome.probability !== null)),
  "Eksik ev/deplasman istatistikleri, takımın diğer sahadaki geçerli kayıtlarından geri dönüş yapmalı.");

const directionResult = Engine.analyze(match, rows, [
  { name: "Toplam Şut", market_key: "alternate_totals_shots", point: 20.5,
    outcomes: [{ name: "Üst 20.5" }, { name: "Alt 20.5" }] },
  { name: "Toplam Faul", market_key: "alternate_totals_fouls", point: 24.5,
    outcomes: [{ name: "Üst 24.5" }, { name: "Alt 24.5" }] }
]);
const directionMarkets = directionResult.tabs.flatMap(tab => tab.markets);
const shotsDirection = directionMarkets.find(m => m.marketKey === "alternate_totals_shots");
const foulsDirection = directionMarkets.find(m => m.marketKey === "alternate_totals_fouls");
assert.ok(shotsDirection.outcomes[0].probability > shotsDirection.outcomes[1].probability,
  "Yüksek toplam şut ortalamasında Üst olasılığı Alt olasılığından yüksek olmalı: " +
  JSON.stringify(shotsDirection.outcomes));
assert.ok(shotsDirection.outcomes[0].probability > 50,
  "Şut tahmini 8 değerinde kırpılmamalı; 20.5 üst olasılığı yüksek toplam şut verisinde %50'yi geçmeli.");
assert.ok(foulsDirection.outcomes[1].probability > foulsDirection.outcomes[0].probability,
  "Düşük toplam faul ortalamasında Alt olasılığı Üst olasılığından yüksek olmalı.");
assert.equal(result.version, "3.0.0");
assert.equal(result.tabs.length, 9);
assert.equal(result.historyMatches, 17, "Aynı gün maç öncesi biten kayıt dahil edilmeli, maçtan sonra biten kayıt dışarıda kalmalı.");
const reversedResult = Engine.analyze(match, [...rows].reverse(), markets, Date.parse("2026-11-01T00:00:00Z"));
const flattenProbabilities = value => value.tabs.flatMap(tab => tab.markets)
  .map(market => [market.marketKey, ...market.outcomes.map(outcome => outcome.probability)]);
assert.deepEqual(flattenProbabilities(reversedResult), flattenProbabilities(result),
  "Geçmiş maçların geliş sırası tahmin olasılıklarını değiştirmemeli; en yeni maçlar tutarlı biçimde daha fazla ağırlık almalı.");
assert.equal(result.marketCount, 22);
const byTab = Object.fromEntries(result.tabs.map(tab => [tab.name, tab.markets]));
assert.equal(byTab["Taraf"].length, 2);
assert.equal(byTab["Alt Üst"].length, 2);
assert.equal(byTab["Goller"].length, 6);
assert.equal(byTab["Korner/Kart"].length, 7, "Korner, kart ve şut istatistik pazarları aynı analiz sekmesinde toplanmalı.");
assert.ok(byTab["Korner/Kart"].find(m => m.marketKey === "alternate_totals_cards").outcomes.every(o => o.probability !== null),
  "Toplam kart olasılığı sarı ve kırmızı kart bileşenlerinden hesaplanmalı.");
assert.ok(byTab["Korner/Kart"].find(m => m.marketKey === "first_half_corners").outcomes.every(o => o.probability !== null),
  "İlk yarı korner pazarı ilk yarı istatistiklerini kullanmalı.");
assert.ok(byTab["Korner/Kart"].find(m => m.marketKey === "shots_on_target").outcomes.every(o => o.probability !== null),
  "İsabetli şut pazarı toplam şutla karıştırılmamalı.");

// Her pazarın örnek sayısı yalnızca kendi istatistik alanının kapsamasını izlemeli.
const sparseStatsRows = rows.filter(row => !row.kickoff).map((row, index) => {
  const copy = { ...row };
  if (index % 4 === 0 || index % 4 === 1) {
    copy.home_target = null;
    copy.away_target = null;
    copy.home_red = null;
    copy.away_red = null;
  }
  return copy;
});
const sparseStatsMarkets = [
  { name: "Toplam Şut", market_key: "alternate_totals_shots", point: 20.5,
    outcomes: [{ name: "Üst 20.5" }, { name: "Alt 20.5" }] },
  { name: "İsabetli Şut", market_key: "shots_on_target", point: 7.5,
    outcomes: [{ name: "Üst 7.5" }, { name: "Alt 7.5" }] },
  { name: "Sarı Kart", market_key: "alternate_totals_yellow_cards", point: 3.5,
    outcomes: [{ name: "Üst 3.5" }, { name: "Alt 3.5" }] },
  { name: "Kırmızı Kart", market_key: "alternate_totals_red_cards", point: 0.5,
    outcomes: [{ name: "Üst 0.5" }, { name: "Alt 0.5" }] }
];
const sparseStatsResult = Engine.analyze(match, sparseStatsRows, sparseStatsMarkets);
const sparseStatsOut = sparseStatsResult.tabs.flatMap(tab => tab.markets);
assert.equal(sparseStatsOut.find(m => m.marketKey === "alternate_totals_shots").samples, 8,
  "Toplam şut örnek sayısı kendi veri kapsamasını kullanmalı.");
assert.equal(sparseStatsOut.find(m => m.marketKey === "shots_on_target").samples, 4,
  "İsabetli şut örnek sayısı yalnızca isabetli şut kaydı olan maçları saymalı.");
assert.equal(sparseStatsOut.find(m => m.marketKey === "alternate_totals_yellow_cards").samples, 8,
  "Sarı kart örnek sayısı kırmızı kart verisine bağlı olmamalı.");
assert.equal(sparseStatsOut.find(m => m.marketKey === "alternate_totals_red_cards").samples, 4,
  "Kırmızı kart örnek sayısı sarı kart verisine veya tam maç geçmişine bağlanmamalı.");
assert.ok(byTab["Korner/Kart"].find(m => m.marketKey === "alternate_totals_yellow_cards").outcomes.every(o => o.probability !== null));
assert.ok(byTab["Korner/Kart"].find(m => m.marketKey === "alternate_totals_red_cards").outcomes.every(o => o.probability === null),
  "20 doğrulanmış kırmızı kart örneği yoksa model tahmin üretmemeli.");
const firstCornerP = byTab["Korner/Kart"].find(m => m.marketKey === "first_half_corners").outcomes[0].probability;
const secondCornerP = byTab["Korner/Kart"].find(m => m.marketKey === "second_half_corners").outcomes[0].probability;
assert.notEqual(firstCornerP, secondCornerP, "İlk ve ikinci yarı kornerleri aynı tam maç verisine bağlanmamalı.");
assert.equal(byTab["Takım"].length, 1);
assert.equal(byTab["Oyuncu/Özel"].length, 1);
assert.equal(byTab["Yeni"].length, 1);
assert.equal(byTab["Genel"].length, 1);
assert.equal(byTab["Skor"].length, 1);

const unknownMarket = byTab["Yeni"][0];
assert.equal(unknownMarket.marketAudit.valid, false);
assert.ok(unknownMarket.outcomes.every(outcome => outcome.probability === null),
  "Tanımlanmamış sağlayıcı pazarı için model olasılığı üretilmemeli.");
assert.equal(byTab["Goller"].find(m => m.marketKey === "first_half_result_btts").marketAudit.valid, true,
  "Türkçe ilk yarı sonucu + KG pazarı denetimden geçmeli.");

// Turkish provider market names may be recognized without a canonical provider key.
const localizedCombo = Engine.analyze(match, rows, [{
  name: "İlk Yarı Sonucu ve Karşılıklı Gol", market_key: "provider_custom_combo",
  outcomes: ["1 Var", "1 Yok", "X Var", "X Yok", "2 Var", "2 Yok"].map(name => ({ name }))
}]);
const localizedComboMarket = localizedCombo.tabs.flatMap(tab => tab.markets)[0];
assert.equal(localizedComboMarket.outcomes.length, 6);
assert.ok(localizedComboMarket.outcomes.every(outcome => outcome.probability !== null),
  "Türkçe İY sonucu + KG pazarı, genel KG dalında kaybolmadan birleşik olasılık üretmeli.");
assert.ok(Math.abs(localizedComboMarket.outcomes.reduce((sum, outcome) => sum + outcome.probability, 0) - 100) < 0.1,
  "Türkçe İY sonucu + KG altı seçeneği yüzde 100'e tamamlanmalı.");

for (const key of ["btts_h1", "both_halves_btts", "first_half_result_btts", "halftime_fulltime", "first_half_home_goal", "first_half_away_goal", "total_goals_6_plus"]) {
  const market = result.tabs.flatMap(tab => tab.markets).find(item => item.marketKey === key);
  assert.ok(market, "missing market " + key);
  assert.ok(market.outcomes.some(outcome => outcome.probability !== null), "no V3 probabilities for " + key);
  if (key === "total_goals_6_plus") {
    assert.ok(market.outcomes.every(outcome => outcome.probability !== null),
      "+6 gol pazarı, çizgi değeri olmadan da 6 veya daha fazla gol olasılığını hesaplamalı.");
    assert.ok(market.outcomes.every(outcome => outcome.probability > 0 && outcome.probability < 100));
  }
}
for (const market of result.tabs.flatMap(tab => tab.markets)) {
  for (const outcome of market.outcomes) {
    assert.ok(outcome.probability === null || (outcome.probability >= 0 && outcome.probability <= 100));
  }
}
assert.equal(byTab["Taraf"][0].outcomes.filter(x => x.probability !== null).length, 3);
const allMarkets = result.tabs.flatMap(tab => tab.markets);
const sumFor = key => allMarkets.find(item => item.marketKey === key).outcomes.reduce((sum, item) => sum + item.probability, 0);
assert.ok(Math.abs(sumFor("halftime_fulltime") - 100) < 0.1);

// İY/MS güven skoru, tam maç verisi yerine ilk ve ikinci yarıların zayıf örneklemine dayanmalı.
const sparseHalfRows = rows.filter(row => !row.kickoff).map((row, index) => {
  const copy = { ...row };
  if (index % 4 === 0 || index % 4 === 1) {
    copy.ht_home = null;
    copy.ht_away = null;
    copy.sh_home = null;
    copy.sh_away = null;
  }
  return copy;
});
const sparseHalfResult = Engine.analyze(match, sparseHalfRows, [{
  name: "İlk Yarı / Maç Sonucu", market_key: "halftime_fulltime",
  outcomes: ["1/1", "1/X", "1/2", "X/1", "X/X", "X/2", "2/1", "2/X", "2/2"].map(name => ({ name }))
}]);
const sparseHalfMarket = sparseHalfResult.tabs.flatMap(tab => tab.markets)[0];
assert.equal(sparseHalfMarket.samples, 4,
  "İY/MS örnek sayısı ilk ve ikinci yarıların ortak en düşük kapsamasını kullanmalı.");
assert.ok(sparseHalfMarket.outcomes.every(outcome => outcome.probability !== null),
  "İY/MS dokuz kombinasyonunun her biri iki yarı verisi bulunduğunda hesaplanmalı.");
assert.ok(Math.abs(sparseHalfMarket.outcomes.reduce((sum, outcome) => sum + outcome.probability, 0) - 100) < 0.1,
  "İY/MS dokuz kombinasyonu yüzde 100'e tamamlanmalı.");
assert.ok(Math.abs(sumFor("first_half_result_btts") - 100) < 0.1);
assert.ok(Math.abs(sumFor("both_halves_btts") - 100) < 0.1);
assert.ok(Math.abs(sumFor("correct_score_h1") - 100) < 0.1);
const firstHalfScoreMarket = allMarkets.find(market => market.marketKey === "correct_score_h1");
assert.ok(firstHalfScoreMarket.outcomes.every(outcome => outcome.probability !== null),
  "İlk yarı Diğer seçeneği, listelenmeyen skorların toplam olasılığını hesaplamalı.");

// Skorları eksik olsa da takım/lig istatistikleri bulunan arşiv maçları
// korner, kart ve şut tahminlerine katkı vermeli; gol tahminine katkı vermemeli.
const statOnlyRows = rows.filter(row => !row.kickoff).map(row => ({
  ...row, ft_home: null, ft_away: null, ht_home: null, ht_away: null,
  sh_home: null, sh_away: null
}));
const statOnlyResult = Engine.analyze(match, statOnlyRows, [
  { name: "Toplam Korner", market_key: "alternate_totals_corners", point: 9.5,
    outcomes: [{ name: "Üst 9.5" }, { name: "Alt 9.5" }] },
  { name: "Toplam Gol", market_key: "totals", point: 2.5,
    outcomes: [{ name: "Üst 2.5" }, { name: "Alt 2.5" }] }
]);
assert.equal(statOnlyResult.historyMatches, statOnlyRows.length,
  "Skoru eksik istatistik kayıtları V3 geçmişinden atılmamalı.");
const statOnlyMarkets = statOnlyResult.tabs.flatMap(tab => tab.markets);
assert.ok(statOnlyMarkets.find(m => m.marketKey === "alternate_totals_corners")
  .outcomes.every(outcome => outcome.probability !== null),
  "Skoru eksik ama korner istatistiği bulunan kayıtlar korner tahminini beslemeli.");
assert.ok(statOnlyMarkets.find(m => m.marketKey === "totals")
  .outcomes.every(outcome => outcome.probability === null),
  "Skor verisi olmayan kayıtlarla gol tahmini üretilmemeli.");

const noHistory = Engine.analyze(match, [], [{ name: "Her İki Yarı KG", market_key: "both_halves_btts", outcomes: [
  { name: "Var" }, { name: "Yok" }
]}]);
assert.equal(noHistory.status, "insufficient_data");
assert.equal(noHistory.tabs.flatMap(tab => tab.markets)[0].outcomes[0].probability, null);
assert.equal(noHistory.tabs.flatMap(tab => tab.markets)[0].outcomes[1].probability, null);
const valueMarket = {
  name: "Maç Sonucu",
  market_key: "h2h_3_way",
  updatedAt: "2026-11-01T17:30:00Z",
  outcomes: [
    { name: "Ev Sahibi", odds: 20 },
    { name: "Beraberlik", odds: 1.2 },
    { name: "Deplasman", odds: 1.2 }
  ]
};
const valueResult = Engine.analyze(
  match,
  rows,
  [valueMarket],
  Date.parse("2026-11-01T18:00:00Z"),
  {
    minEdgePct: 0,
    minExpectedValuePct: 0,
    minOdds: 1.01,
    maxOdds: 20,
    minModelProbability: 0.01,
    maxModelProbability: 0.99,
    minSamplesForFullWeight: 1,
    maxModelWeight: 0.95,
    minConfidence: 0
  }
);
const valueOutcomes = valueResult.tabs.flatMap(tab => tab.markets)[0].outcomes;
assert.ok(valueOutcomes.every(item => item.marketProbability !== null),
  "Tam oran setinde marjı temizlenmiş piyasa olasılıkları hesaplanmalı.");
assert.ok(Math.abs(valueOutcomes.reduce((sum, item) => sum + item.marketProbability, 0) - 100) < 0.1,
  "Marjı temizlenmiş olasılıklar yüzde 100'e tamamlanmalı.");
assert.ok(valueOutcomes.find(item => item.selection === "Ev Sahibi").actionable,
  "Eşikler karşılandığında V3 değer adayı üretebilmeli.");
assert.equal(Engine.DECISION_DEFAULTS.minEdgePct, 2.5);
assert.equal(Engine.DECISION_DEFAULTS.minExpectedValuePct, 2);

const semanticCombo = {
  name: "İlk Yarı / Maç Sonucu",
  market_key: "halftime_fulltime",
  outcomes: [
    "Ev Sahibi / Ev Sahibi", "Ev Sahibi / Beraberlik", "Ev Sahibi / Deplasman",
    "Beraberlik / Ev Sahibi", "Beraberlik / Beraberlik", "Beraberlik / Deplasman",
    "Deplasman / Ev Sahibi", "Deplasman / Beraberlik", "Deplasman / Deplasman"
  ].map(name => ({ name }))
};
const semanticComboResult = Engine.analyze(match, rows, [semanticCombo], Date.parse("2026-11-01T18:00:00Z"));
const semanticComboOutcomes = semanticComboResult.tabs.flatMap(tab => tab.markets)[0].outcomes;
assert.ok(semanticComboOutcomes.every(item => item.probability !== null),
  "İY/MS takım adı ve beraberlik ifadeleri ortak bahis sözlüğüyle anlaşılmalı.");
assert.ok(Math.abs(semanticComboOutcomes.reduce((sum, item) => sum + item.probability, 0) - 100) < 0.1,
  "Takım adıyla yazılan dokuz İY/MS seçeneğinin olasılıkları yüzde 100 olmalı.");

const semanticFirstHalfCombo = {
  name: "İlk Yarı Sonucu ve Karşılıklı Gol",
  market_key: "first_half_result_btts",
  outcomes: [
    "Ev Sahibi ve Var", "Ev Sahibi ve Yok",
    "Beraberlik ve Var", "Beraberlik ve Yok",
    "Deplasman ve Var", "Deplasman ve Yok"
  ].map(name => ({ name }))
};
const semanticFirstHalfResult = Engine.analyze(match, rows, [semanticFirstHalfCombo], Date.parse("2026-11-01T18:00:00Z"));
const semanticFirstHalfOutcomes = semanticFirstHalfResult.tabs.flatMap(tab => tab.markets)[0].outcomes;
assert.ok(semanticFirstHalfOutcomes.every(item => item.probability !== null),
  "İlk yarı sonucu + KG seçenekleri ortak sözlükle anlamlandırılmalı.");
assert.ok(Math.abs(semanticFirstHalfOutcomes.reduce((sum, item) => sum + item.probability, 0) - 100) < 0.1);

// Red-card and full-match corner estimates must be pulled toward same-league
// historical event frequencies when the history is sufficiently large.
const calibrationSourceRows = rows.filter(row => !row.kickoff);
const highEventRows = Array.from({ length: 24 }, (_, index) => ({
  ...calibrationSourceRows[index % calibrationSourceRows.length],
  date: `2026-10-${String(index + 1).padStart(2, "0")}`,
  home_red: 1, away_red: 0,
  home_corners: 8, away_corners: 8
}));
const calibratedResult = Engine.analyze(match, highEventRows, [
  { name: "Kırmızı Kart", market_key: "alternate_totals_red_cards", point: 0.5,
    outcomes: [{ name: "Üst 0.5" }, { name: "Alt 0.5" }] },
  { name: "Toplam Korner", market_key: "alternate_totals_corners", point: 9.5,
    outcomes: [{ name: "Üst 9.5" }, { name: "Alt 9.5" }] }
]);
const calibratedMarkets = calibratedResult.tabs.flatMap(tab => tab.markets);
const redOver = calibratedMarkets.find(item => item.marketKey === "alternate_totals_red_cards").outcomes[0].probability;
const cornersOver = calibratedMarkets.find(item => item.marketKey === "alternate_totals_corners").outcomes[0].probability;
assert.ok(redOver > 75, "Kırmızı kart olasılığı yeterli geçmişteki yüksek lig olay sıklığına doğru kalibre edilmeli: " + redOver);
assert.ok(redOver > 99.9, "Yeterli kırmızı kart örneğinde tahmin ligdeki ampirik oranla eşleşmeli: " + redOver);
const insufficientRedHistory = Engine.eventProbability(
  {name:"Toplam Kırmızı Kart",market_key:"alternate_totals_red_cards",point:0.5},
  {name:"Üst 0.5"},
  Engine.buildContext(match, highEventRows.slice(0,19))
);
assert.equal(insufficientRedHistory,null,
  "20'den az doğrulanmış kırmızı kart geçmişinde tahmin üretilmemeli.");

const lowEventRows = highEventRows.map((row, index) => ({
  ...row,
  home_red: index < 6 ? 1 : 0,
  away_red: 0
}));
const lowEventResult = Engine.analyze(match, lowEventRows, [{
  name: "Kırmızı Kart", market_key: "alternate_totals_red_cards", point: 0.5,
  outcomes: [{ name: "Üst 0.5" }, { name: "Alt 0.5" }]
}]);
const lowEventOver = lowEventResult.tabs.flatMap(tab => tab.markets)[0].outcomes[0].probability;
assert.ok(Math.abs(lowEventOver - 25) < 0.1,
  "Kırmızı kart tahmini yeterli geçmişte ligdeki gerçekleşen oranı esas almalı: " + lowEventOver);

assert.ok(cornersOver > 70, "Toplam korner olasılığı yeterli geçmişteki yüksek lig üst oranına doğru kalibre edilmeli.");
for (const market of calibratedMarkets) {
  assert.ok(Math.abs(market.outcomes.reduce((sum, outcome) => sum + outcome.probability, 0) - 100) < 0.1,
    "Kalibrasyon sonrası iki sonuçlu pazarların olasılıkları yüzde 100 kalmalı.");
}



// Draw-no-bet outcomes are conditional on a decisive result; a draw is refunded.
const dnbContext=Engine.buildContext(match,rows);
const dnbHome=Engine.eventProbability(
  {name:"Beraberlikte İade",market_key:"draw_no_bet"},
  {name:"Ev Sahibi"},
  dnbContext
);
const dnbAway=Engine.eventProbability(
  {name:"Beraberlikte İade",market_key:"draw_no_bet"},
  {name:"Deplasman"},
  dnbContext
);
assert.ok(dnbHome!==null&&dnbAway!==null);
assert.ok(Math.abs(dnbHome+dnbAway-1)<1e-9,"DNB home/away probabilities must sum to 100% excluding refunded draws.");

// Unknown provider markets and unknown selection labels must never receive
// a probability from generic fallback heuristics.
assert.equal(Engine.eventProbability(
  { name: "Mystery Provider Market", market_key: "bsd_unmapped_market" },
  { name: "Over" },
  { match }
), null);
assert.equal(Engine.eventProbability(
  { name: "Maç Sonucu", market_key: "h2h_3_way" },
  { name: "Home or maybe draw" },
  { match }
), null);

console.log("V3 engine tests passed");
