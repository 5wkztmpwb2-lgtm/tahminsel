"use strict";

const assert = require("node:assert/strict");
const {
  buildMarketGroupIndex,
  buildMarkets,
  marketGroupName,
  marketNameOf,
  fallbackMarketName,
  backfillStoredMarketNames,
  countryFromLeagueName
} = require("./nesine-market-odds.js");

const index = buildMarketGroupIndex({
  "1": {
    pageGroups: [{
      pages: [{
        outcomeGroups: [
          { key: 91, id: 12, title: "Maç Sonucu", ctitle: "Maç Sonucu", outcomeMasks: [] },
          { key: 604, id: 604, title: "İlk Yarı / Maç Sonucu", outcomeMasks: [] },
          { key: "corners", MST: 821, title: "Toplam Korner", outcomeMasks: [] }
        ]
      }]
    }]
  }
});
assert.equal(marketGroupName(index.get("91")), "Maç Sonucu");
assert.equal(marketGroupName(index.get("604")), "İlk Yarı / Maç Sonucu");
assert.equal(countryFromLeagueName("Kadınlar Dünya Kup. Ön Eleme Gr."), "Uluslararası",
  "Kadınlar Dünya Kupası eleme grupları uluslararası olarak sınıflandırılmalı.");

const resolvedMarkets = buildMarkets({
  MA: [{
    MST: 603,
    MTID: 91,
    OCA: [{ O: 2.1, ON: "1", N: 1 }, { O: 3.2, ON: "X", N: 2 }]
  }]
}, index);
assert.equal(resolvedMarkets[0].key, "nesine_market_603");
assert.equal(resolvedMarkets[0].name, "Maç Sonucu",
  "MST eşleşmezse MTID üzerinden doğru pazar adı bulunmalı.");

for (const id of ["794", "797", "798", "799", "855", "858", "859", "890", "942"]) {
  assert.equal(fallbackMarketName(id), "Oyuncu Bahisleri",
    "Oyuncu isimli pazarlar genel Nesine kodu yerine oyuncu kategorisinde gösterilmeli: " + id);
}
assert.equal(fallbackMarketName("830"), "Maç Özel Bahisleri");
assert.equal(fallbackMarketName("937"), "Kombine İstatistik Bahisleri");
assert.equal(marketNameOf({ MN: "Nesine Pazarı 799" }, null, 799), "Oyuncu Bahisleri");
assert.equal(marketNameOf({ MN: "Nesine Pazarı 830" }, null, 830), "Maç Özel Bahisleri");

assert.equal(marketGroupName(index.get("821")), "Toplam Korner",
  "Pazar sözlüğü anahtarı farklı alanda döndürülürse MST takma adıyla da bulunmalı.");

assert.equal(marketNameOf({ MN: "Nesine Pazarı 91" }, index.get("91"), 91), "Maç Sonucu",
  "Genel Nesine pazar etiketi, sözlükteki gerçek pazar adıyla değiştirilmelidir.");
assert.equal(marketNameOf({ MN: "Özel Pazar Adı" }, index.get("91"), 91), "Özel Pazar Adı",
  "Sağlayıcının gerçek pazar adı sözlük etiketiyle ezilmemelidir.");
const builtMarkets = buildMarkets({
  MA: [{ MST: 91, MN: "Nesine Pazarı 91", OCA: [{ N: 1, ON: "1", O: "1.75" }] }]
}, index);
assert.equal(builtMarkets[0].name, "Maç Sonucu",
  "Yeni kaydedilen Nesine pazarları da genel etiket yerine gerçek adı kullanmalıdır.");

const nestedIndex = buildMarketGroupIndex({
  data: {
    sports: [{
      sportId: 1,
      pageGroups: [{
        pages: [{
          outcomeGroups: [
            { id: "nested-htft", MST: 604, title: "İlk Yarı / Maç Sonucu" },
            { code: "nested-corners", marketId: 821, title: "Toplam Korner" }
          ]
        }]
      }]
    }]
  }
});
assert.equal(marketGroupName(nestedIndex.get("nested-htft")), "İlk Yarı / Maç Sonucu",
  "Pazar sözlüğü data/sports gibi iç içe sarmalayıcılarda da bulunmalı.");
assert.equal(marketGroupName(nestedIndex.get("nested-corners")), "Toplam Korner",
  "İç içe pazar sözlüğündeki marketId alanı da eşleşmeli.");

const rows = [{
  sourceProvider: "Nesine",
  bookmakers: [{
    markets: [
      { key: "nesine_market_91", name: "Nesine Pazarı 91", outcomes: [] },
      { key: "nesine_market_821", name: "Pazar 821", outcomes: [] },
      { key: "nesine_market_799", name: "Nesine Pazarı 799", outcomes: [] },
      { key: "nesine_market_830", name: "Nesine Pazarı 830", outcomes: [] },
      { key: "other_market_1", name: "Korunacak pazar", outcomes: [] }
    ]
  }]
}];
const changed = backfillStoredMarketNames(rows, index);
assert.equal(changed, 4);
assert.equal(rows[0].bookmakers[0].markets[0].name, "Maç Sonucu");
assert.equal(rows[0].bookmakers[0].markets[1].name, "Toplam Korner");
assert.equal(rows[0].bookmakers[0].markets[3].name, "Oyuncu Bahisleri");
assert.equal(rows[0].bookmakers[0].markets[4].name, "Maç Özel Bahisleri");
assert.equal(rows[0].bookmakers[0].markets[2].name, "Korunacak pazar",
  "Başka sağlayıcıların pazarları değiştirilmemeli.");

console.log("BAŞARILI: Nesine pazar sözlüğü kimlik eşleştirmesi ve eski pazar adı onarımı geçti.");
