# Tahminsel — Taraf Bahisleri Kapanış Kaydı
Tarih: 2026-12-07
Dal: v2-clean-start

## Kapanış kapsamı
Taraf Bahisleri kaynak kodu/katalog kontrolünde beş grup mevcut eşleştirmeleriyle kayıt altına alındı:
1. Maç Sonucu — 1 / X / 2.
2. Çifte Şans — 1X / 12 / X2.
3. İlk Yarı/Maç Sonucu — dokuz kombinasyon.
4. Handikaplı Maç Sonucu — Avrupa üç-yollu handikap; çizgiye özgü kayıtlar.
5. Hangi Takım Kaç Farkla Kazanır — ev/deplasman 1, 2, 3+ fark ve beraberlik.

Bu kayıt kod/katalog eşleşmesinin varlığını sabitler; her fikstürdeki canlı bülten fiyatı veya tüm sağlayıcı seçim kimliklerinin bağımsız doğrulandığı anlamına gelmez. Kanıtı eksik seçenekler kapalı kalır.

## Değişmez kurallar
- BSD API kotası kullanılmayacak.
- Kaynakta olmayan seçim veya anlam tahmin edilmeyecek.
- Bültenin belirlediği çizgi sabit varsayılmayacak.
- Avrupa yarım çizgileri dışında Asya çeyrek çizgileri kabul edilmeyecek.
- Doğrulanmamış marketler tahmin üretimine açılmayacak.
- Bu kapanış kaydı yeni modüle geçiş izni değildir.

## Referans
Taraf bahisleri önceki kontrol dayanağı: `481292d5b53f2dfe70e4fe0fc3e923f7a3f6a9ef`.
Gol bahisleri kontrolü ayrı kayıt ve karantina durumu altında yürütülür.
