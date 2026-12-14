"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
require("./test-bet-market-rules.js");

const html = fs.readFileSync("index.html", "utf8");
const inlineScripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
  .map(match => match[1])
  .filter(source => source.trim());

assert.ok(inlineScripts.length > 0, "index.html içinde uygulama JavaScript'i bulunamadı.");
const navigationSource = fs.readFileSync("scripts/navigation.js", "utf8");
const diagnosisStart = html.indexOf("function diagnoseModel(match)");
const diagnosisEnd = html.indexOf("\nfunction formatDate", diagnosisStart);
const diagnosisSource = html.slice(diagnosisStart, diagnosisEnd);
assert.ok(diagnosisStart >= 0 && /const rows = getStatsRows\(match\)/.test(diagnosisSource),
  "Maç detayındaki model tanısı kendi kapsamındaki geçmiş maç satırlarını almalı; global rows değişkenine bağımlı olmamalı.");

const betRulesSource = fs.readFileSync("scripts/bet-market-rules.js", "utf8");
assert.doesNotThrow(() => new vm.Script(betRulesSource), "Bahis sözlüğü sözdizimi hatası içeriyor.");
const serviceWorkerSource = fs.readFileSync("sw.js", "utf8");
assert.match(serviceWorkerSource, /tahminsel-shell-v15/, "Yeni arayüz ve maç detay düzeltmesi için istemci önbelleği yenilenmeli.");
assert.ok(serviceWorkerSource.includes('new URL("./scripts/navigation.js", BASE).href'), "Navigasyon katmanı yeni servis çalışanı önbelleğine alınmalı.");
assert.ok(html.indexOf("scripts/bet-market-rules.js") < html.indexOf("scripts/prediction-engine-v3.js"), "Bahis kuralları V3 tahmin motorundan önce yüklenmeli.");
assert.ok(betRulesSource.includes('const PROVIDERS=["Nesine"];'), "Yalnızca Nesine aktif bahis sağlayıcısı olarak tanımlanmalı.");
const oddsMarketStart = html.indexOf("function getOddsMarkets");
const oddsMarketEnd = html.indexOf("function buildPlayerBetMarkets", oddsMarketStart);
const oddsMarketSource = html.slice(oddsMarketStart, oddsMarketEnd);
assert.ok(oddsMarketSource.includes("updatedAt: result.updatedAt || marketOddsData.updatedAt || null"),
  "Gerçek oranların güncelleme zamanı V3 değer motoruna aktarılmalı.");
assert.ok(oddsMarketSource.includes("updatedAt: entry.updatedAt || marketOddsData.updatedAt || null"),
  "Sağlayıcı pazarlarında güncel oran zaman damgası korunmalı.");
const normalizeUiTeam = value => String(value || "")
  .toLowerCase()
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]/g, "");

const oddsContext = {
  marketOddsData: {
    updatedAt: "2026-12-04T10:00:00Z",
    results: [
      {
        sourceProvider: "Nesine", match: "Barcelona - Atletico Madrid", league: "test",
        updatedAt: "2026-12-04T09:00:00Z",
        bookmakers: [{ name: "Nesine", key: "nesine", markets: [{
          key: "nesine_market_100", providerMarketId: "nesine-market-100", name: "Toplam Gol", point: 2.5,
          outcomes: [
            { name: "Üst 2.5", price: 1.90, point: 2.5, providerSelectionId: "nesine-over-25" },
            { name: "Alt 2.5", price: 1.95, point: 2.5, providerSelectionId: "nesine-under-25" }
          ]
        }, {
          key: "nesine_market_101", name: "Toplam Gol", point: 3.5,
          outcomes: [
            { name: "Üst 3.5", price: 2.20, point: 3.5 },
            { name: "Alt 3.5", price: 1.60, point: 3.5 }
          ]
        }] }]
      },
      {
        sourceProvider: "iddaa", match: "Barcelona - Atletico Madrid", league: "test",
        updatedAt: "2026-12-04T09:30:00Z",
        bookmakers: [{ name: "iddaa.com", key: "iddaa", markets: [{
          key: "iddaa_market_200", providerMarketId: "iddaa-market-200", name: "Toplam Gol", point: 2.5,
          outcomes: [
            { name: "Over 2.5", price: 2.05, point: 2.5, providerSelectionId: "iddaa-over-25" },
            { name: "Over 2.5", price: 2.10, point: 2.5, providerSelectionId: "iddaa-over-25" },
            { name: "Under 2.5", price: 1.80, point: 2.5, providerSelectionId: "iddaa-under-25" }
          ]
        }] }]
      }
    ]
  },
  normalizeTeam: normalizeUiTeam,
  TahminselBetRules: require("./bet-market-rules.js")
};
vm.runInNewContext(oddsMarketSource, oddsContext);
const consolidatedOdds = oddsContext.getOddsMarkets(
  { home: "Barcelona", away: "Atletico Madrid", leagueSlug: "test" },
  [{ name: "Model · Toplam Gol", outcomes: [
    { name: "Üst 2.5", model_probability: 54 },
    { name: "Alt 2.5", model_probability: 46 }
  ] }]
);
assert.equal(consolidatedOdds.length, 2, "Aynı anlamdaki pazar farklı sağlayıcılarda tekrar kart oluşturmamalı; farklı çizgiler ayrı kalmalı.");
const line25 = consolidatedOdds.find(market => market.point === 2.5);
const line35 = consolidatedOdds.find(market => market.point === 3.5);
assert.ok(line25 && line35, "Farklı Avrupa çizgileri ayrı pazar gruplarında korunmalı.");
assert.equal(line25.outcomes.length, 2, "Aynı seçeneğin sağlayıcı kopyaları tek seçeneğe indirilmeli.");
assert.equal(line25.market_key, "alternate_totals", "Sağlayıcıya özgü anahtarlar ortak pazar anahtarına çözülmeli.");
assert.equal(line25.outcomes.find(item => item.name === "Üst 2.5").odds, 2.10,
  "Aynı seçenekte en yüksek doğrulanmış oran gösterilmeli; sağlayıcı oranları ortalanmamalı.");
assert.equal(line25.outcomes.find(item => item.name === "Üst 2.5").bookmaker, "iddaa.com");
assert.equal(line25.outcomes.find(item => item.name === "Alt 2.5").odds, 1.95);
assert.equal(line25.outcomes.find(item => item.name === "Alt 2.5").bookmaker, "Nesine");
assert.equal(line25.bookmaker, null, "Birleşik pazarda bookmaker seviyesinde tekrar etiketi bulunmamalı.");
assert.deepEqual(Array.from(line25.sourceProviders).sort(), ["iddaa", "nesine"]);
assert.deepEqual(Array.from(line25.providerMarketIds).sort(), ["iddaa-market-200", "nesine-market-100"]);
assert.deepEqual(Array.from(line25.outcomes.find(item => item.name === "Üst 2.5").providerSelectionIds).sort(),
  ["iddaa-over-25", "nesine-over-25"], "Birleşik seçenek tüm sağlayıcı seçim kimliklerini korumalı.");
oddsContext.marketOddsData.results = [
  {
    sourceProvider: "Nesine", match: "Barcelona - Atletico Madrid", league: "test",
    bookmakers: [{ name: "Nesine", key: "nesine", markets: [{
      key: "nesine_market_300", name: "İlk Yarı Sonucu ve Karşılıklı Gol", period: "IY",
      outcomes: [
        { name: "1 Var", price: 2.1 }, { name: "1 Yok", price: 1.7 },
        { name: "X Var", price: 3.0 }, { name: "X Yok", price: 1.9 },
        { name: "2 Var", price: 3.4 }, { name: "2 Yok", price: 1.8 }
      ]
    }] }]
  },
  {
    sourceProvider: "iddaa", match: "Barcelona - Atletico Madrid", league: "test",
    bookmakers: [{ name: "iddaa.com", key: "iddaa", markets: [{
      key: "iddaa_market_300", name: "First Half Result & BTTS", period: "HT",
      outcomes: [
        { name: "1 Yes", price: 2.2 }, { name: "1 No", price: 1.6 },
        { name: "X Yes", price: 3.1 }, { name: "X No", price: 1.95 },
        { name: "2 Yes", price: 3.5 }, { name: "2 No", price: 1.85 }
      ]
    }] }]
  }
];
const comboNames = ["1 Var", "1 Yok", "X Var", "X Yok", "2 Var", "2 Yok"];
const comboOdds = oddsContext.getOddsMarkets(
  { home: "Barcelona", away: "Atletico Madrid", leagueSlug: "test" },
  [{ name: "Model · İlk Yarı Sonucu ve Karşılıklı Gol", outcomes: comboNames.map((name, index) => ({
    name, model_probability: 10 + index
  })) }]
);
assert.equal(comboOdds.length, 1, "İY sonucu + KG pazarı sağlayıcılar arasında tek kartta birleşmeli.");
assert.equal(comboOdds[0].market_key, "first_half_result_btts");
assert.deepEqual(Array.from(comboOdds[0].outcomes, item => item.name).sort(), comboNames.slice().sort(),
  "İngilizce Yes/No seçimleri Türkçe 1/X/2 Var/Yok biçimine çevrilmeli.");
assert.equal(comboOdds[0].outcomes.find(item => item.name === "1 Var").odds, 2.2);
assert.equal(comboOdds[0].outcomes.find(item => item.name === "1 Var").bookmaker, "iddaa.com");
assert.ok(comboOdds[0].outcomes.every(item => item.model_probability !== null),
  "Birleşik pazar seçeneklerinin V3 model olasılığı korunmalı.");


assert.doesNotThrow(() => new vm.Script(navigationSource), "Sekme navigasyonu sözdizimi hatası içeriyor.");
assert.ok(navigationSource.includes("data/match-archive-lite.json"), "Arşiv dosyası yalnızca Veri Havuzu veya detay açıldığında yüklenmeli.");
assert.ok(navigationSource.includes("YAKLAŞAN MAÇLAR"), "Yaklaşan maçlar bölümü bulunmalı.");
assert.ok(navigationSource.includes('onclick="window.selectMatch(this.dataset.matchId)"'), "Maç kartı doğrudan seçili maçın detayını açmalı.");
assert.match(html, /function goBack\(\)[\s\S]*?selectedMatch = null;[\s\S]*?render\(\);/, "Maç detayından geri dönüş etkin navigasyon renderını kullanmalı.");
assert.doesNotMatch(navigationSource, /root\.renderLeagues\(/, "Navigasyon kaldırılmış lig kataloğunu çağırıp ana renderı durdurmamalı.");
assert.ok(navigationSource.includes("ensureDetailData(match).then"), "Maç detayında bahis ve istatistik verileri gecikmeli yüklenmeli.");
assert.ok(navigationSource.includes("function renderLeagueGroups(rows)"), "Tahmin Botu ana görünümünde bayraklı ve açılır lig grupları korunmalı.");
assert.ok(navigationSource.includes("countryFlag(group.country)"), "Tahmin Botu lig başlıklarında ülke bayrağı gösterilmeli.");
assert.ok(navigationSource.includes("bot-league-group"), "Lig seçildiğinde maçlar aynı bayraklı lig kartının altında açılmalı.");
assert.ok(navigationSource.includes("function sortMatchesByDate"), "Canlı ve yaklaşan maçlar ortak, güvenli sıralama fonksiyonunu kullanmalı.");
assert.ok(navigationSource.includes("database.matches.push(syntheticMatch)"),
  "Nesine açık fikstüründen oluşturulan maç ana maç deposuna eklenmeli ki detay ekranı aynı kimlikle bulabilsin.");
assert.ok(navigationSource.includes("function buildNesineFixtureMatch(fixture)"),
  "Nesine fikstür kayıtları detay ekranının kullanacağı ortak maç nesnesine dönüştürülmeli.");
assert.match(navigationSource, /let match=getMatches\(\)\.find\(item=>String\(item\.id\)===matchId\)/,
  "Maç detayı önce ana maç deposunda aranmalı.");
assert.ok(navigationSource.includes("Maç detayı için fikstür kaydı bulunamadı:"),
  "Maç bulunamazsa boş detay render etmek yerine kontrollü geri dönüş uygulanmalı.");

assert.ok(navigationSource.includes('fetch("data/nesine-open-fixtures.json"'), "Ana ekran hafif Nesine açık fikstür paketini yüklemeli.");
assert.ok(navigationSource.includes("hasNesineOdds(match)"), "Yaklaşan maçlar Nesine oranı açılmış maçlarla sınırlandırılmalı.");
assert.match(navigationSource, /isWithinUpcomingWindow\(match\)&&hasNesineOdds\(match\)/, "Nesine oranı bulunmayan maç ana listeye girmemeli.");
assert.ok(navigationSource.includes("Nesine’de şu anda oranı açılmış yaklaşan maç bulunmuyor."), "Boş durumda oranı açılmamış fikstürler gösterilmemeli.");

assert.ok(navigationSource.includes('selectedDetailSection="markets"'), "Maç açıldığında bahis kategorileri varsayılan olarak ekranda açılmalı.");
assert.ok(html.includes('selectedDetailSection = "markets"'), "Doğrudan maç açma akışı bahis kategorileri bölümünü göstermeli.");
assert.ok(navigationSource.includes("Number.MAX_SAFE_INTEGER"), "Geçersiz maç tarihleri sıralamada listenin sonuna alınmalı.");
assert.match(navigationSource, /const upcoming=sortMatchesByDate\(all\.filter\(/, "Yaklaşan maçlar başlama saatine göre sıralanmalı.");
assert.match(navigationSource, /const live=sortMatchesByDate\(all\.filter\(liveMatch\)\)/, "Canlı maçlar da başlangıç zamanına göre sıralanmalı.");
assert.match(navigationSource, /matches:sortMatchesByDate\(group\.matches\)/, "Lig gruplarındaki maçlar kendi içinde başlangıç saatine göre sıralanmalı.");
assert.ok(navigationSource.includes('a.country.localeCompare(b.country,"tr")'), "Aynı başlangıç zamanındaki lig grupları kararlı sırada gösterilmeli.");
assert.match(navigationSource, /botPicksLoading=false;\s*if\(data&&activeMainView==="bot"/, "Bot tahmin isteği başarısız olsa da yükleme kilidi kapatılmalı.");
const sortingHelpersStart = navigationSource.indexOf("  function matchTimestamp(match){");
const sortingHelpersEnd = navigationSource.indexOf("  root.filterBotMatches=function(value){", sortingHelpersStart);
const sortingContext = {Map,Date,Number,String,getMatchCountry:match=>match.country,getLeague:match=>match.league,searchText:value=>String(value||"").toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/ı/g,"i").replace(/[^a-z0-9]+/g," ").trim().replace(/\\s+/g," "),renderRows:rows=>rows.map(match=>match.id).join(","),countryFlag:country=>"["+country+"]",safe:value=>String(value)};
vm.runInNewContext(navigationSource.slice(sortingHelpersStart, sortingHelpersEnd), sortingContext);
const sortableMatches=[{id:"invalid",date:"not-a-date"},{id:"later",date:"2026-12-03T12:00:00Z"},{id:"same-b",date:"2026-12-02T12:00:00Z"},{id:"same-a",date:"2026-12-02T12:00:00Z"}];
assert.deepEqual(Array.from(sortingContext.sortMatchesByDate(sortableMatches), match=>match.id),["same-a","same-b","later","invalid"]);
const groupedHtml=sortingContext.renderLeagueGroups([
{id:"late-home",date:"2026-12-03T12:00:00Z",country:"Türkiye",league:"Süper Lig"},
{id:"early-away",date:"2026-12-02T10:00:00Z",country:"İngiltere",league:"Championship"},
{id:"early-home-b",date:"2026-12-02T10:00:00Z",country:"Türkiye",league:"Süper Lig"},
{id:"early-home-a",date:"2026-12-02T09:00:00Z",country:"Türkiye",league:"Süper Lig"}]);
assert.ok(groupedHtml.indexOf("[Türkiye] Süper Lig")<groupedHtml.indexOf("[İngiltere] Championship"), "Bayraklı lig grupları ilk maç saatine göre sıralanmalı.");
assert.ok(groupedHtml.indexOf("early-home-a")<groupedHtml.indexOf("early-home-b")&&groupedHtml.indexOf("early-home-b")<groupedHtml.indexOf("late-home"));
const leagueNameGroups=sortingContext.renderLeagueGroups([{id:"league-a",date:"2026-12-02T09:00:00Z",country:"Türkiye",leagueName:"Süper Lig",league:"Genel",leagueSlug:"tur.1"},{id:"league-b",date:"2026-12-02T10:00:00Z",country:"Türkiye",leagueName:"1. Lig",league:"Genel",leagueSlug:"tur.2"}]);
assert.ok(leagueNameGroups.includes("[Türkiye] Süper Lig")&&leagueNameGroups.includes("[Türkiye] 1. Lig"),"Lig başlıkları bayrak ve gerçek lig metadata alanıyla gösterilmeli.");
const sameLeagueDifferentSlugs=sortingContext.renderLeagueGroups([
{id:"league-one",date:"2026-12-03T09:00:00Z",country:"İngiltere",leagueName:"Premier League",leagueSlug:"eng.1"},
{id:"league-two",date:"2026-12-03T10:00:00Z",country:"İngiltere",leagueName:"Premier League",leagueSlug:"nesine-england-pl"}
]);
assert.equal((sameLeagueDifferentSlugs.match(/bot-league-group/g)||[]).length,1,"Aynı ülke ve lig adı farklı kaynak slug'larıyla gelse de tek başlıkta birleşmeli.");
const normalizedLeagueAliases=sortingContext.renderLeagueGroups([
{id:"league-tr",date:"2026-12-03T09:00:00Z",country:"Türkiye",leagueName:"Süper Lig",leagueSlug:"tur.1"},
{id:"league-source",date:"2026-12-03T10:00:00Z",country:"Turkiye",leagueName:"Super Lig",leagueSlug:"nesine-turkey-super-lig"}
]);
assert.equal((normalizedLeagueAliases.match(/bot-league-group/g)||[]).length,1,"Türkçe karakter ve boşluk farkları aynı lig grubunu bölmemeli.");
assert.ok(navigationSource.includes('normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/ı/g,"i")') && navigationSource.includes('replace(/\\s+/g," ")'),"Lig gruplama normalizasyonu Unicode aksanlarını ve fazla boşlukları doğru temizlemeli.");
const distinctLeagueNames=sortingContext.renderLeagueGroups([
{id:"league-one",date:"2026-12-03T09:00:00Z",country:"İngiltere",leagueName:"Premier League",leagueSlug:"eng.1"},
{id:"league-two",date:"2026-12-03T10:00:00Z",country:"İngiltere",leagueName:"Championship",leagueSlug:"eng.2"}
]);
assert.equal((distinctLeagueNames.match(/bot-league-group/g)||[]).length,2,"Aynı ülkedeki farklı lig adları ayrı başlıklarda kalmalı.");
assert.ok(navigationSource.includes("hasResolvedLeague(match)"), "Nesine fikstüründe ülke/lig bilgisi çözülmeden maç gösterilmemeli.");
assert.ok(navigationSource.includes('leagueGroupPart(country)+"|"+leagueGroupPart(league)'), "Lig grupları kaynak slug yerine normalize ülke ve lig adıyla birleştirilmeli.");
for (const view of ["systemStatus","bot","coupons","dataPool"]) assert.ok(html.includes("data-view=\"" + view + "\""), "Ana sekme eksik: " + view);
assert.equal([...html.matchAll(/data-view="([^"]+)"/g)].map(match=>match[1]).join(","), "systemStatus,bot,coupons,dataPool", "Ana sekmeler istenen sırada olmalı.");
assert.ok(navigationSource.includes("CANLI MAÇLAR · MAÇKOLİK"), "Maçkolik canlı maç bölümü bulunmalı.");
assert.ok(navigationSource.includes("function liveMatch"), "Maçkolik canlı maçları ayrı sınıflandırılmalı.");
assert.ok(navigationSource.includes("function ensureDetailData"), "Maç detay verileri gecikmeli yüklenmeli.");
assert.ok(navigationSource.includes('fetch("data/bot-picks.json"'), "Ana ekran performans özeti yerine hafif tahmin paketini yüklemeli.");
assert.doesNotThrow(() => JSON.parse(fs.readFileSync("data/bot-picks.json","utf8")), "Hafif bot tahmin dosyası geçerli JSON olmalı.");
assert.ok(navigationSource.includes("function picksForMatch"), "Yaklaşan maç kartlarında bot tahminleri gösterilmeli.");
assert.match(navigationSource, /data-match-id=/, "Maç kartları detay açılışında kararlı maç kimliği taşımalı.");
assert.ok(navigationSource.includes('activeMainView="bot"') && navigationSource.includes("root.render();"), "Maç seçimi Tahmin Botu görünümünde detay ekranını doğrudan render etmeli.");


assert.ok(navigationSource.includes('onclick="window.selectMatch(this.dataset.matchId)"'), "Her maç kartı doğrudan maç detay ekranını açabilmeli.");
assert.match(html, /market-category-grid/, "Bahis kategorileri ikonlu, tıklanabilir kart düzeninde gösterilmeli.");
assert.match(html, /categoryCards\.map/, "Gol, KG, İY/MS, korner, kart ve diğer kategoriler ikonlu kartlarla sunulmalı.");
assert.match(html, /categoryForMarket\(market\) === selectedCategory/, "Kategori kartı seçimi ilgili pazarları doğru filtrelemeli.");
const performanceUpdaterSource = fs.readFileSync("scripts/update-bot-performance.js", "utf8");
assert.match(performanceUpdaterSource, /write\("bot-picks\.json"/, "Ana ekran için hafif bot tahmin paketi üretilmeli.");
assert.match(performanceUpdaterSource, /upcomingPicksWindowEnd=Date\.now\(\)\+30\*24\*60\*60\*1000/, "Bot tahmin paketi yalnızca bugünü değil, 30 günlük yaklaşan fikstürü kapsamalı.");
assert.match(performanceUpdaterSource, /kickoffMs>upcomingPicksWindowEnd/, "Gelecek maç tahminleri 30 günlük pencereyle sınırlandırılmalı.");
assert.ok(html.includes("coupon-create-cta"), "Kupon Yap düğmesi büyük ve belirgin çağrı düğmesi stilini kullanmalı.");
assert.ok(html.includes("border-left:3px solid #d7b66e"), "Lig bölümleri görsel olarak belirgin biçimde ayrılmalı.");


assert.ok(!navigationSource.includes("ensureBotSummary"), "Ana ekran büyük başarı özetini yüklememeli.");
assert.ok(navigationSource.includes("data/stats-history/"), "Lig geçmiş istatistikleri maç açılınca ayrı dosyadan yüklenmeli.");
assert.match(html, /data\/latest-lite\.json/, "Ana ekran hafif fikstür paketini kullanmalı.");
const loadDataScript = inlineScripts.find(source => source.includes("async function loadData()")) || "";
const loadDataBlock = loadDataScript.slice(loadDataScript.indexOf("async function loadData()"), loadDataScript.indexOf("let deferredInstallPrompt"));
assert.doesNotMatch(loadDataBlock, /market-odds\.json|market-availability\.json|bsd-api-health\.json/, "Ana ekran açılışında büyük oran ve kota dosyaları indirilmemeli.");
assert.ok(navigationSource.includes("root.refreshOddsData()"), "Oranlar yalnızca maç ayrıntısı açıldığında yüklenmeli.");
assert.match(html, /activeMainView === "bot" && selectedMatch !== null\) refreshOddsData\(\)/, "Arka plan oran yenilemesi yalnızca maç ayrıntısında çalışmalı.");
const clientBuilder = fs.readFileSync("scripts/build-client-data.js", "utf8");
assert.doesNotThrow(() => new vm.Script(clientBuilder), "Hafif istemci veri paketi üreticisi sözdizimi hatası içeriyor.");
assert.match(clientBuilder, /latest-lite\.json/, "Hafif fikstür paketi oluşturulmalı.");
assert.match(clientBuilder, /stats-history/, "Geçmiş istatistikler lig bazında ayrılmalı.");
assert.match(clientBuilder, /buildNesineOpenFixtures/, "İstemci veri üreticisi Nesine açık fikstür paketi üretmeli.");
assert.match(clientBuilder, /hasRealNesinePrice/, "Açık fikstür paketi yalnızca gerçek Nesine oranlarını kabul etmeli.");
const {buildNesineOpenFixtures} = require("./build-client-data.js");
const futureKickoff = new Date(Date.now()+24*60*60*1000).toISOString();
const nesineOpenFixtures = buildNesineOpenFixtures({results:[
 {sourceProvider:"Nesine",league:"tur.1",home:"Takım A",away:"Takım B",kickoff:futureKickoff,bookmakers:[{name:"Nesine",markets:[{outcomes:[{price:1.75}]}]}]},
 {sourceProvider:"BSD",league:"tur.1",home:"Takım C",away:"Takım D",kickoff:futureKickoff,bookmakers:[{name:"BSD",markets:[{outcomes:[{price:1.8}]}]}]},
 {sourceProvider:"Nesine",league:"tur.1",home:"Takım E",away:"Takım F",kickoff:futureKickoff,bookmakers:[{name:"Nesine",markets:[{outcomes:[{price:null}]}]}]}
]});
assert.deepEqual(Array.from(nesineOpenFixtures, row=>row.home),["Takım A"], "Yalnızca Nesine’de gerçek oranı bulunan gelecek maçlar görünür fikstüre alınmalı.");

for (const workflow of ["update-data.yml","market-odds.yml","mackolik-live.yml"]) {
  assert.ok(fs.readFileSync(".github/workflows/" + workflow, "utf8").includes("node scripts/build-client-data.js"), workflow + " hafif istemci veri paketlerini üretmeli.");
}

const liveSyncSource = fs.readFileSync("scripts/mackolik-live.js", "utf8");
assert.doesNotThrow(() => new vm.Script(liveSyncSource), "Maçkolik canlı senkron kodunda sözdizimi hatası var.");
const liveWorkflowSource = fs.readFileSync(".github/workflows/mackolik-live.yml", "utf8");
assert.ok(liveWorkflowSource.includes("workflow_dispatch:") && liveWorkflowSource.includes("if: ${{ false }}") && !liveWorkflowSource.includes("cron:"), "Maçkolik otomatik canlı toplama, yazılı izin veya lisanslı akış doğrulanana kadar kapalı kalmalı.");
const updateWorkflowSource = fs.readFileSync(".github/workflows/update-data.yml", "utf8");
assert.ok(updateWorkflowSource.includes('cron: "7,22,37,52 * * * *"'), "Ana veri hattı 15 dakikada bir, yoğun dakikalardan uzakta çalışmalı.");
const dataWriterWorkflows = ["bot-performance.yml", "discover-markets.yml", "mackolik-live.yml", "market-odds.yml", "restore-data-backup.yml", "system-status.yml", "update-data.yml"];
for (const workflow of dataWriterWorkflows) {
  const source = fs.readFileSync(".github/workflows/" + workflow, "utf8");
  assert.ok(source.includes("group: tahminsel-data-write-pipeline"), workflow + " ortak veri yazma kilidini kullanmalı.");
  assert.ok(source.includes("queue: max"), workflow + " bekleyen veri güncellemelerini düşürmemeli.");
}
for (const workflow of ["test-bsd-api.yml", "bsd-ten-league-backfill.yml"]) {
  const source = fs.readFileSync(".github/workflows/" + workflow, "utf8");
  const disabledByPolicy = workflow === "test-bsd-api.yml"
    ? /BSD API collection is disabled by project policy/i.test(source) && !/BSD_API_KEY|sports\.bzzoiro|schedule:/i.test(source)
    : source.includes("if: ${{ false }}") && /disabled by the user's explicit BSD API quota prohibition/i.test(source) && !/schedule:/i.test(source);
  assert.ok(disabledByPolicy, workflow + " BSD kota politik nedeniyle kapalı kalmalı.");
}
const watchdogWorkflow = fs.readFileSync(".github/workflows/data-watchdog.yml", "utf8");
const watchdogSource = fs.readFileSync("scripts/data-watchdog.js", "utf8");
assert.ok(watchdogWorkflow.includes('cron: "*/5 * * * *"'), "Veri güncellik gözcüsü beş dakikada bir çalışıp kaçan güncellemeleri yakalamalı.");
assert.doesNotThrow(() => new vm.Script(watchdogSource), "Veri güncellik gözcüsünde sözdizimi hatası var.");
assert.match(watchdogSource, /shouldDispatch\(health\.checkedAt, dataRuns, 20\)/, "Gözcü ana veri hattının 20 dakikalık güncellik eşiğini denetlemeli.");
assert.match(watchdogSource, /shouldDispatch\(live\.checkedAt, liveRuns, 10\)/, "Gözcü Maçkolik canlı akışının 10 dakikalık güncellik eşiğini denetlemeli.");
assert.match(watchdogSource, /mackolik-live\.yml/, "Gözcü durmuş canlı akışı yeniden başlatabilmeli.");
const systemStatusWorkflow = fs.readFileSync(".github/workflows/system-status.yml", "utf8");
assert.ok(systemStatusWorkflow.includes("workflow_dispatch:") && !systemStatusWorkflow.includes("workflow_run:"),
  "Sistem durumu ayrı bir yinelenen workflow olarak değil, manuel teşhis veya veri hattının tek commit'iyle güncellenmeli.");
const updateDataWorkflow = fs.readFileSync(".github/workflows/update-data.yml", "utf8");
assert.ok(updateDataWorkflow.includes("Sistem durumunu aynı veri kaydına dahil et"),
  "Ana veri hattı sistem durumunu aynı atomik veri kaydına dahil etmeli.");

for (const [index, source] of inlineScripts.entries()) {
  assert.doesNotThrow(
    () => new vm.Script(source, { filename: "index.html inline script " + (index + 1) }),
    "index.html inline script " + (index + 1) + " JavaScript sözdizimi hatası içeriyor."
  );
}

assert.ok(navigationSource.includes("data/match-archive-lite.json"), "Hafif arşiv yalnızca gerektiğinde yüklenmeli.");
assert.doesNotMatch(html, /const archiveResponse = await fetch\(/, "Büyük arşiv ana ekran başlangıcında indirilmemeli.");
const healthReport = fs.readFileSync("scripts/report-data-health.js", "utf8");
assert.match(healthReport, /statsHistoryCoverage/, "Sezonluk istatistik kapsamı arşiv istatistiklerinden ayrı raporlanmıyor.");
assert.match(healthReport, /halfTimeScore/, "Devre skoru veri kapsamı ölçülmüyor.");
assert.match(healthReport, /shotsOnTarget/, "İsabetli şut veri kapsamı ölçülmüyor.");
assert.match(healthReport, /rowsWithAnyMatchStatsPercent/, "Gerçek istatistik içeren sezonluk maç oranı raporlanmıyor.");

const updater = fs.readFileSync("scripts/update-data.js", "utf8");
assert.match(updater, /lastStatisticsAttemptAt \|\| match\.statistics\?\.fetchedAt/, "Başarısız istatistik denemeleri tekrar zamanına göre sınırlandırılmıyor.");
assert.match(updater, /Date\.now\(\) - lastAttempt >= ARCHIVE_STATS_RETRY_DAYS/, "Eksik istatistikler 30 günlük bekleme süresi dolmadan tekrar istenebilir.");
assert.match(updater, /lastStatisticsAttemptAt:\s*result\.statistics\?\.fetchedAt/, "Başarılı ama boş ESPN yanıtlarının deneme zamanı kaydedilmiyor.");
assert.match(updater, /writeJSONFile\(ARCHIVE_FILE, archive\)/, "Tam kalıcı arşiv korunmuyor.");
assert.match(updater, /writeJSONFile\(ARCHIVE_PUBLIC_FILE, publicArchive\)/, "Hafif arşiv üretilmiyor.");
assert.ok((updater.match(/country: match\.country \\|\\| null/g) || []).length >= 2, "Hafif arşiv ve maç havuzu indeksinde ülke bilgisi korunmalı.");
assert.ok((updater.match(/leagueName: match\.leagueName \\|\\| null/g) || []).length >= 2, "Hafif arşiv ve maç havuzu indeksinde lig adı korunmalı.");
assert.match(updater, /MATCH_POOL_DIR/, "Bağımsız maç veri havuzu klasörü oluşturulmuyor.");
assert.match(updater, /relativePath/, "Her biten maç için ayrı JSON kayıt yolu oluşturulmuyor.");
assert.match(updater, /matchPoolIndex/, "Bağımsız maç kayıtları için dizin manifestosu oluşturulmuyor.");
assert.match(html, /const archivedMatches = Array\.isArray\(archiveDatabase\.matches\)/, "Arşiv maçları ana maç listesine katılmıyor.");
assert.match(html, /completedReviewHtml/, "24 saatlik inceleme penceresindeki tamamlanmış maçın bot tercihleri detayda gösterilmeli.");
assert.ok(navigationSource.includes("15*60*1000"), "Hafif arşiv yenileme aralığı navigasyon katmanında sınırlandırılmalı.");
assert.match(html, /statistics: match\.statistics \|\| archived\.statistics \|\| null/, "Arşiv istatistikleri korunmuyor.");
assert.match(html, /UPCOMING_FIXTURE_DAYS = 30/, "Yaklaşan maç listesi 30 günlük fikstür penceresini kullanmıyor.");
assert.match(html, /isMatchCompleted\(match\) \|\| !isWithinUpcomingWindow\(match\)/, "Lig sayaçlarında biten maçlar sayılmamalı.");
assert.match(html, /isWithinUpcomingWindow\(match\)/, "Yaklaşan maçlar tarih penceresiyle filtrelenmiyor.");
assert.ok(navigationSource.includes("bot-performance-summary.json"), "Bot başarı ekranı ayrıntılı geçmiş yerine hafif özet dosyasını gecikmeli yüklemeli.");
assert.match(fs.readFileSync("scripts/coupon-ui.js", "utf8"), /BUGÜNÜN KUPON RAPORU/, "Kupon merkezinde günlük özet bulunmalı.");
const centralDataWorkflow = fs.readFileSync(".github/workflows/update-data.yml", "utf8");
assert.ok(centralDataWorkflow.includes('cron: "7,22,37,52 * * * *"'), "Fikstür, oran, bot ve arşiv ana veri hattı 15 dakikada bir çalışmalı.");
assert.ok(centralDataWorkflow.includes("node scripts/audit-league-metadata.js"), "Her veri yayını ülke ve lig metadata denetiminden geçmeli.");
for (const script of ["update-data.js","nesine-market-odds.js","the-odds-api.js","record-provider-health.js","report-market-counts.js","sofascore-player-data.js","build-player-insights.js","build-match-features.js","test-build-match-features.js","report-data-health.js","dedupe-latest-matches.js","audit-league-metadata.js","update-bot-performance.js","fetch-nesine-popularity.js","generate-coupons.js","validate-data.js data","build-client-data.js","system-status.js","compact-large-data-json.js"]) {
  assert.ok(centralDataWorkflow.includes("node scripts/" + script), script + " merkezi veri hattında çalışmalı.");
}
const mackolikStepStart = centralDataWorkflow.indexOf("- name: Yetkilendirilmiş Maçkolik fikstür ve ID eşleştirmesini yenile");
const mackolikStepEnd = centralDataWorkflow.indexOf(String.fromCharCode(10) + "      - name:", mackolikStepStart + 1);
const mackolikStep = centralDataWorkflow.slice(mackolikStepStart, mackolikStepEnd < 0 ? undefined : mackolikStepEnd);
assert.ok(mackolikStep.includes("MACKOLIK_FEED_AUTHORIZED") && mackolikStep.includes("run: node scripts/mackolik-fixtures.js"), "Maçkolik fikstür toplayıcısı yalnızca açık yetkilendirme değişkeniyle çalışmalı.");
assert.doesNotMatch(centralDataWorkflow, /run: node scripts\/(?:merge-bsd-fixtures|bsd-market-odds)\.js/, "BSD kolektörleri izin/kota onayı olmadan merkezi hatta çalışmamalı.");
const marketOddsWorkflow = fs.readFileSync(".github/workflows/market-odds.yml", "utf8");
const performanceWorkflow = fs.readFileSync(".github/workflows/bot-performance.yml", "utf8");
const discoveryWorkflow = fs.readFileSync(".github/workflows/discover-markets.yml", "utf8");
assert.ok(marketOddsWorkflow.includes("workflow_dispatch:") && !marketOddsWorkflow.includes("schedule:"), "Ayrı oran yazıcısı otomatik çalışmamalı; çakışma önlenmeli.");
assert.ok(performanceWorkflow.includes("workflow_dispatch:") && !performanceWorkflow.includes("schedule:"), "Ayrı bot başarı yazıcısı otomatik çalışmamalı; çakışma önlenmeli.");
assert.ok(discoveryWorkflow.includes("workflow_dispatch:") && !discoveryWorkflow.includes("schedule:"), "Eski keşif yazıcısı otomatik çalışmamalı.");
const liveWorkflow = fs.readFileSync(".github/workflows/mackolik-live.yml", "utf8");
assert.ok(watchdogSource.includes('dispatch(repository, "update-data.yml")'), "Veri güncellik gözcüsü gerektiğinde ana veri hattını başlatmalı.");
assert.ok(watchdogSource.includes('dispatch(repository, "mackolik-live.yml")'), "Veri güncellik gözcüsü gerektiğinde Maçkolik canlı akışını başlatmalı.");
assert.ok(liveWorkflow.includes("workflow_dispatch:") && liveWorkflow.includes("if: ${{ false }}") && !liveWorkflow.includes("cron:"), "Maçkolik canlı toplama yazılı izin veya lisanslı akış doğrulanana kadar kapalı kalmalı.");
assert.ok(liveWorkflow.includes("tahminsel-data-write-pipeline"), "Canlı skor yazımı ana veri hattıyla aynı sırayı kullanmalı.");
for (const workflow of ["bot-performance.yml","market-odds.yml","update-data.yml"]) {
  const content = fs.readFileSync(".github/workflows/" + workflow, "utf8");
  assert.ok(content.includes("git add -A data/"), workflow + " tüm veri değişikliklerini ve dosya silinmelerini birlikte stage etmeli.");
}
for (const workflow of ["provider-connectivity-audit.yml","test-provider-registry.yml","update-data.yml"]) {
  assert.ok(fs.readFileSync(".github/workflows/" + workflow, "utf8").includes("push:\n    branches: [main]"), workflow + " yalnızca main pushlarında tetiklenmeli.");
}
const bsdDisabledWorkflow = fs.readFileSync(".github/workflows/test-bsd-api.yml", "utf8");
assert.ok(bsdDisabledWorkflow.includes("workflow_dispatch:") && !bsdDisabledWorkflow.includes("push:"), "BSD kota koruma iş akışı yalnızca manuel doğrulama için kalmalı.");
assert.match(fs.readFileSync("scripts/coupon-ui.js", "utf8"), /function couponMarketLabel/, "İlk yarı ev/deplasman gol kuponu doğru taraf adıyla gösterilmeli.");
assert.match(fs.readFileSync("scripts/coupon-ui.js", "utf8"), /registration\.showNotification\(title, options\)/, "PWA kupon bildirimleri Service Worker üzerinden gösterilmeli.");
assert.match(fs.readFileSync("scripts/coupon-ui.js", "utf8"), /KUPON YAP · EN FAZLA 10 MAÇ/, "Kupon merkezi V3 tek tıkla 10 maçlık kupon düğmesini göstermeli.");
assert.match(fs.readFileSync("scripts/coupon-ui.js", "utf8"), /generateOnDemandCoupon/, "Kupon düğmesi V3 analizlerinden kupon üretmeli.");
assert.match(fs.readFileSync("scripts/coupon-ui.js", "utf8"), /async function createCouponNow/, "Kupon oluşturma arayüzü asenkron çalışmalı.");
assert.match(fs.readFileSync("scripts/coupon-engine.js", "utf8"), /if \(!picks\.length\) return \{ coupon:null/, "Uygun seçim yoksa kupon oluşturulmamalı; bir veya daha fazla seçim yeterli olmalı.");
assert.match(fs.readFileSync("scripts/coupon-ui.js", "utf8"), /syncLocalCouponResults/, "Oynanmış simülasyon kuponları gerçek maç sonuçlarıyla otomatik sonuçlandırılmalı.");
assert.match(fs.readFileSync("scripts/update-bot-performance.js", "utf8"), /bot-coupon-results\.json/, "V3 kupon seçim sonuçları uygulamanın okuyacağı veri dosyasına yayımlanmalı.");
assert.doesNotMatch(fs.readFileSync("scripts/coupon-ui.js", "utf8"), /Günlük kuponlar her sabah 06:00 itibarıyla/, "Kupon ekranı artık günlük otomatik üretim anlatmamalı.");
const couponUiSource = fs.readFileSync("scripts/coupon-ui.js", "utf8");
assert.doesNotMatch(couponUiSource, /prompt\(/, "Kupon ekranı manuel para veya geri dönüş girişi istememeli.");
assert.doesNotMatch(couponUiSource, /saveCouponStake|saveCouponReturn/, "Manuel kupon kayıt fonksiyonları kaldırılmalı.");
assert.match(couponUiSource, /stakeAmount:1000/, "Eski yerel kayıtlar dahil her kupon 1.000 TL simülasyon olarak gösterilmeli.");
assert.doesNotMatch(couponUiSource, /12 saatte bir yenilenir/, "Kupon ekranı eski 12 saatlik yenileme kuralını göstermemeli.");
assert.match(fs.readFileSync("sw.js", "utf8"), /tahminsel-shell-v15/, "PWA yeni V3 kupon arayüzü önbelleğini yenilemeli.");
assert.match(fs.readFileSync("sw.js", "utf8"), /prediction-engine-v3\.js/);
assert.match(fs.readFileSync("sw.js", "utf8"), /prediction-engine-v3-ui\.js/);
assert.doesNotMatch(fs.readFileSync("sw.js", "utf8"), /bot-decisions\.js|bot-ui\.js/);
assert.match(html, /marketStats/, "Bot başarı ekranında tüm pazar ve çizgilerin toplu performansı gösterilmeli.");
assert.match(html, /row\.description\?" · "\+row\.description/, "Başarı kayıtlarında oyuncu isimleri pazar yanında görünmeli.");
const v3EngineSource = fs.readFileSync("scripts/prediction-engine-v3.js", "utf8");
const v3CategoryStart = v3EngineSource.indexOf("function categoryFor");
const v3CategoryEnd = v3EngineSource.indexOf("function estimatePair", v3CategoryStart);
const v3CategorySource = v3EngineSource.slice(v3CategoryStart, v3CategoryEnd);
assert.ok(v3CategorySource.indexOf("player|oyuncu") < v3CategorySource.indexOf("corner|korner"),
  "V3 oyuncu gol ve kart bahislerini diğer pazar kategorilerinden önce tanımalı.");
assert.match(fs.readFileSync("scripts/update-bot-performance.js", "utf8"), /row\.selection\|\|""/, "Pazar performansı seçim yönüne göre ayrı hesaplanmalı.");
assert.match(fs.readFileSync("scripts/update-bot-performance.js", "utf8"), /matchReviews/, "Son 24 saatte tamamlanan maçların bot tercihleri özet verisine eklenmeli.");
const getMatchesStart = html.indexOf("function getMatches()");
const getMatchesEnd = html.indexOf("const UPCOMING_FIXTURE_DAYS", getMatchesStart);
assert.ok(getMatchesStart >= 0 && getMatchesEnd > getMatchesStart, "Oran sağlayıcısı fikstür birleştirme fonksiyonu bulunmalı.");
const getMatchesSource = html.slice(getMatchesStart, getMatchesEnd);
const kickoff = new Date(Date.now() + 60 * 60 * 1000).toISOString();
const matchContext = {
  database: { matches: [{
    id: "core-1", home: "Arsenal", away: "Man City", leagueSlug: "eng.1",
    leagueName: "Premier League", country: "İngiltere", date: kickoff
  }] },
  archiveDatabase: { matches: [] },
  marketOddsData: { results: [
    { sourceProvider: "Nesine", eventId: "1001", league: "nesine-england-pl",
      leagueName: "Premier League", country: "İngiltere", home: "Arsenal", away: "Man City", kickoff },
    { sourceProvider: "Nesine", eventId: "1002", league: "nesine-ingiltere-isthmian",
      leagueName: "İngiltere Isthmian Ligi", country: "İngiltere",
      home: "Carshalton", away: "AFC Whyteleafe",
      kickoff: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString() }
  ] },
  UPCOMING_FIXTURE_DAYS: 30,
  normalizeTeam: value => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "")
};
// getMatches() delegates fixture identity to the Maçkolik review module, which attaches to `window`.
matchContext.window = matchContext;
vm.runInNewContext(fs.readFileSync("scripts/mackolik-match-review.js", "utf8"), matchContext);
vm.runInNewContext(getMatchesSource + "; this.getMatchesForTest = getMatches;", matchContext);
const mergedOddsFixtures = matchContext.getMatchesForTest();
assert.equal(mergedOddsFixtures.length, 2, "Aynı maç iki kez eklenmemeli; oran-only fikstür eklenmeli.");
assert.ok(mergedOddsFixtures.find(match => match.id === "core-1").oddsSourceLeagues.includes("nesine-england-pl"),
  "Lig slug'ı farklı olsa bile sağlayıcı oranı ana fikstüre bağlanmalı.");
const oddsOnlyFixture = mergedOddsFixtures.find(match => match.fixtureSource === "market-odds");
assert.equal(oddsOnlyFixture.home, "Carshalton");
assert.equal(oddsOnlyFixture.country, "İngiltere");
assert.equal(oddsOnlyFixture.leagueName, "İngiltere Isthmian Ligi");



assert.match(html, /item\.leagueSlug === match\.leagueSlug/, "Arşiv verileri hedef maçın ligine göre sınırlandırılmıyor.");
assert.match(html, /merged\[field\] = existing\[field\] \?\? null/, "Eksik arşiv değerleri dolu geçmiş istatistikleri ezebilir.");
assert.match(html, /const bookmakerMarkets = markets\.filter\(market => market\.isOddsOnly\)/, "Gerçek oranlı pazarlar ayrı tutulmuyor.");
assert.match(html, /const modelMarkets = markets\.filter\(market => !market\.isOddsOnly\)/, "Model tahminleri gerçek oran verisinden ayrı tutulmuyor.");
assert.match(navigationSource, /TahminselBetRules\.identifyMarket/, "Bot arayüzü yalnızca anlamı tanımlanmış bahis pazarlarını göstermeli.");
assert.match(navigationSource, /TahminselBetRules\.normalizeSelection/, "Bot arayüzü bahis seçimini pazarın kuralına göre doğrulamalı.");
assert.match(html, /getMarkets\(match\)\.filter\(market => market\.isOddsOnly\)\.reduce/, "Maç kartında pazar değil bahis seçeneği sayısı gösterilmeli.");
assert.match(html, /realName\.startsWith\("over"\) \|\| realName\.startsWith\("ust"\)/, "Üst bahis seçenekleri Türkçe normalizasyonda Alt olarak gösterilmemeli.");

const botOverviewStart = html.indexOf('<section class="bot-overview">');
const botOverviewEnd = html.indexOf("${playerInsightHtml}", botOverviewStart);
assert.ok(botOverviewStart >= 0 && botOverviewEnd > botOverviewStart, "Bot tercih alanı bulunamadı.");
const botOverviewMarkup = html.slice(botOverviewStart, botOverviewEnd);
assert.match(botOverviewMarkup, /MODEL TERCİHİ|DEĞER ADAYI/, "V3 model tercihi ve değer adayını ayrı etiketlemeli.");
assert.doesNotMatch(html, /visibleMarkets\.forEach\(market =>/, "Bot sekmesi seçimsiz sağlayıcı pazarlarını listeye eklememeli.");
assert.match(html, /TahminselPredictionV3UI\.buildDecisionGroups\(v3Result\)/, "Bot tercih grupları V3 pazar kategorilerinden oluşturulmalı.");
const v3UiSource = fs.readFileSync("scripts/prediction-engine-v3-ui.js", "utf8");
assert.match(v3UiSource, /filter\(outcome => outcome\.actionable\)/, "Bot tercih ekranı yalnızca V3 değer adaylarını göstermeli.");
assert.doesNotMatch(botOverviewMarkup, /bot-overview-prob|bot-overview-risk|modelProbability|riskPercent/, "Bot tercih ekranında alt alta olasılık ve risk yüzdeleri gösterilmemeli.");
assert.doesNotMatch(botOverviewMarkup, /SON SEÇİM YOK/, "Seçim üretilemeyen pazarlar bot ekranında gizlenmeli.");
assert.match(html, /players\[0\]\.name/, "Oyuncu pazarında en üst sıradaki tek oyuncu gösterilmeli.");
assert.match(html, /OYUNCU SON SEÇİMLERİ/, "Oyuncu seçimleri bot sekmesinde ayrı gösterilmeli.");
assert.doesNotMatch(html, /Yüzdeler yalnızca yeterli kadro|probabilityLabel = hasProbability|Yüzde hesaplanmadı/, "Bot seçim ekranında oyuncu yüzdeleri ve açıklama metni bulunmamalı.");

assert.match(html, /class="app-header"/, "Yeni stadyum temalı uygulama başlığı yüklenmiyor.");
assert.match(html, /class="main-nav"/, "Yeni sekmeli ana navigasyon yüklenmiyor.");
assert.match(html, /id="leagueCount"/, "Lig sayısı merkezi lig listesinden dinamik gösterilmiyor.");
assert.match(html, /id="sourceGrid"/, "Veri kaynakları durum paneli bulunamadı.");
assert.match(html, /async function refreshSystemStatus\(\)/, "Sistem Durumu sekmesi güncel sağlık verisini yüklemeli.");
assert.match(html, /data\/system-status\.json\?ts=/, "Sistem durumu eski önbelleğe takılmadan yenilenmeli.");
assert.match(html, /systemStatusData\.sources/, "Veri sağlayıcılarının sağlık bilgisi sistem durumu ekranında gösterilmeli.");
assert.match(html, /systemStatusData\.operations/, "Otomasyon geçmişi sistem durumu ekranında gösterilmeli.");
assert.doesNotMatch(html, /data\/bsd-api-health\.json|providerStatus\("bilyoner"\)|Örnek geçmiş maç verisi doğrulandı/, "Eski, kullanılmayan BSD sağlayıcı paneli ana arayüzde tutulmamalı.");
assert.match(html, /function getRecentTeamForm\(rows, team, limit = 5\)/, "Takımların son beş maç formu hesaplanmıyor.");
assert.match(html, /SON 5 MAÇ · TAKIM FORMU/, "Maç detayında son beş maç form paneli gösterilmiyor.");
assert.match(html, /form\.wins/, "Takım formu galibiyet sayısını hesaplamıyor.");
assert.match(html, /form\.goalsAgainst/, "Takım formu yenilen gol sayısını hesaplamıyor.");
assert.match(html, /data\/leagues\.json/, "Merkezi lig listesi uygulamaya yüklenmiyor.");
assert.match(html, /match && match\.id && match\.leagueSlug && match\.home && match\.away/, "Merkezi listede olmayan yeni kaynak fikstürleri gizlenmemeli.");
assert.match(html, /counts\.has\(String\(league\.slug\)\)/, "Oranı olmayan ancak fikstürü bulunan ligler katalogda kalmalı.");
assert.match(html, /allVisibleLeagues\.length/, "Dinamik keşfedilen ligler toplam lig sayısına katılmalı.");
assert.match(html, /const visibleBySlug = new Map\(configured\.map/, "Merkezi katalog dışındaki kaynak ligleri de keşfedilerek eklenmeli.");
assert.match(html, /visibleBySlug\.set\(slug, \{ slug, country, name, league: name, enabled: true, discovered: true \}\)/, "Kaynakta doğrulanan ülke ve lig bilgisi katalogda görünmeli.");
assert.match(html, /const allVisibleLeagues = \[\.\.\.visibleBySlug\.values\(\)\]/, "Lig sayısı merkezi ve keşfedilen liglerin tamamından hesaplanmalı.");
assert.match(html, /function getMatchCountry\(match\)/, "Yeni ligler ülke alanına göre gruplanmalı.");
assert.match(html, /const leagueGroups = new Map\(\)/, "Maçlar doğrudan lig başlıkları altında gruplanmalı.");
assert.match(html, /getMatchCountry\(match\)[\s\S]*getLeague\(match\)/, "Ülke ve lig bilgisi maç verisinden sınıflandırılmalı.");
assert.doesNotMatch(html, /isKnownLeagueMatch\(match\) === false\) return false/, "Eksik ülke veya lig metadatası olan maçlar ana listeden atılmamalı.");
assert.match(html, /Metadata eksikliği fikstürü gizlemez/, "Sınıflandırılamayan fikstürlerin korunma kuralı belgelenmeli.");
assert.match(html, /const sortedLeagues = \[\.\.\.leagueGroups\.entries\(\)\]/, "Ligler en yakın başlama saatine göre sıralanmalı.");
assert.match(html, /countryByLeagueCode/, "Yeni ligler ülke kodundan ülkeye eşlenmeli.");
assert.match(html, /"Polonya":"🇵🇱"/, "Yeni ülke bayrakları katalogda bulunmalı.");
assert.match(html, /String\(match\.leagueSlug\) === String\(selectedLeague\)/, "Aynı isimli ligler slug üzerinden ayrıştırılmalı.");
assert.match(html, /BAHİS BOTU TERCİHLERİ/, "Bot tercihleri ekranı bulunmuyor.");
assert.match(html, /MODEL TERCİHİ|DEĞER ADAYI/, "V3 her pazar tercihini değer adayından ayırmalı.");
assert.match(html, /const botDecisionGroups = TahminselPredictionV3UI\.buildDecisionGroups\(v3Result\)/, "Bot tercihleri V3 motorunun pazar kategorilerine göre oluşturulmalı.");
assert.match(html, /fixtureCount/, "Canlı üst panel maç sayacı bulunamadı.");
assert.match(html, /UPCOMING_FIXTURE_DAYS \* 24 \* 60 \* 60 \* 1000/, "Yaklaşan maç penceresi 30 gün olmalı.");
assert.match(html, /const bestOddsBook =/, "Sağlayıcı oranları tek en iyi oran grubunda birleştirilmeli.");
assert.match(html, /visibleSelectionName/, "Oyuncu bahislerinde oyuncu adı görünür olmalı.");
assert.match(html, /const visibleSelectionName = selectionName/, "Türkçe bahis seçimi görüntüleme değişkenine aktarılmıyor.");
assert.match(html, /name: visibleSelectionName,/, "Türkçe bahis seçimi ekrana aktarılmıyor.");
assert.doesNotMatch(html, /bot-overview-reason">\$\{safe\(decision\.reason\)\}/, "Bot seçiminde açıklama gösterilmemeli.");
assert.match(html, /<nav class="detail-section-tabs"/, "Maç detayında ana bölümler yatay sekmeler halinde görünmeli.");
const detailNavStart = html.indexOf('<nav class="detail-section-tabs"');
const marketsTabPosition = html.indexOf("selectDetailSection('markets')", detailNavStart);
const botTabPosition = html.indexOf("selectDetailSection('bot')", detailNavStart);
const analysisTabPosition = html.indexOf("selectDetailSection('analysis')", detailNavStart);
assert.ok(detailNavStart >= 0 && marketsTabPosition > detailNavStart && botTabPosition > marketsTabPosition && analysisTabPosition > botTabPosition, "Üç ana maç detay bölümü istenen sırada gösterilmeli.");
assert.match(html, /let selectedDetailSection = null/, "Maç açıldığında bahis seçenekleri otomatik açılmamalı; önce bölüm seçimi gösterilmeli.");
assert.match(html, /function selectDetailSection\(section\)/, "Ana bölüm sekmeleri tıklanabilir olmalı.");
assert.match(html, /selectedDetailSection === "markets" \? "block" : "none"/, "Bahis seçenekleri yalnızca bahis kategorileri sekmesi açıldığında görünmeli.");
assert.match(html, /selectedDetailSection === "bot" \? "block" : "none"/, "Bot tercihleri yalnızca kendi sekmesinde görünmeli.");
assert.match(html, /selectedDetailSection === "analysis" \? "block" : "none"/, "Tahminsel analiz yalnızca kendi sekmesinde görünmeli.");
assert.match(html, /\.detail-section-tabs\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/, "Ana bölümler mobilde de yan yana üç sütun olmalı.");
assert.match(html, /const visibleMarkets = \[\s*\.\.\.bookmakerMarkets,\s*\.\.\.modelOnlyMarkets\s*\]/, "Gerçek sağlayıcı pazarları ve tüm doğrulanmış model pazarları görünmelidir.");
assert.doesNotMatch(html, /modelOnlyMarkets\.filter\(market =>/, "Model pazarları kategori listesiyle kısıtlanmamalı.");
assert.match(html, /corners\?\|korner\|shots\?\|şut\|cards\?\|kart\|fouls\?\|faul\|throw\.\?ins\?\|taç\|offside\|ofsayt\|goal\.\?kicks\?\|kale vuruş\|saves\?\|kurtarış/, "Korner, kart, şut, faul, taç, ofsayt, kale vuruşu ve kurtarış çizgileri ayrı oran çizgileri olarak ele alınmalı.");
assert.match(html, /const isLineMarket = !isPlayerMarket/, "Oyuncu kart bahisleri çizgi bahisleri gibi sayısal çizgi aramamalı.");
assert.match(html, /corner\|korner/, "Korner pazarları ayrı kategoride olmalı.");
assert.match(html, /throw\.\?in\|throwins\|taç/, "Taç pazarları ayrı kategoride olmalı.");
assert.match(html, /goal\.\?kick\|kale vuruş/, "Kale vuruşu pazarları ayrı kategoride olmalı.");
assert.match(html, /shots\?\|shots\.\?on\.\?target\|sot\|şut/, "Şut pazarları ayrı kategoride olmalı.");
assert.match(html, /card\|kart\|booking/, "Kart pazarları ayrı kategoride olmalı.");
assert.match(html, /foul\|faul/, "Faul pazarları ayrı kategoride olmalı.");
assert.match(html, /offside\|ofsayt/, "Ofsayt pazarları ayrı kategoride olmalı.");
assert.match(html, /goal\|gol\|score\|total/, "Gol pazarları ayrı kategoride olmalı.");
assert.ok(oddsMarketSource.includes("targetMarket.sourceProviders.add(entry.provider)") && oddsMarketSource.includes("bookmaker: entry.bookmaker, sourceProvider: entry.provider"), "Birleştirilen en iyi oran kendi sağlayıcı ve bookmaker kaynağını korumalı.");
assert.match(html, /const distinctMarketName = providerSpecific \? normalizeTeam\(marketName\) : ""/, "Sağlayıcıya özgü pazar adı birleştirme kimliğine dahil edilmeli.");
assert.doesNotMatch(html, /if \(hasNesine && normalizeTeam\(sourceBook\.name\)/, "Nesine bulunduğunda diğer sağlayıcılar gizlenmemeli.");
assert.match(html, /market\.bookmaker \? " · " \+ safe\(market\.bookmaker\)/, "Her bahis seçeneğinde bookmaker adı görünmeli.");

const iddaaCollector = fs.readFileSync("scripts/iddaa-market-odds.js", "utf8");
const nesineCollector = fs.readFileSync("scripts/nesine-market-odds.js", "utf8");
assert.ok(nesineCollector.includes("row.sourceProvider === provider"), "Nesine yalnızca kendi daha önce alınmış maç oranlarını atlamalı.");
assert.ok(nesineCollector.includes('hasExistingOddsForMatch(odds.results, match, kickoff, "Nesine")'), "Nesine kaynak izolasyonu uygulanmalı.");
assert.ok(iddaaCollector.includes("row.sourceProvider === provider"), "iddaa yalnızca kendi daha önce alınmış maç oranlarını atlamalı.");
assert.ok(iddaaCollector.includes('hasExistingOddsForMatch(odds.results, match, kickoffMs, "iddaa")'), "iddaa kaynak izolasyonu uygulanmalı.");

assert.match(iddaaCollector, /return "iddaa_market_" \+ slug\(n\)/, "İddaa bilinmeyen pazarları type\/subtype nedeniyle birleştirilmemeli.");
assert.ok(html.includes("markets: [...providerMarkets.values()]"), "Sağlayıcı pazarları kendi kaynak kimliğiyle ayrı aktarılmalıdır.");
assert.match(html, /TahminselPredictionV3UI\.getOutcomeAnalysis\(v3Result, market, outcome\)/, "Her bahis seçeneğinde V3 motorunun yıldızlı yorumu gösterilmeli.");
assert.match(html, /bot-grade-line/, "Bahis seçeneklerinde yıldız ve karar seviyesi görünmeli.");
assert.match(html, /grade-green/, "Güçlü seçimler yeşil renkle ayrılmalı.");
assert.match(html, /grade-black/, "Dengeli seçimler siyah/altın renkle ayrılmalı.");
assert.match(html, /grade-red/, "Zayıf seçimler kırmızı renkle ayrılmalı.");
assert.doesNotMatch(html, /setMatchView\(['"]played['"]\)/, "Oynanmış maçlar için ekran filtresi bulunmamalı.");
assert.ok(html.includes("function isRecentlyCompleted(match)"), "Tamamlanan maçlar 24 saat incelemeye açık tutulmalı.");
assert.ok(html.includes("COMPLETED_MATCH_VISIBLE_MS = 24 * 60 * 60 * 1000"), "Tamamlanan maçların ana ekranda kalma süresi 24 saat olmalı.");
assert.ok(html.includes(".filter(isVisibleInMainMatchList)"), "Ana maç listesi yaklaşan maçlarla son 24 saatte tamamlanan maçları birlikte göstermeli.");
assert.ok(updater.includes("completedAt: previous?.completedAt || new Date().toISOString()"), "Maç tamamlandığı ilk anda zaman damgası kaydedilmeli.");
assert.match(updater, /completedAt: match\.completedAt \|\| null/, "Tamamlanma zamanı hafif arşivde istemciye aktarılmalı.");
assert.ok(html.includes("24 SAATLİK İNCELEME"), "Tamamlanan maç kartında 24 saatlik inceleme durumu gösterilmeli.");
assert.match(html, /savedMatchReview = \(botPerformanceData\?\.matchReviews \|\| \[\]\)\.find/,
  "Tamamlanan maç seçildiğinde kendi bot inceleme kaydı yüklenmeli.");
assert.ok(html.includes("MAÇ SONU BOT KONTROLÜ"), "Maç detayında botun son kararları için ayrı inceleme alanı bulunmalı.");
assert.match(html, /savedMatchReview\.picks\.map/, "Maç sonu incelemesinde her bahis tercihi ayrı ayrı gösterilmeli.");
assert.ok(html.includes("const leagueGroups = new Map()"), "Maçlar lig başlıkları altında gruplanmalı.");
assert.ok(html.includes("function getTeamLeagueIdentity(match)"), "Takım adlarından doğrulanmış ülke ve lig eşleştirmesi yapılmalı.");
assert.ok(html.includes("let teamLeagueIdentitySources = null"), "Takım-lig eşleştirme önbelleğinin kaynakları izlenmeli.");
assert.ok(html.includes("sources.some((source, index) => source !== teamLeagueIdentitySources[index])"), "Yeni fikstür veya arşiv verisi geldiğinde takım-lig eşleştirme önbelleği yenilenmeli.");
assert.ok(html.includes("teamLeagueIdentitySources = sources"), "Takım-lig eşleştirme önbelleği kullandığı veri sürümünü kaydetmeli.");
assert.ok(html.includes("const shared = homeValues.filter(item => away.has(item.key))"), "İki takımın ortak ülke ve lig kimliği eşleşmeden tahmin yürütülmemeli.");
assert.ok(html.includes("sortedLeagues.map"), "Lig başlıkları sıralanarak gösterilmeli.");
assert.ok(html.includes("countryFlag(group.country)"), "Her lig başlığında ülke bayrağı ve ülke bilgisi gösterilmeli.");
assert.match(html, /upcoming-day-heading/, "Farklı tarihlerdeki aynı saatli maçlar aynı grupta karışmamalı.");
assert.match(html, /countryFlag\(getMatchCountry\(match\)\).*safe\(getMatchCountry\(match\)\).*safe\(getLeague\(match\)\)/, "Her maçta ülke bayrağı, ülke ve gerçek lig adı görünmeli.");
assert.match(html, /function getLeagueCountryFromName\(value\)/, "Kaynak lig adından ülke ve lig kimliği çıkarılmalı.");
assert.match(html, /Lig adı doğrulanıyor/, "Bilinmeyen ligler 'Diğer' diye etiketlenmemeli; doğrulama durumu gösterilmeli.");
assert.match(html, /function getLeague\(match\)[\s\S]*LEAGUE_META\[match\?\.leagueSlug\]/, "Sayısal lig adları merkezi lig kataloğundaki gerçek adla değiştirilmeli.");
assert.match(html, /BAHİS KATEGORİLERİ/, "Bahis kategorileri seçeneklerden önce gösterilmeli.");
assert.match(html, /categoryCards = \[/, "Gol, KG, İY/MS, korner, kart, şut ve diğer bahis kategorileri ikonlu kart listesinde bulunmalı.");
assert.match(html, /filteredBotGroups/, "Bot tercihleri aktif bahis kategorisine göre gruplanmalı.");
assert.match(html, /function isArchivedMatch\(match\)/, "Arşivlenmiş maçlar ana ekrandan ayrıca dışlanmalı.");
assert.match(html, /!isArchivedMatch\(match\) && !isMatchCompleted\(match\) && isWithinUpcomingWindow\(match\)/, "24 saatlik inceleme süresi biten maçlar ana listeden çıkarılmalı; arşiv verisi korunmalı.");
const matchListSource = html.slice(
  html.indexOf("function renderMatches"),
  html.indexOf("function selectMatch")
);
assert.match(matchListSource, /homeScore \?\? "—"/, "24 saatlik inceleme penceresindeki tamamlanmış maçın skoru ana kartta gösterilmeli.");

assert.match(v3UiSource, /filter\(outcome => outcome\.actionable\)/, "V3 değer adayları model tercihlerinden ayrı hesaplanmalı.");
assert.match(html, /decision\.actionable \? "DEĞER ADAYI" : "MODEL TERCİHİ"/, "Bot tercih kartı model tercihi ile değer adayını ayırmalı.");
assert.doesNotMatch(html, /%\\$\\{Number\(decision\.pick\.modelProbability\)/, "Bot tercih kartlarında model olasılığı yüzdesi gösterilmemeli.");
assert.doesNotMatch(botOverviewMarkup, /model olasılığı|Gerçekleşmeme riski:/i, "Bot son seçim ekranında alt alta yüzde verisi bulunmamalı; risk analizi ayrı performans bölümünde tutulmalı.");
const leagueConfig = JSON.parse(fs.readFileSync("data/leagues.json", "utf8"));
for (const slug of ["den.1", "nor.1", "ita.2", "fra.2", "ned.2", "por.2", "swe.1", "fin.1"]) {
  const league = leagueConfig.leagues.find(item => item.slug === slug);
  assert.ok(league && league.statsHistory === true, `Önemli lig ${slug} için istatistik geçmişi etkin olmalı.`);
}



assert.match(html, /cache:\s*"no-cache"/, "Merkezi lig listesi güncel olmayan tarayıcı önbelleğinden okunabilir.");
assert.match(html, /function weightedRecentAverage\(values\)/, "Bot son maçlara ağırlık veren form hesabını kullanmıyor.");
assert.match(html, /function buildHalfTimeFullTimeMarket\(match, rows, feature, distribution\)/, "İY/MS modeli ham devre skoru eksikse doğrulanmış maç özelliklerini kullanmalı.");

assert.match(html, /function buildGoalDistribution\(match, rows, feature\)/, "Gol bahisleri ortak skor dağılımından üretilmeli.");
assert.doesNotMatch(fs.readFileSync("scripts/update-bot-performance.js", "utf8"), /dist\.n\s*<\s*5/, "Model beş maçlık sabit örneklem şartıyla tercihi engellememeli.");
assert.match(fs.readFileSync("scripts/update-bot-performance.js", "utf8"), /Array\.isArray\(row\.scoreOutcomes\) && row\.scoreOutcomes\.length > 0/, "İlk yarı diğer skor olasılığı yalnızca doğrulanmış skor listesi varsa hesaplanmalı.");
assert.match(html, /function getCrossLeagueTeamRows\(match\)/, "Lig geçmişi olmayan sağlayıcı fikstürlerinde takımların kendi geçmiş saha maçları kullanılmalı.");
assert.match(html, /function getCrossLeagueArchiveRows\(match\)/, "Lig geçmişi olmayan sağlayıcı fikstürlerinde arşivlenmiş takım maçları da kullanılmalı.");
assert.match(html, /const crossArchiveRows = baseRows\.length < 8 \? getCrossLeagueArchiveRows\(match\) : \[\]/, "Arşiv takım geçmişi yalnızca lig örneklemi yetersizken eklenmeli.");
assert.match(html, /const crossLeagueRows = baseRows\.length < 8 \? getCrossLeagueTeamRows\(match\) : \[\]/, "Lig geçmişi yeterliyse karıştırmadan, yetersizse takım geçmişi kontrollü eklenmeli.");
assert.match(html, /calculateGoalModel\(match, rows, feature, goalDistribution\)/, "Maç sonucu, KG ve toplam gol ortak dağılımı kullanmalı.");
assert.match(html, /buildHalfTimeFullTimeMarket\(match, rows, feature, goalDistribution\)/, "İY/MS dokuz sonucu ortak skor dağılımından hesaplanmalı.");

assert.match(html, /function buildCorrectScoreMarket\(match, rows, half, distribution\)/, "Doğru skor pazarları ortak dağılımı kullanmalı.");
assert.match(html, /function buildHalfResultMarket\(match, rows, half, distribution\)/, "İlk ve ikinci yarı maç sonucu ortak dağılımı kullanmalı.");
assert.equal((html.match(/function buildHalfResultMarket\(/g)||[]).length, 1, "İlk/ikinci yarı maç sonucu için eski fonksiyon yeni ortak dağılım modelini ezmemeli.");
assert.match(html, /Model · KG Var ve 3\.5 Üst/, "KG ve üst kombine gol pazarı ortak dağılımdan üretilmeli.");
assert.match(html, /Model · Her İki Yarıda Karşılıklı Gol/, "Her iki yarıda KG ortak modelden üretilmeli.");
assert.match(html, /Model · Her İki Yarıda 1\.5 Üst/, "Her iki yarıda 1.5 üst ortak modelden üretilmeli.");

assert.match(html, /"2\/1":0/, "İY/MS 2/1 sürpriz sonucu modellenmiyor.");
assert.match(html, /Üst 0\.5/, "0.5 gol çizgisi modelde eksik.");
assert.match(html, /Model · Çifte Şans/, "Çifte şans için bağımsız model seçimi eksik.");
assert.match(html, /Üst 5\.5 · 6\+ Gol/, "6+ gol sürpriz pazarı modele eklenmemiş.");
assert.doesNotMatch(botOverviewMarkup, /Gerçekleşmeme riski:/, "Bot tercih ekranında gerçekleşmeme yüzdesi gösterilmemeli.");
assert.doesNotMatch(html, /\.slice\(-12\)/, "Model API tarafından sağlanan geçmiş maçların tamamını kullanmalı.");
assert.doesNotMatch(html, /rows\.length < 8|rows\.length < 20|estimate\.nHome < 8|estimate\.nAway < 8/, "Model sabit 8/20 maç şartıyla analiz engellememeli.");
assert.match(html, /home\.n < 1/, "Model mevcut tek takım geçmişiyle de hesap yapabilmeli.");


assert.ok(navigationSource.includes("data/match-features.json"), "İstatistik özellik dosyası maç ayrıntısı açılınca yüklenmeli.");
assert.ok(navigationSource.includes("6*60*60*1000"), "Maç özellikleri ve oyuncu verileri gecikmeli, seyrek yüklenmeli.");
assert.match(html, /TAHMİNSEL İSTATİSTİK MOTORU/, "Maç detayında gelişmiş istatistik paneli yok.");
assert.match(html, /venueLast10/, "İç saha ve deplasman profilleri gösterilmiyor.");
assert.match(html, /feature\.leagueBaseline/, "Lig ortalamaları maç analizine bağlanmıyor.");
assert.match(html, /feature\.elo\.homeRating/, "Elo takım güç puanları maç detayında gösterilmiyor.");
assert.match(html, /firstHalfOver05/, "İlk yarı gol sıklığı göstergesi eksik.");
assert.match(html, /secondHalfOver05/, "İkinci yarı gol sıklığı göstergesi eksik.");
assert.match(html, /navigator\.serviceWorker\.register\("\.\/sw\.js"\)/, "Uygulama çevrimdışı/PWA desteğini kaydetmiyor.");
assert.match(html, /id="installApp"/, "Mobil uygulama yükleme kontrolü bulunmuyor.");
const manifest = JSON.parse(fs.readFileSync("manifest.webmanifest", "utf8"));
assert.equal(manifest.name, "Tahminsel | Football Intelligence");
assert.ok(manifest.icons.some(icon => icon.src.includes("tahminsel-icon.svg")));
const serviceWorker = fs.readFileSync("sw.js", "utf8");
assert.match(serviceWorker, /caches\.open\(VERSION\)/, "PWA önbellek sistemi bulunmuyor.");
assert.match(serviceWorker, /request\.mode === "navigate"/, "Çevrimdışı sayfa açılış desteği bulunmuyor.");
assert.match(serviceWorker, /notificationclick/, "Kupon bildirimi tıklanınca uygulama açılmalı.");
assert.match(serviceWorker, /view=coupons/, "Kupon bildirimi doğrudan kupon sekmesini açmalı.");
assert.match(navigationSource, /URLSearchParams\(window\.location\.search\).*view.*coupons/, "Kupon bildirimi bağlantısı kupon ekranını açmalı.");

assert.ok(html.includes('<details class="upcoming-league">'), "Yaklaşan maçlar her lig için ayrı açılır sekmede gösterilmeli.");
assert.ok(html.includes("<summary>") && html.includes("group.name") && html.includes("group.matches.length"), "Lig adı ve maç sayısı sekme başlığında görünmeli.");
assert.ok(html.includes("matches: group.matches.slice().sort((a,b) => Date.parse(a.date)-Date.parse(b.date))"), "Her lig sekmesindeki maçlar başlama saatine göre sıralanmalı.");
assert.ok(html.includes('<div class="match-list">') && html.includes("group.matches.map(match =>"), "Maçlar yalnızca ilgili lig sekmesinin içinde listelenmeli.");

const statSettlementStart = performanceUpdaterSource.indexOf("function numericStat(stat){");
const statSettlementEnd = performanceUpdaterSource.indexOf("function outcome(", statSettlementStart);
assert.ok(statSettlementStart >= 0 && statSettlementEnd > statSettlementStart, "İstatistik bahis sonuçlandırma fonksiyonları bulunmalı.");
const settlementContext = {
  norm: value => String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/[^a-z0-9]/g, ""),
  betRules: require("./bet-market-rules.js")
};
vm.runInNewContext(performanceUpdaterSource.slice(statSettlementStart, statSettlementEnd) + "\nthis.settleStatMarket = settleStatMarket;", settlementContext);
const statMatch = {home:"Home FC",away:"Away FC",statistics:{teamStatistics:[
 {team:"Home FC",statistics:[{name:"Corner Kicks",value:"4"},{name:"Yellow Cards",value:"2"},{name:"Red Cards",value:"1"},{name:"Offsides",value:"1"},{name:"Total Shots",value:"9"},{name:"Shots on Target",value:"4"},{name:"Fouls",value:"11"},{name:"Throw-ins",value:"15"},{name:"Goal Kicks",value:"6"},{name:"Saves",value:"3"}]},
 {team:"Away FC",statistics:[{name:"Corner Kicks",value:"3"},{name:"Yellow Cards",value:"1"},{name:"Red Cards",value:"0"},{name:"Offsides",value:"2"},{name:"Total Shots",value:"7"},{name:"Shots on Target",value:"2"},{name:"Fouls",value:"9"},{name:"Throw-ins",value:"12"},{name:"Goal Kicks",value:"8"},{name:"Saves",value:"5"}]}
]}};
const settleStat=settlementContext.settleStatMarket;
assert.equal(settleStat({market:"Toplam Korner",selection:"Üst",point:null},statMatch,1,0,1,0),null);
assert.equal(settleStat({market:"Toplam Korner",selection:"Üst",point:6.5},statMatch,1,0,1,0),true);
assert.equal(settleStat({market:"Toplam Kart",selection:"Üst",point:3.5},statMatch,1,0,1,0),true);
assert.equal(settleStat({market:"Toplam Ofsayt",selection:"Üst",point:2.5},statMatch,1,0,1,0),true);
assert.equal(settleStat({market:"Toplam Şut",selection:"Üst",point:15.5},statMatch,1,0,1,0),true);
assert.equal(settleStat({market:"Ev Sahibi Korner",description:"Home FC",selection:"Üst",point:3.5},statMatch,1,0,1,0),true);
assert.equal(settleStat({market:"Toplam İsabetli Şut",selection:"Üst",point:5.5},statMatch,1,0,1,0),true);
assert.equal(settleStat({market:"Toplam Faul",selection:"Üst",point:19.5},statMatch,1,0,1,0),true);
assert.equal(settleStat({market:"Toplam Taç",selection:"Üst",point:26.5},statMatch,1,0,1,0),true);
assert.equal(settleStat({market:"Toplam Kale Vuruşu",selection:"Üst",point:13.5},statMatch,1,0,1,0),true);
assert.equal(settleStat({market:"Toplam Kurtarış",selection:"Üst",point:7.5},statMatch,1,0,1,0),true);
const shotsOnlyMatch={home:"Home FC",away:"Away FC",statistics:{teamStatistics:[
 {team:"Home FC",statistics:[{name:"Shots on Target",value:"4"}]},
 {team:"Away FC",statistics:[{name:"Shots on Target",value:"2"}]}
]}};
assert.equal(settleStat({market:"Toplam Şut",selection:"Üst",point:5.5},shotsOnlyMatch,1,0,1,0),null);
const missingStatMatch={home:"Home FC",away:"Away FC",statistics:{teamStatistics:[]}};
assert.equal(settleStat({market:"Toplam Taç",selection:"Üst",point:20.5},missingStatMatch,1,0,1,0),null);
console.log("BAŞARILI: index.html JavaScript, sıralama, istatistik sonuçlandırma ve arşiv/tarih kontrolleri geçti.");
