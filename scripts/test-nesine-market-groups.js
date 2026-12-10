"use strict";

const assert = require("node:assert/strict");
const {
  buildMarketGroupIndex,
  buildObservedMarketNameIndex,
  buildMarkets,
  marketGroupName,
  marketNameOf,
  fallbackMarketName,
  backfillStoredMarketNames,
  countryFromLeagueName,
  buildNesineOpenFixtures,
  findExistingFixture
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
    PERIOD: "IY",
    OCA: [{ O: 2.1, ON: "1", N: 1 }, { O: 3.2, ON: "X", N: 2 }]
  }]
}, index);
assert.equal(resolvedMarkets[0].key, "nesine_market_603");
assert.equal(resolvedMarkets[0].sourceProvider, "Nesine");
assert.equal(resolvedMarkets[0].providerMarketId, "603");
assert.equal(resolvedMarkets[0].period, "IY");
assert.equal(resolvedMarkets[0].providerMarketGroupId, 91);
assert.equal(resolvedMarkets[0].outcomes[0].sourceProvider, "Nesine");
assert.equal(resolvedMarkets[0].outcomes[0].providerSelectionId, 1);
assert.equal(resolvedMarkets[0].providerMarketId, "603");
assert.equal(resolvedMarkets[0].outcomes[0].providerSelectionId, 1);
assert.equal(resolvedMarkets[0].name, "Maç Sonucu",
  "MST eşleşmezse MTID üzerinden doğru pazar adı bulunmalı.");

const observedNames = buildObservedMarketNameIndex([{
  MA: [{ MST: 603, MTID: 12, OCA: [{ N: 1, ON: "Alt", O: 1.9 }] }]
}], index);
assert.equal(observedNames.get("603"), "Maç Sonucu",
  "Canlı bültendeki MST kodu, MTID sözlüğüyle eski kayıtlar için adlandırılmalı.");
const oldRows = [{ bookmakers: [{ markets: [
  { key: "nesine_market_603", name: "Nesine Pazarı 603", outcomes: [] }
]}]}];
assert.equal(backfillStoredMarketNames(oldRows, index, observedNames), 1);
assert.equal(oldRows[0].bookmakers[0].markets[0].name, "Maç Sonucu");

for (const id of ["794", "797", "798", "799", "855", "858", "859", "890", "942"]) {
  assert.equal(fallbackMarketName(id), "Oyuncu Bahisleri",
    "Oyuncu isimli pazarlar genel Nesine kodu yerine oyuncu kategorisinde gösterilmeli: " + id);
}
assert.equal(fallbackMarketName("3"), "Çifte Şans");
assert.equal(fallbackMarketName("92"), "Çifte Şans");
assert.equal(fallbackMarketName("100"), "Maç Handikapı");
assert.equal(fallbackMarketName("60"), "İlk Yarı Gol");
assert.equal(fallbackMarketName("86"), "Maç Sonu Doğru Skor");
assert.equal(fallbackMarketName("101"), "Toplam Gol");
assert.equal(fallbackMarketName("603"), "Ev Sahibi Gol");
assert.equal(fallbackMarketName("604"), "Deplasman Gol");
assert.equal(fallbackMarketName("717"), "İlk Yarı Doğru Skor");
assert.equal(fallbackMarketName("792"), "Oyuncu Bahisleri");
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
assert.equal(marketNameOf({ MN: "Kart Puanı ({{SOV}})" }, null, 658), "Kart Puanı",
  "Nesine'nin çizgi yer tutucusu pazar adında ham metin olarak gösterilmemeli.");
const cardMarket = buildMarkets({
  MA: [{
    MST: 658,
    MN: "Kart Puanı ({{SOV}})",
    SOV: 2.5,
    OCA: [{ N: 1, ON: "Üst", O: "1.80" }]
  }]
}, index);
assert.equal(cardMarket[0].name, "Kart Puanı");
assert.equal(cardMarket[0].point, 2.5, "Kart puan çizgisi pazar adından ayrı korunmalı.");
const builtMarkets = buildMarkets({
  MA: [{ MST: 91, MN: "Nesine Pazarı 91", OCA: [{ N: 1, ON: "1", O: "1.75" }] }]
}, index);
assert.equal(builtMarkets[0].providerMarketId, "91");
assert.equal(builtMarkets[0].outcomes[0].providerSelectionId, 1);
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
assert.equal(rows[0].bookmakers[0].markets[2].name, "Oyuncu Bahisleri");
assert.equal(rows[0].bookmakers[0].markets[3].name, "Maç Özel Bahisleri");
assert.equal(rows[0].bookmakers[0].markets[4].name, "Korunacak pazar",
  "Başka sağlayıcıların pazarları değiştirilmemeli.");

console.log("BAŞARILI: Nesine pazar sözlüğü kimlik eşleştirmesi ve eski pazar adı onarımı geçti.");

const openFixtures = buildNesineOpenFixtures([
  { sourceProvider: "BSD", eventId: "other", home: "A", away: "B", kickoff: "2026-12-04T12:00:00Z", bookmakers: [{ key: "nesine", markets: [{ outcomes: [{ price: 1.8 }] }] }] },
  { sourceProvider: "Nesine", eventId: "closed", home: "C", away: "D", kickoff: "2026-12-04T12:00:00Z", bookmakers: [{ key: "nesine", markets: [{ outcomes: [] }] }] },
  { sourceProvider: "Nesine", eventId: "open", league: "tur.1", leagueName: "Süper Lig", country: "Türkiye", home: "E", away: "F", kickoff: "2026-12-04T13:00:00Z", bookmakers: [{ key: "nesine", markets: [{ outcomes: [{ name: "1", price: 1.75 }] }] }] }
], Date.parse("2026-12-03T00:00:00Z"));
assert.equal(openFixtures.length, 1, "Yalnızca gerçek Nesine oranı bulunan gelecek maçlar fikstüre eklenmeli.");
assert.equal(openFixtures[0].eventId, "open");
assert.equal(openFixtures[0].leagueName, "Süper Lig");

const exactExisting = {
  id: "uefa.europa.conf-existing",
  leagueSlug: "uefa.europa.conf",
  leagueName: "UEFA Konferans Ligi",
  country: "Uluslararası",
  home: "Brighton",
  away: "Monaco",
  date: "2026-12-10T20:00:00.000Z"
};
const exactNesineEvent = { HN: "Brighton", AN: "Monaco" };
const exactKickoff = Date.parse(exactExisting.date);
assert.equal(
  findExistingFixture([exactExisting], exactNesineEvent, "Uluslararası", "UEFA Konferans Ligi", exactKickoff),
  exactExisting,
  "Nesine event must map to the same canonical UEFA competition, ordered teams and exact kickoff"
);
assert.equal(
  findExistingFixture([{ ...exactExisting, leagueSlug: "eng.1", country: "İngiltere", leagueName: "Premier League" }], exactNesineEvent, "Uluslararası", "UEFA Konferans Ligi", exactKickoff),
  null,
  "same teams and kickoff in a different competition must not be merged"
);
assert.equal(
  findExistingFixture([{ ...exactExisting, date: "2026-12-10T20:06:00.000Z" }], exactNesineEvent, "Uluslararası", "UEFA Konferans Ligi", exactKickoff),
  null,
  "Nesine fixture merge must reject kickoff differences beyond five minutes"
);
assert.equal(
  findExistingFixture([{ ...exactExisting, home: "Monaco", away: "Brighton" }], exactNesineEvent, "Uluslararası", "UEFA Konferans Ligi", exactKickoff),
  null,
  "Nesine fixture merge must preserve home/away order"
);
assert.equal(
  findExistingFixture([exactExisting, { ...exactExisting, id: "duplicate-candidate" }], exactNesineEvent, "Uluslararası", "UEFA Konferans Ligi", exactKickoff),
  null,
  "multiple candidates must be quarantined instead of selecting the first"
);


const exactExisting = {
  id: "uefa.europa.conf-existing",
  leagueSlug: "uefa.europa.conf",
  leagueName: "UEFA Konferans Ligi",
  country: "Uluslararası",
  home: "Brighton",
  away: "Monaco",
  date: "2026-12-10T20:00:00.000Z"
};
const exactNesineEvent = { HN: "Brighton", AN: "Monaco" };
assert.equal(
  findExistingFixture([exactExisting], exactNesineEvent, "Uluslararası", "UEFA Konferans Ligi", Date.parse(exactExisting.date)),
  exactExisting,
  "Nesine event must map to the same canonical UEFA competition, ordered teams and exact kickoff"
);
assert.equal(
  findExistingFixture([{ ...exactExisting, leagueSlug: "eng.1", country: "İngiltere", leagueName: "Premier League" }], exactNesineEvent, "Uluslararası", "UEFA Konferans Ligi", Date.parse(exactExisting.date)),
  null,
  "same teams and kickoff in a different competition must not be merged"
);
assert.equal(
  findExistingFixture([{ ...exactExisting, date: "2026-12-10T20:06:00.000Z" }], exactNesineEvent, "Uluslararası", "UEFA Konferans Ligi", Date.parse(exactExisting.date)),
  null,
  "Nesine fixture merge must reject kickoff differences beyond five minutes"
);
assert.equal(
  findExistingFixture([{ ...exactExisting, home: "Monaco", away: "Brighton" }], exactNesineEvent, "Uluslararası", "UEFA Konferans Ligi", Date.parse(exactExisting.date)),
  null,
  "Nesine fixture merge must preserve home/away order"
);

