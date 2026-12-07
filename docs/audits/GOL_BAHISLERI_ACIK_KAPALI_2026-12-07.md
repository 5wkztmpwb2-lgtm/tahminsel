# Gol Bahisleri — Açık/Kapalı Kaydı
Tarih: 2026-12-07
Dal: `v2-clean-start`

## Hazır — katalog ve kaynak eşleştirmesi mevcut
- Maç toplam gol Alt/Üst: üretim eşleştirmelerinde 1,5 / 2,5 / 3,5 çizgileri görülüyor. Her maçın gerçek bülten çizgisi esas alınmalı; katalog çizgisi otomatik varsayım değildir.
- İlk yarı toplam gol Alt/Üst: mevcut kaynak eşleştirmesi 1,5 çizgisiyle sınırlı.
- Ev sahibi ve deplasman maç toplam gol Alt/Üst: 0,5 / 1,5 / 2,5 eşleştirmeleri mevcut.
- Ev sahibi ve deplasman ilk yarı takım gol Alt/Üst: 0,5 eşleştirmeleri mevcut.
- Maç KG, ilk yarı KG, ikinci yarı KG, iki yarıda KG kombinasyonları: katalog doğrulaması ve mevcut Nesine kaynak eşleştirmeleri var.
- İlk yarı sonucu + ilk yarı gol Alt/Üst ve maç sonucu + toplam gol Alt/Üst: katalogda tanımlı kombinasyonlar var.
- İlk/ikinci yarı sonuçları ile İY/MS kombinasyonları: mevcut kod eşleştirmeleri var.

## Açık / karantina — üretime kapalı
1. **İkinci yarı gol Alt/Üst:** Oyun kuralı dönemi (ikinci yarı) ve çizginin bültenden alınması prensibini destekliyor; ancak `production-mappings.ts` içinde ikinci yarı gol Alt/Üst için kaynak seçim eşleştirmesi yok. Katalog `unverified` yapıldı; dinamik Alt/Üst şablonu var, seçimler boş.
2. **Ev sahibi/deplasman ikinci yarı gol Alt/Üst:** İkinci yarı takım golü pazarlarının üretim eşleştirmesi yok. İlgili takım gol atar/atamaz kayıtları da `unverified`, seçimleri boş.
3. **İki Yarı da Alt/Üst:** Kaynak feed'de market varlığı ve bülten çizgisi görülebiliyor; ham 1/2 outcome kodlarının anlamı güvenilir biçimde eşleştirilemiyor. Sekiz üretim eşleştirmesi kaldırıldı; iki market `unverified`, seçim listeleri boş. Her iki yarının çizgisi bültenden gelmeli.
4. **İlk Yarı Skoru — Diğer:** Resmî tanım mevcut; fakat canlı bültendeki seçenek listesi ve provider seçim kimlikleri eşleştirilmemiş. `unverified`, seçim yok.
5. **Maç Skoru:** Resmî tanım mevcut; skor seçeneklerinin canlı bültenden alınması gerekiyor. Mevcut katalog `unverified`, seçim yok.

## Çizgi / doğrulama kuralları
- Çizgisi bültene bağlı pazarlarda yalnızca maçın güncel bülten çizgisi kullanılmalı.
- Avrupa yarım çizgisi kuralı korunur; Asya çeyrek çizgisi üretilmez.
- Katalogda bir pazarın tanımlı olması tek başına üretim eşleştirmesinin hazır olduğu anlamına gelmez.
- Kaynak seçim kodu ile görünen Evet/Hayır veya Alt/Üst anlamı doğrulanmıyorsa tahmin üretimi kapalı kalır.

## Actions kontrolü
Commit `a8abf4d94045e1d42d4fdea0a9da4dac1a407e14` için Actions runs sorgusu `total_count: 0` döndürdü; bu SHA üzerinde Verify Tahminsel, Tahminsel V2 quality gate veya BSD Supabase archive audit run'ı ve bunlara ait job kaydı yok. Check-suites sorgusunda yalnızca Supabase Preview check'i var; `completed / skipped` (branch bir Supabase Preview dalıyla ilişkilendirilmemiş). İstenen üç workflow için yeni run başlatılmadı.
- Önceki `2184c009...` commit'ine ilişkin sonuç da bulunmuyor; başka SHA'daki başarılı koşular bu commit'i doğrulamaz.
- Bağlı GitHub arayüzü GET/okuma ve dosya yazma işlemlerini sağlıyor; yeni Actions run dispatch işlemi sunmuyor.
- BSD API kotası kullanılmadı.
