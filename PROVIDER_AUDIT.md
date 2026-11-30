# Tahminsel Harici Veri Kaynakları Denetimi

**Denetim zamanı:** 30.11.2026 17:22 UTC  
**Amaç:** Bağlantı/erişim kontrolü. Bu çalışma hiçbir harici veriyi üretim maç havuzuna yazmaz.

## Sonuçlar

| Kaynak | Deneme | Sonuç | Üretim kararı |
|---|---|---|---|
| BSD | Kimlik doğrulamalı API; fikstür, pazar, oran ve takım istatistikleri | Başarılı. Fikstür/pazar/oran ana kaynağı; ayrıca yalnızca Danimarka Superliga (den.1) ve Norveç Eliteserien (nor.1) için /events/{id}/stats/ üretim zenginleştirmesi etkin. Son eşleştirme: Danimarka 31, Norveç 69 maç; 2.000 takım-istatistik alanı dolduruldu, 25 arşiv maçı zenginleştirildi, 0 istek hatası | Fikstür/pazar/oran ana kaynak; takım istatistiği yalnızca bu iki ligde yedek/tamamlayıcı kaynak |
| FootyStats | Belgelenmiş demo lig listesi ve 2024/25 EPL maç-istatistik endpoint'i; gerçek hesap anahtarı kontrolü | Lig listesi: HTTP 200, 1.745 kayıt. Maç endpoint'i: HTTP 200, 5 örnek maç; gol, korner, ofsayt, kart, şut, faul, topa sahip olma ve ilk yarı alanları döndü. `FOOTYSTATS_API_KEY` tanımlı değil | Demo örneği yalnızca şema/alan testidir. Beş maçın tamamı normalizer'dan hatasız geçti; 340 oran alanı dışarıda bırakıldı. Maç tarihleri 16–17.08.2024; mevcut arşiv 30.10.2026–05.12.2026 aralığında olduğundan tarihsel kesişim yok ve maç eşleşme oranı ölçülemedi. Dönen oran alanları normalizer tarafından dışlanır; gerçek hesap/plan ve hak kontrolü olmadan üretime alınmayacak |
| StatsBomb Open Data | Resmî açık veri deposundaki competitions.json | HTTP 200, geçerli JSON, 80 yarışma-sezon kaydı | Tarihsel araştırma/backtest alanı; canlı veri kaynağı değil |
| API-Football | Resmî durum endpoint'i | Atlandı: `API_FOOTBALL_KEY` tanımlı değil | Anahtar eklenene kadar test bekliyor |
| Highlightly | Resmî lig endpoint'i | Atlandı: `HIGHLIGHTLY_API_KEY` tanımlı değil | Anahtar eklenene kadar test bekliyor |
| Sportmonks | Resmî lig endpoint'i | Atlandı: `SPORTMONKS_API_TOKEN` tanımlı değil | Anahtar eklenene kadar test bekliyor |
| football-data.org | Resmî competitions endpoint'i | Atlandı: `FOOTBALL_DATA_TOKEN` tanımlı değil | Anahtar eklenene kadar test bekliyor |
| SofaScore | Tek istekli herkese açık etkinlik endpoint'i | HTTP 403 | Üretimden kapalı; erişim engelini aşmaya çalışılmayacak |
| Understat | Ana sayfa erişimi | HTTP 200; bu API bağlantısı değildir | Resmî API doğrulanmadı; scraping entegrasyonu yok |
| xGstats | Kullanım koşulları sayfası | HTTP 200; sayfa erişimi doğrulandı | Toplu kopyalama/scraping ve veri seti olarak yeniden yayınlama yasak; entegrasyon yok |
| Livesport | Ana sayfa erişimi | HTTP 200; bu API bağlantısı değildir | Önceki eşleşme testleri ayrı tutulur; resmî API/izin doğrulanmadan yeni otomatik çekim yok |
| FotMob | Ana sayfa erişimi | HTTP 200; bu API bağlantısı değildir | Resmî API doğrulanmadı; undocumented endpoint entegrasyonu yok |

## Arşiv ve eşleşme değerlendirmesi

- Mevcut maç arşivi 30.10.2026–05.12.2026 aralığında; son kapsam testinde istatistik kapsaması %93,58 ve yinelenen maç anahtarı sayısı 0.
- FootyStats demo maçları 2024/25 sezonundan geldiği için mevcut arşivle tarihsel kesişim yok. Bu nedenle 0/5 eşleşme bir isim eşleştirme başarısızlığı olarak yorumlanmamalı; aynı tarih aralığına ait gerçek hesap verisi gelmeden eşleşme kalitesi ölçülemez.

## Otomatik test sonuçları

- Sağlayıcı kayıt defteri, tekilleştirme, kaynak önceliği, çakışma işaretleme ve xG model ayrımı testleri: **PASS**.
- FootyStats normalizer: **PASS**; ev/deplasman yönü korunuyor, ilk yarı ve maç sonu skorları ayrılıyor, eksik değer sıfıra çevrilmiyor ve oran alanları dışarıda bırakılıyor.
- Ana uygulama otomatik test paketi: **PASS**.
- Harici kaynak bağlantı denetimi: **PASS** (anahtarsız kaynaklar açıkça atlandı; sayfa erişimi API başarısı olarak sayılmadı).
- BSD takım istatistikleri yalnızca den.1 ve nor.1 için üretime açıldı; lig dışı alan sahipliği kapalı kaldı.

## Önemli ayrım

HTTP 200 ana sayfa yanıtı, kullanılabilir futbol API'si veya veri lisansı anlamına gelmez. Demo anahtarıyla alınan FootyStats yanıtı da ücretli/hesap kapsamlı veri erişimini kanıtlamaz. API anahtarları eklendiğinde aynı denetim gerçek kimlik doğrulamasıyla tekrar çalıştırılmalıdır.

## Sonraki kapılar

1. Kullanıcı hesabına ait API anahtarlarını GitHub Actions Secrets alanına eklemek.
2. Aynı tamamlanmış maçlarda kaynaklar arası alan/oyuncu/maç eşleşme oranını ölçmek.
3. Her alan ve lig için birincil/yedek kaynak seçmek.
4. Yalnızca başarılı test ve hak kontrolünden geçen alanları üretime açmak.


## 30.11.2026 — Danimarka/Norveç takım istatistiği entegrasyonu

- Open Matchday 2026/27 CSV dosyalarında Danimarka Superliga için 95, Norveç Eliteserien için 105 skor kaydı vardı; ancak bu dosyalardaki ayrıntılı şut, korner, faul, kart ve devre istatistikleri boştu.
- BSD lig kimlikleri doğrulandı: Danimarka 84, Norveç 54.
- Son eşleştirme ve istatistik çekimi: Danimarka 31 maç, Norveç 69 maç; toplam 100 maç, 2.000 takım-istatistik alanı ve 100 ilk yarı skoru alındı; 25 arşiv maçı zenginleştirildi. İstek hatası: 0.
- Güncel kapsama raporu: 6.448 geçmiş maç satırı / 42 lig; genel şut-fa ul-kart alan kapsaması %38,88, korner %39,04, devre skoru %41,21. Norveç Eliteserien bu alanlarda %65,71, Danimarka Superliga %32,63.
- Kalıcı arşiv: 1.293 maçın 1.211'inde istatistik var (**%93,66**); yinelenen maç anahtarı 0.
- Takım yönü (ev/deplasman), gerçek sıfır ve bilinmeyen null değerleri korunur. Mevcut dolu Open Matchday değerleri BSD ile ezilmez.
- Entegrasyon 24 saatlik tekrar deneme aralığı kullanır; BSD yanıt değerleri ayrı deneme dosyasında saklanıp CSV yenilemesinden sonra geri uygulanır.
- Bahis veri havuzu son kontrolde 508 maç içeriyor. Nesine verisinde Odense–Nordsjælland 284, Lillestrøm–HamKam 282 seçenek; BSD pazar kontrolünde her iki maçta 7 pazar ailesi mevcut. iddaa kaynağında toplam 137 maçta oran kaydı bulunuyor.
- Norveç 1. Division, Norveç 3. Division, İsveç Superettan, Hollanda Tweede Divisie ve İngiltere Women's Super League için aynı kapsam doğrulanmadı; bunlar otomatik olarak BSD istatistik kaynağına açılmadı.


## 30.11.2026 — Ek bağımsız bahis kaynağı

- Nesine ve iddaa toplayıcılarında kaynaklar arası atlama hatası bulundu: bir maçta başka sağlayıcıdan oran varsa ikinci sağlayıcı aynı maçı işlemiyordu. Kontrol artık yalnızca aynı sağlayıcının kendi mevcut kaydına bakıyor; farklı sağlayıcıların pazarları ayrı `sourceProvider` kayıtlarında saklanıyor.
- The Odds API için Danimarka Superliga (`soccer_denmark_superliga`) ve Norveç Eliteserien (`soccer_norway_eliteserien`) `h2h` + `spreads` + `totals` toplayıcısı eklendi. Resmî lig sayfaları bu iki ligi ve bu pazarları listeliyor; ücretsiz plan 500 kredi/ay olarak yayımlanmış. İki lig, bir bölge ve üç pazar için 12 saatlik yenileme yaklaşık 360 kredi/ay hedefler. Kaynak ancak `THE_ODDS_API_KEY` GitHub Secret eklendiğinde veri çeker; anahtar yoksa diğer kaynakları etkilemeden atlanır.
- Open Matchday 2026/27 kaynağı 75 yarışma için fikstür/sonuç sağlıyor; ancak kendi kapsam tablosunda ayrıntılı şut/faul/kart/korner verisi yalnızca yaklaşık %19, korner 1Y/2Y verisi ise ilk 10 lig ile sınırlı. Danimarka Superliga ve Norveç Eliteserien için sonuç/fikstür bulunması, bu iki ligde ayrıntılı istatistik bulunduğu anlamına gelmiyor. BSD takım istatistiği entegrasyonu bu nedenle yalnızca `den.1` ve `nor.1` için açık kalıyor.

### BSD lig istatistik denemesi — 30.11.2026

Son başarılı otomatik veri güncellemesinde aynı maç eşleştirmesi ve boş geçmiş satırı oluşturma kuralıyla sonuçlar:

- Danimarka Superliga (`den.1`): 108 maç istatistik isteği, 3.960 alan, 23 arşiv maçı zenginleştirildi; 0 hata.
- Norveç Eliteserien (`nor.1`): 123 maç istatistik isteği, 4.950 alan, 25 arşiv maçı zenginleştirildi; 0 hata.
- İsveç Superettan (`swe.2`): 244 maç için 4.392 alan ve 244 devre arası skoru üretildi; 0 hata. BSD geçmiş maç satırları oluşturuldu.
- Hollanda Eerste Divisie (`ned.2`): 3.608 alan ve 44 arşiv maçı zenginleştirildi; önceki başarılı kayıtlar yeniden kullanıldı.
- Portekiz Liga Portugal 2 (`por.2`): 190 maç istatistik isteği, 4.596 alan ve 190 devre arası skoru; 0 hata.
- Norveç 1. Division (`nor.2`) ve 3. Division (`nor.3`) için BSD sağlayıcı lig kimliği bulunamadı. Bu ligler için istatistik varmış gibi gösterilmiyor; ayrı odds/fixture kaynakları bulunursa yalnızca o veriler eklenebilir.

Bahis oranı havuzunun aynı günkü raporu: Odense–Nordsjælland 284 seçenek/71 pazar; Lillestrøm–HamKam 282 seçenek/70 pazar. iddaa.com tarafında 193 maçta oran kaydı bulundu. Nesine, iddaa ve BSD kayıtları kaynak bazında ayrı tutuluyor; The Odds API entegrasyonu ise ücretsiz API anahtarı eklenene kadar beklemede.


## 01.12.2026 — Bahis sağlayıcısı önceliği ve kupon motoru

- Kanonik fikstür, başlama saati ve maç durumu kaynağı BSD olarak korunur.
- Bookmaker pazarları/oranları için öncelik Nesine'dir. Bilyoner ve iddaa.com destekleyici sağlayıcı olarak etkin kalır.
- Oley ve Misli için bu depoda doğrulanmış üretim toplayıcısı bulunmadığından kayıt defterinde devre dışıdır; erişim ve kullanım koşulları doğrulanmadan etkinleştirilmeyecek.
- Sağlayıcı verileri birbirine karıştırılmaz. Kupon motoru, modelin seçtiği sonuç ile sağlayıcıda bulunan gerçek fiyat aynı maç/pazar/seçim için eşleştiğinde kupona aday üretir. Eşleşen fiyat yoksa seçim kupona alınmaz.
- Kupon motorunun izin verdiği pazarlar: İY/MS, ilk yarı KG, ilk yarı diğer skor, her iki yarıda KG, ilk yarı gol var 1/2 ve +6 gol. Diğer pazarlar kupon havuzuna giremez.
- Kupon sonuçları, tüm seçimler sonuçlandıktan sonra sistem kolonlarının gerçek geri dönüş mantığıyla simüle edilir. Kullanıcının gerçek oynama tutarı ve geri dönüşü ise mevcut statik GitHub Pages sürümünde cihazın yerel kaydında tutulur.
- Tarayıcı bildirimi için kullanıcı izni gerekir. Sayfa kapalıyken gerçek push bildirimi göndermek için ayrıca push sunucusu ve abonelik saklama altyapısı gerekir; mevcut sürüm bunu henüz sağlamaz.
