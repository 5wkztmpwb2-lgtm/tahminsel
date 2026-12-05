# Tahminsel V1 — yenilenen ana sürüm

## Ana mimari ve kaynak sahipliği
- **BSD kanonik kaynaktır:** fikstürler, maç kimlikleri, başlama saatleri, sonuçlar ve sağladığı maç istatistikleri BSD'den alınır.
- **Maçkolik yalnızca ek canlı katmandır:** canlı skor ve maç durumu BSD maç kimliğiyle eşleştirilerek ayrı `data/mackolik-live.json` dosyasında tutulur. Maçkolik, BSD fikstürlerini veya tarihsel arşivi değiştiremez.
- **Nesine birincil bahis/oran kaynağıdır.** Diğer sağlayıcılar yalnızca doğrulanmış eşleştirmelerle destekleyici olabilir; oranlar birbirine karıştırılmaz.
- Oran yoksa oran uydurulmaz; veri yetersizse tahmin üretilmez.
- Oyuncu bahisleri, oyuncu istatistikleri ve oyuncu botu kapsam dışıdır.

## Bot mimarisi
1. **Maç ve Gol Botu:** maç sonucu, ilk yarı, gol ve karşılıklı gol pazarları.
2. **Maç İstatistikleri Botu:** korner, kart, şut, faul ve BSD'nin sağladığı diğer takım/maç istatistikleri.
3. **Merkez Karar Botu:** ilk iki botun sonuçlarını, veri yeterliliğini, pazar anlamını ve gerçek oran eşleşmesini denetler; uygun seçimlerden kupon oluşturur. Bağımsız tahmin üretmez.

Uzman botlar yalnızca anlamı doğrulanmış bahis seçimleri ve kaynak/kanıt kimliği bulunan gözlemlerle çalışır. BSD, Tahminsel'in kanonik lisanslı sağlayıcısı olarak `primary_provider` kabul edilir; bu, federasyonun resmî kaynağı olduğu anlamına gelmez. Resmî kaynak ve doğrulanmış birincil sağlayıcı verileri kullanılabilir; ikincil kaynaklar tahmin kanıtı olarak kabul edilmez. Eksik veya çelişkili veri tahmin olarak sunulmaz.

## Veri tabanı ve arşiv
- BSD geçmiş maç verileri Supabase/PostgreSQL arşiv katmanında saklanır.
- Arşiv alımı devam ettirilebilir checkpoint ve kota kayıtlarıyla yürütülür.
- Maç/istatistik tekilleştirmesi, kaynak sahipliği ve kanıt izleri korunur.
- Tarihsel arşiv/backfill akışı canlı Maçkolik iş akışından ayrıdır; canlı iş akışı yalnızca `data/mackolik-live.json` dosyasını günceller.

## Çalıştırma ve doğrulama
- `npm test`: bahis sözlüğü, BSD veri katmanı ve bot sözleşme testleri.
- `npm run typecheck`: TypeScript tip denetimi.
- Supabase bağlantısı GitHub Actions secret `DATABASE_URL` üzerinden sağlanır; anahtarlar depoya veya sohbete yazılmaz.
