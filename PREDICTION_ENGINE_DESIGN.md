# Tahminsel Bağımsız Tahmin Motoru — Tasarım ve Güvenlik Sözleşmesi

## Amaç
Tahminsel'in mevcut arayüzünü, veri toplama hatlarını, bot kararlarını ve kupon motorunu değiştirmeden; ayrı geliştirilen, bağımsız test edilen ve performansı kanıtlandıktan sonra entegre edilebilecek yeni bir futbol tahmin motoru oluşturmak.

## Değişmez güvenlik kuralları
- Geliştirme yalnızca `experiment/new-prediction-engine-2026-12-02` dalında yapılır.
- `main` ve `backup/son-calisan-surum-2026-12-02` dallarına bu çalışma kapsamında yazılmaz.
- İlk aşamalarda `index.html`, mevcut bot karar dosyaları, veri toplayıcıları, oran sağlayıcıları ve kupon motoru değiştirilmez.
- Yeni motor ayrı dosya ve ayrı testlerle çalışır; mevcut botun çıktısını ezmez.
- Tahminler maç başlamadan önceki veri kesitiyle hesaplanır. Başlama saatinden sonraki bilgi, geçmiş testte özellik olarak kullanılamaz.
- Eksik veri sıfır kabul edilmez. Kaynağı/maç kimliği/ev-deplasman yönü doğrulanamayan kayıt dışarıda bırakılır.
- Tahmin, oran ve sonuç kayıtlarında model sürümü, veri kesim zamanı ve kaynak bilgisi tutulur.

## Tahmin öncelikleri
İlk sürüm öncelikle kullanıcının hedeflediği gol pazarlarında uzmanlaşır:
1. İlk yarı karşılıklı gol (btts_h1)
2. İkinci yarı karşılıklı gol (btts_h2)
3. Her iki yarıda karşılıklı gol (both_halves_btts)
4. İlk yarı ev sahibi gol atar
5. İlk yarı deplasman gol atar
6. Maç toplamı 6+ gol (+6)
7. Veri ve oran kapsamı yeterliyse destekleyici toplam gol çizgileri (1.5/2.5/3.5/4.5)

Pazarların adları ve sonuçlandırma kuralları ortak `bet-market-rules.js` sözlüğüyle uyumlu olmalı; yeni motor mevcut sözlüğü değiştirmemelidir.

Bu ilk altı gol pazarı nihai kapsam sınırı değildir. V2'nin çoklu-pazar mimarisi; tarihsel veri ve sonuçlandırma kuralı doğrulanabildiği ölçüde toplam/ takım korneri, sarı-kırmızı kart, şut, isabetli şut ve faul pazarlarına genişletilecektir. Ofsayt, taç ve kale vuruşu gibi pazarlar da kaynak verisi ve güvenilir sonuçlandırma kapsamı oluştuğunda eklenir. Her pazar kendi veri kapsaması, modeli, kalibrasyonu ve başarı raporuyla değerlendirilir; eksik istatistik sıfır veya tahmin olarak uydurulmaz.

## Model tasarımı
- Girdi: kanonik fikstür, maç öncesi tarihsel takım kayıtları, iç/dış saha ayrımı, lig taban oranları, devre skorları ve kapsama/kalite metrikleri.
- Temel gol dağılımı: ev sahibi ve deplasman için ayrı beklenen gol oranları; tarihsel son maçlar, iç/dış saha profili ve lig ortalaması arasında örneklem büyüklüğüne göre küçültme (shrinkage).
- Devre modeli: ilk yarı ve ikinci yarı golleri ayrı modellenir. İkinci yarı istatistikleri yalnızca maç sonu ve devre skoru birlikte mevcutsa hesaplanır.
- Maç skoru olasılık matrisi: gol dağılımından tam skor olasılıkları hesaplanır; buradan pazar olasılıkları türetilir. +6 pazarı toplam golün en az 6 olmasıdır.
- Veri azlığı: lig/takım/ev-deplasman/devre kapsaması düşükse model güveni düşürülür veya seçim üretilmez.
- Piyasa karşılaştırması: sağlayıcı oranları bağımsız piyasa gözlemi olarak saklanır. Marj temizliği yalnızca aynı sağlayıcı ve aynı pazarın tam sonuç seti içinde yapılır. Model olasılığı ile piyasa olasılığı birbirine karıştırılmaz.
- Nihai seçim: yalnızca kalibre edilmiş olasılık, örneklem yeterliliği, güncel ve eşleşmiş oran, pozitif beklenen değer/avantaj ve pazar özelindeki doğrulanmış eşiklerin tamamı sağlanırsa üretilir. Aksi durumda doğru çıktı "seçim yok"tur.

## Test ve kabul kapıları
1. Birim testleri: ev/deplasman yönü, ilk/ikinci yarı ayrımı, eksik/null veriler, +6 sınırı, zaman kesimi, olasılık toplamı ve maç kimliği.
2. Veri sızıntısı testi: her tahmin için yalnızca başlama saatinden önceki kayıtlar kullanılmalı.
3. Zaman sıralı geriye dönük test (walk-forward): model her tarih kesitinde yalnızca o tarihten önceki verilerle eğitilip sonraki maçlarda değerlendirilir.
4. Karşılaştırma tabanları: lig taban oranı ve marjı temizlenmiş bookmaker olasılığı. Yeni motor bunları geçmeden başarılı sayılmaz.
5. Kalibrasyon: Brier skoru, log loss, kalibrasyon dilimleri, pazar bazında isabet, örneklem sayısı ve ROI ayrı raporlanır. Yalnızca isabet yüzdesi başarı kanıtı değildir.
6. Seçim eşiği geçmiş veride optimize edilirse ayrı doğrulama döneminde sabitlenir; test dönemine bakılarak eşik ayarlanmaz.
7. Canlı gölge çalışma: yeni tahminler üretilir ve sonuçlanır, ancak Tahminsel'in mevcut bot/kupon akışına aktarılmaz.
8. Entegrasyon ancak önceden belirlenmiş kabul ölçütleri karşılandıktan ve kullanıcı onayından sonra yapılır.

## İlk kilometre taşı
Mevcut arşiv ve özellik dosyalarının gerçek şeması incelenerek yeni motorun salt-okunur giriş adaptörü ve sentetik verili birim testleri hazırlanır. İlk kilometre taşında üretim verisi değiştirilmez ve Tahminsel arayüzüne hiçbir entegrasyon yapılmaz.
