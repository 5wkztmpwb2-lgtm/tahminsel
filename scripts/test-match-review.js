"use strict";
const assert = require("node:assert/strict");
const { picksForMatchReview } = require("./match-review.js");
const match = { id: "archive-1", home: "Beşiktaş", away: "Galatasaray", date: "2026-11-30T18:00:00Z" };
const snapshots = [
  { id: "1", matchId: "odds-event-1", home: "Besiktas", away: "Galatasaray", kickoff: "2026-11-30T18:05:00Z", market: "Maç Sonucu", selection: "Ev Sahibi" },
  { id: "2", matchId: "archive-1", home: "Other", away: "Teams", kickoff: "2026-11-30T18:00:00Z", market: "Korner", selection: "Üst 8.5" },
  { id: "3", matchId: "other", home: "Galatasaray", away: "Beşiktaş", kickoff: "2026-11-30T18:00:00Z", market: "Maç Sonucu" },
  { id: "4", matchId: "other", home: "Beşiktaş", away: "Galatasaray", kickoff: "2026-12-03T18:00:00Z", market: "Maç Sonucu" }
];
const picks = picksForMatchReview(match, snapshots);
assert.deepEqual(picks.map(row => row.id), ["1", "2"],
  "Maç ID'leri sağlayıcılar arasında farklı olsa da aynı ev sahibi/deplasman ve başlangıç saatiyle bot tercihleri bulunmalı; ters saha sırası ve uzak tarih eşleşmemeli.");
console.log("BAŞARILI: Maç sonu bot incelemesi sağlayıcılar arası maç kimliği farkını çözüyor.");
