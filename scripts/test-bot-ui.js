"use strict";

const assert = require("node:assert/strict");

global.TahminselBot = {
  joinModelAndOdds: (markets, odds, match) => [
    { markets, odds, match }
  ],
  analyzeMarkets: () => [
    {
      market: "Maç Toplam Korner",
      point: 9.5,
      pick: {
        selection: "Üst",
        expectedValue: 5
      }
    }
  ]
};

const ui = require("./bot-ui.js");

assert.equal(ui.normalize("İlk Yarı Korner"), "ilk yari korner");
assert.equal(ui.side("Var"), "yes");
assert.equal(ui.side("Yok"), "no");
assert.equal(ui.side("Üst 9.5"), "over");
assert.equal(ui.side("Alt 9,5"), "under");

const decisions = ui.getDecisions(
  { home: "Arsenal", away: "Manchester City" },
  [],
  []
);

assert.equal(decisions.length, 1);

const market = { name: "Maç Toplam Korner" };

assert.ok(
  ui.findPick(decisions, market, { name: "Üst 9.5" })
);

assert.equal(
  ui.findPick(decisions, market, { name: "Alt 9.5" }),
  null
);

assert.equal(
  ui.findPick(decisions, market, { name: "Üst 10.5" }),
  null
);

const categoryMatchedDecision = [{
  category: "Korner",
  market: "Model · Maç Toplam Korner",
  point: 9.5,
  pick: { selection: "Üst 9.5", modelProbability: 64 }
}];

assert.ok(
  ui.findPick(
    categoryMatchedDecision,
    { name: "Gerçek Oran · Maç Toplam Korner", category: "Korner", point: 9.5 },
    { name: "Üst 9.5" }
  ),
  "Bot seçimi gerçek oran kartında kategori ve çizgi üzerinden eşleşmeli."
);

const providerMarketDecisions = [
  {
    category: "Gol",
    market: "Model · Toplam Gol",
    market_key: "totals",
    point: 2.5,
    pick: { selection: "Üst 2.5", modelProbability: 70 }
  },
  {
    category: "Gol",
    market: "Model · İlk Yarı Toplam Gol",
    market_key: "totals_h1",
    point: 2.5,
    pick: { selection: "Alt 2.5", modelProbability: 80 }
  }
];
assert.equal(
  ui.findPick(
    providerMarketDecisions,
    { name: "Gerçek Oran · İlk Yarı Toplam Gol", category: "Gol", market_key: "totals_h1", point: 2.5 },
    { name: "Üst 2.5" }
  ),
  null,
  "Bot başka bir pazar türündeki seçimi aynı kategori diye işaretlememeli."
);
assert.equal(
  ui.findPick(
    providerMarketDecisions,
    { name: "Gerçek Oran · İlk Yarı Toplam Gol", category: "Gol", market_key: "totals_h1", point: 2.5 },
    { name: "Alt 2.5" }
  ),
  providerMarketDecisions[1],
  "Bot aynı API pazar anahtarındaki doğru seçimi eşleştirmeli."
);

const htftDecision = [{
  market: "Model · İY/MS",
  pick: { selection: "2/1", modelProbability: 8, riskPercent: 92 }
}];
assert.ok(
  ui.findPick(
    htftDecision,
    { name: "İY/MS" },
    { name: "2/1" }
  ),
  "İY/MS sürpriz tercihi gerçek oran kartında işaretlenmeli."
);


const modelPreferenceOnly = [{
  market: "Model · İY/MS",
  market_key: "halftime_fulltime",
  pick: null,
  preferred: { selection: "1/1", modelProbability: 30, rawModelProbability: 30 },
  valueQualified: false
}];
const displayedPreference = ui.findPick(
  modelPreferenceOnly,
  { name: "İY/MS", market_key: "halftime_fulltime" },
  { name: "1/1" }
);
assert.ok(displayedPreference, "Oran avantajı olmayan en olası model tercihi bot ekranında görünmeli.");
assert.equal(displayedPreference.pick.selection, "1/1");
assert.equal(displayedPreference.valueQualified, false,
  "Model tercihi gösterilirken kuponluk değer bahsi gibi işaretlenmemeli.");
assert.equal(
  ui.findPick(modelPreferenceOnly, { name: "İY/MS", market_key: "halftime_fulltime" }, { name: "2/2" }),
  null,
  "Bot yalnızca en olası İY/MS sonucunu işaretlemeli."
);

const gradeMarket = {
  samples: 30,
  outcomes: [
    { name: "Var", odds: 2, model_probability: 75 },
    { name: "Yok", odds: 2, model_probability: 25 }
  ]
};
const strong = ui.getOutcomeAnalysis(gradeMarket, gradeMarket.outcomes[0]);
const weak = ui.getOutcomeAnalysis(gradeMarket, gradeMarket.outcomes[1]);
assert.equal(strong.grade, "grade-green");
assert.equal(strong.stars, "★");
assert.equal(weak.grade, "grade-red");
assert.equal(weak.stars, "★");
assert.ok(strong.comment.length > 20);
assert.ok(weak.comment.length > 20);

const modelOnly = ui.getOutcomeAnalysis(
  { samples: 20, outcomes: [{ name: "Üst 2.5", odds: null, model_probability: 61 }] },
  { name: "Üst 2.5", odds: null, model_probability: 61 }
);
assert.equal(modelOnly.label, "MODEL TAHMİNİ · ORAN YOK");
assert.ok(modelOnly.comment.includes("%61.0"));

const missingModel = ui.getOutcomeAnalysis(
  { samples: 30, outcomes: [{ name: "Var", odds: 1.8, model_probability: null }] },
  { name: "Var", odds: 1.8, model_probability: null }
);
assert.equal(missingModel.label, "MODEL VERİSİ YOK");
assert.ok(missingModel.comment.includes("tahmin uydurulmadı"));

const smallSample = ui.getOutcomeAnalysis(
  { samples: 4, outcomes: gradeMarket.outcomes },
  gradeMarket.outcomes[0]
);
assert.equal(smallSample.label, "GÜÇLÜ TERCİH");
assert.equal(smallSample.stars, "★");
assert.ok(smallSample.comment.length > 20);
assert.ok(Number.isFinite(smallSample.edge), "Az maç verisinde de oran-model karşılaştırması yapılmalı.");

const singleSample = ui.getOutcomeAnalysis(
  { samples: 1, outcomes: gradeMarket.outcomes },
  gradeMarket.outcomes[0]
);
assert.notEqual(singleSample.label, "GEÇMİŞ VERİ YOK");
assert.equal(singleSample.stars, "★");

console.log("BAŞARILI: Bot arayüzü seçim eşleştirme testleri geçti.");
