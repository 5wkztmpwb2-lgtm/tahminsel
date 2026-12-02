"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("scripts/update-bot-performance.js", "utf8");
assert.match(source, /const matchesByTeams = new Map\(\)/, "Eşleşme araması takım indeksini kullanmalı.");
assert.match(source, /const upcomingMatchIds = new Set\(/, "Yaklaşan maç eşleşmeleri Set ile aranmalı.");
assert.match(source, /const matchesWithAnyPick = new Set\(/, "Tahmin kapsaması Set ile hesaplanmalı.");
assert.match(source, /const reviewSnapshotsById = new Map\(\)/, "Maç inceleme geçmişi maç kimliğine göre indekslenmeli.");
assert.doesNotMatch(source, /upcoming\.some\(m=>String\(m\.id\)===String\(s\.matchId\)\)/, "Geçmiş tahminler için iç içe doğrusal tarama kalmamalı.");
assert.doesNotMatch(source, /snapshotsThisScope\.some\(s=>String\(s\.matchId\)===String\(m\.id\)\)/, "Eksik maç sayımı iç içe doğrusal tarama yapmamalı.");
assert.doesNotMatch(source, /matches\.find\(item=>/, "Maç geri eşleştirmesi takım indeksi kullanmalı.");
const start = source.indexOf("function performanceCategory(row)");
const end = source.indexOf("\nconst categoryGroups", start);
assert.ok(start >= 0 && end > start, "Performans kategorisi fonksiyonu bulunamadı.");
const normStart = source.indexOf("function norm(v)");
const normEnd = source.indexOf("\nfunction riskLevelForProbability", normStart);
assert.ok(normStart >= 0 && normEnd > normStart, "Gerçek normalizasyon fonksiyonu bulunamadı.");
const context = {};
vm.createContext(context);
vm.runInContext(source.slice(normStart, normEnd) + "\n" + source.slice(start, end) + "\nthis.performanceCategory = performanceCategory;", context);

const category = (market, marketKey = "", selection = "") =>
  context.performanceCategory({ market, marketKey, selection });

for (const market of ["Maç Sonucu", "İlk Yarı Sonucu", "İkinci Yarı Sonucu", "1.Y Sonucu", "2.Y Sonucu", "İY/MS", "İlk Yarı / Maç Sonucu", "Maç Sonu Doğru Skor", "Karşılıklı Gol"]) {
  assert.equal(category(market), "Gol ve Maç Sonucu", market + " gol/maç sonucu kategorisine girmeli.");
}
assert.equal(category("Toplam Korner", "", "Üst 9.5"), "Korner");
assert.equal(category("Nesine Pazarı 7", "odds:nesine_market_7", "1.Y 1"), "Gol ve Maç Sonucu");
assert.equal(category("Toplam Kart", "", "Alt 4.5"), "Kart");
assert.equal(category("Oyuncu Gol Atar mı?", "", "Evet"), "Oyuncu Bahisleri");
assert.equal(category("Oyuncu Bahisleri", "odds:nesine_market_799", "Dany Jean 1+"), "Oyuncu Bahisleri");
assert.equal(category("Maç Özel Bahisleri"), "Özel Bahisler");
assert.equal(category("Kombine İstatistik Bahisleri"), "Özel Bahisler");
assert.equal(category("Çifte Şans"), "Gol ve Maç Sonucu");
assert.equal(category("İY", "odds:bilyoner_iy"), "Gol ve Maç Sonucu");
assert.equal(category("Hangi Takım Tur Atlar?"), "Gol ve Maç Sonucu");
assert.equal(category("1.Y Puan ({{SOV}})"), "Gol ve Maç Sonucu");
for (const market of ["Çifte Şans", "ÇŞ / KG", "İY", "1. Yarı Sonucu", "2. Yarı Sonucu", "Tek / Çift", "1. Yarı Tek/Çift", "Hnd. MS ({{AH}})", "asian_handicap", "MS / 2,5", "1. Yarı Skoru", "Maç Skoru", "Hangi Takım Kaç Farkla Kazanır?"]) {
  assert.equal(category(market), "Gol ve Maç Sonucu", market + " gol/maç sonucu kategorisinde sayılmalı.");
}
assert.equal(category("Toplam Şut", "", "Üst 20.5"), "Şut");
assert.equal(category("Toplam Faul", "", "Alt 22.5"), "Faul");
assert.equal(category("Ofsayt", "", "Üst 2.5"), "Ofsayt");
assert.equal(category("Taç Atışı", "", "Üst 30.5"), "Taç");
assert.equal(category("Kaleci Kurtarışları", "", "Üst 3.5"), "Kaleci / Kale Vuruşu");

console.log("BAŞARILI: Türkçe gol, sonuç, devre ve özel bahis kategorisi testleri geçti.");
