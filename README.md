# tahminsel

## Veri ve oran kaynağı

- Fikstür, başlama saati ve maç durumu için BSD kanonik kaynaktır.
- Bahis pazarları ve oranlarda Nesine birincil kaynaktır; Bilyoner ve iddaa.com doğrulanmış destekleyici kaynaklardır. Oley ve Misli, doğrulanmış ve izinli toplayıcıları tamamlanana kadar devre dışıdır.
- Kaynaklar birbirine karıştırılmaz; her bahis seçeneği ve oran kendi sağlayıcı kimliğiyle saklanır. BSD odds gözlemleri bookmaker fiyatlarının yerine geçmez.
- Fikstürler 30 günlük ufukta tutulur. Oranlar sağlayıcıda yayımlandığında, özellikle maç başlangıcına yakın 72 saatlik pencerede otomatik güncellenir.
- Sağlayıcının henüz oran yayımlamadığı maçlar eksik veri olarak işaretlenir; tahmin motoru bunlara sahte oran atamaz.
- Tam zamanlı gol çizgileri Avrupa tipi 0.5, 1.5, 2.5 ve 3.5 olarak modellenir.

## İstatistik sağlayıcıları ve veri bütünlüğü

- BSD fikstür ve maç kimliğinin kanonik kaynağıdır; bookmaker bahis pazarlarında Nesine birincildir.
- Harici futbol veri sağlayıcıları yalnızca eşleşmesi doğrulanmış maçlara, tanımlanmış alanlarda istatistik zenginleştirmesi yapabilir.
- Aynı maç/istatistik iki kez havuza eklenmez; her gözlem sağlayıcı ve güncelleme zamanı ile saklanır.
- Farklı sağlayıcıların xG/xA gibi kendi modellerine dayalı metrikleri birbirine karıştırılmaz veya ortalanmaz.
- Kaynağı doğrulanamayan ya da çelişkili veriler karantinaya alınır; tahmin motoruna sessizce aktarılmaz.
- Sağlayıcıların erişim koşulları, kota ve yeniden kullanım hakları doğrulanmadan üretim bağımlılığı kurulmaz.

Ayrıntılı sahiplik, eşleştirme, çakışma çözümü ve yayın güvenliği kuralları için [DATA_SOURCE_POLICY.md](DATA_SOURCE_POLICY.md) dosyasına bakın.

## Kaynak denetimi

- Son bağlantı denetimi ve üretim kararları: [PROVIDER_AUDIT.md](PROVIDER_AUDIT.md).
- Kaynak çakışması, tekilleştirme ve alan sahipliği kuralları: [DATA_SOURCE_POLICY.md](DATA_SOURCE_POLICY.md).


## Otomatik sistem kuponları

- Kuponlar yalnızca botun model tercihlerinden hazırlanır; model seçimi gerçek bookmaker oranıyla aynı maç/pazar/seçimde eşleşmiyorsa kupona alınmaz.
- Kupon başına üst sınır 10 maçtır. Sistem türleri 2'li ve üzeri kombinasyonlardan değerlendirilir; bot kârlı geri dönüş olasılığına göre sistem önerir.
- İzinli kupon pazarları: İY/MS, ilk yarı KG, ilk yarı diğer skor, her iki yarıda KG, ilk yarı gol var 1/2 ve +6 gol.
- Günlük kuponlar arka plan iş akışında hazırlanır, sonuçları model performans kayıtlarıyla sonuçlandırılır ve aylık arşive taşınır.
- Oynama tutarı ve gerçek geri dönüş kaydı statik GitHub Pages sürümünde tarayıcının yerel depolamasında tutulur; cihazlar arasında senkronize değildir.
- Bildirimler tarayıcı izniyle uygulama açıkken alınabilir. Uygulama kapalıyken push bildirimi için ayrıca sunucu tarafı push altyapısı gerekir.


## Bahis anlamlandırma ve sağlayıcı eşleştirme

Tahminsel, Nesine, İddaa, Bilyoner, Oley ve Misli kaynaklarından gelen pazar adlarını doğrudan tahmin seçeneği olarak kabul etmez. Önce \`scripts/bet-market-rules.js\` içindeki ortak pazar sözlüğüne göre pazarın anlamını ve seçim biçimini doğrular.

- İY/MS, ilk yarı sonucu ve maç sonucu sırasıyla değerlendirilir; dokuz sonuç (1/1, 1/X, 1/2, X/1, X/X, X/2, 2/1, 2/X, 2/2) ayrı ayrı tutulur.
- İlk yarı sonucu + KG, ilk yarı sonucu (1/X/2) ile ilk yarı KG Var/Yok seçimini birlikte taşır.
- Her iki yarıda KG, ilk yarı ve ikinci yarı için ayrı iki bileşenle tutulur: Var/Var, Var/Yok, Yok/Var, Yok/Yok. Kupona yalnızca Var/Var uygundur.
- İlk yarı ev sahibi golü ve ilk yarı deplasman golü birbirinden ayrı pazarlardır; ev/deplasman yönü korunur.
- İlk yarı doğru skor ile maç sonu doğru skor birbirinden ayrıdır.
- Tanımı veya seçim biçimi doğrulanamayan sağlayıcı pazarı bot tahminlerine ve kupon adaylarına alınmaz.

Bu sözlük, sağlayıcı pazarlarının adını değil, gerçek anlamını ve seçimlerinin nasıl sonuçlandırılacağını tanımlar. Yeni pazar eklenirken sağlayıcı örnekleri ve seçim sonuçları için regresyon testi eklenmelidir.
