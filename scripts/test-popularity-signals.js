"use strict";
const assert = require("node:assert/strict");
const signals = require("./popularity-signals.js");
const now = Date.parse("2026-12-02T08:00:00.000Z");
const index = signals.buildIndex({sources:[
 {provider:"Nesine",updatedAt:"2026-12-02T07:00:00.000Z",matches:[{home:"Arsenal",away:"Chelsea",popularBets:[
  {market:"Her iki yarıda karşılıklı gol",selection:"Var/Var",playedCount:900,sharePercent:12,rank:2},
  {market:"Her iki yarıda karşılıklı gol",selection:"Yok/Yok",playedCount:9000,rank:1}
 ]}]},
 {provider:"Bilyoner",updatedAt:"2026-12-02T06:00:00.000Z",matches:[{home:"Arsenal",away:"Chelsea",markets:[
  {market:"1. Yarı / 2. Yarı KG",selection:"Evet/Evet",playedCount:300,rank:4}
 ]}]},
 {provider:"Misli",updatedAt:"2026-12-02T05:00:00.000Z",matches:[{home:"Arsenal",away:"Chelsea",bets:[
  {market:"Both halves BTTS",selection:"Yes/Yes",count:120}
 ]}]},
 {provider:"UnknownBook",updatedAt:"2026-12-02T07:00:00.000Z",matches:[{home:"Arsenal",away:"Chelsea",bets:[
  {market:"Her iki yarıda karşılıklı gol",selection:"Var/Var",playedCount:99999}
 ]}]},
 {provider:"Oley",updatedAt:"2026-11-20T07:00:00.000Z",matches:[{home:"Arsenal",away:"Chelsea",bets:[
  {market:"Her iki yarıda karşılıklı gol",selection:"Var/Var",playedCount:99999}
 ]}]}
]},now);
const rows=index.get("arsenal|chelsea");
assert.equal(rows.length,3,"Yalnızca izinli ve güncel kaynaklar alınmalı.");
assert.equal(signals.providerName("NotNesineMirror"),null,"İsim içinde sağlayıcı adı geçen ilgisiz kaynak kabul edilmemeli.");
assert.deepEqual(rows.map(x=>x.provider).sort(),["bilyoner","misli","nesine"]);
const candidate={matchId:"a",home:"Arsenal",away:"Chelsea",type:"both_halves_btts",selection:"Var/Var",probability:.64,expectedValue:.08};
const annotated=signals.annotateCandidates([candidate],index)[0];
assert.equal(annotated.popularityProviders,3);
assert.equal(annotated.popularityPlayedCount,1320);
assert.ok(annotated.popularityBoost>0 && annotated.popularityBoost<=signals.MAX_BOOST);
assert.equal(signals.annotateCandidates([{...candidate,type:"first_half_btts"}],index)[0].popularityBoost,undefined);
assert.equal(signals.buildIndex({sources:[{provider:"Nesine",updatedAt:"2026-11-20T00:00:00Z",matches:[{home:"A",away:"B",bets:[{market:"Her iki yarıda karşılıklı gol",selection:"Var/Var",playedCount:4}]}]}]},now).size,0);
console.log("BAŞARILI: Popülerlik katmanı kaynak doğrulama, 72 saat tazelik, Var/Var filtreleme, çoklu sağlayıcı birleştirme ve sınırlı karar desteği testleri geçti.");
