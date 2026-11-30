# tahminsel

## Veri ve oran kaynağı

- Fikstür, bahis pazarı ve oran verilerinin tek sağlayıcısı Bzzoiro Sports Data (BSD)'dir.
- BSD günlük istek kotası 7.500'dür; The Odds API veya ikinci bir oran anahtarı kullanılmaz.
- Fikstürler 30 günlük ufukta tutulur. Oranlar sağlayıcıda yayımlandığında, özellikle maç başlangıcına yakın 72 saatlik pencerede otomatik güncellenir.
- Sağlayıcının henüz oran yayımlamadığı maçlar eksik veri olarak işaretlenir; tahmin motoru bunlara sahte oran atamaz.
- Tam zamanlı gol çizgileri Avrupa tipi 0.5, 1.5, 2.5 ve 3.5 olarak modellenir.
