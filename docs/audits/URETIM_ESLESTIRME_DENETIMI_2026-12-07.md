# Üretim Bahis Eşleştirme Denetimi
Tarih: 2026-12-07
Dal: `v2-clean-start`
Denetlenen commit: `864b93c96eab4667e5594a8a32b85c113a06a79c`
Kaynaklar: `src/domain/bets/catalog.ts`, `src/domain/bets/production-mappings.ts`, `tests/nesine-reference-mappings.test.ts`

## Sayısal özet
- Katalog market satırı: **237**
- Katalogda `verification: verified`: **79**
- Katalogda `verification: unverified` / bekleyen: **158**
- Doğrulanmış olup Nesine production eşleştirmesi bulunan market kimliği: **39**
- Doğrulanmış görünüp Nesine production eşleştirmesi bulunmayan: **40**
- Doğrulanmamış/karantinadaki market: **158**
- Production mapping içindeki benzersiz market kimliği: **82** (katalog satırı sayısıyla aynı ölçü değildir; bir market birden çok raw label/line alabilir).

> Not: Bu sayım katalog doğrulama bayrağı ile Nesine production mapping varlığını ayrı ölçer. Katalogda doğrulanmış olmak, Nesine canlı bülteninde kullanılabilir seçim kimliği bulunduğu anlamına gelmez. Eşleşmesi bulunmayan 40 market üretime açık kabul edilmemelidir.

## Canlı kalan süre sonuçları
- `remaining-match-result` ve `remaining-first-half-result` katalogda doğrulanmış görünür, ancak `production-mappings.ts` içinde Nesine eşleştirmesi yoktur.
- Her iki market de production tarafında eşleşmeyen/kapalı kabul edildi.
- Yeni testler, bu iki marketin 1/X/2 ham seçimleri için `unknown` dönmesini zorunlu kılar; bülten kimliği kanıtlanana kadar eşleştirme eklenmez.

## Diğer/özel market durumu
- İlk yarı skor “Diğer” ve maç skoru: seçenek/kimlik listesi yok; kapalı.
- İlk/ikinci yarı ilave süre golü: kapsam açıklaması var, seçimler ve production mapping yok; kapalı.
- VAR, kaleci kurtarışı, kale vuruşu, top çalma, pas arası, taç, ofsayt, şut, faul, pas, topa sahip olma ve diğer dinamik istatistik satırları: kaynak açıklaması bulunanlar dahi Nesine ham seçim/çizgi eşleştirmesi olmadan kapalı.
- Kart Ceza Puanı: ayrı karantina; kart sayım kuralı puan formülü değildir.
- Oyuncu marketleri kapsam dışı ve üretime kapalı.
- Doğrulanmamış seçim şablonları sadece semantik şema; seçim/çizgi üretme izni değildir.

## Anlamlandırma testleri
Mevcut testlerde doğru eşleşme, hatalı/uydurulmuş seçim, değiştirilmiş operatör etiketi, yanlış çizgi ve bookmaker ayrımı kapsanıyordu. Bu committe eklenen testler:
- Kalan maç / kalan ilk yarı 1-X-2 için kanıt yokken fail-closed `unknown`.
- Doğru 1/X/2 kodları ile boş, hatalı, eksik ve bilinmeyen kodların ayrımı.
- Maç sonucu marketine ilgisiz çizgi parametresi verilince `unknown`.

Test dosyası güncellendi; bu çalışma ortamında Vitest çalıştırma imkânı bulunmadığından yeni testlerin çalıştırma sonucu **henüz doğrulanmadı**.

## Koruma
- `production-mappings.ts` değiştirilmedi.
- Dört korumalı model dosyasına dokunulmadı.
- Kanıtsız Nesine seçimi/çizgisi, Asya çeyrek çizgisi veya varsayılan değer eklenmedi.
- BSD API kotası kullanılmadı.
