
const assert = require("node:assert/strict");
const Bot = require("./bot-decisions.js");
const BetRules = require("./bet-market-rules.js");

console.log("Tahminsel bot testleri başladı.");

const fresh = new Date().toISOString();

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

assert.equal(wrongMatch.length, 1);
assert.equal(wrongMatch[0].modelOnly, true, "Yanlış maç oranı bağlanmamalı; yalnızca kendi model tahmini gösterilmeli.");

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

assert.equal(incomplete.length, 1);
assert.equal(incomplete[0].modelOnly, true, "Tek taraflı oran pazarında model tercihi kaybolmamalı.");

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

assert.equal(reversedMatch.length, 1);
assert.equal(reversedMatch[0].modelOnly, true, "Ters fikstür oranı bağlanmamalı; maçın kendi modeli kullanılmalı.");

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
assert.ok(incompleteScoreModel, "Eksik doğru skor oranında modelin en olası skoru kaybolmamalı.");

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
assert.ok(noOdds.pick, "Oran eksik olsa da model tercihi gösterilmeli.");
assert.equal(noOdds.pick.selection, "Var");
assert.equal(noOdds.pick.odds, null);
assert.equal(noOdds.pick.modelOnly, true);
assert.equal(noOdds.valueQualified, false);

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
assert.equal(modelOnlyBtts.length, 1);
assert.equal(modelOnlyBtts[0].modelOnly, true);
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
assert.ok(closeDecision[0].pick, "Model tercihi gösterilmeli.");
assert.equal(closeDecision[0].pick.selection, "Var");
assert.equal(closeDecision[0].valueQualified, false);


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
assert.ok(htftDecision.pick, "İY/MS pazarında en makul tercih görünmeli.");
assert.equal(htftDecision.pick.selection, "1/1",
  "İY/MS'de en yüksek model olasılığı, yüksek oranlı sürpriz seçeneğin önünde olmalı.");
assert.equal(htftDecision.pick.rawModelProbability, 40);
assert.equal(htftDecision.pick.surpriseCandidate, false);
assert.ok(htftDecision.pick.riskPercent < 90, "En olası İY/MS tercihi düşük olasılıklı sürpriz olarak etiketlenmemeli.");

const htftWithoutOdds = Bot.joinModelAndOdds(
  [{
    category: "İY/MS",
    name: "Model · İY/MS",
    market_key: "halftime_fulltime",
    outcomeCount: 9,
    samples: 12,
    outcomes: htftNames.map((name, index) => ({
      name,
      model_probability: htftProbabilities[index]
    }))
  }],
  [],
  match
);
assert.equal(htftWithoutOdds.length, 1, "Gerçek İY/MS oranı gelmese de model pazarı korunmalı.");
assert.equal(htftWithoutOdds[0].modelOnly, true);
assert.equal(htftWithoutOdds[0].outcomes.length, 9, "Oran yokken dokuz kombinasyonun tamamı modelde kalmalı.");
const htftWithoutOddsDecision = Bot.analyzeMarkets(htftWithoutOdds)[0];
assert.ok(htftWithoutOddsDecision.pick, "Oran yokken de dokuz kombinasyon içinden tek model tercihi üretilmeli.");
assert.equal(htftWithoutOddsDecision.pick.selection, "1/1");


// 16. İlk yarı ve ikinci yarı 1X2 sonuçları ayrı model pazarlarıdır.
for (const [marketKey, modelName] of [
  ["h2h_3_way_h1", "Model · İlk Yarı Maç Sonucu"],
  ["h2h_3_way_h2", "Model · İkinci Yarı Maç Sonucu"]
]) {
  const halfResult = Bot.joinModelAndOdds(
    [{
      category: "İlk Yarı",
      name: modelName,
      samples: 24,
      outcomes: [
        { name: "Ev Sahibi", model_probability: 48 },
        { name: "Beraberlik", model_probability: 27 },
        { name: "Deplasman", model_probability: 25 }
      ]
    }],
    oddsData(marketKey, [
      { name: "Arsenal", price: 2.1 },
      { name: "Draw", price: 3.2 },
      { name: "Manchester City", price: 3.4 }
    ]),
    match
  );
  assert.equal(halfResult.length, 1);
  assert.equal(halfResult[0].outcomes.length, 3);
}

// 17. Beraberlikte iade iki seçenekli 1X2 türevi olarak eşleşir.
const dnb = Bot.joinModelAndOdds(
  [{
    category: "Maç Sonucu",
    name: "Model · Beraberlikte İade",
    outcomeCount: 2,
    samples: 24,
    outcomes: [
      { name: "Ev Sahibi", model_probability: 62 },
      { name: "Deplasman", model_probability: 38 }
    ]
  }],
  oddsData("draw_no_bet", [
    { name: "Arsenal", price: 1.55 },
    { name: "Manchester City", price: 2.4 }
  ]),
  match
);
assert.equal(dnb.length, 1);
assert.equal(dnb[0].outcomeCount, 2);
assert.equal(dnb[0].outcomes.length, 2);

// 18. Gol yemeden kazanır ve gol yemeden kalır model pazarları.
for (const [marketKey, modelName] of [
  ["win_to_nil", "Model · Gol Yemeden Kazanır"],
  ["clean_sheet", "Model · Gol Yemeden Kalır"]
]) {
  const defensiveMarket = Bot.joinModelAndOdds(
    [{
      category: "Gol",
      name: modelName,
      outcomeCount: 2,
      samples: 24,
      outcomes: [
        { name: "Ev Sahibi", model_probability: 31 },
        { name: "Deplasman", model_probability: 19 }
      ]
    }],
    oddsData(marketKey, [
      { name: "Arsenal", price: 2.2 },
      { name: "Manchester City", price: 3.1 }
    ]),
    match
  );
  assert.equal(defensiveMarket.length, 1);
  assert.equal(defensiveMarket[0].outcomes.length, 2);
}


for (const [name, key] of [
  ["Model · Her İki Yarıda Karşılıklı Gol", "model_both_halves_btts"],
  ["Model · Her İki Yarıda 1.5 Üst", "model_both_halves_over15"],
  ["Model · Her İki Yarıda KG ve 2.5 Üst", "model_both_halves_btts_over25"],
  ["Model · KG Var ve 2.5 Üst", "model_btts_over25"],
  ["Model · KG Var ve 3.5 Üst", "model_btts_over35"]
]) {
  const connected = Bot.joinModelAndOdds([{
    category: "KG",
    name,
    samples: 20,
    outcomes: [
      { name: "Var", model_probability: 62 },
      { name: "Yok", model_probability: 38 }
    ]
  }], [], match);
  assert.equal(connected.length, 1, name + " bot karar motoruna bağlanmalı.");
  assert.equal(connected[0].market_key, key);
  assert.ok(Bot.analyzeMarkets(connected)[0].pick, name + " için tek tercih üretilmeli.");
}

// 19. Model tanımı olmayan tüm sağlayıcı pazarları için piyasa-kökenli seçim üret.
const genericMarket = Bot.joinModelAndOdds([], {
  results: [{
    sourceProvider: "Nesine",
    league: "eng.1",
    match: "Arsenal - Manchester City",
    bookmakers: [{
      name: "Nesine",
      markets: [{
        key: "nesine_market_777",
        name: "Özel İstatistik Pazarı",
        updatedAt: fresh,
        outcomes: [
          { name: "1", price: 1.8, point: 0.5 },
          { name: "2", price: 2.2, point: 0.5 }
        ]
      }]
    }]
  }]
}, match);
assert.equal(genericMarket.length, 0, "Anlamı ve sonuçlandırma kuralı tanımlanmayan pazar bot tercihi üretmemeli.");

// 20. Bilinen maç sonucu pazarı model yokken de takım isimleriyle eşleşmeli.
const genericResult = Bot.joinModelAndOdds([], {
  results: [{
    sourceProvider: "iddaa",
    league: "eng.1",
    match: "Arsenal - Manchester City",
    bookmakers: [{
      name: "iddaa.com",
      markets: [{
        key: "h2h_3_way",
        name: "1x2",
        updatedAt: fresh,
        outcomes: [
          { name: "Arsenal", price: 1.8 },
          { name: "Draw", price: 3.4 },
          { name: "Manchester City", price: 4.2 }
        ]
      }]
    }]
  }]
}, match);
assert.equal(genericResult.length, 1);
assert.equal(genericResult[0].category, "Maç Sonucu");
assert.ok(["Ev Sahibi","Beraberlik","Deplasman"].includes(Bot.analyzeMarkets(genericResult)[0].pick.selection));

// 21. Tek fiyatı bulunan ve model tanımı olmayan pazar da açıkça piyasa tercihi üretmeli.
const oneSidedGeneric = Bot.joinModelAndOdds([], {
  results: [{
    sourceProvider: "Nesine",
    league: "eng.1",
    match: "Arsenal - Manchester City",
    bookmakers: [{
      name: "Nesine",
      markets: [{
        key: "nesine_market_one_side",
        name: "Tek taraflı pazar",
        updatedAt: fresh,
        outcomes: [{ name: "1", price: 2.0, point: 0.5 }]
      }]
    }]
  }]
}, match);
assert.equal(oneSidedGeneric.length, 0, "Tanımsız ve tek taraflı pazar bot tercihi üretmemeli.");

// 22. Aynı pazar farklı sağlayıcılarda ayrı kararlar olarak kalmalı.
const splitSources = Bot.joinModelAndOdds([], {
  results: ["Nesine", "iddaa"].map((provider, index) => ({
    sourceProvider: provider,
    league: "eng.1",
    match: "Arsenal - Manchester City",
    bookmakers: [{
      name: provider,
      markets: [{
        key: "alternate_totals",
        name: "Toplam Gol",
        outcomes: [
          { name: "Over", price: index ? 2.1 : 1.7, point: 2.5 },
          { name: "Under", price: index ? 1.7 : 2.1, point: 2.5 }
        ]
      }]
    }]
  }))
}, match);
const splitDecisions = Bot.analyzeMarkets(splitSources);
assert.equal(splitDecisions.length, 2);
assert.deepEqual(splitDecisions.map(item => item.sourceProvider).sort(), ["Nesine", "iddaa"]);

// 23. Ana fikstür ve oran sağlayıcısı lig slug'ları farklıysa doğrulanmış kaynak eşleşmesi kullanılmalı.
const alternateLeaguePick = Bot.joinModelAndOdds([], {
  results: [{
    sourceProvider: "Nesine",
    league: "nesine-england-pl",
    match: "Arsenal - Manchester City",
    bookmakers: [{
      name: "Nesine",
      markets: [{
        key: "alternate_totals",
        name: "Alternatif Toplam Gol",
        outcomes: [
          { name: "Üst 2.5", price: 1.9, point: 2.5 },
          { name: "Alt 2.5", price: 2.1, point: 2.5 }
        ]
      }]
    }]
  }]
}, { ...match, oddsSourceLeagues: ["nesine-england-pl"] });
assert.equal(alternateLeaguePick.length, 1);
assert.equal(alternateLeaguePick[0].sourceProvider, "Nesine");

console.log("BAŞARILI: 30 bot kontrolü tamamlandı.");



// 23. Merkezi bahis sözlüğü İY/MS'nin dokuz yönünü doğru ayırmalı.
const iymsRule = BetRules.identifyMarket({key:"halftime_fulltime",name:"İY/MS"});
assert.ok(iymsRule);
assert.equal(iymsRule.type,"combo");
assert.equal(BetRules.normalizeSelection("2/1","combo"),"21");
assert.equal(BetRules.normalizeSelection("X/X","combo"),"xx");
assert.equal(BetRules.validateOutcomes(iymsRule,["1/1","1/X","1/2","X/1","X/X","X/2","2/1","2/X","2/2"].map(name=>({name})),match),true);
assert.equal(BetRules.identifyMarket({key:"nesine_market_863",name:"Nesine Pazarı 863"}),null,"Tanımsız pazar adı eşleştirilmemeli.");
assert.equal(BetRules.identifyMarket({key:"bilyoner_odd_99",name:"Bilyoner Pazarı 99"}),null,"Bilyoner'in jenerik pazar adı tahmin üretmemeli.");
assert.equal(BetRules.normalizeSelection("2 ve Var","firstHalfCombo"),"2_yes");

assert.deepEqual(BetRules.PROVIDERS,["Nesine","İddaa","Bilyoner","Oley","Misli"],"Beş bahis sağlayıcısı sözlükte tanımlı olmalı.");
assert.equal(BetRules.identifyMarket({key:"h2h_3_way",name:"1.Y Sonucu"})?.key,"h2h_3_way_h1","Açık ilk yarı adı genel maç sonucu anahtarını geçersiz kılmalı.");
assert.equal(BetRules.identifyMarket({key:"h2h_3_way",name:"2.Y Sonucu"})?.key,"h2h_3_way_h2","Açık ikinci yarı adı genel maç sonucu anahtarını geçersiz kılmalı.");
assert.equal(BetRules.identifyMarket({key:"correct_score",name:"İlk Yarı Doğru Skor"})?.key,"correct_score_h1","İlk yarı doğru skor genel doğru skor anahtarına karışmamalı.");
assert.equal(BetRules.identifyMarket({key:"alternate_totals",name:"Ev Sahibi 1. Yarı Altı/Üstü 0.5"})?.key,"first_half_home_goal","Ev sahibi ilk yarı 0.5 gol pazarı doğru tanımlanmalı.");
assert.equal(BetRules.identifyMarket({key:"alternate_totals",name:"Deplasman 1. Yarı Altı/Üstü 0.5"})?.key,"first_half_away_goal","Deplasman ilk yarı 0.5 gol pazarı doğru tanımlanmalı.");



const comboCells = [
  {hh:2,ha:1,probability:0.30},
  {hh:1,ha:0,probability:0.20},
  {hh:0,ha:0,probability:0.10},
  {hh:1,ha:1,probability:0.10},
  {hh:0,ha:1,probability:0.20},
  {hh:1,ha:2,probability:0.10}
];
const comboOutcomes = BetRules.buildFirstHalfComboOutcomes(comboCells);
assert.equal(comboOutcomes.length,6);
assert.equal(comboOutcomes.find(item=>item.name==="1 ve Var").p,0.30);
assert.equal(comboOutcomes.find(item=>item.name==="1 ve Yok").p,0.20);
assert.equal(comboOutcomes.find(item=>item.name==="X ve Yok").p,0.10);
assert.equal(comboOutcomes.find(item=>item.name==="X ve Var").p,0.10);
assert.equal(comboOutcomes.find(item=>item.name==="2 ve Yok").p,0.20);
assert.equal(comboOutcomes.find(item=>item.name==="2 ve Var").p,0.10);
const compositeModel = [{
  category:"İlk Yarı",
  name:"Model · İlk Yarı Sonucu ve Karşılıklı Gol",
  market_key:"first_half_result_btts",
  outcomeCount:6,
  samples:30,
  outcomes:comboOutcomes.map(item=>({name:item.name,model_probability:item.p*100}))
}];
const compositeOdds = {
  results:[{sourceProvider:"Nesine",league:"eng.1",match:"Arsenal - Manchester City",bookmakers:[{
    name:"Nesine",markets:[{key:"nesine_market_60",name:"İlk Yarı Sonucu ve Karşılıklı Gol",updatedAt:fresh,outcomes:[
      {name:"1 ve Var",price:2.4},{name:"1 ve Yok",price:3.0},{name:"X ve Var",price:4.5},
      {name:"X ve Yok",price:3.4},{name:"2 ve Var",price:5.0},{name:"2 ve Yok",price:3.2}
    ]}]
  }]}]
};
const compositeJoined=Bot.joinModelAndOdds(compositeModel,compositeOdds,match);
assert.equal(compositeJoined.length,1,"İlk yarı sonuç+KG pazarı model ve gerçek oranla eşleşmeli.");
assert.equal(compositeJoined[0].outcomeCount,6);
assert.equal(compositeJoined[0].outcomes.find(item=>item.name==="2 ve Var").model_probability,10);

const probabilityPriorityMarket = {
  ...compositeJoined[0],
  outcomes: compositeJoined[0].outcomes.map(item => ({
    ...item,
    odds: item.name === "2 ve Var" ? 15 : 1.3
  }))
};
const compositeDecision = Bot.analyzeMarkets([probabilityPriorityMarket])[0];
assert.equal(compositeDecision.pick.selection, "1 ve Var",
  "İY sonucu + KG birleşik pazarında en yüksek model olasılığı tercih edilmeli; yüksek oran tek başına deplasman sonucunu öne geçirmemeli.");
assert.equal(compositeDecision.pick.rawModelProbability, 30);
assert.equal(compositeDecision.valueQualified, false,
  "En olası seçim değer eşiğini karşılamıyorsa değer bahsi olarak işaretlenmemeli.");

{
const htftProbabilities = [30, 15, 10, 10, 10, 8, 7, 5, 5];
const htftNames = ["1/1", "1/X", "1/2", "X/1", "X/X", "X/2", "2/1", "2/X", "2/2"];
const htftMarket = {
  category: "İY/MS",
  name: "Model · İY/MS",
  market_key: "halftime_fulltime",
  samples: 30,
  outcomeCount: 9,
  updatedAt: fresh,
  outcomes: htftNames.map((name, index) => ({
    name,
    model_probability: htftProbabilities[index],
    odds: index === 8 ? 15 : 1.3
  }))
};
const htftDecision = Bot.analyzeMarkets([htftMarket])[0];
assert.equal(htftDecision.pick.selection, "1/1",
  "İY/MS pazarında yüksek oranlı 2/2, modelin en olası 1/1 tahmininin önüne geçmemeli.");
assert.equal(htftDecision.pick.rawModelProbability, 30);
assert.equal(htftDecision.valueQualified, false,
  "İY/MS en olası sonucu oran eşiğini geçmiyorsa değer bahsi olarak işaretlenmemeli.");
}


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
