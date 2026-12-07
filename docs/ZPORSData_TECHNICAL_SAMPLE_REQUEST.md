# Zporsdata — Teknik Demo ve Ham Veri Talep Listesi

Tarih: 2026-12-05  
Proje: Tahminsel — Bahis Anlamlandırma Motoru  
Durum: Sağlayıcıya henüz gönderilmedi

Bu belge, Zporsdata'nın İddaa ürününü teknik olarak değerlendirmek için hazırlanmıştır. Herhangi bir API anahtarı, ücretli paket veya entegrasyon onayı anlamına gelmez.

## Sağlayıcıya gönderilecek talep

Merhaba,

Tahminsel adlı futbol verisi ve bahis piyasası analiz projesi için İddaa kaynaklı maç oranlarını değerlendirmek istiyoruz. Entegrasyon kararı vermeden önce aşağıdaki konularda yazılı teyit ve güncel demo yanıtı rica ediyoruz.

### 1. Ürün ve kaynak güncelliği

1. İddaa veri ürününüz bugün aktif mi? Güncel ürün adı, sürüm tarihi ve desteklenen lig/ülke kapsamı nedir?
2. Veriler doğrudan İddaa akışından mı, lisanslı bir aracıdan mı, yoksa başka kaynaklardan derlenip normalize edilerek mi geliyor?
3. Her oran kaydı tekil ve değişmez bir bookmaker/source kimliğiyle İddaa'ya bağlanabiliyor mu?
4. Aynı yanıtta başka kaynaklar varsa her fiyatın kaynağı ayrı ayrı belirlenebiliyor mu?

### 2. Ham kimlikler ve normalize edilmiş alanlar

Lütfen örnek yanıtınızdaki her alanı şu sınıflardan biriyle işaretleyiniz:

- UPSTREAM_RAW: Kaynak sistemden aynen korunan özgün kimlik veya metin.
- PROVIDER_NORMALIZED: Sağlayıcı tarafından ortak şemaya dönüştürülmüş alan.
- PROVIDER_GENERATED: Sağlayıcının ürettiği iç kimlik veya hesaplanmış değer.

Özellikle şu alanların ham/orijinal halleri mevcut mu?

- Kaynak bookmaker adı ve ID/slug
- Kaynak maç/event ID
- Kaynak market ID ve market adı
- Kaynak seçim/outcome ID ve seçim adı
- Periyot, çizgi/handikap değeri ve bahis türü
- Oranın güncellenme zamanı ve veri yakalama zamanı
- Açık, askıda, kaldırılmış, sonuçlanmış veya geçersiz market durumu

Orijinal kimlikler korunmuyorsa bunu açıkça belirtiniz. Normalize edilmiş etiketlerin kaynak sistemin özgün adları gibi sunulmasını istemiyoruz.

### 3. Güncel demo örneği

Güncel bir Türkiye ligi fikstüründen, mümkünse aynı maç için İddaa kaynaklı gerçek bir örnek yanıt rica ediyoruz. Örnek gerçek müşteri/hesap bilgisi içermemeli; API anahtarı ve kişisel veri paylaşılmamalıdır.

Yanıtta maç, bookmaker, market ve seçim alanları; oran; çizgi/periyot; durum ve zaman damgaları görülebilmelidir. Mümkünse aynı marketin ham upstream yanıtı ile sağlayıcının ortak şema yanıtını yan yana paylaşınız.

### 4. Zorunlu market örnekleri

Aşağıdaki marketlerin İddaa ürününüzde gerçekten bulunduğunu ve güncel bir Türk maçında sunulabildiğini ayrı ayrı teyit ediniz. Benzer isimli iki ayrı marketin bulunması, birleşik marketin bulunduğu anlamına gelmez.

**A. Maç ve gol marketleri**
- Maç sonucu 1/X/2
- İlk yarı sonucu 1/X/2
- Karşılıklı gol var/yok
- İlk yarı karşılıklı gol var/yok
- Maç ve ilk yarı gol alt/üst
- Doğru skor

**B. İlk Yarı / Maç Sonucu (HT/FT)**

Dokuz seçimin tamamını, kaynaktaki özgün seçim ID ve adlarıyla örnekleyiniz:
- 1/1, 1/X, 1/2
- X/1, X/X, X/2
- 2/1, 2/X, 2/2

Kaynak beraberliği 0 olarak gösteriyorsa bunu da belirtiniz. Seçim sırası ve ilk yarı/tam maç yönü açıkça tanımlanmalıdır.

**C. İlk yarı sonucu + ilk yarı karşılıklı gol (birleşik market)**

Bu, iki ayrı marketin birlikte sunulması değildir; altı ayrı fiyatı olan gerçek bir birleşik market olup olmadığını teyit ediniz:
- 1 ve Var
- 1 ve Yok
- X/0 ve Var
- X/0 ve Yok
- 2 ve Var
- 2 ve Yok

Kaynaktaki gerçek adlandırma ve ID'leri aynen veriniz. Böyle bir birleşik market yoksa açıkça “desteklenmiyor” olarak yanıtlayınız.

**D. Maç istatistikleri**
- Korner (maç ve varsa ilk yarı)
- Sarı/kırmızı kart ve varsa kart puanı
- Şut ve isabetli şut
- Faul
- Ofsayt
- Taç
- Oyuncu şut/gol/asist/kart marketleri

Her market için maç toplamı, takım bazlı veya oyuncu bazlı ayrımını; varsa periyot ve çizgi türünü belirtiniz. Kart adedi ile kart puanının aynı market olmadığını dikkate alınız.

### 5. Oran geçmişi ve operasyonel koşullar

1. Açılış, güncel ve kapanış oranları tutuluyor mu? Değişim geçmişi hangi sıklıkta ve ne kadar süre saklanıyor?
2. Askıya alma, market kaldırma, oran güncelleme ve maç iptali durumları nasıl bildirilir?
3. Maç/market güncelleme gecikmesi ve tipik polling sıklığı nedir?
4. Dakikalık/saatlik/günlük istek limitleri, eşzamanlı bağlantı sınırları ve kota aşımı davranışı nedir?
5. Geçmiş maç ve oran verisine geriye dönük erişim sınırı nedir?
6. Deneme erişimi hangi süreyle ve hangi limitlerle sağlanabilir?

### 6. Lisans ve maliyet

- Veriyi veritabanımızda saklama, analiz etme ve uygulamamızda kullanıcıya gösterme hakları pakete dahil mi?
- Ham yanıtları denetim ve hata ayıklama amacıyla saklayabilir miyiz?
- Aylık/yıllık ücret, kurulum bedeli, demo sonrası ücretlendirme ve ek market maliyetleri nedir?
- Veri kaynağı, kapsam veya şema değişiklikleri önceden bildiriliyor mu? SLA/destek koşulları nelerdir?

Teşekkürler.

## Tahminsel için iç kabul kontrolü

Demo geldiğinde aşağıdakiler doğrulanmadan üretim entegrasyonu yapılmayacaktır:

- [ ] İddaa ürününün güncel ve aktif olduğu yazılı teyit edildi.
- [ ] Kaynak/bookmaker kimliği tutarlı; fiyatlar başka bookmaker veya konsensüs fiyatı değil.
- [ ] Ham upstream market ve seçim ID/adlarının gerçekten korunduğu gösterildi.
- [ ] Güncel Türk maçı için gerçek örnek yanıt, kaynak maç kimliği ve zaman damgaları alındı.
- [ ] HT/FT dokuz seçiminin tamamı kaynak ID/adlarıyla doğrulandı.
- [ ] İlk yarı sonucu + ilk yarı KG altı yönlü birleşik marketi varsa altı seçimle kanıtlandı; yoksa desteklenmediği kayda geçirildi.
- [ ] İstatistik marketleri ve periyot/çizgi anlamları ayrı ayrı doğrulandı.
- [ ] Oran durumu, güncelleme geçmişi, kota ve hata davranışları açıklandı.
- [ ] Saklama, analiz ve uygulamada gösterim lisansı yazılı teyit edildi.

## Entegrasyon kararı

Bu belge yalnızca sağlayıcıdan kanıt istemek içindir. Demo yanıtı geldikten sonra ham veri, alan kökeni ve market anlamı ayrı ayrı incelenecektir. Pazarlama sayfası, ürün adı veya normalize edilmiş market etiketi üretim eşlemesi için yeterli değildir.

**Mevcut karar:** Zporsdata, İddaa için demo adayıdır; onaylı üretim sağlayıcısı değildir. Üretim eşlemeleri kapalı kalır.
