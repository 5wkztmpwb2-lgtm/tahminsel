# Bağımsız Tahmin Motoru — İlk Geriye Dönük Test Bulguları

Tarih: 2026-12-02  
Motor: `0.1.0-shadow`  
Kaynak: `data/latest.json` içindeki lig bazlı tarihsel kayıtlar  
Yöntem: Her hedef maç için yalnızca başlama zamanından önceki maçlar kullanılarak kronolojik walk-forward değerlendirme.

## İlk çalıştırma

- İncelenen tarihsel hedef maç: 7.275
- Modelin yeterli veri bulup tahmin ürettiği maç: 1.410
- İlk/ikinci yarı pazarlarında sonuç verisi bulunan örnek: 1.367
- +6 gol pazarında sonuç örneği: 1.410
- Gelecek maç gölge çalışması: 1.560 fikstür; 699 tahmin üretildi.
- Gölge tahminleri içinde eşleşen oran bulunan maç: 57.

## İlk Brier karşılaştırması

| Pazar | Model Brier | Lig tabanı Brier | İlk değerlendirme |
|---|---:|---:|---|
| İlk yarı KG | 0.1720 | 0.1720 | Neredeyse eşit (Brier skill +0.0002) |
| İkinci yarı KG | 0.2021 | 0.2016 | Model daha kötü (Brier skill -0.0026) |
| Her iki yarı KG | 0.0574 | 0.0581 | Model az farkla daha iyi (Brier skill +0.0120) |
| İlk yarı ev sahibi golü | 0.2540 | 0.2521 | Model daha kötü (Brier skill -0.0075) |
| İlk yarı deplasman golü | 0.2462 | 0.2485 | Model az farkla daha iyi (Brier skill +0.0093) |
| +6 gol | 0.0815 | 0.0828 | Model az farkla daha iyi (Brier skill +0.0157) |

## Kalibrasyon ve eşik bulgusu

İlk yarı KG örneğinde 1.367 maçın olay oranı %21,8; modelin ortalama olasılığı %21,56'dır. Model hiçbir maça %50 veya üzeri olasılık vermediği için %50 eşikte precision hesaplanamamış ve recall %0 kalmıştır. Buna rağmen doğruluk %78,2 görünmektedir; bu, olayın çoğunlukla gerçekleşmemesinden kaynaklanan yanıltıcı bir doğruluk oranıdır.

İkinci yarı KG'de modelin ortalama olasılığı %30,43 iken gözlenen oran %27,8'dir; bu pazar için modelin yukarı yönlü kalibrasyon hatası vardır. Her pazarın kalibrasyon dilimleri yeni raporda ayrı ayrı tutulmaktadır.

## Karar

Bu sonuçlar yeni motorun bahis seçimi üretime alınması için yeterli değildir. Üç pazarda lig tabanına göre küçük iyileşme, iki pazarda kötüleşme, bir pazarda neredeyse eşitlik görülmüştür. Küçük farklar bağımsız doğrulama dönemi, kalibrasyon ve örneklem/lig kırılımları olmadan genellenemez.

Özellikle `accuracyAt50Percent` tek başına başarı ölçütü değildir. Nadir olay pazarlarında sürekli "olmaz" tahmini bile yüksek doğruluk yüzdesi üretebilir. Bu nedenle rapora Brier skill, gözlenen olay oranı, ortalama tahmin olasılığı, precision/recall ve olasılık kalibrasyon dilimleri eklenmiştir.

## Devam şartları

1. Yeni metriklerin CI testleri geçmeli.
2. Lig ve zaman dönemine göre ayrı sonuçlar raporlanmalı.
3. Olasılık kalibrasyonu ayrı bir geçmiş dönem üzerinde öğrenilip daha sonraki dönemde sabitlenerek test edilmeli.
4. Modelin lig tabanı ve marjı temizlenmiş oran olasılığına karşı performansı gösterilmeli.
5. Eşikler ve pazar seçimleri test dönemi sonuçlarına bakılarak ayarlanmamalı.
6. Bu kabul şartları karşılanana kadar motor yalnızca gölge modda kalmalı; mevcut bot ve kupon akışına bağlanmamalı.
