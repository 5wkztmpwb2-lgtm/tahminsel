# Zporsdata Demo Yanıtı — İnceleme Şablonu

Bu şablon, sağlayıcıdan gelen yanıtı Tahminsel üretim eşlemelerinden ayrı değerlendirmek içindir. Sağlayıcı yanıtı gelmeden doldurulmaz. Bilinmeyen alanlar boş bırakılmaz; `UNKNOWN` olarak işaretlenir. Tahmin veya örnek veriyle tamamlanmaz.

## 1. Kanıt kaydı

| Alan | Değer |
|---|---|
| Sağlayıcı ürün adı/sürümü | UNKNOWN |
| Demo alındığı tarih (UTC) | UNKNOWN |
| Demo yanıtını sağlayan kişi/yazılı teyit | UNKNOWN |
| Ürün aktiflik teyidi ve tarihi | UNKNOWN |
| Test edilen maç / kaynak event ID | UNKNOWN |
| Kaynak bookmaker adı / ID | UNKNOWN |
| Ham yanıt dosyası SHA-256 | UNKNOWN |
| Ham yanıtın güvenli saklama konumu | UNKNOWN |
| API dokümanı sürümü/tarihi | UNKNOWN |
| Saklama ve gösterim lisansı | UNKNOWN |

API anahtarı, parola, kişisel veri veya URL sorgu parametresi bu inceleme belgesine yazılmaz.

## 2. Alan kökeni matrisi

Her alan için sağlayıcıdan yazılı sınıflandırma istenir. Alanın yalnızca örnek JSON'da bulunması, upstream ham alan olduğunu kanıtlamaz.

| Alan | Örnek değer | Köken: UPSTREAM_RAW / PROVIDER_NORMALIZED / PROVIDER_GENERATED | Sağlayıcı kanıtı | Kabul |
|---|---|---|---|---|
| bookmaker key / ID | UNKNOWN | UNKNOWN | UNKNOWN | Bekliyor |
| event ID | UNKNOWN | UNKNOWN | UNKNOWN | Bekliyor |
| market ID | UNKNOWN | UNKNOWN | UNKNOWN | Bekliyor |
| market name | UNKNOWN | UNKNOWN | UNKNOWN | Bekliyor |
| selection ID | UNKNOWN | UNKNOWN | UNKNOWN | Bekliyor |
| selection name | UNKNOWN | UNKNOWN | UNKNOWN | Bekliyor |
| period | UNKNOWN | UNKNOWN | UNKNOWN | Bekliyor |
| market shape | UNKNOWN | UNKNOWN | UNKNOWN | Bekliyor |
| line / handicap | UNKNOWN | UNKNOWN | UNKNOWN | Bekliyor |
| odds | UNKNOWN | UNKNOWN | UNKNOWN | Bekliyor |
| updated_at | UNKNOWN | UNKNOWN | UNKNOWN | Bekliyor |
| captured_at | UNKNOWN | UNKNOWN | UNKNOWN | Bekliyor |
| market status | UNKNOWN | UNKNOWN | UNKNOWN | Bekliyor |

**Kritik kural:** Kaynak ürün adı veya `bookmaker=Iddaa` alanı tek başına market/seçim etiketlerinin İddaa'dan aynen geldiğini kanıtlamaz.

## 3. Kaynak kimliği ve fiyat niteliği

- [ ] Fiyatın İddaa'ya ait olduğu kaynak sözleşmesi ve örnek yanıtla doğrulandı.
- [ ] Konsensüs/ortalama fiyat olmadığı doğrulandı.
- [ ] Aynı kayıtta başka bookmaker fiyatı bulunmadığı veya her fiyatın kaynağının ayrı olduğu doğrulandı.
- [ ] Kaynak event ID ile maç eşleşmesi bağımsız olarak kontrol edildi.
- [ ] Oran biçimi decimal olarak doğrulandı; dönüşüm varsa formülü ve ham değer korundu.
- [ ] Zaman damgası timezone bilgisiyle doğrulandı.
- [ ] Askıda/kaldırılmış/sonuçlanmış market durumları açıklığa kavuştu.

Sonuç: `PENDING`  
Notlar: UNKNOWN

## 4. Market örneklerinin doğrulanması

Her market ailesi ayrı kanıtlanır. Bir marketin bulunması, benzer isimli başka bir marketin bulunduğu anlamına gelmez.

| Tahminsel market | Sağlayıcı market ID | Sağlayıcı market adı | Seçim ID/adları eksiksiz mi? | Periyot/çizgi doğru mu? | Kaynak kökeni kanıtlandı mı? | Sonuç |
|---|---|---|---|---|---|---|
| Maç sonucu 1/X/2 | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | PENDING |
| İlk yarı sonucu 1/X/2 | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | PENDING |
| KG Var/Yok | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | PENDING |
| İlk yarı KG Var/Yok | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | PENDING |
| İlk Yarı / Maç Sonucu | UNKNOWN | UNKNOWN | 9/9 gerekli | UNKNOWN | UNKNOWN | PENDING |
| İlk yarı sonucu + ilk yarı KG | UNKNOWN | UNKNOWN | 6/6 gerekli | UNKNOWN | UNKNOWN | PENDING |
| Doğru skor | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | PENDING |
| Korner | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | PENDING |
| Kart adedi | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | PENDING |
| Kart puanı | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | PENDING |
| Şut / isabetli şut | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | PENDING |
| Faul / ofsayt / taç | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | PENDING |
| Oyuncu marketleri | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | PENDING |

### HT/FT dokuzlu seçim kontrolü

Kaynakta beraberlik `0` veya `X` olabilir. Kanonik sistemde beraberlik `X` olarak normalize edilir; kullanıcı arayüzünde `0` gösterilir. Kaynak seçiminin anlamı ve sırası kanıtlanmadan dönüşüm yapılmaz.

| İlk yarı / maç sonu | Kaynak seçim ID | Kaynak seçim etiketi | Anlamı doğrulandı |
|---|---|---|---|
| 1/1 | UNKNOWN | UNKNOWN | Hayır |
| 1/X | UNKNOWN | UNKNOWN | Hayır |
| 1/2 | UNKNOWN | UNKNOWN | Hayır |
| X/1 | UNKNOWN | UNKNOWN | Hayır |
| X/X | UNKNOWN | UNKNOWN | Hayır |
| X/2 | UNKNOWN | UNKNOWN | Hayır |
| 2/1 | UNKNOWN | UNKNOWN | Hayır |
| 2/X | UNKNOWN | UNKNOWN | Hayır |
| 2/2 | UNKNOWN | UNKNOWN | Hayır |

### İlk yarı sonucu + ilk yarı KG altılı seçim kontrolü

Bu birleşik marketin gerçekten tek market olarak sunulması gerekir. İlk yarı sonucu ve ilk yarı KG için iki bağımsız marketin varlığı, altı ortak sonuç fiyatını üretmez.

| Sonuç | Kaynak seçim ID | Kaynak seçim etiketi | Anlamı doğrulandı |
|---|---|---|---|
| 1 ve Var | UNKNOWN | UNKNOWN | Hayır |
| 1 ve Yok | UNKNOWN | UNKNOWN | Hayır |
| X/0 ve Var | UNKNOWN | UNKNOWN | Hayır |
| X/0 ve Yok | UNKNOWN | UNKNOWN | Hayır |
| 2 ve Var | UNKNOWN | UNKNOWN | Hayır |
| 2 ve Yok | UNKNOWN | UNKNOWN | Hayır |

## 5. Teknik ve sözleşmesel kapılar

| Kontrol | Sonuç | Kanıt |
|---|---|---|
| Güncel aktif ürün | PENDING | UNKNOWN |
| Türk ligleri kapsamı | PENDING | UNKNOWN |
| Oran güncelleme gecikmesi | PENDING | UNKNOWN |
| Açılış/güncel/kapanış geçmişi | PENDING | UNKNOWN |
| Askıya alma ve market kaldırma | PENDING | UNKNOWN |
| Kota ve polling sınırları | PENDING | UNKNOWN |
| Hata, retry ve kesinti davranışı | PENDING | UNKNOWN |
| Veri saklama hakkı | PENDING | UNKNOWN |
| Uygulamada gösterim hakkı | PENDING | UNKNOWN |
| Ham payload saklama hakkı | PENDING | UNKNOWN |
| Fiyat ve SLA | PENDING | UNKNOWN |

## 6. Nihai karar

Yalnızca şu üç durumdan biri seçilir:

- **REJECTED:** Kaynak kimliği, lisans veya veri güvenilirliği kabul edilemez.
- **QUARANTINED:** Veri alınabiliyor fakat ham kaynak kökeni/market anlamı eksik veya çelişkili.
- **ELIGIBLE_FOR_MARKET_BY_MARKET_TEST:** Genel sağlayıcı kapıları geçti; yine de her market ayrı test edilmeden üretim eşlemesi açılmaz.

Üretim eşlemesi için ayrıca ilgili marketin kaynak ID/adı, tüm seçim ID/adları, periyot/çizgi anlamı ve resmi/sağlayıcı teknik kanıtı incelenmelidir. Bu belge tek başına üretim onayı vermez.

**Mevcut başlangıç durumu:** QUARANTINED — güncel demo payload ve alan kökeni kanıtı henüz alınmadı.
