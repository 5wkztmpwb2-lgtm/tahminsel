# İstatistik Marketleri — Açık/Kapalı Denetimi
Tarih: 2026-12-07
Dal: `v2-clean-start`
İncelenen kaynaklar: `src/domain/bets/catalog.ts`, `src/domain/bets/production-mappings.ts`

## Korner

### Kod eşleştirmesi bulunanlar
- Maç toplam korner Alt/Üst: 6,5 / 7,5 / 8,5 / 9,5 / 10,5 / 11,5 / 12,5 çizgileri.
- İlk yarı korner Alt/Üst: 3,5 / 4,5 / 5,5 / 6,5.
- En çok korner: ev / beraberlik / deplasman.
- İlk yarı en çok korner: ev / beraberlik / deplasman.
- İlk korner: ev / olmaz / deplasman.
- Toplam korner aralığı: 0–8 / 9–11 / 12+.
- İlk yarı korner aralığı: 0–4 / 5–6 / 7+.
- Korner tek/çift ve ilk yarı tek/çift.

### Katalogda olup üretim eşleştirmesi bulunmayanlar — kapalı
- Ev sahibi toplam korner Alt/Üst.
- Deplasman toplam korner Alt/Üst.
- İkinci yarı korner Alt/Üst, ikinci yarı en çok korner.
- Korner handikapı (maç / ilk yarı / ikinci yarı) ve uzatma korner marketleri.
- Bu satırlarda kural/market açıklaması bulunması canlı Nesine seçim kimliği ve çizgi eşleştirmesini kanıtlamaz. Katalogda `verified` görünen ev/deplasman takım korner satırları da production mapping bulunmadığı için bu denetimde üretime açık kabul edilmedi.

## Kart

### Katalog kuralı bulunan, fakat Nesine production mapping bulunmayanlar — üretime kapalı
- Maç toplam kart Alt/Üst.
- İlk yarı toplam kart Alt/Üst.
- Ev sahibi toplam kart Alt/Üst.
- Deplasman toplam kart Alt/Üst.
- İkinci yarı toplam kart Alt/Üst.
- En fazla kart gören takım (maç / ilk yarı / ikinci yarı).

Resmî oyun planındaki kart sayımı: sarı=1, kırmızı veya çift sarıdan kırmızı=2; ikinci sarı ayrıca sayılmaz. Bu, kart sayısı kuralıdır; **Kart Puanı Alt/Üst** için puanlama formülü değildir.

### Ayrı karantina
- `total-cards-points` / Kart Ceza Puanı: katalogda `unverified`, seçim yok; production mapping yok. Kart puanı hesaplama/sonuçlandırma kuralı doğrulanmamış. Kart sayımı (sarı=1, kırmızı=2) kanıtı kart puanı formülü değildir; tamamen kapalı.

### Eşleştirmesi bulunan
- Kırmızı kart olur mu: Var/Yok production mapping mevcut. Diğer kart marketlerine bu eşleşme emsal sayılamaz.

## Şut — tamamı kapalı
Katalogda maç toplam şut, maç toplam isabetli şut, ilk yarı toplam şut, ilk yarı isabetli şut, takım toplam şut ve takım toplam isabetli şut satırları var. Resmî açıklama pazar anlamını tanımlıyor; ancak `production-mappings.ts` içinde bu marketler için Nesine ham market/seçim eşleştirmesi yok. Dinamik eşik veya Alt/Üst çizgisi bültenden doğrulanmadan açılmaz.

## Faul — tamamı kapalı
Katalogda ev sahibi/deplasman takım faulü, maç toplam faul, ilk/ikinci yarı yapılan faul ve kazanılan faul marketleri var. Kural kanıtı bazı maç/takım faulü anlamlarını açıklıyor; canlı Nesine seçim/çizgi eşleştirmesi production mapping içinde yok. Yarı ve kazanılan faul tanımları ayrıca kanıtlanmış değil. Hiçbiri tahmin/üretime açılmadı.

## Güvenlik / kapsam
- `production-mappings.ts` değiştirilmedi.
- Korumalı model dosyalarına dokunulmadı.
- Asya çeyrek çizgisi, varsayılan çizgi veya varsayılan seçim üretilmedi.
- Oyuncu marketleri kapsam dışı.
- BSD API kotası kullanılmadı.
