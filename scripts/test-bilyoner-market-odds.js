"use strict";
const assert = require("node:assert/strict");
const api = require("./bilyoner-market-odds.js");

const fixture = {
  leagueSlug: "tur.1",
  league: "Türkiye · Süper Lig",
  home: "Galatasaray",
  away: "Fenerbahçe",
  date: "2026-11-30T18:00:00+03:00"
};
const event = {
  id: 12345,
  htn: "Galatasaray",
  atn: "Fenerbahçe",
  lgn: "Süper Lig",
  esd: "2026-11-30T18:00:00+03:00",
  marketGroups: [
    { id: 901, n: "Maç Sonucu", odds: [
      { id: 11, n: "MS 1", val: "2,10" },
      { n: "MS X", val: "3.40" },
      { n: "MS 2", val: "3.25" }
    ]},
    { n: "Alt/Üst 2,5", odds: [
      { n: "Alt", val: "1.80" },
      { n: "Üst", val: "1.95" },
      { n: "Kapalı", val: "0" }
    ]}
  ]
};
assert.equal(api.sameEvent(fixture, event), true, "Ev/deplasman yönü ve saat eşleşmeli.");
assert.equal(api.sameEvent(fixture, { ...event, htn: "Fenerbahçe", atn: "Galatasaray" }), false, "Ters fikstür eşleşmemeli.");
assert.equal(api.toPrice("2,15"), 2.15);
assert.equal(api.toPrice("0"), null);
const collected = api.collectRows({ events: { "12345": event } }, [fixture]);
assert.equal(collected.eventsSeen, 1);
assert.equal(collected.matchedFixtures, 1);
assert.equal(collected.rows[0].sourceProvider, "Bilyoner");
assert.equal(collected.rows[0].bookmakers[0].name, "Bilyoner");
assert.equal(collected.rows[0].bookmakers[0].markets.length, 2);
assert.equal(collected.rows[0].bookmakers[0].markets[0].providerMarketId, "901");
assert.equal(collected.rows[0].bookmakers[0].markets[0].outcomes[0].providerSelectionId, 11);
assert.equal(collected.rows[0].bookmakers[0].markets[0].outcomes[0].price, 2.10);
assert.equal(collected.rows[0].bookmakers[0].markets[0].sourceProvider, "Bilyoner");
assert.equal(collected.rows[0].bookmakers[0].markets[0].providerMarketId, 101);
assert.equal(collected.rows[0].bookmakers[0].markets[0].outcomes[0].providerSelectionId, 1001);
assert.equal(collected.rows[0].bookmakers[0].markets[1].outcomes.length, 2, "Pasif 0 oranı kaydedilmemeli.");
assert.equal(api.collectRows({ events: { "1": event } }, []).rows.length, 0, "Ana fikstürde bulunmayan maç oranları havuza eklenmemeli.");
async function testHttpErrorDetail() {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: false,
    status: 400,
    text: async () => '{"error":"invalid bulletinType"}'
  });
  try {
    await assert.rejects(api.fetchBilyoner(), /Bilyoner HTTP 400:.*invalid bulletinType/);
  } finally {
    global.fetch = originalFetch;
  }
}
testHttpErrorDetail().then(() => {
  console.log("BAŞARILI: Bilyoner pazar eşleştirme, oran normalizasyonu ve HTTP hata teşhisi testleri geçti.");
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
