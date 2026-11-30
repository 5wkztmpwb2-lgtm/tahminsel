# tahminsel

## Veri ve oran kaynağı

- Fikstür, bahis pazarı ve oran verilerinin tek sağlayıcısı Bzzoiro Sports Data (BSD)'dir.
- BSD günlük istek kotası 7.500'dür; The Odds API veya ikinci bir oran anahtarı kullanılmaz.
- Fikstürler 30 günlük ufukta tutulur. Oranlar sağlayıcıda yayımlandığında, özellikle maç başlangıcına yakın 72 saatlik pencerede otomatik güncellenir.
- Sağlayıcının henüz oran yayımlamadığı maçlar eksik veri olarak işaretlenir; tahmin motoru bunlara sahte oran atamaz.
- Tam zamanlı gol çizgileri Avrupa tipi 0.5, 1.5, 2.5 ve 3.5 olarak modellenir.

## İstatistik sağlayıcıları ve veri bütünlüğü

- BSD fikstür, bahis pazarı ve oranların tek otoritesi olarak kalır.
- Harici futbol veri sağlayıcıları yalnızca eşleşmesi doğrulanmış maçlara, tanımlanmış alanlarda istatistik zenginleştirmesi yapabilir.
- Aynı maç/istatistik iki kez havuza eklenmez; her gözlem sağlayıcı ve güncelleme zamanı ile saklanır.
- Farklı sağlayıcıların xG/xA gibi kendi modellerine dayalı metrikleri birbirine karıştırılmaz veya ortalanmaz.
- Kaynağı doğrulanamayan ya da çelişkili veriler karantinaya alınır; tahmin motoruna sessizce aktarılmaz.
- Sağlayıcıların erişim koşulları, kota ve yeniden kullanım hakları doğrulanmadan üretim bağımlılığı kurulmaz.

Ayrıntılı sahiplik, eşleştirme, çakışma çözümü ve yayın güvenliği kuralları için [DATA_SOURCE_POLICY.md](DATA_SOURCE_POLICY.md) dosyasına bakın.

## Kaynak denetimi

- Son bağlantı denetimi ve üretim kararları: [PROVIDER_AUDIT.md](PROVIDER_AUDIT.md).
- Kaynak çakışması, tekilleştirme ve alan sahipliği kuralları: [DATA_SOURCE_POLICY.md](DATA_SOURCE_POLICY.md).

## Otomasyon, yedekleme ve geri yükleme

- Veri yazan otomasyonlar yalnızca `main` dalında çalışır; ortak pipeline kilidi eşzamanlı veri yazımlarını sıraya alır.
- Fikstür, oran ve bot performans verileri yayımlanmadan önce `scripts/validate-data.js` ile JSON bütünlüğü, zorunlu şema ve maç kimlikleri kontrol edilir. Kontrol başarısızsa yayın/commit adımı çalışmaz.
- Her gece Türkiye saatiyle 00.00'da `data/` klasörünün tamamı SHA-256 manifestiyle yedeklenir ve GitHub Actions artifact alanında 90 gün saklanır.
- Geri yükleme için Actions içinden **Tahminsel Yedekten Geri Yükleme** iş akışı çalıştırılır; yedek çalıştırma numarası girilir ve `YES` onayı verilmeden veri değiştirilmez. Yedek bütünlüğü doğrulanmadan geri yükleme yapılmaz.
- Uygulamadaki **Sistem Durumu** ekranı son otomasyon işlemlerini ve zaman damgalarını gösterir.
- Hazır/sonuçlanmış kuponlar ve aylık kupon arşivi bu sürümde tarayıcının `localStorage` alanında tutulur; aynı tarayıcı/cihaz dışına otomatik eşitlenmez.
