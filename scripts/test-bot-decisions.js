
const assert = require("node:assert/strict");
const Bot = require("./bot-decisions.js");
const BetRules = require("./bet-market-rules.js");

console.log("Tahminsel bot testleri başladı.");

const fresh = new Date().toISOString();

// İY/MS 1/2, 2/1, 1/X ve 2/X sonuçları KG Var'ı zorunlu kılar.
// Oranlar KG Yok'u öne çıkarsa bile çelişkili seçim ekrana verilmemeli.
const consistencyOutcomes = ["1/1","1/X","1/2","X/1","X/X","X/2","2/1","2/X","2/2"]
  .map(name => ({name, odds:name==="1/2"?1.10:40}));
const contradictory = Bot.analyzeMarkets([
  {
    category:"İY/MS", name:"İY/MS", market_key:"halftime_fulltime",
    source_market_key:"halftime_fulltime", marketOddsFallback:true,
    updatedAt:fresh, outcomeCount:9, samples:0, bookmaker:"Test",
    outcomes:consistencyOutcomes
  },
  {
    category:"KG", name:"Karşılıklı Gol", market_key:"btts",
    source_market_key:"btts", marketOddsFallback:true,
    updatedAt:fresh, outcomeCount:2, samples:0, bookmaker:"Test",
    outcomes:[{name:"Var",odds:4},{name:"Yok",odds:1.10}]
  }
]);
const contradictoryBtts = contradictory.find(item => item.market_key === "btts");
assert.equal(contradictoryBtts?.pick ?? null, null,
  "İY/MS 1/2 ile KG Yok aynı anda önerilmemeli.");
assert.match(contradictoryBtts.reason,/İY\/MS tahminiyle çelişiyor/);

// İY/MS X/X, KG Yok ile çelişmez; 0-0'dan da 1-1'den de oluşabilir.
const compatible = Bot.analyzeMarkets([
  {
    category:"İY/MS", name:"İY/MS", market_key:"halftime_fulltime",
    source_market_key:"halftime_fulltime", marketOddsFallback:true,
    updatedAt:fresh, outcomeCount:9, samples:0, bookmaker:"Test",
    outcomes:["1/1","1/X","1/2","X/1","X/X","X/2","2/1","2/X","2/2"]
      .map(name => ({name,odds:name==="X/X"?1.10:40}))
  },
  {
    category:"KG", name:"Karşılıklı Gol", market_key:"btts",
    source_market_key:"btts", marketOddsFallback:true,
    updatedAt:fresh, outcomeCount:2, samples:0, bookmaker:"Test",
    outcomes:[{name:"Var",odds:4},{name:"Yok",odds:1.10}]
  }
]);
assert.ok(compatible.find(item => item.market_key === "btts")?.pick,
  "İY/MS X/X ile KG Yok mümkün olduğundan engellenmemeli.");

// Sağlayıcı farklı pazar anahtarları kullansa da İY/MS–KG tutarlılığı korunmalı.
const aliasedContradiction = Bot.analyzeMarkets([
  {
    category:"İY/MS", name:"İY/MS", market_key:"ht_ft",
    source_market_key:"ht_ft", marketOddsFallback:true,
    updatedAt:fresh, outcomeCount:9, samples:0, bookmaker:"Test",
    outcomes:consistencyOutcomes
  },
  {
    category:"KG", name:"KG", market_key:"kg",
    source_market_key:"kg", marketOddsFallback:true,
    updatedAt:fresh, outcomeCount:2, samples:0, bookmaker:"Test",
    outcomes:[{name:"Var",odds:4},{name:"Yok",odds:1.10}]
  }
]);
assert.equal(aliasedContradiction.find(item => item.market_key === "kg")?.pick ?? null, null,
  "HT/FT ve KG sağlayıcı kısaltmalarıyla da çelişkili seçim engellenmeli.");

// Tam maç KG kontrolü, ilk yarı KG pazarına uygulanmamalı.
const halfMarketCompatibility = Bot.analyzeMarkets([
  {
    category:"İY/MS", name:"İY/MS", market_key:"halftime_fulltime",
    source_market_key:"halftime_fulltime", marketOddsFallback:true,
    updatedAt:fresh, outcomeCount:9, samples:0, bookmaker:"Test",
    outcomes:consistencyOutcomes
  },
  {
    category:"İlk Yarı KG", name:"İlk Yarı Karşılıklı Gol", market_key:"btts_h1",
    source_market_key:"btts_h1", marketOddsFallback:true,
    updatedAt:fresh, outcomeCount:2, samples:0, bookmaker:"Test",
    outcomes:[{name:"Var",odds:4},{name:"Yok",odds:1.10}]
  }
]);
assert.ok(halfMarketCompatibility.find(item => item.market_key === "btts_h1")?.pick,
  "Tam maç İY/MS sonucu ilk yarı KG pazarını yanlışlıkla engellememeli.");




const match = {
  leagueSlug: "eng.1",
  home: "Arsenal",
  away: "Manchester City"
};

function oddsData(key, outcomes, updatedAt = fresh) {
  return {
    results: [{
      league: "eng.1",
      match: "Arsenal - Manchester City",
      bookmakers: [{
        name: "Test Bookmaker",
        markets: [{
          key,
          updatedAt,
          outcomes
        }]
      }]
    }]
  };
}

function totalModel(name, samples = 30) {
  return [{
    category: "Toplam Gol",
    name,
    samples,
    outcomes: [
      { name: "Üst 1.5", model_probability: 65 },
      { name: "Alt 1.5", model_probability: 35 }
    ]
  }];
}

// 1. Karşılıklı gol Var / Yok
const btts = Bot.joinModelAndOdds(
  [{
    category: "KG",
    name: "Model · Karşılıklı Gol",
    samples: 30,
    outcomes: [
      { name: "Var", model_probability: 65 },
      { name: "Yok", model_probability: 35 }
    ]
  }],
  oddsData("btts", [
    { name: "Yes", price: 1.70 },
    { name: "No", price: 2.20 }
  ]),
  match
);

const bttsModelMarket = btts.find(market =>
  market.market_key === "btts" && market.marketOddsFallback !== true
);
assert.ok(bttsModelMarket, "Ana KG pazarı model ve sağlayıcı oranıyla birleştirilmeli.");
assert.equal(bttsModelMarket.outcomes.length, 2);
assert.equal(bttsModelMarket.outcomes[0].name, "Var");
assert.equal(bttsModelMarket.outcomes[0].odds, 1.70);

// 2. Korner Üst / Alt ve farklı çizgiler
const corners = Bot.joinModelAndOdds(
  [{
    category: "Korner",
    name: "Maç Toplam Korner",
    samples: 25,
    outcomes: [
      { name: "Üst 9.5", model_probability: 60 },
      { name: "Alt 9.5", model_probability: 40 },
      { name: "Üst 10.5", model_probability: 45 },
      { name: "Alt 10.5", model_probability: 55 }
    ]
  }],
  oddsData("alternate_totals_corners", [
    { name: "Over", price: 1.80, point: 9.5 },
    { name: "Under", price: 2.00, point: 9.5 },
    { name: "Over", price: 2.10, point: 10.5 },
    { name: "Under", price: 1.70, point: 10.5 }
  ]),
  match
);

assert.equal(corners.length, 2);
assert.equal(corners[0].point, 9.5);
assert.equal(corners[1].point, 10.5);
assert.equal(corners[0].outcomes.length, 2);
assert.equal(corners[1].outcomes.length, 2);

// 3. Yanlış maç eşleşmemeli
const wrongMatch = Bot.joinModelAndOdds(
  [{
    category: "KG",
    name: "Model · Karşılıklı Gol",
    samples: 30,
    outcomes: [
      { name: "Var", model_probability: 60 },
      { name: "Yok", model_probability: 40 }
    ]
  }],
  {
    results: [{
      league: "eng.1",
      match: "Liverpool - Chelsea",
      bookmakers: [{
        name: "Test Bookmaker",
        markets: [{
          key: "btts",
          updatedAt: fresh,
          outcomes: [
            { name: "Yes", price: 1.80 },
            { name: "No", price: 2.00 }
          ]
        }]
      }]
    }]
  },
  match
);

assert.equal(wrongMatch.length, 0, "Yanlış maça ait oranla veya oransız modelle seçim üretilmemeli.");

// 4. Tek taraflı oran kabul edilmemeli
const incomplete = Bot.joinModelAndOdds(
  [{
    category: "KG",
    name: "Model · Karşılıklı Gol",
    samples: 30,
    outcomes: [
      { name: "Var", model_probability: 60 },
      { name: "Yok", model_probability: 40 }
    ]
  }],
  oddsData("btts", [
    { name: "Yes", price: 1.80 }
  ]),
  match
);

assert.equal(incomplete.length, 0, "Tek taraflı oran pazarından seçim üretilmemeli.");

// 5. Ev sahibi / deplasman sırası ters maç eşleşmemeli
const reversedMatch = Bot.joinModelAndOdds(
  [{
    category: "KG",
    name: "Model · Karşılıklı Gol",
    samples: 30,
    outcomes: [
      { name: "Var", model_probability: 60 },
      { name: "Yok", model_probability: 40 }
    ]
  }],
  {
    results: [{
      league: "eng.1",
      match: "Manchester City - Arsenal",
      bookmakers: [{
        name: "Test Bookmaker",
        markets: [{
          key: "btts",
          updatedAt: fresh,
          outcomes: [
            { name: "Yes", price: 1.80 },
            { name: "No", price: 2.00 }
          ]
        }]
      }]
    }]
  },
  match
);

assert.equal(reversedMatch.length, 0, "Ters fikstür oranından seçim üretilmemeli.");

// 6. Tek bir geçmiş maç verisi bile varsa model eşleşmesi yapılmalı.
const lowSamples = Bot.joinModelAndOdds(
  [{
    category: "KG",
    name: "Model · Karşılıklı Gol",
    samples: 1,
    outcomes: [
      { name: "Var", model_probability: 60 },
      { name: "Yok", model_probability: 40 }
    ]
  }],
  oddsData("btts", [
    { name: "Yes", price: 1.80 },
    { name: "No", price: 2.00 }
  ]),
  match
);
assert.equal(lowSamples.length, 1);
assert.equal(lowSamples[0].samples, 1);

const singleSampleEvaluation = Bot.evaluateMarket({
  market_key: "btts",
  samples: 1,
  updatedAt: fresh,
  outcomeCount: 2,
  outcomes: [
    { name: "Var", odds: 1.80, model_probability: 60 },
    { name: "Yok", odds: 2.00, model_probability: 40 }
  ]
});
assert.equal(singleSampleEvaluation.samples, 1);
assert.ok(singleSampleEvaluation.preferred, "Tek maçlık veriyle de model tercihi hesaplanmalı.");

// 7. Eski oran verisiyle seçim yapılmamalı
const staleResult = Bot.evaluateMarket({
  market_key: "btts",
  samples: 30,
  updatedAt: "2020-01-01T00:00:00.000Z",
  outcomeCount: 2,
  outcomes: [
    { name: "Var", odds: 1.80, model_probability: 65 },
    { name: "Yok", odds: 2.00, model_probability: 35 }
  ]
});

assert.equal(staleResult.pick, null);
assert.equal(staleResult.reason, "Oran verisi güncel değil");

// 8. Tam olmayan doğru skor oranları kabul edilmemeli
const scoreOutcomes = [];

for (let home = 0; home <= 8; home++) {
  for (let away = 0; away <= 8; away++) {
    scoreOutcomes.push({
      name: `Arsenal:${home}|Manchester City:${away}`,
      model_probability: 1 / 81
    });
  }
}

const incompleteScores = Bot.joinModelAndOdds(
  [{
    category: "Doğru Skor",
    name: "Model · Doğru Skor",
    samples: 30,
    outcomes: scoreOutcomes
  }],
  oddsData("correct_score", [
    { name: "Arsenal:0|Manchester City:0", price: 8.50 },
    { name: "Arsenal:1|Manchester City:0", price: 7.00 }
  ]),
  match
);

const incompleteScoreModel = incompleteScores.find(market =>
  market.market_key === "correct_score" && market.modelOnly === true
);
assert.equal(incompleteScoreModel, undefined, "81 seçeneği tamamlanmayan doğru skor pazarı seçim üretmemeli.");

// 9. Maç sonucu 1-X-2 eşleştirmesi
const matchResult = Bot.joinModelAndOdds(
  [{
    category: "Maç Sonucu",
    name: "Model · Maç Sonucu",
    samples: 30,
    outcomes: [
      { name: "Ev Sahibi", model_probability: 50 },
      { name: "Beraberlik", model_probability: 25 },
      { name: "Deplasman", model_probability: 25 }
    ]
  }],
  oddsData("h2h_3_way", [
    { name: "Arsenal", price: 1.90 },
    { name: "Draw", price: 3.50 },
    { name: "Manchester City", price: 4.00 }
  ]),
  match
);

assert.equal(matchResult.length, 1);
assert.equal(matchResult[0].outcomes.length, 3);

// 9b. Çifte şans üç seçeneği de bağımsız model olasılığıyla eşleşmeli.
const doubleChance = Bot.joinModelAndOdds(
  [{
    category: "Çifte Şans",
    name: "Model · Çifte Şans",
    samples: 30,
    outcomes: [
      { name: "1X", model_probability: 75 },
      { name: "X2", model_probability: 55 },
      { name: "12", model_probability: 70 }
    ]
  }],
  oddsData("double_chance", [
    { name: "1X", price: 1.30 },
    { name: "X2", price: 1.55 },
    { name: "12", price: 1.40 }
  ]),
  match
);
assert.equal(doubleChance.length, 1);
assert.equal(doubleChance[0].outcomes.length, 3);
assert.deepEqual(doubleChance[0].outcomes.map(item => item.name), ["1X", "X2", "12"]);

// 10. Eksik gerçek oran, geçerli model tahminini engellememeli.
const noOdds = Bot.evaluateMarket({
  market_key: "btts",
  samples: 30,
  updatedAt: fresh,
  outcomeCount: 2,
  outcomes: [
    { name: "Var", odds: null, model_probability: 65 },
    { name: "Yok", odds: 2.00, model_probability: 35 }
  ]
});
assert.equal(noOdds.pick, null, "Eksik oranlı pazardan bahis seçimi üretilmemeli.");

// 10b. Oransız model pazarı da bot karar listesine girmeli.
const modelOnlyBtts = Bot.joinModelAndOdds(
  [{
    category: "İlk Yarı",
    name: "İlk Yarı Karşılıklı Gol",
    samples: 12,
    outcomes: [
      { name: "Var", model_probability: 42 },
      { name: "Yok", model_probability: 58 }
    ]
  }],
  [],
  match
);
assert.equal(modelOnlyBtts.length, 0, "Oran bulunmayan pazar seçim havuzuna alınmamalı.");
const modelOnlyDecision = Bot.analyzeMarkets(modelOnlyBtts)[0];
assert.equal(modelOnlyDecision.pick.selection, "Yok");
assert.equal(modelOnlyDecision.pick.modelProbability, 58);

// 10c. İlk yarı ve ikinci yarı KG ayrı ayrı model tahmini üretmeli.
for (const [name, key, yes] of [
  ["İlk Yarı Karşılıklı Gol", "btts_h1", 44],
  ["İkinci Yarı Karşılıklı Gol", "btts_h2", 61]
]) {
  const halfBtts = Bot.joinModelAndOdds(
    [{
      category: "KG",
      name,
      samples: 8,
      outcomes: [
        { name: "Var", model_probability: yes },
        { name: "Yok", model_probability: 100 - yes }
      ]
    }],
    [],
    match
  );
  assert.equal(halfBtts.length, 1);
  assert.equal(halfBtts[0].market_key, key);
  assert.ok(Bot.analyzeMarkets(halfBtts)[0].pick);
}

for (const [name, key, yes] of [
  ["Model · İlk Yarı Karşılıklı Gol", "btts_h1", 44],
  ["Model · İkinci Yarı Karşılıklı Gol", "btts_h2", 61]
]) {
  const halfBtts = Bot.joinModelAndOdds(
    [{
      category: "İlk Yarı",
      name,
      samples: 8,
      outcomes: [
        { name: "Var", model_probability: yes },
        { name: "Yok", model_probability: 100 - yes }
      ]
    }],
    [],
    match
  );
  assert.equal(halfBtts.length, 1);
  assert.equal(halfBtts[0].market_key, key);
  assert.ok(Bot.analyzeMarkets(halfBtts)[0].pick);
}

for (const [marketKey, name, selection] of [
  ["player_goal", "Forward One · Gol Atar", "Gol Atar"],
  ["player_assist", "Midfielder One · Asist Yapar", "Asist Yapar"],
  ["player_card", "Defender One · Kart Görür", "Kart Görür"]
]) {
  const playerMarket = Bot.joinModelAndOdds(
    [{
      category: "Oyuncu Bahisleri",
      name,
      market_key: marketKey,
      description: name.split(" · ")[0],
      samples: 4,
      outcomes: [
        { name: selection, model_probability: 70 },
        { name: selection === "Gol Atar" ? "Gol Atmaz" : selection === "Asist Yapar" ? "Asist Yapmaz" : "Kart Görmez", model_probability: 30 }
      ]
    }],
    [],
    match
  );
  assert.equal(playerMarket.length, 1, marketKey + " oyuncu pazarı bot kararlarına eklenmeli.");
  assert.equal(playerMarket[0].market_key, marketKey);
  const decision = Bot.analyzeMarkets(playerMarket)[0];
  assert.ok(decision.pick, marketKey + " için model seçimi üretilmeli.");
  assert.equal(decision.pick.description, name.split(" · ")[0], "Oyuncu adı bot kararında korunmalı.");
}

for (const [name, key, category] of [
  ["Maç Toplam Şut", "model_only_total_shots", "Şut"],
  ["İsabetli Şut", "model_only_shots_on_target", "Şut"],
  ["Maç Toplam Faul", "model_only_total_fouls", "Faul"],
  ["Toplam Sarı Kart", "alternate_totals_cards", "Kart"],
  ["Ev Sahibi Korner", "alternate_team_totals_corners", "Korner"],
  ["Deplasman Korner", "alternate_team_totals_corners", "Korner"]
]) {
  const modelOnly = Bot.joinModelAndOdds(
    [{
      category,
      name,
      samples: 12,
      outcomes: [
        { name: "Üst 10.5", model_probability: 62 },
        { name: "Alt 10.5", model_probability: 38 }
      ]
    }],
    [],
    match
  );
  assert.equal(modelOnly.length, 1, name + " model pazarı bot kararlarında bulunmalı.");
  assert.equal(modelOnly[0].market_key, key);
  assert.ok(Bot.analyzeMarkets(modelOnly)[0].pick, name + " için model seçimi üretilmeli.");
}

const oddsOnlyMarkets = Bot.joinModelAndOdds(
  [],
  oddsData("alternate_totals", [
    { name: "Over", price: 1.80, point: 9.5 },
    { name: "Under", price: 2.00, point: 9.5 }
  ]),
  match
);
const oddsOnlyDecision = Bot.analyzeMarkets(oddsOnlyMarkets)[0];
assert.ok(oddsOnlyDecision.pick, "Model geçmişi bulunmayan iki taraflı sağlayıcı pazarı da seçim üretmeli.");
assert.equal(oddsOnlyDecision.pick.selection, "Üst 9.5");
assert.equal(oddsOnlyDecision.pick.probabilitySource, "Oranlardan türetilen olasılık");
assert.equal(oddsOnlyDecision.pick.expectedValue, null, "Model olasılığı yoksa EV uydurulmamalı.");
assert.equal(oddsOnlyDecision.pick.modelProbability, null, "Oran olasılığı model olasılığı diye gösterilmemeli.");
assert.ok(oddsOnlyDecision.pick.marketProbability > 0, "Normalize oran olasılığı ayrı alanda korunmalı.");

const oneSidedMarkets = Bot.joinModelAndOdds(
  [],
  oddsData("alternate_totals", [{ name: "Over", price: 1.80, point: 9.5 }]),
  match
);
assert.equal(oneSidedMarkets.length, 0,
  "Tanımı olmayan tek taraflı sağlayıcı pazarı tahmin havuzuna hiç alınmamalı.");
assert.equal(Bot.analyzeMarkets(oneSidedMarkets).length, 0,
  "Tek taraflı oran verisinden sahte olasılık veya seçim üretilmemeli.");

const fourWayMarkets = Bot.joinModelAndOdds(
  [],
  oddsData("provider_four_way", [
    { name: "0-1", price: 2.10 },
    { name: "2-3", price: 2.40 },
    { name: "4-5", price: 3.20 },
    { name: "6+", price: 5.00 }
  ]),
  match
);
assert.equal(fourWayMarkets.length, 0,
  "Tanımı doğrulanmayan dört sonuçlu pazar bot kararlarına alınmamalı.");

const exactScoreOutcomes = [];
for (let home = 0; home <= 8; home++) {
  for (let away = 0; away <= 8; away++) {
    exactScoreOutcomes.push({ name: home + ":" + away, price: 8 + home + away });
  }
}
const scoreRuleForTest = BetRules.identifyMarket({key:"correct_score",name:"Maç Sonu Doğru Skor"});
assert.ok(scoreRuleForTest, "Maç sonu doğru skor pazarı tanınmalı.");
assert.equal(BetRules.normalizeSelection("0:0","score"),"0:0");
assert.equal(BetRules.validateOutcomes(scoreRuleForTest, exactScoreOutcomes, match),true,"81 doğru skor seçeneği tam set olarak doğrulanmalı.");
const oddsOnlyCorrectScores = Bot.joinModelAndOdds(
  [],
  oddsData("correct_score", exactScoreOutcomes),
  match
);
assert.ok(Bot.analyzeMarkets(oddsOnlyCorrectScores)[0].pick,
  "81 sonuçlu doğru skor pazarı da tam oran seti varsa seçim üretebilmelidir.");

// 10d. Sağlayıcı tek taraflı oran döndürürse model tercihi kaybolmamalı.
const partialOdds = Bot.joinModelAndOdds(
  [{
    category: "Gol",
    name: "Model · Toplam Gol",
    samples: 20,
    outcomes: [
      { name: "Üst 2.5", model_probability: 67 },
      { name: "Alt 2.5", model_probability: 33 }
    ]
  }],
  oddsData("totals", [
    { name: "Over", price: 1.80, point: 2.5 }
  ]),
  match
);
assert.ok(partialOdds.some(item => item.modelOnly), "Eksik pazar için model-only tahmin eklenmeli.");
assert.ok(Bot.analyzeMarkets(partialOdds).some(item => item.pick));

const redCardsModel = Bot.joinModelAndOdds(
  [{
    category: "Kart",
    name: "Toplam Kırmızı Kart",
    samples: 10,
    outcomes: [
      { name: "Üst 0.5", model_probability: 22 },
      { name: "Alt 0.5", model_probability: 78 }
    ]
  }],
  [],
  match
);
assert.equal(redCardsModel[0].market_key, "model_only_total_red_cards");
assert.equal(Bot.analyzeMarkets(redCardsModel)[0].pick.selection, "Alt 0.5");

// 11. Normal toplam gol: totals marketi
const fullTimeTotals = Bot.joinModelAndOdds(
  totalModel("Model · Toplam Gol"),
  oddsData("totals", [
    { name: "Over", price: 1.80, point: 1.5 },
    { name: "Under", price: 2.00, point: 1.5 }
  ]),
  match
);

assert.equal(fullTimeTotals.length, 1);
assert.equal(fullTimeTotals[0].source_market_key, "totals");
assert.equal(fullTimeTotals[0].outcomes.length, 2);

// 11b. BSD'nin sunduğu 0.5 Avrupa gol çizgisi de modelle eşleşmeli.
const fullTime05 = Bot.joinModelAndOdds(
  [{
    category: "Gol",
    name: "Model · Toplam Gol",
    samples: 30,
    outcomes: [
      { name: "Üst 0.5", model_probability: 91 },
      { name: "Alt 0.5", model_probability: 9 }
    ]
  }],
  oddsData("alternate_totals", [
    { name: "Over", price: 1.10, point: 0.5 },
    { name: "Under", price: 7.50, point: 0.5 }
  ]),
  match
);
assert.equal(fullTime05.length, 1);
assert.equal(fullTime05[0].point, 0.5);
assert.equal(fullTime05[0].outcomes.length, 2);

// 12. İlk yarı toplam gol: alternate_totals_h1 marketi
const firstHalfTotals = Bot.joinModelAndOdds(
  totalModel("İlk Yarı Toplam Gol"),
  oddsData("alternate_totals_h1", [
    { name: "Over", price: 1.85, point: 1.5 },
    { name: "Under", price: 1.95, point: 1.5 }
  ]),
  match
);

assert.equal(firstHalfTotals.length, 1);
assert.equal(firstHalfTotals[0].source_market_key, "alternate_totals_h1");
assert.equal(firstHalfTotals[0].outcomes.length, 2);

// 13. İkinci yarı toplam gol: totals_h2 marketi
const secondHalfTotals = Bot.joinModelAndOdds(
  totalModel("İkinci Yarı Toplam Gol"),
  oddsData("totals_h2", [
    { name: "Over", price: 1.90, point: 1.5 },
    { name: "Under", price: 1.90, point: 1.5 }
  ]),
  match
);

assert.equal(secondHalfTotals.length, 1);
assert.equal(secondHalfTotals[0].source_market_key, "totals_h2");
assert.equal(secondHalfTotals[0].outcomes.length, 2);

// 14. Oran avantajı olmasa da modelin bağımsız tercihi görünür olmalı.
const closeModel = Bot.joinModelAndOdds(
  [{
    category: "KG",
    name: "Model · Karşılıklı Gol",
    samples: 30,
    outcomes: [
      { name: "Var", model_probability: 52 },
      { name: "Yok", model_probability: 48 }
    ]
  }],
  oddsData("btts", [
    { name: "Yes", price: 1.90 },
    { name: "No", price: 1.90 }
  ]),
  match
);
const closeDecision = Bot.analyzeMarkets(closeModel);
assert.equal(closeDecision.length, 1);
assert.equal(closeDecision[0].pick, null,
  "Değer eşiğini geçmeyen model tercihi kuponluk pick olmamalı.");
assert.equal(closeDecision[0].preferred.selection, "Var",
  "En yüksek model olasılığı ayrı tercih olarak gösterilmeli.");
assert.equal(closeDecision[0].valueQualified, false);


const probabilityVsValue=Bot.analyzeMarkets([{
 category:"Gol",
 name:"Karşılıklı Gol",
 market_key:"btts",
 samples:40,
 outcomeCount:2,
 updatedAt:fresh,
 outcomes:[
  {name:"Var",model_probability:60,odds:1.2},
  {name:"Yok",model_probability:40,odds:4}
 ]
}])[0];
assert.equal(probabilityVsValue.preferred.selection,"Var",
 "Model tercihi her zaman en yüksek ham olasılığa göre belirlenmeli.");
assert.equal(probabilityVsValue.pick.selection,"Yok",
 "Kupon pick'i ayrı olarak oran avantajına göre seçilebilmeli.");
assert.equal(probabilityVsValue.valueQualified,true);


// 14b. İlk yarı sonucu + KG pazarı model tercihini oran cazibesinden ayırmalı.
const firstHalfComboNames=["1 ve Var","1 ve Yok","X ve Var","X ve Yok","2 ve Var","2 ve Yok"];
const firstHalfComboProbabilities=[30,20,10,10,10,20];
const firstHalfCombo=Bot.joinModelAndOdds(
 [{
  category:"İlk Yarı",
  name:"Model · İlk Yarı Sonucu ve Karşılıklı Gol",
  market_key:"first_half_result_btts",
  samples:30,
  outcomes:firstHalfComboNames.map((name,index)=>({name,model_probability:firstHalfComboProbabilities[index]}))
 }],
 oddsData("first_half_result_btts",firstHalfComboNames.map(name=>({name,price:name==="2 ve Var"?15:1.3}))),
 match
);
assert.equal(firstHalfCombo.length,1);
const firstHalfComboDecision=Bot.analyzeMarkets(firstHalfCombo)[0];
assert.equal(firstHalfComboDecision.pick,null,
 "İlk yarı sonucu + KG için yüksek oranlı düşük olasılıklı sonuç kupon pick'i olmamalı.");
assert.equal(firstHalfComboDecision.preferred.selection,"1 ve Var",
 "İlk yarı sonucu + KG'de modelin en olası 1 ve Var tercihi korunmalı.");
assert.equal(firstHalfComboDecision.preferred.rawModelProbability,30);
assert.equal(firstHalfComboDecision.valueQualified,false);

// 15. İY/MS dokuzlu kombinasyon pazarı ve yüksek oranlı sürpriz seçimi.
const htftNames = ["1/1", "1/X", "1/2", "X/1", "X/X", "X/2", "2/1", "2/X", "2/2"];
const htftProbabilities = [40, 5, 3, 15, 10, 5, 8, 5, 9];
const htftOdds = [2.3, 7.0, 12.0, 7.0, 8.0, 18.0, 15.0, 15.0, 5.5];
const htft = Bot.joinModelAndOdds(
  [{
    category: "İY/MS",
    name: "Model · İY/MS",
    samples: 40,
    outcomes: htftNames.map((name, index) => ({
      name,
      model_probability: htftProbabilities[index]
    }))
  }],
  oddsData("halftime_fulltime", [
    "Home/Home", "Home/Draw", "Home/Away",
    "Draw/Home", "Draw/Draw", "Draw/Away",
    "Away/Home", "Away/Draw", "Away/Away"
  ].map((name, index) => ({
    name,
    price: htftOdds[index]
  }))),
  match
);
assert.equal(htft.length, 1);
assert.equal(htft[0].outcomeCount, 9);
assert.equal(htft[0].outcomes.length, 9);
const htftDecision = Bot.analyzeMarkets(htft)[0];
assert.equal(htftDecision.pick, null,
  "Değer eşiğini geçmeyen İY/MS tercihi kuponluk pick olmamalı.");
assert.equal(htftDecision.preferred.selection, "1/1",
  "İY/MS pazarında yüksek oranlı seçenek, modelin en olası 1/1 tahmininin önüne geçmemeli.");
assert.equal(htftDecision.preferred.rawModelProbability, 40);
assert.equal(htftDecision.valueQualified, false,
  "En olası İY/MS tercihi değer eşiğini karşılamıyorsa değer bahsi olarak işaretlenmemeli.");

assert.equal(BetRules.identifyMarket({key:"nesine_market_863",name:"Nesine Pazarı 863"}), null,
  "Tanımı çözülemeyen sağlayıcı pazarına tahmin izni verilmemeli.");
assert.equal(BetRules.identifyMarket({key:"nesine_market_88",name:"1.Y Sonucu"})?.key, "h2h_3_way_h1",
  "Nesine ilk yarı sonucu doğru pazara eşlenmeli.");
assert.equal(BetRules.identifyMarket({key:"nesine_market_36",name:"2.Y Sonucu"})?.key, "h2h_3_way_h2",
  "Nesine ikinci yarı sonucu doğru pazara eşlenmeli.");
assert.equal(BetRules.identifyMarket({key:"nesine_market_717",name:"İlk Yarı Doğru Skor"})?.key, "correct_score_h1",
  "İlk yarı doğru skor, maç sonu doğru skorla karıştırılmamalı.");
assert.equal(BetRules.normalizeSelection("1.Y 2", "threeway", match), "2",
  "İlk yarı 2 seçimi deplasman olarak anlamlandırılmalı.");
assert.equal(BetRules.normalizeSelection("1.Y 1,5 Alt", "total", match), "under",
  "İlk yarı gol alt seçimi doğru okunmalı.");
assert.equal(BetRules.identifyMarket({key:"first_half_result_btts",name:"İlk Yarı Sonucu ve Karşılıklı Gol"})?.key, "first_half_result_btts");
assert.equal(BetRules.normalizeSelection("1 ve Var", "firstHalfCombo", match), "1_yes");
assert.equal(BetRules.normalizeSelection("İlk Yarı 1 ve Var", "firstHalfCombo", match), "1_yes",
  "Sağlayıcı seçimindeki İlk Yarı ön eki ev sahibi sonucunu bozmamalı.");
assert.equal(BetRules.normalizeSelection("1.Y 2 ve Var", "firstHalfCombo", match), "2_yes",
  "1.Y 2 seçimi deplasman tarafına eşlenmeli.");
assert.equal(BetRules.normalizeSelection("X ve Var", "firstHalfCombo", match), "x_yes");
assert.equal(BetRules.normalizeSelection("Ev Sahibi / Deplasman", "combo", match), "12",
  "İY/MS ev sahibi/deplasman metinleri sırasıyla 1/2 olarak yorumlanmalı.");
assert.equal(BetRules.normalizeSelection("Manchester City / Arsenal", "combo", match), "21",
  "İY/MS deplasman/ev sahibi metinleri sırasıyla 2/1 olarak yorumlanmalı.");
assert.equal(BetRules.normalizeSelection("1-X", "combo", match), "1x",
  "İY/MS kısa 1-X biçimi de doğru eşlenmeli.");
assert.equal(BetRules.normalizeSelection("Bilinmeyen / Arsenal", "combo", match), null,
  "Eşleşmeyen İY/MS takım adı geçerli sonuç gibi kabul edilmemeli.");
assert.equal(BetRules.normalizeSelection("Arsenal ve Var", "firstHalfCombo", match), "1_yes",
  "Ev sahibi takım adı 1 olarak yorumlanmalı.");
assert.equal(BetRules.normalizeSelection("Manchester City ve Var", "firstHalfCombo", match), "2_yes",
  "Deplasman takım adı 2 olarak yorumlanmalı.");
assert.equal(BetRules.normalizeSelection("Bilinmeyen Takım ve Var", "firstHalfCombo", match), null,
  "Eşleşmeyen takım adı tahmine dönüştürülmemeli.");
assert.equal(BetRules.identifyMarket({key:"nesine_market_6",name:"En Çok Gol"})?.key, "most_goals_half");
assert.equal(BetRules.normalizeSelection("1.Y", "halfComparison", match), "first");
assert.equal(BetRules.normalizeSelection("2.Y", "halfComparison", match), "second");
assert.equal(BetRules.normalizeSelection("Eşit", "halfComparison", match), "tie");
assert.equal(BetRules.identifyMarket({key:"nesine_market_603",name:"Ev Sahibi Gol"})?.key, "home_team_total_goals");
assert.equal(BetRules.identifyMarket({key:"nesine_market_604",name:"Dep. Gol"})?.key, "away_team_total_goals");
const performanceScript = require("node:fs").readFileSync("scripts/update-bot-performance.js","utf8");
assert.match(performanceScript,/if \(!recognizedRule\) continue;/,
  "Tanımsız pazarlar performans/tahmin havuzuna eklenmemeli.");
assert.match(performanceScript,/normalizeSelection\(candidateSelection, recognizedRule\.type, match\)/,
  "Her sağlayıcı seçimi pazarın anlamına göre doğrulanmalı.");

assert.equal(BetRules.normalizeSelection("ÇŞ X-2", "doublechance", match), "x2", "Çifte şans X-2 doğru eşlenmeli.");
assert.equal(BetRules.normalizeSelection("ÇŞ 1-2", "doublechance", match), "12", "Çifte şans 1-2 doğru eşlenmeli.");

assert.equal(BetRules.identifyMarket({key:"h2h_3_way",name:"1. Yarı / Maç Sonucu"})?.key,"halftime_fulltime","Sağlayıcı İY/MS pazarı genel maç sonucu olarak okunmamalı.");

for(const [selection,expected] of [["Var/Var","yes_yes"],["Var/Yok","yes_no"],["Yok/Var","no_yes"],["Yok/Yok","no_no"]]) assert.equal(BetRules.normalizeSelection(selection,"bothHalvesBtts"),expected,"Her iki yarı KG kombinasyonu yanlış çözümlendi: "+selection);
assert.equal(BetRules.settleBothHalvesBtts(1,1,2,2),"yes_yes");
assert.equal(BetRules.settleBothHalvesBtts(1,0,2,1),"no_yes");
