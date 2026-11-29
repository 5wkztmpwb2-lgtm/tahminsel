
const assert = require("node:assert/strict");
const Bot = require("./bot-decisions.js");

console.log("Tahminsel gerçek pazar eşleştirme testleri başladı.");

const fresh = new Date().toISOString();

// 1. Var / Yok eşleştirmesi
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
  {
    results: [{
      league: "eng.1",
      match: "Arsenal - Manchester City",
      bookmakers: [{
        name: "Test Bookmaker",
        markets: [{
          key: "btts",
          updatedAt: fresh,
          outcomes: [
            { name: "Yes", price: 1.70 },
            { name: "No", price: 2.20 }
          ]
        }]
      }]
    }]
  },
  {
    leagueSlug: "eng.1",
    home: "Arsenal",
    away: "Manchester City"
  }
);

assert.equal(btts.length, 1);
assert.equal(btts[0].outcomes.length, 2);
assert.equal(btts[0].outcomes[0].name, "Var");
assert.equal(btts[0].outcomes[0].odds, 1.70);

// 2. Üst / Alt ve çizgi eşleştirmesi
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
  {
    results: [{
      league: "eng.1",
      match: "Arsenal - Manchester City",
      bookmakers: [{
        name: "Test Bookmaker",
        markets: [{
          key: "alternate_totals_corners",
          updatedAt: fresh,
          outcomes: [
            { name: "Over", price: 1.80, point: 9.5 },
            { name: "Under", price: 2.00, point: 9.5 },
            { name: "Over", price: 2.10, point: 10.5 },
            { name: "Under", price: 1.70, point: 10.5 }
          ]
        }]
      }]
    }]
  },
  {
    leagueSlug: "eng.1",
    home: "Arsenal",
    away: "Manchester City"
  }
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
  {
    leagueSlug: "eng.1",
    home: "Arsenal",
    away: "Manchester City"
  }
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
  {
    results: [{
      league: "eng.1",
      match: "Arsenal - Manchester City",
      bookmakers: [{
        name: "Test Bookmaker",
        markets: [{
          key: "btts",
          updatedAt: fresh,
          outcomes: [
            { name: "Yes", price: 1.80 }
          ]
        }]
      }]
    }]
  },
  {
    leagueSlug: "eng.1",
    home: "Arsenal",
    away: "Manchester City"
  }
);

assert.equal(incomplete.length, 0);

console.log("BAŞARILI: Var/Yok, Üst/Alt, çizgiler ve maç eşleşmesi doğru.");
