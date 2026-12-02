"use strict";
const assert = require("node:assert/strict");
const popularity = require("./nesine-popularity.js");

const feed = {
  updatedAt: "2026-12-02T05:00:00.000Z",
  matches: [
    { matchId: "nesine-1", home: "Ev Sahibi", away: "Deplasman", popularBets: [
      { market: "Her iki yarıda karşılıklı gol", selection: "Var/Var", rank: 4, playedCount: 80, sharePercent: 12.5 },
      { market: "Her iki yarıda karşılıklı gol", selection: "Yok/Yok", rank: 1, playedCount: 200, sharePercent: 40 }
    ]},
    { home: "Başka Ev", away: "Başka Dep", popularBets: [
      { market: "İlk yarı karşılıklı gol", selection: "Var", rank: 1, playedCount: 500 }
    ]}
  ]
};
const index = popularity.buildIndex(feed);
assert.equal(index.size, 2, "Yalnızca Nesine Var/Var satırı hem ID hem takım anahtarıyla indekslenmeli.");
assert.equal(index.get("id:nesine-1").selection, "Var/Var");
assert.equal(index.get("teams:evsahibi|deplasman").selection, "Var/Var", "Takım adıyla da eşleşmeli.");
assert.equal(index.get("id:nesine-1").rank, 4, "Var/Var dışındaki daha popüler seçimler Var/Var sinyalini ezmemeli.");
assert.equal(index.get("id:nesine-1").playedCount, 80);
assert.equal(index.get("id:nesine-1").sharePercent, 12.5);
const annotated = popularity.annotateCandidates([
  { matchId:"nesine-1", home:"Ev Sahibi", away:"Deplasman", type:"both_halves_btts" },
  { matchId:"nesine-1", home:"Ev Sahibi", away:"Deplasman", type:"first_half_btts" },
  { matchId:"different-provider-id", home:"Ev Sahibi", away:"Deplasman", type:"both_halves_btts" }
], index);
assert.equal(annotated[0].nesinePopularity.selection, "Var/Var");
assert.equal(annotated[0].popularityBoost, 0.04);
assert.equal(annotated[1].nesinePopularity, undefined, "Popülerlik sinyali başka pazarlara taşmamalı.");
assert.equal(annotated[2].nesinePopularity.selection, "Var/Var", "Farklı sağlayıcı maç kimliğinde takım eşleşmesi kullanılmalı.");
assert.equal(popularity.isVarVar({provider:"Nesine",market:"Her iki yarıda karşılıklı gol",selection:"Var/Var"}),true);
assert.equal(popularity.isVarVar({provider:"iddaa",market:"Her iki yarıda karşılıklı gol",selection:"Var/Var"}),false);
assert.equal(popularity.isVarVar({provider:"Nesine",market:"1. Yarı / 2. Yarı KG",selection:"Evet/Evet"}),true);

const html = `
<html><body>
<section><h2>#1</h2><div>3.672 Kişi Oynadı</div><div>3 Maç</div>
<div>Fransız Guyanası - Saint Vincent ve G.</div><div>3</div>
<button>1. Yarı / 2. Yarı KG - Evet/Evet</button>
<div>El Salvador - Saint Martin</div><div>3</div><button>Toplam Gol - 6+ Gol</button>
</section>
<section><h2>#2</h2><div>1.430 Kişi Oynadı</div><div>ABD - Haiti</div><div>1</div>
<button>1. Yarı / 2. Yarı KG - Evet/Evet</button>
</section>
</body></html>`;
const parsed = popularity.parsePopularCouponsHtml(html);
assert.equal(parsed.matches.length, 2, "Nesine popüler kuponlarındaki Var/Var maçları ayrıştırılmalı.");
assert.equal(parsed.matches[0].home, "Fransız Guyanası");
assert.equal(parsed.matches[0].popularBets[0].playedCount, 3672);
assert.equal(parsed.matches[1].popularBets[0].playedCount, 1430);
const parsedIndex = popularity.buildIndex(parsed);
assert.equal(parsedIndex.get("teams:fransizguyanasi|saintvincentveg").selection, "Var/Var");
assert.equal(parsedIndex.get("teams:abd|haiti").playedCount, 1430);

console.log("BAŞARILI: Nesine Var/Var popülerlik sayfası ayrıştırma, sıralama ve maç eşleştirme testleri geçti.");
