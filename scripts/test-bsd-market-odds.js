"use strict";
const assert = require("node:assert/strict");
const { normalizeMarket, toBookmakers, getAllPaginatedRows, isExpectedPendingFailure, annotateBsdFailure, filterBsdFailures } = require("./bsd-market-odds.js");
const BetRules = require("./bet-market-rules.js");
const match = { home: "Inter", away: "Milan" };

const cases = [
  [{ market: "Over/Under", line: 2.5, outcome: "Over", price: 1.8 }, "Üst"],
  [{ market: "Over/Under", line: 2.5, outcome: "Under", price: 2.0 }, "Alt"],
  [{ market: "Both Teams To Score", outcome: "Yes", price: 1.7 }, "Var"],
  [{ market: "Both Teams To Score", outcome: "No", price: 2.1 }, "Yok"],
  [{ market: "Risultato finale", outcome: "Pareggio", price: 3.2 }, "Beraberlik"],
  [{ market: "1X2", outcome: "Casa", price: 1.9 }, "Inter"],
  [{ market: "1X2", outcome: "Ospite", price: 4.1 }, "Milan"],
  [{ market: "Over/Under", period: "Primo tempo", line: 1.5, outcome: "Over", price: 1.9 }, "Üst"],
  [{ market: "Half Time Full Time", outcome: "Home/Draw", price: 8.0 }, "1/X"],
  [{ market: "Half Time Full Time", outcome: "Draw/Away", price: 9.0 }, "X/2"]
];
for (const [row, expected] of cases) {
  const normalized = normalizeMarket(row, match);
  assert.ok(normalized, "Pazar tanınmalı: " + JSON.stringify(row));
  assert.equal(normalized.name, expected, "Türkçe karşılık: " + JSON.stringify(row));
}
const expandedCases = [
  [{ market: "1X2", period: "First Half", outcome: "Home", price: 2.1 }, "Inter", "h2h_3_way_h1"],
  [{ market: "1X2", period: "Second Half", outcome: "Away", price: 3.1 }, "Milan", "h2h_3_way_h2"],
  [{ market: "Draw No Bet", outcome: "Home", price: 1.6 }, "Inter", "draw_no_bet"],
  [{ market: "Clean Sheet", outcome: "Away", price: 2.8 }, "Milan", "clean_sheet"],
  [{ market: "Win To Nil", outcome: "Home", price: 2.4 }, "Inter", "win_to_nil"],
  [{ market: "Over/Under 15", period: "First Half", outcome: "Over", price: 1.9 }, "Üst", "alternate_totals_h1"],
  [{ market: "Total Corners", line: 9.5, outcome: "Under", price: 1.9 }, "Alt", "alternate_totals_corners"],
  [{ market: "Total Cards", line: 3.5, outcome: "Over", price: 1.85 }, "Üst", "alternate_totals_cards"],
  [{ market: "Maç Sonucu", outcome: "Home", price: 1.9 }, "Inter", "h2h_3_way"],
  [{ market: "Çifte Şans", outcome: "1X", price: 1.3 }, "1X", "double_chance"],
  [{ market: "Karşılıklı Gol", outcome: "Var", price: 1.7 }, "Var", "btts"],
  [{ market: "İlk Yarı Karşılıklı Gol", outcome: "Yok", price: 1.8 }, "Yok", "btts_h1"],
  [{ market: "Her İki Yarı Karşılıklı Gol", outcome: "Var/Var", price: 3.2 }, "Var/Var", "both_halves_btts"],
  [{ market: "İlk Yarı Sonucu ve Karşılıklı Gol", outcome: "İY 2 ve VAR", price: 4.5 }, "İY 2 ve VAR", "first_half_result_btts"],
  [{ market: "İY/MS", outcome: "Home/Draw", price: 8.0 }, "1/X", "halftime_fulltime"],
  [{ market: "Toplam Sarı Kart", line: 3.5, outcome: "Over", price: 1.9 }, "Üst", "alternate_totals_yellow_cards"],
  [{ market: "Toplam İsabetli Şut", line: 7.5, outcome: "Under", price: 1.9 }, "Alt", "alternate_totals_shots_on_target"],
  [{ market: "Toplam Taç Atışı", line: 34.5, outcome: "Over", price: 1.9 }, "Üst", "alternate_totals_throw_ins"],
  [{ market: "Toplam Aut Atışı", line: 14.5, outcome: "Under", price: 1.9 }, "Alt", "alternate_totals_goal_kicks"],
  [{ market: "İlk Yarı Doğru Skor", outcome: "1-0", price: 6.5 }, "1-0", "correct_score_h1"],
  [{ market: "Ev Sahibi Toplam Gol", line: 1.5, outcome: "Over", price: 1.9 }, "Üst", "home_team_total_goals"],
  [{ market: "Deplasman Toplam Gol", line: 0.5, outcome: "Under", price: 1.9 }, "Alt", "away_team_total_goals"],
  [{ market: "İlk Yarı Toplam Gol", line: 0.5, outcome: "Over", price: 1.8 }, "Üst", "alternate_totals_h1"],
  [{ market: "İkinci Yarı Toplam Gol", line: 1.5, outcome: "Under", price: 1.8 }, "Alt", "alternate_totals_h2"],
  [{ market: "İlk Yarı Ev Sahibi Gol Var/Yok", outcome: "Yes", price: 1.8 }, "Var", "first_half_home_goal"],
  [{ market: "Toplam Kaleci Kurtarışı", line: 5.5, outcome: "Over", price: 1.8 }, "Üst", "alternate_totals_saves"]
];
for (const [row, expectedName, expectedKey] of expandedCases) {
  const normalized = normalizeMarket(row, match);
  assert.ok(normalized, "Yeni pazar tanınmalı: " + JSON.stringify(row));
  assert.equal(normalized.name, expectedName);
  assert.equal(normalized.key, expectedKey);
}

const encodedGoalLines = [
  ["over_under_05", 0.5],
  ["over_under_15", 1.5],
  ["over_under_25", 2.5],
  ["over_under_35", 3.5],
  ["over_under_105", 10.5]
];
for (const [market, expectedLine] of encodedGoalLines) {
  const normalized = normalizeMarket({ market, outcome: "Over", price: 1.9 }, match);
  assert.equal(normalized.point, expectedLine,
    "BSD kodlanmış gol çizgisi doğru ondalık değere çevrilmeli: " + market);
}

// Every parser key must resolve to a semantic rule, except deliberately unsupported
// markets whose names are preserved but must not be guessed by the prediction engine.
for (const [row, , expectedKey] of expandedCases) {
  const normalized = normalizeMarket(row, match);
  const rule = BetRules.identifyMarket({ key: normalized.key, name: normalized.marketName });
  if (["clean_sheet", "win_to_nil"].includes(expectedKey)) {
    assert.equal(rule, null, "Belirsiz özel pazar otomatik eşlenmemeli: " + expectedKey);
  } else {
    assert.ok(rule, "Ayrıştırıcı anahtarı anlam sözlüğünde tanımlı olmalı: " + expectedKey);
  }
}

const zeroDrawHtft = normalizeMarket({market:"Half Time Full Time",outcome:"Home/0"},match);
assert.equal(zeroDrawHtft.name,"1/X","HT/FT provider draw code zero must normalize to X.");
const zeroDrawResult = normalizeMarket({market:"1X2",outcome:"0"},match);
assert.equal(zeroDrawResult.name,"Beraberlik","Three-way provider draw code zero must normalize to draw.");

const converted = toBookmakers([
  { market: "Over/Under", line: 2.5, outcome: "Más de", price: 1.85 },
  { market: "Over/Under", line: 2.5, outcome: "Menos de", price: 1.95 },
  { market: "Both Teams To Score", outcome: "Sí", price: 1.75 },
  { market: "Both Teams To Score", outcome: "No", price: 2.05 }
], match);
assert.equal(converted[0].markets[0].sourceProvider, "BSD");
assert.equal(converted[0].markets[0].outcomes[0].sourceProvider, "BSD");
const outcomes = converted[0].markets.flatMap(m => m.outcomes.map(o => o.name));
assert.ok(outcomes.includes("Üst"));
assert.ok(outcomes.includes("Alt"));
assert.ok(outcomes.includes("Var"));
assert.ok(outcomes.includes("Yok"));

const periodSeparated = toBookmakers([
  { market: "Over/Under", period: "First Half", line: 1.5, outcome: "Over", price: 1.9, market_id: 101 },
  { market: "Over/Under", period: "Full Time", line: 1.5, outcome: "Over", price: 1.8, market_id: 102 }
], match)[0].markets;
assert.equal(periodSeparated.length, 2, "İlk yarı ve maç geneli aynı çizgi olsa bile ayrı pazarlar olarak korunmalı.");
assert.notEqual(periodSeparated[0].period, periodSeparated[1].period,
  "Birleştirilen pazarlar kendi dönem bilgisini korumalı.");
assert.notEqual(periodSeparated[0].providerMarketId, periodSeparated[1].providerMarketId,
  "Farklı dönemlerdeki sağlayıcı pazar kimlikleri birbirine karışmamalı.");

const unknownMarket = normalizeMarket(
  { market: "Player Shots On Target", outcome: "Over", line: 1.5, price: 1.95 },
  match
);
assert.ok(unknownMarket, "API'nin yeni pazar türleri elenmemeli");
assert.equal(unknownMarket.marketName, "Player Shots On Target");
assert.equal(unknownMarket.name, "Üst");
assert.ok(
  toBookmakers([{ market: "Player Shots On Target", outcome: "Over", line: 1.5, price: 1.95 }], match)[0]
    .markets.some(market => market.name === "Player Shots On Target"),
  "Bilinmeyen pazar adı veri hattında korunmalı."
);

const unknownTranslations = [
  [{ market: "Player Shots On Target", outcome: "Oltre", line: 1.5, price: 1.95 }, "Üst"],
  [{ market: "Player Shots On Target", outcome: "Sotto", line: 1.5, price: 1.95 }, "Alt"],
  [{ market: "Player To Score", outcome: "Sí", price: 1.95 }, "Var"],
  [{ market: "Player To Score", outcome: "No", price: 1.95 }, "Yok"]
];
for (const [row, expected] of unknownTranslations) {
  assert.equal(normalizeMarket(row, match).name, expected,
    "Bilinmeyen pazarda da seçim Türkçeleştirilmeli: " + JSON.stringify(row));
}

const unpriced = normalizeMarket(
  { market: "Player Shots On Target", outcome: "Over", line: 1.5 },
  match
);
assert.ok(unpriced, "Oranı henüz olmayan API seçeneği korunmalı");
assert.equal(unpriced.price, null);
const unpricedMarkets = toBookmakers([
  { market: "Player Shots On Target", outcome: "Over", line: 1.5 }
], match);
assert.equal(unpricedMarkets[0].markets[0].outcomes[0].price, null);

const unopenedOdds = {
  eventId: "pending-1",
  error: "BSD henüz bu maç için oran yayımlamadı.",
  attemptedAt: "2026-12-04T00:00:00.000Z"
};
assert.equal(isExpectedPendingFailure(unopenedOdds), true);
assert.deepEqual(annotateBsdFailure(unopenedOdds), unopenedOdds,
  "Oranı henüz açılmamış maç sağlayıcı arızası olarak işaretlenmemeli.");

const apiFailure = annotateBsdFailure({
  eventId: "failed-1",
  error: "HTTP 502 Bad Gateway",
  attemptedAt: "2026-12-04T00:00:00.000Z"
});
assert.equal(apiFailure.sourceProvider, "BSD",
  "Gerçek BSD istek hataları sağlayıcı kimliği taşımalı.");

const filteredFailures = filterBsdFailures([
  apiFailure,
  { sourceProvider: "iddaa", eventId: "iddaa-1", error: "IDDAA error" },
  { eventId: "legacy-bsd", error: "Eski BSD hata kaydı" }
]);
assert.deepEqual(filteredFailures.map(row => row.eventId), ["failed-1", "legacy-bsd"],
  "BSD önceki hata haritasına başka sağlayıcıların hatalarını almamalı.");

async function testPagination() {
  const requestedOffsets = [];
  const result = await getAllPaginatedRows(async (offset, limit) => {
    requestedOffsets.push({ offset, limit });
    const start = offset;
    const end = Math.min(offset + limit, 450);
    const rows = Array.from({ length: end - start }, (_, i) => ({ id: start + i }));
    return {
      data: {
        count: 450,
        next: end < 450 ? "https://provider.test/odds/?offset=" + end : null,
        results: rows
      },
      quota: { remaining: 90 - requestedOffsets.length }
    };
  });
  assert.equal(result.rows.length, 450, "Tüm sayfalardaki seçenekler alınmalı.");
  assert.equal(result.pages, 3);
  assert.deepEqual(requestedOffsets.map(x => x.offset), [0, 200, 400]);
  assert.ok(requestedOffsets.every(x => x.limit === 200));
  assert.equal(result.rows[449].id, 449);
}
testPagination().then(() => {
  console.log("BAŞARILI: Çok dilli, bilinmeyen, oransız ve sayfalanmış BSD seçenekleri kayıpsız alındı.");
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
