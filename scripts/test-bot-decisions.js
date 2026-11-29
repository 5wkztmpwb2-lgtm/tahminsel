
const assert = require("node:assert/strict");
const Bot = require("./bot-decisions.js");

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

// 1. Karşılıklı gol Var / Yok eşleştirmesi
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

assert.equal(btts.length, 1);
assert.equal(btts[0].outcomes.length, 2);
assert.equal(btts[0].outcomes[0].name, "Var");
assert.equal(btts[0].outcomes[0].odds, 1.70);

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

assert.equal(wrongMatch.length, 0);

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

assert.equal(incomplete.length, 0);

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

assert.equal(reversedMatch.length, 0);

// 6. Yetersiz geçmiş maç verisiyle eşleşme yapılmamalı
const lowSamples = Bot.joinModelAndOdds(
  [{
    category: "KG",
    name: "Model · Karşılıklı Gol",
    samples: 3,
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

assert.equal(lowSamples.length, 0);

// 7. Eski oran verisiyle seçim yapılmamalı
const staleResult = Bot.evaluateMarket({
  market_key: "btts",
  samples: 30,
  updatedAt: "2020-01-01T00:00:00.000Z",
  outcomeCount: 2,
  outcomes: [
    {
      name: "Var",
      odds: 1.80,
      model_probability: 65
    },
    {
      name: "Yok",
      odds: 2.00,
      model_probability: 35
    }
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
    {
      name: "Arsenal:0|Manchester City:0",
      price: 8.50
    },
    {
      name: "Arsenal:1|Manchester City:0",
      price: 7.00
    }
  ]),
  match
);

assert.equal(incompleteScores.length, 0);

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

// 10. Gerçek oranı olmayan seçime bot tahmini verilmemeli
const noOdds = Bot.evaluateMarket({
  market_key: "btts",
  samples: 30,
  updatedAt: fresh,
  outcomeCount: 2,
  outcomes: [
    {
      name: "Var",
      odds: null,
      model_probability: 65
    },
    {
      name: "Yok",
      odds: 2.00,
      model_probability: 35
    }
  ]
});

assert.equal(noOdds.pick, null);

console.log("BAŞARILI: 10 bot kontrolü tamamlandı.");
