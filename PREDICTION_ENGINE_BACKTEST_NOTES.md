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


## İkinci doğrulama — alan bazlı örneklem ve bağımsız kalibrasyon

Tarih: 2026-12-02  
Kod: alan bazlı istatistik kapsaması + takvim günü ayrımlı 70/30 kalibrasyon  
CI: tüm birim testleri, gölge çalışma ve walk-forward raporu başarılı.

İlk/ikinci yarı oranlarında toplam maç sayısının gerçek devre verisi yerine kullanılmasından doğabilecek sahte örneklem büyüklüğü giderildi. Her istatistik alanının kullanılabilir örnek sayısı ayrı tutuluyor; devre pazarları için en az 3 gerçek devre kaydı bulunmayan takım profili tahmin üretmiyor. İç/dış saha örneği zayıfsa yeterli kapsama sahip genel takım profiline geri dönülüyor.

Kalibrasyon için veriler maç bazında değil takvim günü bazında ayrıldı. Aynı gün oynanan maçlar eğitim ve doğrulama kümelerine bölünmüyor. Bu çalıştırmada 105 eğitim günü (395 tahmin) ve 46 doğrulama günü (972 tahmin) kullanıldı. Platt kalibrasyonu yalnızca eğitim döneminde öğrenildi; doğrulama döneminde sabit tutuldu.

| Pazar | Ham Brier | Kalibre Brier | Kalibre Brier skill / lig tabanı |
|---|---:|---:|---:|
| İlk yarı KG | 0.1753 | 0.1744 | +0.0035 |
| İkinci yarı KG | 0.2053 | 0.2038 | +0.0007 |
| Her iki yarıda KG | 0.0564 | 0.0565 | +0.0061 |
| İlk yarı ev sahibi golü | 0.2536 | 0.2500 | +0.0117 |
| İlk yarı deplasman golü | 0.2456 | 0.2452 | +0.0124 |
| +6 gol | 0.0884 | 0.0883 | +0.0131 |

Kalibrasyon özellikle ikinci yarı KG ve ilk yarı ev sahibi golünde ham modele göre iyileşme sağladı. Her iki yarıda KG'de kalibrasyon Brier skorunu çok az kötüleştirdi; bu pazarda ham model korunmalı veya daha fazla veriyle tekrar değerlendirilmelidir. Tüm altı pazar doğrulama döneminde lig tabanını az farkla geçti; farklar küçük olduğundan henüz bahis seçimi üretime alınması için yeterli kanıt sayılmaz.

Ayrıca rapor artık lig bazlı pazar metriklerini içeriyor ve CI çalıştırmasında JSON raporu 30 gün saklanan bir workflow artifact olarak arşivleniyor.

## Kalan kabul kapıları

- Bağımsız bir sonraki tarih aralığında aynı kalibrasyon prosedürünü yeniden doğrulamak.
- Lig bazlı örnek sayısı ve Brier skill dağılımını inceleyip zayıf liglerde seçim üretimini kapatmak.
- Pazar eşiklerini doğrulama verisine bakarak ayarlamamak.
- Köşe vuruşu, kart, şut, isabetli şut, faul ve veri kapsamı sağlandığında ofsayt/taç/kaleci vuruşu pazarlarını ayrı modeller olarak eklemek; geçmiş veri yoksa tahmin uydurmamak.
- Mevcut bot ve kupon akışına bağlamadan önce gölge performansı ve gerçek oran eşleşmesini daha uzun süre izlemek.

## Çoklu pazar genişlemesi — korner, kart, şut ve faul

Tarih: 2026-12-02  
Walk-forward tarihsel örnekler: korner/şut pazarlarında 2.713; kart pazarlarında 2.793; faul pazarlarında 2.712.  
Bağımsız takvim-günü doğrulaması: 1.936–1.995 pazar örneği.

| Pazar | Genel Brier skill / lig tabanı | Bağımsız doğrulama ham skill | Kalibrasyon sonrası skill |
|---|---:|---:|---:|
| Korner 9+ | +0.0054 | +0.0078 | +0.0159 |
| Korner 10+ | +0.0006 | +0.0032 | +0.0129 |
| Sarı kart 4+ | +0.0072 | +0.0055 | +0.0129 |
| Sarı kart 5+ | +0.0004 | +0.0019 | +0.0094 |
| Kırmızı kart 1+ | -0.0181 | -0.0174 | -0.0034 |
| Şut 20+ | +0.0155 | +0.0209 | -0.0130 |
| Şut 22+ | +0.0210 | +0.0271 | +0.0132 |
| İsabetli şut 8+ | +0.0048 | +0.0058 | +0.0125 |
| Faul 23+ | +0.0449 | +0.0469 | +0.0446 |
| Faul 25+ | +0.0462 | +0.0455 | +0.0432 |

Brier skill pozitif olduğunda model, karşılaştırılan lig tabanından daha iyi Brier skoru üretmiştir. Farkların çoğu küçük/orta düzeydedir; bunlar tek başına bahis tavsiyesi veya kârlılık kanıtı değildir.

- Kırmızı kart pazarı iki dönemde de lig tabanının gerisinde; V2 bu pazarda seçim üretmemeli.
- Şut 20+ pazarında ham olasılık bağımsız dönemde kalibre edilmiş olasılıktan daha iyi; kalibrasyon raporlanır fakat otomatik uygulanmaz.
- Korner, sarı kart, şut, isabetli şut ve faul pazarlarında doğrulama skill'i pozitif.
- Ofsayt, taç atışı ve kale vuruşu alanları için veri adaptörü ve tahmin pazarları eklendi; ancak mevcut arşivde bu istatistiklerin doğrulanabilir örnekleri bulunmadığından test raporunda örnek sayısı 0. Bu pazarlarda gerçek kaynak verisi oluşmadan tahmin üretilmez.

## V2 kapsam ve güvenlik durumu

V2 artık 22 pazar anahtarını tanıyor: 6 gol/devre pazarı; korner, sarı/kırmızı kart, şut, isabetli şut ve faul; ayrıca ofsayt, taç ve kale vuruşu. Her pazar ayrı örneklem sayısı ve ayrı sonuçlandırma kuralıyla değerlendirilir. Maçın devre skoru yoksa korner/kart/şut/faul gibi bağımsız istatistik pazarları yine değerlendirilebilir; devre pazarları sonuçlandırılmaz.

CI akışı her çalıştırmada önce güncel latest.json ve arşivden özellik dosyasını yeniden oluşturur, ardından gölge tahmini, pazar/oran yorumunu ve walk-forward raporunu üretir. Gölge tahmin, yorum ve geriye dönük test JSON dosyaları workflow artifact olarak saklanır. Motor hâlâ izole gölge modundadır; ana bot veya kupon motoruna bağlanmamıştır.


## Çoklu pazar doğrulama ve seçim kapısı — 2026-12-02

PR doğrulama koşusu: 46792292990 (başarılı). Kronolojik doğrulama: 138 eğitim günü / 798 maç ve 60 doğrulama günü / 2.054 maç. Pazar örneklemleri, ilgili istatistik kaydının gerçekten bulunduğu maçlardan hesaplanır.

| Pazar | Örnek | Brier skill / lig tabanı | Geçici durum |
|---|---:|---:|---|
| İlk yarı KG | 1.367 | +0.0005 | Seçim kapalı |
| İkinci yarı KG | 1.367 | -0.0025 | Seçim kapalı |
| Her iki yarıda KG | 1.367 | +0.0123 | Doğrulandı |
| İlk yarı ev sahibi golü | 1.367 | -0.0074 | Seçim kapalı |
| İlk yarı deplasman golü | 1.367 | +0.0097 | Doğrulandı |
| +6 gol | 1.367 | +0.0157 | Doğrulandı |
| İlk yarı 1+ gol | 1.367 | -0.0039 | Seçim kapalı |
| İlk yarı 2+ gol | 1.367 | -0.0066 | Seçim kapalı |
| İlk yarı 3+ gol | 1.367 | +0.0067 | Doğrulandı |
| İkinci yarı 1+ gol | 1.367 | -0.0030 | Seçim kapalı |
| İkinci yarı 2+ gol | 1.367 | -0.0036 | Seçim kapalı |
| İkinci yarı 3+ gol | 1.367 | +0.0029 | Seçim kapalı |
| İkinci yarı ev sahibi golü | 1.367 | +0.0096 | Doğrulandı |
| İkinci yarı deplasman golü | 1.367 | +0.0106 | Doğrulandı |
| Korner 12+ | 2.713 | +0.0029 | Seçim kapalı |
| İlk yarı korner 5+ / 7+ | 590 | -0.0013 / +0.0102 | Örneklem yetersiz |
| İkinci yarı korner 5+ / 7+ | 590 | +0.0158 / +0.0166 | Örneklem yetersiz |
| Korner 9+ | 2.713 | +0.0054 | Doğrulandı |
| Korner 10+ | 2.713 | +0.0006 | Seçim kapalı |
| Sarı kart 4+ | 2.793 | +0.0072 | Doğrulandı |
| Sarı kart 5+ | 2.793 | +0.0004 | Seçim kapalı |
| Kırmızı kart 1+ | 2.793 | -0.0181 | Seçim kapalı |
| Şut 20+ | 2.713 | +0.0155 | Doğrulandı |
| Şut 22+ | 2.713 | +0.0210 | Doğrulandı |
| İsabetli şut 8+ | 2.713 | +0.0048 | Seçim kapalı |
| Faul 23+ | 2.712 | +0.0449 | Doğrulandı |
| Faul 25+ | 2.712 | +0.0462 | Doğrulandı |
| Ofsayt 3+/4+, taç 35+/40+, kale vuruşu 20+/22+ | 0 | — | Tarihsel veri yok; tahmin/seçim kapalı |

Geçici seçim politikası: en az 1.000 sonuçlanmış doğrulama örneği ve lig tabanına karşı en az +0.005 Brier skill. Eşik sağlanmayan pazarlar istatistiksel olarak gösterilebilir fakat oran avantajı olsa bile seçim üretmez. Bu tek holdout raporu kalıcı başarı garantisi değildir; sonraki tarih aralığında tekrar doğrulanmalıdır.

Ofsayt, taç ve kale vuruşu alanları kaynak şemasında ve özellik üretiminde tanımlı; mevcut arşivde doğrulanmış örnek sayısı sıfır. Bu nedenle bot bu pazarlarda sayı uydurmaz. Veri sağlayıcısı geçmiş kayıtları doldurduğunda yeniden değerlendirilir.

## Oran getirisi (ROI) ölçümünün mevcut sınırı

Geriye dönük arşivde sonuç ve istatistikler mevcut olsa da bu V2 backtest girdisinde her maç/pazar için tarihsel bookmaker oranı ve kapanış oranı bulunmuyor. Bu nedenle geçmiş ROI, yield, closing-line value veya gerçek kupon kârı hesaplanmış gibi gösterilmez. Şu an yalnızca gelecekteki maçlarda güncel oran eşleşmesi varsa olasılık-fiyat farkı yorumlanır; gölge çıktıda eşleşen oran bulunan maç sayısı ayrıca raporlanır. ROI ölçümü, zaman damgalı tarihsel oran arşivi bağlandıktan sonra ayrı bir walk-forward test olarak eklenmelidir.

