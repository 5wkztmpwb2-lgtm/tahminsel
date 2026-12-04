import type { CanonicalMarket } from "./types.js";
const u={verification:"unverified" as const,evidence:[]};
const nesineFootballRulesEvidence = [{
 bookmaker:"nesine" as const,
 sourceUrl:"https://sc.nesine.com/10911828458/www/docs/Iddaa_Oyun_Kurallari.pdf",
 checkedAt:"2026-12-05T00:00:00Z",
 sourceVersion:"İddaa Oyun Planı, Futbol",
 notes:"Nesine üzerinde yayımlanan resmî İddaa futbol oyun planı; gol türü, tek/çift ve korner tek/çift seçeneklerinin anlamını tanımlar."
}];

const iddaaMatchSpecialEvidence = [{
 bookmaker:"iddaa" as const,
 sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/karsilasma-ozel-bahisleri-20393",
 checkedAt:"2026-12-05T02:25:00+03:00",
 notes:"Resmî iddaa tanımları: şut/kasıtlı gol girişimi, kaleyi bulan şut, takım ve maç toplamı şutları, takım ve maç faulleri, takım ve maç ofsaytları, toplam kaleci kurtarışları, takım ve maç taçları, takım topa sahip olma yüzdesi, VAR monitör incelemesi ve direkten dönme. Bu marketlerde normal 90 dakika ve kayıp zaman geçerlidir; uzatma ve seri penaltılar hariçtir. Takım faulünde ofsayt faul sayılmaz; kaleyi bulan şutta kendi kalesine gol ve gol olmayan direk vuruşu isabetli şut sayılmaz. Kaynak dinamik eşiğin bülten değerini tek başına doğrulamaz."
}];
const iddaaFootballHelpIndexEvidence = [{
 bookmaker:"iddaa" as const,
 sourceUrl:"https://www.iddaa.com/yardim/futbol",
 checkedAt:"2026-12-05T02:25:00+03:00",
 notes:"Resmî iddaa futbol yardım dizini ilgili market başlıklarının varlığını doğrular; seçim etiketlerini veya dinamik çizgileri tek başına doğrulamaz."
}];

const iddaaTotalCardsEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/toplam-kart-sayisi-a-u-282",checkedAt:"2026-12-05T02:25:00+03:00",notes:"Resmî kural: 90 dakika ve kayıp zaman; sarı kart 1, kırmızı/çift sarıdan kırmızı 2 kart. İkinci sarı ayrıca sayılmaz; oyun dışı kişiler ve maç sonrası kartlar dahil değildir."}];
const iddaaFirstHalfCardsEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/ilk-yari-toplam-kart-alti-ustu-0-35345",checkedAt:"2026-12-05T02:25:00+03:00",notes:"Resmî kural: ilk yarı 45 dakika ve kayıp zaman; sarı kart 1, kırmızı/çift sarıdan kırmızı 2 kart. İkinci sarı ayrıca sayılmaz."}];
const iddaaHomeCardsEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/ev-sahibi-toplam-kart-alti-ustu-7438",checkedAt:"2026-12-05T02:25:00+03:00",notes:"Resmî ev sahibi takım toplam kart Alt/Üst tanımı; sarı 1, kırmızı 2 kart, ikinci sarı ayrıca sayılmaz."}];
const iddaaAwayCardsEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/deplasman-toplam-kart-alti-ustu-7439",checkedAt:"2026-12-05T02:25:00+03:00",notes:"Resmî deplasman takım toplam kart Alt/Üst tanımı; sarı 1, kırmızı 2 kart, ikinci sarı ayrıca sayılmaz."}];
const iddaaCornerHandicapEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/korner-handikap-0-35343",checkedAt:"2026-12-05T02:25:00+03:00",notes:"Resmî kural: takıma verilen korner avantajı, belirtilen korner handikapı kadar maçta önde başlama olarak uygulanır. Handikaplı seçeneklerin kaynaktaki tam yazımı ayrıca yakalanmalıdır."}];
const iddaaFirstHalfCornerHandicapEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/ilk-yari-korner-handikap-0-35344",checkedAt:"2026-12-05T02:25:00+03:00",notes:"Resmî kural: korner avantajı ilk yarı özelinde uygulanır. Handikaplı seçeneklerin kaynaktaki tam yazımı ayrıca yakalanmalıdır."}];
const iddaaMostCornersEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/kim-daha-cok-korner-kullanir-265",checkedAt:"2026-12-05T02:25:00+03:00",notes:"90 dakika ve kayıp zaman içindeki kullanılan kornerler; Ev Sahibi, Beraberlik, Deplasman seçenekleri. Verilen ama kullanılmayan ve tekrar kullanılan kornerler ayrı sayılmaz."}];
const iddaaFirstHalfMostCornersEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/ilk-yarida-kim-daha-cok-korner-kullanir-266",checkedAt:"2026-12-05T02:25:00+03:00",notes:"İlk yarıdaki kullanılan kornerler; Ev Sahibi, Beraberlik, Deplasman seçenekleri. Verilen ama kullanılmayan ve tekrar kullanılan kornerler ayrı sayılmaz."}];

const iddaaTeamThrowInsEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/takim-tac-atisi-43411",checkedAt:"2026-12-05T02:25:00+03:00",notes:"Resmî takım/karşılaşma taç atışı tanımı; yanlış kullanılıp iptal edilen ve kullanılmayan taçlar sayılmaz; 90 dakika, uzatmalar hariç."}];
const iddaaTeamGoalKickEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/takim-kale-vurusu-43412",checkedAt:"2026-12-05T02:25:00+03:00",notes:"Resmî takım/karşılaşma kale vuruşu marketi; takım başına veya toplam kale vuruşu eşiği tahmin edilir; 90 dakika, uzatmalar hariç."}];
const iddaaTeamOffsideEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/takim-ofsayt-36646",checkedAt:"2026-12-05T02:25:00+03:00",notes:"Resmî takım ofsayt marketi; hangi takımın en az kaç kez ofsayta düşeceği tahmin edilir."}];

const iddaaTeamTacklesEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/takim-top-calma-43413",checkedAt:"2026-12-05T02:43:00+03:00",notes:"Resmî takım top çalma tanımı; her takımın veya karşılaşmanın toplam başarılı top çalma eşiği tahmin edilir; normal 90 dakika, uzatmalar hariç."}];
const iddaaTeamInterceptionsEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/takim-pas-arasi-43414",checkedAt:"2026-12-05T02:48:00+03:00",notes:"Resmî takım pas arası tanımı: rakip pasının hedefe ulaşmadan kesilmesi ve topun kontrolünün sağlanması; takım veya maç toplamı eşiği. Kaynak 90 dakikalık oyun süresini ve uzatma devrelerini dahil ettiğini açıkça belirtir."}];

const iddaaGoalAndBttsRulesEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf",checkedAt:"2026-12-05T02:52:00+03:00",notes:"Resmî oyun kuralları bölüm 19-22: ev sahibi/deplasman gol yememe; 1. yarı/2. yarı belirtilen gol; karşılıklı golün ilk yarı, ikinci yarı veya maç sonucunda değerlendirilmesi; toplam golün bu dönemlerde ve takım bazında limit altı/üstü ya da aralık olarak değerlendirilmesi. Bu kanıt anlamı destekler, güncel bülten çizgisi veya seçenek listesini doğrulamaz."}];
const iddaaBothHalvesBttsEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/ilk-yarida-ikinci-yarida-karsilikli-gol-olur-35346",checkedAt:"2026-12-05T02:56:00+03:00",notes:"Resmî dört sonuç: EVET/EVET, EVET/HAYIR, HAYIR/HAYIR, HAYIR/EVET. Her iki yarıda iki takımın da gol atıp atmadığı ayrı ayrı değerlendirilir."}];

const iddaaSecondHalfGoalsEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf",checkedAt:"2026-12-05T03:15:00+03:00",notes:"Resmî futbol oyun planı bölüm 14: toplam gol Alt/Üst pazarı ilk yarı, ikinci yarı veya maç sonucu için sunulabilir; yalnızca ilgili dönem golleri değerlendirilir. Çizgi ve seçenekler bültenden alınır."}];
const iddaaSpecialStatsEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/karsilasma-ozel-bahisleri-20393",checkedAt:"2026-12-05T03:15:00+03:00",notes:"Resmî karşılaşma özel bahisleri sayfası takım/maç şut, isabetli şut, faul, ofsayt, kaleci kurtarışı, taç atışı ve topa sahip olma pazarlarının tanımını ve 90 dakika + kayıp zaman / uzatma hariç kapsamını açıklar. Yalnızca sayfada açıkça tanımlanan pazarlar için anlam kanıtıdır; yarı bazlı seçenekleri veya güncel limitleri tek başına doğrulamaz."}];
const iddaaVarMonitorEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/karsilasma-ozel-bahisleri-20393",checkedAt:"2026-12-05T03:15:00+03:00",notes:"Resmî tanım: orta hakemin maç sırasında en az bir kez VAR monitöründen pozisyon tekrarı izlemesi, VAR monitörüne gitme sonucu için EVET koşuludur; hiç gitmemesi HAYIR koşuludur. Bu tanım genel VAR kontrolü veya karar değişikliğiyle aynı şey değildir."}];
const iddaaVarUsageEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf",checkedAt:"2026-12-05T03:15:00+03:00",notes:"Resmî oyun planı bölüm 32: hakemin VAR ekranını izlemeye gitme sayısı, ilk yarı/ikinci yarı/maç sonucu için ilan edilen limit veya aralık üzerinden değerlendirilir. Bu pazar monitör ziyareti sayısıdır; karar değişikliği değildir."}];
const iddaaCardsEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf",checkedAt:"2026-12-05T03:15:00+03:00",notes:"Resmî oyun planı bölüm 34: sarı kart 1, kırmızı veya çift sarıdan kırmızı 2 kart sayılır; ikinci sarı ayrıca sayılmaz. Oyunda olmayan kişilere ve maç sonrası kartlara dahil edilmez. En fazla kart gören takımda eşitlik beraberlik sonucudur. Puanlama sistemi tanımlanmadığından kart puanı pazarı bu kanıtla doğrulanmaz."}];
const iddaaPenaltiesEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf",checkedAt:"2026-12-05T03:15:00+03:00",notes:"Resmî oyun planı bölüm 34: toplam penaltı sayısı, ilan edilen limitin altı/üstü veya aralık olarak değerlendirilebilir; bölüm 36 normal sürede verilen penaltının kullanılmamış olması halinde sayılmayacağını belirtir. Uzatma ve seri penaltı ayrımı pazara göre korunmalıdır."}];
const iddaaKickoffEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf",checkedAt:"2026-12-05T03:15:00+03:00",notes:"Resmî futbol oyun planı bölüm 30: müsabakaya hangi takımın başlayacağı tahmin edilir. Seçenekler ev sahibi/deplasman takımıdır; gerçek fikstür verisi ve bülten etiketiyle eşleştirilmelidir."}];
const iddaaAddedTimeEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf",checkedAt:"2026-12-05T03:15:00+03:00",notes:"Resmî futbol oyun planı bölüm 31: dördüncü hakemin tabelada gösterdiği, son gösterilen ilk veya ikinci yarı ilave süresi dakika olarak ya da ilan edilen limit/aralıkla tahmin edilir. Bu, hakemin fiilen oynattığı toplam süreyle aynı veri değildir."}];
const iddaaExtraTimeGoalsEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf",checkedAt:"2026-12-05T03:15:00+03:00",notes:"Resmî futbol oyun planı bölüm 43: uzatma devreleri Alt/Üst pazarı normal 90 dakikada atılan golleri hariç tutar; yalnızca uzatma devrelerinde atılan goller sayılır. Seri penaltı atışları dahil değildir."}];
const iddaaShootoutEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf",checkedAt:"2026-12-05T03:15:00+03:00",notes:"Resmî futbol oyun planı bölüm 44 seri penaltı atışlarının olup olmayacağını; bölüm 45 ise seri penaltı atışlarının kazanan takımını ve programda tanımlanan seri penaltı pazarlarını açıklar. Normal maç skoru penaltı serisi sonucuyla karıştırılmaz."}];
const iddaaHandicapEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf",checkedAt:"2026-12-05T03:15:00+03:00",notes:"Resmî futbol oyun planı bölüm 12: ilan edilen handikap maç skoruna uygulanır; tam sayı handikapında eşitlik mümkündür, ondalıklı handikapta mümkün değildir. Oyun kabul edildiği andaki onaylı handikap esas alınır."}];


const iddaaFirstHalfScoreEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/ilk-yari-skoru-7434",checkedAt:"2026-12-05T03:00:00+03:00",notes:"Resmî ilk yarı skoru tanımı; 45 dakika ve kayıp zaman sonunda skor tahmin edilir. Diğer seçeneği listelenmeyen tüm skorları, en az bir tarafın 3+ golünü kapsar."}];
const iddaaMatchScoreEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/mac-skoru-274",checkedAt:"2026-12-05T03:00:00+03:00",notes:"Resmî maç skoru tanımı; normal 90 dakika ve kayıp zaman sonunda skor tahmin edilir. Güncel skor seçenekleri bültenden alınmalıdır."}];
const iddaaRemainingMatchEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/macin-kalanini-kim-kazanir-277",checkedAt:"2026-12-05T03:00:00+03:00",notes:"Resmî canlı pazar; bahis anındaki mevcut skor sıfır kabul edilir ve yalnızca kalan sürenin sonucu değerlendirilir. Ev sahibi, beraberlik, deplasman seçenekleri."}];
const iddaaGoalEventTimeEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf",checkedAt:"2026-12-05T03:00:00+03:00",notes:"Resmî oyun kuralları bölüm 17: belirtilen golün, kornerin veya kartın gerçekleşeceği zaman aralığı tahmin edilir. Aralık seçenekleri güncel bültenden alınmalıdır."}];
const iddaaNextGoalEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf",checkedAt:"2026-12-05T03:00:00+03:00",notes:"Resmî oyun kuralları bölüm 16: ilk gol veya canlı bahis sırasında bir sonraki golü hangi takımın atacağı ya da gol olup olmayacağı tahmin edilir; kendi kalesine goller golün yazıldığı takıma sayılır."}];

const iddaaMatchResultMethodEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/mac-sonucuna-nasil-ulasilir-269",checkedAt:"2026-12-05T03:04:00+03:00",notes:"Resmî altı sonuç: ev sahibi/deplasman takımının normal sürede, uzatmalarda veya penaltılarla kazanması."}];
const iddaaExtraTimeOccursEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/uzatma-olur-mu-270",checkedAt:"2026-12-05T03:04:00+03:00",notes:"Resmî iki seçenek: Evet/Hayır. 90 dakika ve kayıp zamanın ardından uzatma devresine gidilip gidilmeyeceği tahmin edilir."}];
const iddaaExtraTimeResultEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/uzatmalari-kim-kazanir-275",checkedAt:"2026-12-05T03:04:00+03:00",notes:"Resmî üç seçenek: Ev Sahibi, Beraberlik, Deplasman. Yalnızca uzatma bölümünün sonucu değerlendirilir."}];



const iddaaFirstHalfCornersEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/ilk-yari-korner-sayisi-a-u-264",checkedAt:"2026-12-05T02:43:00+03:00",notes:"Resmî ilk yarı toplam korner Alt/Üst tanımı; yalnızca kullanılan kornerler sayılır, tekrar kullanılan korner bir kez sayılır."}];
const iddaaHomeCornersEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/ev-sahibi-toplam-korner-alti-ustu-7436",checkedAt:"2026-12-05T02:43:00+03:00",notes:"Resmî ev sahibi toplam korner Alt/Üst tanımı; 90 dakika ve kayıp zaman, yalnızca kullanılan kornerler sayılır."}];
const iddaaAwayCornersEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/deplasman-toplam-korner-alti-ustu-7437",checkedAt:"2026-12-05T02:43:00+03:00",notes:"Resmî deplasman toplam korner Alt/Üst tanımı; 90 dakika ve kayıp zaman, yalnızca kullanılan kornerler sayılır."}];
const iddaaGoalkeeperSavesEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/kaleci-kurtarisi-36641",checkedAt:"2026-12-05T02:43:00+03:00",notes:"Resmî oyuncu kaleci kurtarışı tanımı; belirtilen kalecinin yaptığı kurtarış sayısı, uzatmalar dahil; ilk 11/oynama ve kurtarış olay koşulları belirtilmiştir."}];


const iddaaFirstHalfResultAndTotalEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/ilk-yari-sonucu-ve-alti-ustu-7447",checkedAt:"2026-12-05T02:25:00+03:00",notes:"İlk yarı 45 dakika ve kayıp zaman içinde hem ilk yarı sonucu hem toplam gol Alt/Üst koşulunun birlikte gerçekleşmesi gerekir."}];
const iddaaHomeFirstHalfGoalsEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/ev-sahibi-ilk-yari-alti-ustu-7444",checkedAt:"2026-12-05T02:25:00+03:00",notes:"Ev sahibi ilk yarı gol Alt/Üst; 45 dakika ve kayıp zaman, seçilen çizginin altında/üstünde gol."}];
const iddaaAwayFirstHalfGoalsEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/deplasman-ilk-yari-alti-ustu-7445",checkedAt:"2026-12-05T02:25:00+03:00",notes:"Deplasman ilk yarı gol Alt/Üst; 45 dakika ve kayıp zaman, seçilen çizginin altında/üstünde gol."}];
const iddaaTeamAdvancesEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/hangi-takim-tur-atlar-7450",checkedAt:"2026-12-05T02:25:00+03:00",notes:"Ev sahibi veya deplasman takımının tur atlaması; uzatmalar ve seri penaltı atışları dahildir."}];
const iddaaWinningMarginEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/hangi-takim-kac-farkla-kazanir-268",checkedAt:"2026-12-05T02:25:00+03:00",notes:"90 dakika ve kayıp zaman sonunda yedi sonuç: ev sahibi 3+, 2, 1; deplasman 1, 2, 3+; beraberlik."}];
const iddaaMatchResultAndTotalEvidence = [{bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/mac-sonucu-ve-a-u-237",checkedAt:"2026-12-05T02:25:00+03:00",notes:"90 dakika ve kayıp zaman içinde hem maç sonucu hem de toplam gol Alt/Üst koşulunun birlikte gerçekleşmesi gerekir."}];
const iddaaPlayerMarketEvidence = [{
 bookmaker:"iddaa" as const,
 sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/oyuncu-bahisleri-17034",
 checkedAt:"2026-12-05T02:34:00+03:00",
 notes:"Resmî oyuncu bahisleri açıklaması; golcü, ilk/son gol, her iki yarıda gol, hat-trick, gol+galibiyet, kafa/ceza sahası dışı/frikik golü, kart, asist, şut, isabetli şut, faul, pas, top çalma, ofsayt ve kaleci kurtarışı marketlerinin anlamını, süre ve ilk 11 uygunluğunu tanımlar. İlk/son gol ve normal oyuncu golü 90 dakika+kayıp zaman; bazı özel gol marketleri ve maç önü oyuncu istatistikleri 90 dakika+uzatmalar; canlı istatistikler 90 dakika ile sınırlıdır. Oyuncu kurtarışı yardım sayfasında canlı bahis olarak tanımlıdır."
}];
const iddaaPlayerStatsRuleEvidence = [{
 bookmaker:"iddaa" as const,
 sourceUrl:"https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf",
 checkedAt:"2026-12-05T02:34:00+03:00",
 sourceVersion:"Sabit İhtimalli Bahis Oyun Kuralları, futbol oyuncu istatistikleri",
 notes:"Resmî oyun kuralları oyuncu şut/kaleyi bulan şut/faul/asist/pas/isabetli pas/ofsayt/top çalma/kurtarış/kart ve benzeri istatistikler için bültende ilan edilen sayıya ulaşma, alt/üst limit veya aralık seçeneklerini tanımlar. Maç önü istatistikleri 90 dakika+uzatmalar; canlı istatistikler 90 dakika içindir. İlk 11'de başlamayan oyuncuya maç önü istatistik bahsi geçersizdir. Bu genel kural dinamik bülten çizgisini veya oyuncu bazlı mevcut seçeneği tek başına doğrulamaz."
}];
const binary=(id:string,labelTr:string)=>({id,labelTr,...u});
const selections=(pairs:readonly (readonly [string,string])[])=>pairs.map(([id,labelTr])=>({id,labelTr,...u}));
const verifiedNesineRulebookSelections=(pairs:readonly (readonly [string,string])[])=>selections(pairs).map(selection=>({...selection,verification:"verified" as const,evidence:nesineFootballRulesEvidence}));
const iddaaFootballMarketDirectoryEvidence = [{
 bookmaker:"iddaa" as const,
 sourceUrl:"https://www.iddaa.com/yardim/futbol",
 checkedAt:"2026-12-05T00:00:00Z",
 notes:"Resmî futbol yardım dizini market adlarını listeler; tek başına seçim etiketlerini veya çizgileri doğrulamaz."
}];
const iddaaBulletinEvidence = [{
 bookmaker:"iddaa" as const,
 sourceUrl:"https://www.iddaa.com/dosyalar/bayimalzemeleri/20_23_eylul_bulten.pdf",
 checkedAt:"2026-12-05T00:00:00Z",
 sourceVersion:"20–23 Eylül 2019 resmî iddaa bülteni",
 notes:"Resmî iddaa bülteni; maç sonucu, İY/MS, Alt/Üst, gol aralığı, ilk gol, korner aralığı ve ilgili seçenek etiketlerini tarihsel program örneği olarak listeler."
}];
const nesineFootballProgramEvidence = [{
 bookmaker:"nesine" as const,
 sourceUrl:"https://www.nesine.com/iddaa/futbol",
 checkedAt:"2026-12-05T00:00:00Z",
 notes:"Nesine resmî futbol programında ilgili market adları ve seçenekleri doğrudan listelenir."
}];
const verifiedNesineSelections=(pairs:readonly (readonly [string,string])[])=>selections(pairs).map(selection=>({...selection,verification:"verified" as const,evidence:nesineFootballProgramEvidence}));
const verifiedFootballSelections=(pairs:readonly (readonly [string,string])[])=>selections(pairs).map(selection=>({...selection,verification:"verified" as const,evidence:[...nesineFootballProgramEvidence,...iddaaBulletinEvidence]}));
const verifiedIddaaBulletinSelections=(pairs:readonly (readonly [string,string])[])=>selections(pairs).map(selection=>({...selection,verification:"verified" as const,evidence:iddaaBulletinEvidence}));
const verifiedFootballEvidence=[...nesineFootballProgramEvidence,...iddaaBulletinEvidence];
const overUnderSelections=()=>selections([["under","Alt"],["over","Üst"]]);
const matchResultAndOverUnderSelections=()=>selections([["1-under","1 & Alt"],["X-under","0 & Alt"],["2-under","2 & Alt"],["1-over","1 & Üst"],["X-over","0 & Üst"],["2-over","2 & Üst"]]);
const firstHalfResultAndOverUnderSelections=()=>selections([["1-under","1 & Alt"],["X-under","0 & Alt"],["2-under","2 & Alt"],["1-over","1 & Üst"],["X-over","0 & Üst"],["2-over","2 & Üst"]]);
const matchResultAndBttsSelections=()=>selections([["1-yes","1 & Var"],["X-yes","0 & Var"],["2-yes","2 & Var"],["1-no","1 & Yok"],["X-no","0 & Yok"],["2-no","2 & Yok"]]);
const goalsOverUnderAndBttsSelections=()=>selections([["under-yes","Alt & Var"],["over-yes","Üst & Var"],["under-no","Alt & Yok"],["over-no","Üst & Yok"]]);
const hftEvidence = [
 {bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/ilk-yari-mac-sonucu-244",checkedAt:"2026-12-05T00:00:00Z",notes:"Resmî yardım sayfası dokuz İY/MS kombinasyonunu tek tek tanımlar."},
 {bookmaker:"bilyoner" as const,sourceUrl:"https://yardim.bilyoner.com/hc/tr/articles/22942299548049-%C4%B0lk-Yar%C4%B1-Ma%C3%A7-Sonucu",checkedAt:"2026-12-05T00:00:00Z",sourceVersion:"28 Şubat 2024",notes:"Resmî ve doğrudan İY/MS yardım sayfası dokuz kombinasyonun tamamını 0 beraberlik gösterimiyle tanımlar."},
 {bookmaker:"nesine" as const,sourceUrl:"https://www.nesine.com/iddaa/futbol",checkedAt:"2026-12-05T00:00:00Z",notes:"Nesine resmî futbol programı dokuz İY/MS seçeneğini X beraberlik gösterimiyle listeler."},
];
export const HALF_TIME_FULL_TIME_MARKET:CanonicalMarket={
 id:"half-time-full-time",family:"half_time_full_time",labelTr:"İlk Yarı / Maç Sonucu",
 verification:"verified",evidence:hftEvidence,
 selections:([
  ["1-1","1/1"],["1-X","1/0"],["1-2","1/2"],["X-1","0/1"],["X-X","0/0"],["X-2","0/2"],["2-1","2/1"],["2-X","2/0"],["2-2","2/2"],
 ] as const).map(([id,labelTr])=>({id,labelTr,verification:"verified" as const,evidence:hftEvidence})),
};
const firstHalfResultBttsEvidence = [
 {bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol/detay/ilk-yari-sonucu-ve-karsilikli-gol-7449",checkedAt:"2026-12-05T00:00:00Z",notes:"Resmî iddaa sayfası 45 dakika + kayıp zaman kapsamını ve altı seçeneği tanımlar. 2 ve Yok satırındaki açıklama metninde ev sahibi ifadesi geçse de seçim kodu 2, deplasman sonucudur."},
 {bookmaker:"nesine" as const,sourceUrl:"https://www.nesine.com/iddaa/futbol",checkedAt:"2026-12-05T00:00:00Z",notes:"Nesine resmî futbol programı ilk yarı sonucu ve ilk yarı karşılıklı gol birleşik marketini altı seçenekle listeler."},
];
export const FIRST_HALF_RESULT_MARKET:CanonicalMarket={
 id:"first-half-result",family:"match_result",labelTr:"İlk Yarı Sonucu",
 verification:"verified",evidence:verifiedFootballEvidence,
 selections:verifiedFootballSelections([["1","1 (Ev Sahibi)"],["X","0 (Beraberlik)"],["2","2 (Deplasman)"]]),
};
export const FIRST_HALF_RESULT_AND_BTTS:CanonicalMarket={
 id:"first-half-result-and-btts",family:"half_result_and_btts",labelTr:"İlk Yarı Sonucu ve İlk Yarı Karşılıklı Gol",
 verification:"verified",evidence:firstHalfResultBttsEvidence,
 selections:selections([["1-yes","1 ve Var"],["1-no","1 ve Yok"],["X-yes","0 ve Var"],["X-no","0 ve Yok"],["2-yes","2 ve Var"],["2-no","2 ve Yok"]]).map(selection=>({...selection,verification:"verified" as const,evidence:firstHalfResultBttsEvidence})),
};
export const INITIAL_MARKET_CATALOG:CanonicalMarket[]=[
 HALF_TIME_FULL_TIME_MARKET,FIRST_HALF_RESULT_MARKET,FIRST_HALF_RESULT_AND_BTTS,
 {id:"match-result",family:"match_result",labelTr:"Maç Sonucu",verification:"verified",evidence:verifiedFootballEvidence,selections:verifiedFootballSelections([["1","1 (Ev Sahibi)"],["X","0 (Beraberlik)"],["2","2 (Deplasman)"]])},
 {id:"double-chance",family:"double_chance",labelTr:"Çifte Şans",verification:"verified",evidence:verifiedFootballEvidence,selections:verifiedFootballSelections([["1x","1 veya 0"],["x2","0 veya 2"],["12","1 veya 2"]])},
 {id:"both-teams-to-score",family:"both_teams_to_score",labelTr:"Karşılıklı Gol",verification:"verified",evidence:verifiedFootballEvidence,selections:verifiedFootballSelections([["yes","Var"],["no","Yok"]])},
 {id:"first-half-btts",family:"both_teams_to_score",labelTr:"İlk Yarı Karşılıklı Gol",verification:"verified",evidence:nesineFootballRulesEvidence,selections:verifiedNesineRulebookSelections([["yes","Var"],["no","Yok"]])},
 {id:"second-half-btts",family:"both_teams_to_score",labelTr:"İkinci Yarı Karşılıklı Gol",verification:"verified",evidence:nesineFootballRulesEvidence,selections:verifiedNesineRulebookSelections([["yes","Var"],["no","Yok"]])},
 {id:"first-second-half-btts-combination",family:"both_teams_to_score",labelTr:"İlk Yarıda / İkinci Yarıda Karşılıklı Gol Olur",verification:"verified",evidence:nesineFootballProgramEvidence,selections:verifiedNesineSelections([["no-no","Hayır / Hayır"],["yes-no","Evet / Hayır"],["yes-yes","Evet / Evet"],["no-yes","Hayır / Evet"]])},
 {id:"both-halves-btts",family:"both_teams_to_score",labelTr:"İlk Yarıda / İkinci Yarıda Karşılıklı Gol",verification:"unverified",evidence:iddaaBothHalvesBttsEvidence,selections:selections([["yes-yes","Evet / Evet"],["yes-no","Evet / Hayır"],["no-no","Hayır / Hayır"],["no-yes","Hayır / Evet"]])},
 {id:"home-team-scores-both-halves",family:"goals",labelTr:"Ev Sahibi Her İki Yarıda Gol Atar",verification:"verified",evidence:nesineFootballProgramEvidence,selections:verifiedNesineSelections([["yes","Atar"],["no","Atamaz"]])},
 {id:"away-team-scores-both-halves",family:"goals",labelTr:"Deplasman Her İki Yarıda Gol Atar",verification:"verified",evidence:nesineFootballProgramEvidence,selections:verifiedNesineSelections([["yes","Atar"],["no","Atamaz"]])},
 {id:"first-half-score",family:"other_score",labelTr:"İlk Yarı Skoru",verification:"unverified",evidence:iddaaFirstHalfScoreEvidence,selections:selections([["0-0","0-0"],["1-0","1-0"],["0-1","0-1"],["1-1","1-1"],["2-0","2-0"],["0-2","0-2"],["2-1","2-1"],["1-2","1-2"],["2-2","2-2"],["other","Diğer"]])},
 {id:"total-goals-over-under",family:"goals",labelTr:"Toplam Gol Alt/Üst (Avrupa yarım gol çizgileri)",verification:"verified",linePolicy:"european_half",evidence:verifiedFootballEvidence,selections:verifiedFootballSelections([["under","Alt"],["over","Üst"]])},
 {id:"total-goals-range",family:"goals",labelTr:"Toplam Gol Sayısı (Aralığı)",verification:"verified",evidence:verifiedFootballEvidence,selections:verifiedFootballSelections([["0-1","0–1 Gol"],["2-3","2–3 Gol"],["4-5","4–5 Gol"],["6-plus","6+ Gol"]])},
 {id:"first-half-goals-over-under",family:"half_goals",labelTr:"İlk Yarı Gol Alt/Üst (Avrupa yarım gol çizgileri)",verification:"verified",linePolicy:"european_half",evidence:iddaaBulletinEvidence,selections:verifiedIddaaBulletinSelections([["under","Alt"],["over","Üst"]])},
 {id:"first-half-result-and-total-goals",family:"half_goals",labelTr:"İlk Yarı Sonucu ve İlk Yarı Gol Alt/Üst",verification:"verified",timeScope:"first_half_plus_stoppage",evidence:iddaaFirstHalfResultAndTotalEvidence,linePolicy:"european_half",selections:selections([["1-under","1 & Alt"],["X-under","0 & Alt"],["2-under","2 & Alt"],["1-over","1 & Üst"],["X-over","0 & Üst"],["2-over","2 & Üst"]]).map(selection=>({...selection,verification:"verified" as const,evidence:iddaaFirstHalfResultAndTotalEvidence}))},
 {id:"second-half-goals-over-under",family:"half_goals",labelTr:"İkinci Yarı Gol Alt/Üst (çizgiler dinamik)",verification:"unverified",linePolicy:"european_half",evidence:iddaaSecondHalfGoalsEvidence,selections:overUnderSelections()},
 {id:"total-corners-over-under",family:"corners",labelTr:"Toplam Korner Alt/Üst (Avrupa yarım çizgiler)",verification:"verified",linePolicy:"european_half",evidence:iddaaBulletinEvidence,selections:verifiedIddaaBulletinSelections([["under","Alt"],["over","Üst"]])},
 {id:"first-half-corners-over-under",family:"corners",labelTr:"İlk Yarı Korner Alt/Üst (Avrupa yarım gol çizgileri)",verification:"unverified",timeScope:"first_half_plus_stoppage",linePolicy:"european_half",evidence:iddaaFirstHalfCornersEvidence,selections:overUnderSelections()},
 {id:"total-corner-handicap",family:"corners",labelTr:"Korner Handikap (kaynak handikapı ve seçenekleri bekleniyor)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",evidence:iddaaCornerHandicapEvidence,selections:[]},
 {id:"first-half-corner-handicap",family:"corners",labelTr:"İlk Yarı Korner Handikap (kaynak handikapı ve seçenekleri bekleniyor)",verification:"unverified",timeScope:"first_half_plus_stoppage",evidence:iddaaFirstHalfCornerHandicapEvidence,selections:[]},
 {id:"total-corners-range",family:"corners",labelTr:"Toplam Korner Aralığı",verification:"verified",evidence:verifiedFootballEvidence,selections:verifiedFootballSelections([["0-8","0–8"],["9-11","9–11"],["12-plus","12+"]])},
 {id:"first-half-corners-range",family:"corners",labelTr:"İlk Yarı Korner Aralığı",verification:"verified",evidence:verifiedFootballEvidence,selections:verifiedFootballSelections([["0-4","0–4"],["5-6","5–6"],["7-plus","7+"]])},
 {id:"total-cards-over-under",family:"cards",labelTr:"Toplam Kart Alt/Üst (çizgiler dinamik)",verification:"verified",timeScope:"regulation_90_plus_stoppage",settlementPolicy:"iddaa_card_count",evidence:iddaaTotalCardsEvidence,linePolicy:"european_half",selections:selections([["under","Alt"],["over","Üst"]]).map(selection=>({...selection,verification:"verified" as const,evidence:iddaaTotalCardsEvidence}))},
 {id:"first-half-total-cards-over-under",family:"cards",labelTr:"İlk Yarı Toplam Kart Alt/Üst",verification:"verified",timeScope:"first_half_plus_stoppage",settlementPolicy:"iddaa_card_count",evidence:iddaaFirstHalfCardsEvidence,linePolicy:"european_half",selections:selections([["under","Alt"],["over","Üst"]]).map(selection=>({...selection,verification:"verified" as const,evidence:iddaaFirstHalfCardsEvidence}))},
 {id:"referee-var-review-count-over-under",family:"var",labelTr:"Hakemin VAR Monitörüne Gitme Sayısı (seçenek sözleşmesi bekleniyor)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",evidence:iddaaMatchSpecialEvidence,selections:[]},
 {id:"team-goal-kicks",family:"team_stats",labelTr:"Takım Kale Vuruşu (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"team_or_total_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaTeamGoalKickEvidence,selections:[]},
 {id:"total-goal-kicks",family:"team_stats",labelTr:"Maç Geneli Toplam Kale Vuruşu (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"match_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaTeamGoalKickEvidence,selections:[]},
 {id:"team-tackles",family:"team_stats",labelTr:"Takım Top Çalma (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"team_or_total_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaTeamTacklesEvidence,selections:[]},
 {id:"team-interceptions",family:"team_stats",labelTr:"Takım Pas Arası (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_plus_extra_time",selectionModel:"team_or_total_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaTeamInterceptionsEvidence,selections:[]},
 {id:"team-throw-ins",family:"throw_ins",labelTr:"Takım Taç Atışı (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"team_or_total_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaTeamThrowInsEvidence,selections:[]},
 {id:"team-offsides",family:"offsides",labelTr:"Takım Ofsayt (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"team_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaTeamOffsideEvidence,selections:[]},
 {id:"home-team-fouls",family:"fouls",labelTr:"Ev Sahibi Takım Faul (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"team_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaMatchSpecialEvidence,selections:[]},
 {id:"away-team-fouls",family:"fouls",labelTr:"Deplasman Takım Faul (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"team_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaMatchSpecialEvidence,selections:[]},
 {id:"which-team-advances",family:"match_result",labelTr:"Hangi Takım Tur Atlar",verification:"verified",timeScope:"regulation_plus_extra_time_and_shootout",evidence:iddaaTeamAdvancesEvidence,selections:selections([["home","Ev Sahibi Takım"],["away","Deplasman Takım"]]).map(selection=>({...selection,verification:"verified" as const,evidence:iddaaTeamAdvancesEvidence}))},
 {id:"both-halves-over",family:"goals",labelTr:"İki Yarı da Üst (çizgi ve seçenek sözleşmesi bekleniyor)",verification:"unverified",evidence:iddaaFootballMarketDirectoryEvidence,selections:[]},
 {id:"both-halves-under",family:"goals",labelTr:"İki Yarı da Alt (çizgi ve seçenek sözleşmesi bekleniyor)",verification:"unverified",evidence:iddaaFootballMarketDirectoryEvidence,selections:[]},
 {id:"first-half-offsides-over-under",family:"offsides",labelTr:"İlk Yarı Ofsayt Alt/Üst (çizgiler dinamik)",verification:"unverified",selectionModel:"match_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaSpecialStatsEvidence,selections:[]},
 {id:"total-offsides-over-under",family:"offsides",labelTr:"Maç Geneli Toplam Ofsayt (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"match_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaMatchSpecialEvidence,selections:[]},
 {id:"first-half-shots-over-under",family:"shots",labelTr:"İlk Yarı Toplam Şut Alt/Üst (çizgiler dinamik)",verification:"unverified",selectionModel:"match_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaSpecialStatsEvidence,selections:[]},
 {id:"total-shots-over-under",family:"shots",labelTr:"Maç Geneli Toplam Şut (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"match_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaMatchSpecialEvidence,selections:[]},
 {id:"total-shots-on-target-over-under",family:"shots",labelTr:"Maç Geneli Toplam İsabetli Şut (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"match_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaMatchSpecialEvidence,selections:[]},
 {id:"first-half-shots-on-target-over-under",family:"shots",labelTr:"İlk Yarı İsabetli Şut Alt/Üst (çizgiler dinamik)",verification:"unverified",selectionModel:"match_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaSpecialStatsEvidence,selections:[]},
 {id:"team-shots",family:"team_stats",labelTr:"Takım Toplam Şut (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"team_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaMatchSpecialEvidence,selections:[]},
 {id:"team-shots-on-target",family:"team_stats",labelTr:"Takım Toplam İsabetli Şut (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"team_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaMatchSpecialEvidence,selections:[]},
 {id:"first-half-throw-ins",family:"throw_ins",labelTr:"İlk Yarı Taç Atışı Alt/Üst (çizgiler dinamik)",verification:"unverified",selectionModel:"match_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaSpecialStatsEvidence,selections:[]},
 {id:"second-half-throw-ins",family:"throw_ins",labelTr:"İkinci Yarı Taç Atışı Alt/Üst (çizgiler dinamik)",verification:"unverified",linePolicy:"european_half",evidence:iddaaSpecialStatsEvidence,selections:overUnderSelections()},
 {id:"total-throw-ins",family:"throw_ins",labelTr:"Maç Geneli Toplam Taç Atışı (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"match_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaTeamThrowInsEvidence,selections:[]},
 {id:"first-half-fouls-committed",family:"fouls",labelTr:"İlk Yarı Yapılan Faul Alt/Üst (çizgiler dinamik)",verification:"unverified",selectionModel:"match_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaSpecialStatsEvidence,selections:[]},
 {id:"second-half-fouls-committed",family:"fouls",labelTr:"İkinci Yarı Yapılan Faul Alt/Üst (çizgiler dinamik)",verification:"unverified",linePolicy:"european_half",evidence:iddaaSpecialStatsEvidence,selections:overUnderSelections()},
 {id:"total-fouls",family:"fouls",labelTr:"Maç Geneli Yapılan Faul (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"match_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaMatchSpecialEvidence,selections:[]},
 {id:"fouls-won",family:"fouls",labelTr:"Kazanılan Faul Alt/Üst (çizgiler dinamik)",verification:"unverified",linePolicy:"european_half",selections:overUnderSelections()},
 {id:"first-half-fouls-won",family:"fouls",labelTr:"İlk Yarı Kazanılan Faul Alt/Üst (çizgiler dinamik)",verification:"unverified",linePolicy:"european_half",selections:overUnderSelections()},
 {id:"second-half-fouls-won",family:"fouls",labelTr:"İkinci Yarı Kazanılan Faul Alt/Üst (çizgiler dinamik)",verification:"unverified",linePolicy:"european_half",selections:overUnderSelections()},
 {id:"first-half-passes-attempted",family:"passes",labelTr:"İlk Yarı Toplam Pas Denemesi Alt/Üst",verification:"unverified",linePolicy:"european_half",selections:overUnderSelections()},
 {id:"second-half-passes-attempted",family:"passes",labelTr:"İkinci Yarı Toplam Pas Denemesi Alt/Üst",verification:"unverified",linePolicy:"european_half",selections:overUnderSelections()},
 {id:"total-passes",family:"passes",labelTr:"Maç Geneli Toplam Pas Denemesi Alt/Üst",verification:"unverified",linePolicy:"european_half",selections:overUnderSelections()},
 {id:"first-half-passes-completed",family:"passes",labelTr:"İlk Yarı Başarılı Pas Alt/Üst",verification:"unverified",linePolicy:"european_half",selections:overUnderSelections()},
 {id:"second-half-passes-completed",family:"passes",labelTr:"İkinci Yarı Başarılı Pas Alt/Üst",verification:"unverified",linePolicy:"european_half",selections:overUnderSelections()},
 {id:"total-passes-completed",family:"passes",labelTr:"Maç Geneli Başarılı Pas Alt/Üst",verification:"unverified",linePolicy:"european_half",selections:overUnderSelections()},
 {id:"first-half-passes-failed",family:"passes",labelTr:"İlk Yarı Başarısız Pas Alt/Üst",verification:"unverified",linePolicy:"european_half",selections:overUnderSelections()},
 {id:"second-half-passes-failed",family:"passes",labelTr:"İkinci Yarı Başarısız Pas Alt/Üst",verification:"unverified",linePolicy:"european_half",selections:overUnderSelections()},
 {id:"total-passes-failed",family:"passes",labelTr:"Maç Geneli Başarısız Pas Alt/Üst",verification:"unverified",linePolicy:"european_half",selections:overUnderSelections()},
 {id:"first-half-team-possession",family:"possession",labelTr:"İlk Yarı Takım Topa Sahip Olma Yüzdesi Alt/Üst",verification:"unverified",selectionModel:"percentage_threshold",thresholdPolicy:"percentage_point",evidence:iddaaSpecialStatsEvidence,selections:[]},
 {id:"second-half-team-possession",family:"possession",labelTr:"İkinci Yarı Takım Topa Sahip Olma Yüzdesi Alt/Üst",verification:"unverified",evidence:iddaaSpecialStatsEvidence,selections:[]},
 {id:"team-possession",family:"possession",labelTr:"Takım Topa Sahip Olma Yüzdesi (dinamik yüzde eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"percentage_threshold",thresholdPolicy:"percentage_point",evidence:iddaaMatchSpecialEvidence,selections:[]},
 {id:"first-half-goalkeeper-saves",family:"goalkeeper_saves",labelTr:"İlk Yarı Kaleci Kurtarışları Alt/Üst",verification:"unverified",linePolicy:"european_half",evidence:iddaaSpecialStatsEvidence,selections:overUnderSelections()},
 {id:"second-half-goalkeeper-saves",family:"goalkeeper_saves",labelTr:"İkinci Yarı Kaleci Kurtarışları Alt/Üst",verification:"unverified",linePolicy:"european_half",evidence:iddaaSpecialStatsEvidence,selections:overUnderSelections()},
 {id:"goalkeeper-saves",family:"goalkeeper_saves",labelTr:"Maç Geneli Kaleci Kurtarışları (dinamik tam sayı eşiği)",verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:"match_threshold",thresholdPolicy:"integer_at_least",evidence:iddaaMatchSpecialEvidence,selections:[]},
 {id:"total-cards-points",family:"cards",labelTr:"Kart Ceza Puanı (kaynak puanlama kuralı doğrulanacak)",verification:"unverified",selections:[]},
 {id:"var-check",family:"var",labelTr:"VAR Kontrolü (kaynakça doğrulanacak)",verification:"unverified",selections:[]},
 {id:"var-review",family:"var",labelTr:"VAR Monitör İncelemesi (kaynakça doğrulanacak)",verification:"unverified",evidence:iddaaVarMonitorEvidence,selections:[]},
 {id:"var-decision-changed",family:"var",labelTr:"VAR Sonrası Hakem Kararı Değişti (kaynakça doğrulanacak)",verification:"unverified",selections:[]},
 {id:"goal-method",family:"goal_method",labelTr:"Golün Atılış Şekli",verification:"verified",evidence:nesineFootballRulesEvidence,selections:verifiedNesineRulebookSelections([["free-kick","Serbest Vuruş (korner dahil)"],["penalty","Penaltı"],["own-goal","Kendi Kalesine"],["header","Kafa"],["shot","Şut"],["none","Hiçbiri"]])},
 {id:"corner-odd-even",family:"odd_even",labelTr:"Korner Tek/Çift",verification:"verified",evidence:nesineFootballRulesEvidence,selections:verifiedNesineRulebookSelections([["odd","Tek"],["even","Çift"]])},
 {id:"first-half-score-odd-even",family:"odd_even",labelTr:"İlk Yarı Toplam Gol Tek/Çift",verification:"verified",evidence:nesineFootballRulesEvidence,selections:verifiedNesineRulebookSelections([["odd","Tek"],["even","Çift"]])},
 {id:"total-goals-odd-even",family:"odd_even",labelTr:"Maç Geneli Toplam Gol Tek/Çift",verification:"verified",evidence:verifiedFootballEvidence,selections:verifiedFootballSelections([["odd","Tek"],["even","Çift"]])},
 {id:"home-first_half-goal-band",family:"team_goals",labelTr:"Ev Sahibi İlk Yarı Gol Sayısı Kategorisi (0 / 1 / 2 / 3 / 4+)",verification:"unverified",selections:[]},
 {id:"home-second_half-goal-band",family:"team_goals",labelTr:"Ev Sahibi İkinci Yarı Gol Sayısı Kategorisi (0 / 1 / 2 / 3 / 4+)",verification:"unverified",selections:[]},
 {id:"home-full_time-goal-band",family:"team_goals",labelTr:"Ev Sahibi Maç Geneli Gol Sayısı Kategorisi (0 / 1 / 2 / 3 / 4+)",verification:"unverified",selections:[]},
 {id:"away-first_half-goal-band",family:"team_goals",labelTr:"Deplasman İlk Yarı Gol Sayısı Kategorisi (0 / 1 / 2 / 3 / 4+)",verification:"unverified",selections:[]},
 {id:"away-second_half-goal-band",family:"team_goals",labelTr:"Deplasman İkinci Yarı Gol Sayısı Kategorisi (0 / 1 / 2 / 3 / 4+)",verification:"unverified",selections:[]},
 {id:"away-full_time-goal-band",family:"team_goals",labelTr:"Deplasman Maç Geneli Gol Sayısı Kategorisi (0 / 1 / 2 / 3 / 4+)",verification:"unverified",selections:[]},
 {id:"home-first_half-to-score",family:"team_goals",labelTr:"Ev Sahibi İlk Yarı Gol Atar / Atamaz",verification:"unverified",evidence:iddaaGoalAndBttsRulesEvidence,selections:[]},
 {id:"home-first_half-clean-sheet",family:"team_goals",labelTr:"Ev Sahibi İlk Yarı Gol Yemez (Clean Sheet)",verification:"unverified",evidence:iddaaGoalAndBttsRulesEvidence,selections:[]},
 {id:"home-second_half-to-score",family:"team_goals",labelTr:"Ev Sahibi İkinci Yarı Gol Atar / Atamaz",verification:"unverified",evidence:iddaaGoalAndBttsRulesEvidence,selections:[]},
 {id:"home-second_half-clean-sheet",family:"team_goals",labelTr:"Ev Sahibi İkinci Yarı Gol Yemez (Clean Sheet)",verification:"unverified",evidence:iddaaGoalAndBttsRulesEvidence,selections:[]},
 {id:"home-full_time-to-score",family:"team_goals",labelTr:"Ev Sahibi Maç Geneli Gol Atar / Atamaz",verification:"unverified",evidence:iddaaGoalAndBttsRulesEvidence,selections:[]},
 {id:"home-full_time-clean-sheet",family:"team_goals",labelTr:"Ev Sahibi Maç Geneli Gol Yemez (Clean Sheet)",verification:"unverified",evidence:iddaaGoalAndBttsRulesEvidence,selections:[]},
 {id:"away-first_half-to-score",family:"team_goals",labelTr:"Deplasman İlk Yarı Gol Atar / Atamaz",verification:"unverified",evidence:iddaaGoalAndBttsRulesEvidence,selections:[]},
 {id:"away-first_half-clean-sheet",family:"team_goals",labelTr:"Deplasman İlk Yarı Gol Yemez (Clean Sheet)",verification:"unverified",evidence:iddaaGoalAndBttsRulesEvidence,selections:[]},
 {id:"away-second_half-to-score",family:"team_goals",labelTr:"Deplasman İkinci Yarı Gol Atar / Atamaz",verification:"unverified",evidence:iddaaGoalAndBttsRulesEvidence,selections:[]},
 {id:"away-second_half-clean-sheet",family:"team_goals",labelTr:"Deplasman İkinci Yarı Gol Yemez (Clean Sheet)",verification:"unverified",evidence:iddaaGoalAndBttsRulesEvidence,selections:[]},
 {id:"away-full_time-to-score",family:"team_goals",labelTr:"Deplasman Maç Geneli Gol Atar / Atamaz",verification:"unverified",evidence:iddaaGoalAndBttsRulesEvidence,selections:[]},
 {id:"away-full_time-clean-sheet",family:"team_goals",labelTr:"Deplasman Maç Geneli Gol Yemez (Clean Sheet)",verification:"unverified",evidence:iddaaGoalAndBttsRulesEvidence,selections:[]},
 {id:"home-team-score-half-pattern",family:"team_goals",labelTr:"Ev Sahibi İlk Yarı / İkinci Yarı Gol Atma Kombinasyonu",verification:"unverified",selections:[]},
 {id:"home-team-concede-half-pattern",family:"team_goals",labelTr:"Ev Sahibi İlk Yarı / İkinci Yarı Gol Yeme Kombinasyonu",verification:"unverified",selections:[]},
 {id:"away-team-score-half-pattern",family:"team_goals",labelTr:"Deplasman İlk Yarı / İkinci Yarı Gol Atma Kombinasyonu",verification:"unverified",selections:[]},
 {id:"away-team-concede-half-pattern",family:"team_goals",labelTr:"Deplasman İlk Yarı / İkinci Yarı Gol Yeme Kombinasyonu",verification:"unverified",selections:[]},
 {id:"home-half-goals-and-full-time-result",family:"team_goals",labelTr:"Ev Sahibi İlk/İkinci Yarı Gol Atma Kombinasyonu ve Maç Sonucu",verification:"unverified",selections:[]},
 {id:"home-half-conceded-and-full-time-result",family:"team_goals",labelTr:"Ev Sahibi İlk/İkinci Yarı Gol Yeme Kombinasyonu ve Maç Sonucu",verification:"unverified",selections:[]},
 {id:"away-half-goals-and-full-time-result",family:"team_goals",labelTr:"Deplasman İlk/İkinci Yarı Gol Atma Kombinasyonu ve Maç Sonucu",verification:"unverified",selections:[]},
 {id:"away-half-conceded-and-full-time-result",family:"team_goals",labelTr:"Deplasman İlk/İkinci Yarı Gol Yeme Kombinasyonu ve Maç Sonucu",verification:"unverified",selections:[]},
 {id:"home-team-goals-and-match-result",family:"team_goals",labelTr:"Ev Sahibi Gol Sayısı ve Maç Sonucu Kombinasyonu",verification:"unverified",selections:[]},
 {id:"home-team-win-margin",family:"team_goals",labelTr:"Ev Sahibi Galibiyet / Mağlubiyet Farkı (1 / 2 / 3+ Gol)",verification:"unverified",selections:[]},
 {id:"home-team-win-to-nil",family:"team_goals",labelTr:"Ev Sahibi Gol Yemeden Kazanır",verification:"verified",evidence:iddaaBulletinEvidence,selections:verifiedIddaaBulletinSelections([["yes","Evet"],["no","Hayır"]])},
 {id:"away-team-goals-and-match-result",family:"team_goals",labelTr:"Deplasman Gol Sayısı ve Maç Sonucu Kombinasyonu",verification:"unverified",selections:[]},
 {id:"away-team-win-margin",family:"team_goals",labelTr:"Deplasman Galibiyet / Mağlubiyet Farkı (1 / 2 / 3+ Gol)",verification:"unverified",selections:[]},
 {id:"away-team-win-to-nil",family:"team_goals",labelTr:"Deplasman Gol Yemeden Kazanır",verification:"verified",evidence:iddaaBulletinEvidence,selections:verifiedIddaaBulletinSelections([["yes","Evet"],["no","Hayır"]])},
 {id:"first-goal-team",family:"first_last_goal",labelTr:"İlk Golü Atan Takım (Ev Sahibi / Deplasman / Gol Yok)",verification:"verified",evidence:verifiedFootballEvidence,selections:verifiedFootballSelections([["1","1 (Ev Sahibi)"],["none","Olmaz (Gol Yok)"],["2","2 (Deplasman)"]])},
 {id:"last-goal-team",family:"first_last_goal",labelTr:"Son Golü Atan Takım (Ev Sahibi / Deplasman / Gol Yok)",verification:"unverified",selections:[]},
 {id:"first-goal-team-and-period",family:"first_last_goal",labelTr:"İlk Golü Atan Takım ve Golün Atıldığı Yarı",verification:"unverified",selections:[]},
 {id:"last-goal-team-and-period",family:"first_last_goal",labelTr:"Son Golü Atan Takım ve Golün Atıldığı Yarı",verification:"unverified",selections:[]},
 {id:"handicap-match-result",family:"match_result",labelTr:"Handikaplı Maç Sonucu (kaynak handikapı ve seçenekleri dinamik)",verification:"unverified",evidence:iddaaHandicapEvidence,selections:[]},
 {id:"match-result-and-total-goals",family:"goals",labelTr:"Maç Sonucu ve Toplam Gol Alt/Üst",verification:"verified",linePolicy:"european_half",evidence:iddaaMatchResultAndTotalEvidence,selections:selections([["1-under","1 & Alt"],["X-under","0 & Alt"],["2-under","2 & Alt"],["1-over","1 & Üst"],["X-over","0 & Üst"],["2-over","2 & Üst"]]).map(selection=>({...selection,verification:"verified" as const,evidence:iddaaMatchResultAndTotalEvidence}))},
 {id:"second-half-result",family:"match_result",labelTr:"İkinci Yarı Sonucu",verification:"verified",evidence:verifiedFootballEvidence,selections:verifiedFootballSelections([["1","1 (Ev Sahibi)"],["X","0 (Beraberlik)"],["2","2 (Deplasman)"]])},
 {id:"home-team-total-goals-over-under",family:"team_goals",labelTr:"Ev Sahibi Toplam Gol Alt/Üst",verification:"verified",linePolicy:"european_half",evidence:iddaaBulletinEvidence,selections:verifiedIddaaBulletinSelections([["under","Alt"],["over","Üst"]])},
 {id:"away-team-total-goals-over-under",family:"team_goals",labelTr:"Deplasman Toplam Gol Alt/Üst",verification:"verified",linePolicy:"european_half",evidence:iddaaBulletinEvidence,selections:verifiedIddaaBulletinSelections([["under","Alt"],["over","Üst"]])},
 {id:"home-team-first-half-goals-over-under",family:"team_goals",labelTr:"Ev Sahibi İlk Yarı Gol Alt/Üst",verification:"verified",timeScope:"first_half_plus_stoppage",linePolicy:"european_half",evidence:iddaaHomeFirstHalfGoalsEvidence,selections:selections([["under","Alt"],["over","Üst"]]).map(selection=>({...selection,verification:"verified" as const,evidence:iddaaHomeFirstHalfGoalsEvidence}))},
 {id:"away-team-first-half-goals-over-under",family:"team_goals",labelTr:"Deplasman İlk Yarı Gol Alt/Üst",verification:"verified",timeScope:"first_half_plus_stoppage",linePolicy:"european_half",evidence:iddaaAwayFirstHalfGoalsEvidence,selections:selections([["under","Alt"],["over","Üst"]]).map(selection=>({...selection,verification:"verified" as const,evidence:iddaaAwayFirstHalfGoalsEvidence}))},
 {id:"first-half-double-chance",family:"double_chance",labelTr:"İlk Yarı Çifte Şans",verification:"verified",evidence:verifiedFootballEvidence,selections:verifiedFootballSelections([["1x","1 veya 0"],["x2","0 veya 2"],["12","1 veya 2"]])},
 {id:"second-half-double-chance",family:"double_chance",labelTr:"İkinci Yarı Çifte Şans",verification:"verified",evidence:nesineFootballRulesEvidence,selections:verifiedNesineRulebookSelections([["1x","1 veya 0"],["x2","0 veya 2"],["12","1 veya 2"]])},
 {id:"match-result-and-btts",family:"both_teams_to_score",labelTr:"Maç Sonucu ve Karşılıklı Gol",verification:"verified",evidence:nesineFootballProgramEvidence,selections:verifiedNesineSelections([["1-yes","1 & Var"],["X-yes","0 & Var"],["2-yes","2 & Var"],["1-no","1 & Yok"],["X-no","0 & Yok"],["2-no","2 & Yok"]])},
 {id:"total-goals-over-under-and-btts",family:"goals",labelTr:"Toplam Gol Alt/Üst ve Karşılıklı Gol",verification:"unverified",linePolicy:"european_half",selections:goalsOverUnderAndBttsSelections()},
 {id:"which-team-scores",family:"team_goals",labelTr:"Hangi Takım Gol Atar",verification:"unverified",selections:[]},
 {id:"most-goals-half",family:"goals",labelTr:"Hangi Yarıda Daha Çok Gol Olur",verification:"verified",evidence:verifiedFootballEvidence,selections:verifiedFootballSelections([["first_half","1. Yarı"],["equal","Eşit"],["second_half","2. Yarı"]])},
 {id:"home-team-most-goals-half",family:"team_goals",labelTr:"Ev Sahibi Hangi Yarıda Daha Çok Gol Atar",verification:"verified",evidence:iddaaBulletinEvidence,selections:verifiedIddaaBulletinSelections([["first_half","1. Yarı"],["equal","Eşit"],["second_half","2. Yarı"]])},
 {id:"away-team-most-goals-half",family:"team_goals",labelTr:"Deplasman Hangi Yarıda Daha Çok Gol Atar",verification:"verified",evidence:iddaaBulletinEvidence,selections:verifiedIddaaBulletinSelections([["first_half","1. Yarı"],["equal","Eşit"],["second_half","2. Yarı"]])},
 {id:"home-team-wins-both-halves",family:"team_goals",labelTr:"Ev Sahibi Her İki Yarıyı da Kazanır mı",verification:"verified",evidence:verifiedFootballEvidence,selections:verifiedFootballSelections([["yes","Evet"],["no","Hayır"]])},
 {id:"away-team-wins-both-halves",family:"team_goals",labelTr:"Deplasman Her İki Yarıyı da Kazanır mı",verification:"verified",evidence:verifiedFootballEvidence,selections:verifiedFootballSelections([["yes","Evet"],["no","Hayır"]])},
 {id:"home-team-wins-a-half",family:"team_goals",labelTr:"Ev Sahibi Herhangi Bir Yarıyı Kazanır",verification:"verified",evidence:nesineFootballProgramEvidence,selections:verifiedNesineSelections([["yes","Evet"],["no","Hayır"]])},
 {id:"away-team-wins-a-half",family:"team_goals",labelTr:"Deplasman Herhangi Bir Yarıyı Kazanır",verification:"verified",evidence:nesineFootballProgramEvidence,selections:verifiedNesineSelections([["yes","Evet"],["no","Hayır"]])},
 {id:"first-corner-team",family:"corners",labelTr:"İlk Korneri Hangi Takım Kullanır",verification:"verified",evidence:iddaaBulletinEvidence,selections:verifiedIddaaBulletinSelections([["1","1 (Ev Sahibi)"],["none","Olmaz"],["2","2 (Deplasman)"]])},
 {id:"home-team-corners-over-under",family:"corners",labelTr:"Ev Sahibi Toplam Korner Alt/Üst",verification:"unverified",timeScope:"regulation_90_plus_stoppage",evidence:iddaaHomeCornersEvidence,linePolicy:"european_half",selections:overUnderSelections()},
 {id:"away-team-corners-over-under",family:"corners",labelTr:"Deplasman Toplam Korner Alt/Üst",verification:"unverified",timeScope:"regulation_90_plus_stoppage",evidence:iddaaAwayCornersEvidence,linePolicy:"european_half",selections:overUnderSelections()},
 {id:"home-team-cards-over-under",family:"cards",labelTr:"Ev Sahibi Toplam Kart Alt/Üst",verification:"unverified",timeScope:"regulation_90_plus_stoppage",evidence:iddaaHomeCardsEvidence,linePolicy:"european_half",selections:overUnderSelections()},
 {id:"away-team-cards-over-under",family:"cards",labelTr:"Deplasman Toplam Kart Alt/Üst",verification:"unverified",timeScope:"regulation_90_plus_stoppage",evidence:iddaaAwayCardsEvidence,linePolicy:"european_half",selections:overUnderSelections()},
 {id:"red-card-occurs",family:"cards",labelTr:"Kırmızı Kart Olur mu",verification:"verified",evidence:iddaaBulletinEvidence,selections:verifiedIddaaBulletinSelections([["yes","Evet"],["no","Hayır"]])},
 {id:"penalty-occurs",family:"match_events",labelTr:"Penaltı Olur mu",verification:"verified",evidence:nesineFootballProgramEvidence,selections:verifiedNesineSelections([["yes","Evet"],["no","Hayır"]])},
 {id:"next-goal-team",family:"first_last_goal",labelTr:"Sıradaki Golü Hangi Takım Atar",verification:"unverified",evidence:iddaaNextGoalEvidence,selections:[]},
 {id:"first-goal-player",family:"player",labelTr:"İlk Golü Atan Oyuncu",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"last-goal-player",family:"player",labelTr:"Son Golü Atan Oyuncu",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"draw-no-bet",family:"match_result",labelTr:"Beraberlikte İade (Beraberlikte Bahis Yok)",verification:"verified",evidence:nesineFootballRulesEvidence,selections:verifiedNesineRulebookSelections([["1","Ev Sahibi"],["2","Deplasman"]])},
 {id:"match-score",family:"other_score",labelTr:"Maç Skoru",verification:"unverified",evidence:iddaaMatchScoreEvidence,selections:[]},
 {id:"winning-margin",family:"match_result",labelTr:"Hangi Takım Kaç Farkla Kazanır",verification:"verified",timeScope:"regulation_90_plus_stoppage",evidence:iddaaWinningMarginEvidence,selections:selections([["home-3-plus","Ev Sahibi 3+"],["home-2","Ev Sahibi 2"],["home-1","Ev Sahibi 1"],["away-1","Deplasman 1"],["away-2","Deplasman 2"],["away-3-plus","Deplasman 3+"],["X","0 (Beraberlik)"]]).map(selection=>({...selection,verification:"verified" as const,evidence:iddaaWinningMarginEvidence}))},
 {id:"goal-time",family:"goal_time",labelTr:"Golün Zamanı (kaynak zaman aralığı)",verification:"unverified",evidence:iddaaGoalEventTimeEvidence,selections:[]},
 {id:"corner-time",family:"goal_time",labelTr:"Kornerin Zamanı (kaynak zaman aralığı)",verification:"unverified",evidence:iddaaGoalEventTimeEvidence,selections:[]},
 {id:"card-time",family:"goal_time",labelTr:"Kartın Zamanı (kaynak zaman aralığı)",verification:"unverified",evidence:iddaaGoalEventTimeEvidence,selections:[]},
 {id:"kickoff-team",family:"match_events",labelTr:"Santrayı Hangi Takım Yapar",verification:"unverified",evidence:iddaaKickoffEvidence,selections:[]},
 {id:"added-time-minutes",family:"match_events",labelTr:"Tabelada Gösterilen İlave Süre",verification:"unverified",evidence:iddaaAddedTimeEvidence,selections:[]},
 {id:"woodwork-count",family:"team_stats",labelTr:"Direkten Dönen Top Sayısı",verification:"unverified",timeScope:"regulation_90_plus_stoppage",evidence:iddaaMatchSpecialEvidence,selections:[]},
 {id:"total-penalties-over-under",family:"team_stats",labelTr:"Toplam Penaltı Sayısı Alt/Üst",verification:"unverified",linePolicy:"european_half",evidence:iddaaPenaltiesEvidence,selections:overUnderSelections()},
 {id:"most-cards-team",family:"cards",labelTr:"En Fazla Kart Gören Takım",verification:"unverified",evidence:iddaaCardsEvidence,selections:[]},
 {id:"first-half-most-corners-team",family:"corners",labelTr:"İlk Yarıda Kim Daha Çok Korner Kullanır",verification:"verified",timeScope:"first_half_plus_stoppage",evidence:iddaaFirstHalfMostCornersEvidence,selections:selections([["1","1 (Ev Sahibi)"],["X","0 (Beraberlik)"],["2","2 (Deplasman)"]]).map(selection=>({...selection,verification:"verified" as const,evidence:iddaaFirstHalfMostCornersEvidence}))},
 {id:"most-corners-team",family:"corners",labelTr:"En Çok Korner Kullanan Takım",verification:"verified",timeScope:"regulation_90_plus_stoppage",evidence:iddaaMostCornersEvidence,selections:selections([["1","1 (Ev Sahibi)"],["X","0 (Beraberlik)"],["2","2 (Deplasman)"]]).map(selection=>({...selection,verification:"verified" as const,evidence:iddaaMostCornersEvidence}))},
 {id:"match-result-method",family:"match_result",labelTr:"Maç Sonucuna Nasıl Ulaşılır",verification:"unverified",evidence:iddaaMatchResultMethodEvidence,selections:selections([["home-regular","Ev Sahibi Normal Sürede"],["home-extra-time","Ev Sahibi Uzatmalarda"],["home-penalties","Ev Sahibi Penaltılarla"],["away-regular","Deplasman Normal Sürede"],["away-extra-time","Deplasman Uzatmalarda"],["away-penalties","Deplasman Penaltılarla"]])},
 {id:"extra-time-occurs",family:"match_events",labelTr:"Uzatma Devreleri Oynanır mı",verification:"unverified",evidence:iddaaExtraTimeOccursEvidence,selections:[binary("yes","Evet"),binary("no","Hayır")]},
 {id:"extra-time-result",family:"match_result",labelTr:"Uzatma Devrelerinin Sonucu",verification:"unverified",evidence:iddaaExtraTimeResultEvidence,selections:selections([["1","Ev Sahibi"],["X","Beraberlik"],["2","Deplasman"]])},
 {id:"extra-time-goals-over-under",family:"goals",labelTr:"Uzatma Devreleri Toplam Gol Alt/Üst",verification:"unverified",linePolicy:"european_half",evidence:iddaaExtraTimeGoalsEvidence,selections:overUnderSelections()},
 {id:"penalty-shootout-occurs",family:"match_events",labelTr:"Seri Penaltı Atışları Olur mu",verification:"unverified",evidence:iddaaShootoutEvidence,selections:[binary("yes","Evet"),binary("no","Hayır")]},
 {id:"penalty-shootout-winner",family:"match_result",labelTr:"Seri Penaltı Atışlarını Hangi Takım Kazanır",verification:"unverified",evidence:iddaaShootoutEvidence,selections:[]},
 {id:"remaining-match-result",family:"live_match",labelTr:"Maçın Kalanını Hangi Takım Kazanır",verification:"unverified",evidence:iddaaRemainingMatchEvidence,selections:selections([["1","Ev Sahibi"],["X","Beraberlik"],["2","Deplasman"]])},
 {id:"remaining-first-half-result",family:"live_match",labelTr:"İlk Yarı Kalanını Kim Kazanır",verification:"unverified",evidence:iddaaFootballMarketDirectoryEvidence,selections:[]},
 {id:"next-goal-player",family:"player",labelTr:"Sıradaki Golü Atan Oyuncu",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"anytime-goal-player",family:"player",labelTr:"Herhangi Bir Gol Atan Oyuncu",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-shots-over-under",family:"player",labelTr:"Oyuncu Şut Alt/Üst (bülten çizgisi dinamik)",verification:"unverified",selectionModel:"player_threshold",thresholdPolicy:"integer_at_least",timeScope:"regulation_plus_extra_time",evidence:[...iddaaPlayerMarketEvidence,...iddaaPlayerStatsRuleEvidence],selections:[]},
 {id:"player-shots-on-target-over-under",family:"player",labelTr:"Oyuncu İsabetli Şut Alt/Üst (bülten çizgisi dinamik)",verification:"unverified",selectionModel:"player_threshold",thresholdPolicy:"integer_at_least",timeScope:"regulation_plus_extra_time",evidence:[...iddaaPlayerMarketEvidence,...iddaaPlayerStatsRuleEvidence],selections:[]},
 {id:"player-fouls-over-under",family:"player",labelTr:"Oyuncu Yaptığı Faul Alt/Üst (bülten çizgisi dinamik)",verification:"unverified",selectionModel:"player_threshold",thresholdPolicy:"integer_at_least",timeScope:"regulation_plus_extra_time",evidence:[...iddaaPlayerMarketEvidence,...iddaaPlayerStatsRuleEvidence],selections:[]},
 {id:"player-fouls-won-over-under",family:"player",labelTr:"Oyuncu Kazandığı Faul Alt/Üst (bülten çizgisi dinamik)",verification:"unverified",selectionModel:"player_threshold",thresholdPolicy:"integer_at_least",timeScope:"regulation_plus_extra_time",evidence:[...iddaaPlayerMarketEvidence,...iddaaPlayerStatsRuleEvidence],selections:[]},
 {id:"player-assists-over-under",family:"player",labelTr:"Oyuncu Asist Alt/Üst (bülten çizgisi dinamik)",verification:"unverified",selectionModel:"player_threshold",thresholdPolicy:"integer_at_least",timeScope:"regulation_plus_extra_time",evidence:[...iddaaPlayerMarketEvidence,...iddaaPlayerStatsRuleEvidence],selections:[]},
 {id:"player-accurate-passes-over-under",family:"player",labelTr:"Oyuncu İsabetli Pas Alt/Üst (bülten çizgisi dinamik)",verification:"unverified",selectionModel:"player_threshold",thresholdPolicy:"integer_at_least",timeScope:"regulation_plus_extra_time",evidence:[...iddaaPlayerMarketEvidence,...iddaaPlayerStatsRuleEvidence],selections:[]},
 {id:"player-saves-over-under",family:"player",labelTr:"Oyuncu Kaleci Kurtarışı Alt/Üst (kaynakta canlı bahis olarak tanımlı)",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-offsides-over-under",family:"player",labelTr:"Oyuncu Ofsayt Alt/Üst (bülten çizgisi dinamik)",verification:"unverified",selectionModel:"player_threshold",thresholdPolicy:"integer_at_least",timeScope:"regulation_plus_extra_time",evidence:[...iddaaPlayerMarketEvidence,...iddaaPlayerStatsRuleEvidence],selections:[]},
 {id:"player-tackles-over-under",family:"player",labelTr:"Oyuncu Top Çalma Alt/Üst (bülten çizgisi dinamik)",verification:"unverified",selectionModel:"player_threshold",thresholdPolicy:"integer_at_least",timeScope:"regulation_plus_extra_time",evidence:[...iddaaPlayerMarketEvidence,...iddaaPlayerStatsRuleEvidence],selections:[]},
 {id:"second-half-goals-odd-even",family:"odd_even",labelTr:"İkinci Yarı Toplam Gol Tek/Çift",verification:"verified",evidence:nesineFootballRulesEvidence,selections:verifiedNesineRulebookSelections([["odd","Tek"],["even","Çift"]])},
 {id:"home-team-goals-odd-even",family:"odd_even",labelTr:"Ev Sahibi Toplam Gol Tek/Çift",verification:"verified",evidence:nesineFootballRulesEvidence,selections:verifiedNesineRulebookSelections([["odd","Tek"],["even","Çift"]])},
 {id:"away-team-goals-odd-even",family:"odd_even",labelTr:"Deplasman Toplam Gol Tek/Çift",verification:"verified",evidence:nesineFootballRulesEvidence,selections:verifiedNesineRulebookSelections([["odd","Tek"],["even","Çift"]])},
 {id:"first-half-corners-odd-even",family:"odd_even",labelTr:"İlk Yarı Korner Tek/Çift",verification:"verified",evidence:nesineFootballRulesEvidence,selections:verifiedNesineRulebookSelections([["odd","Tek"],["even","Çift"]])},
 {id:"second-half-corners-odd-even",family:"odd_even",labelTr:"İkinci Yarı Korner Tek/Çift",verification:"verified",evidence:nesineFootballRulesEvidence,selections:verifiedNesineRulebookSelections([["odd","Tek"],["even","Çift"]])},
 {id:"home-team-corners-odd-even",family:"odd_even",labelTr:"Ev Sahibi Korner Tek/Çift",verification:"verified",evidence:nesineFootballRulesEvidence,selections:verifiedNesineRulebookSelections([["odd","Tek"],["even","Çift"]])},
 {id:"away-team-corners-odd-even",family:"odd_even",labelTr:"Deplasman Korner Tek/Çift",verification:"verified",evidence:nesineFootballRulesEvidence,selections:verifiedNesineRulebookSelections([["odd","Tek"],["even","Çift"]])},
 {id:"player-both-halves-goal",family:"player",labelTr:"Oyuncu Her İki Yarıda da Gol Atar",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-hat-trick",family:"player",labelTr:"Oyuncu Hat-Trick Yapar",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-goal-and-team-win",family:"player",labelTr:"Oyuncu Gol Atar ve Takımı Kazanır",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-header-goal",family:"player",labelTr:"Oyuncu Kafa ile Gol Atar",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-outside-box-goal",family:"player",labelTr:"Oyuncu Ceza Sahası Dışından Gol Atar",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-free-kick-goal",family:"player",labelTr:"Oyuncu Frikikten Gol Atar",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-card",family:"player",labelTr:"Oyuncu Kart Görür",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-goal-and-card",family:"player",labelTr:"Oyuncu Gol Atar ve Kart Görür",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-assist",family:"player",labelTr:"Oyuncu Asist Yapar",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-goal-or-assist",family:"player",labelTr:"Oyuncu Gol Atar veya Asist Yapar",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-shots",family:"player",labelTr:"Oyuncu Şut Çeker",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-shots-on-target",family:"player",labelTr:"Oyuncu Kaleyi Bulan Şut Çeker",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-fouls-committed",family:"player",labelTr:"Oyuncu Faul Yapar",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-fouls-drawn",family:"player",labelTr:"Oyuncu Faul Alır",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-offside",family:"player",labelTr:"Oyuncu Ofsayta Düşer",verification:"unverified",evidence:iddaaPlayerMarketEvidence,selections:[]},
 {id:"player-passes",family:"player",labelTr:"Oyuncu Pas Sayısı (bülten çizgisi dinamik)",verification:"unverified",selectionModel:"player_threshold",thresholdPolicy:"integer_at_least",timeScope:"regulation_plus_extra_time",evidence:[...iddaaPlayerMarketEvidence,...iddaaPlayerStatsRuleEvidence],selections:[]},
];
