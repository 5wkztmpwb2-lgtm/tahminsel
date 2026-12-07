const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "data");
const LATEST_PATH = path.join(ROOT, "latest.json");
const ODDS_PATH = path.join(ROOT, "market-odds.json");
const BASE = "https://sportsbookv2.iddaa.com/sportsbook";
const HEADERS = {
  Accept: "application/json, text/plain, */*",
  Origin: "https://www.iddaa.com",
  Referer: "https://www.iddaa.com/program/futbol",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
};

async function getJSON(url) {
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30000) });
  const body = await response.text();
  if (!response.ok) throw new Error("iddaa HTTP " + response.status + ": " + body.slice(0, 250));
  const data = JSON.parse(body);
  if (data.isSuccess === false) throw new Error("iddaa başarısız yanıt: " + (data.message || "bilinmiyor"));
  return data.data;
}

function read(file, fallback) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
}
function normalize(value) {
  const name = String(value || "").toLocaleLowerCase("tr")
    .replace(/[ø]/g, "o").replace(/[æ]/g, "ae").replace(/[å]/g, "aa").replace(/[ä]/g, "a").replace(/[ö]/g, "o").replace(/[ð]/g, "d").replace(/[þ]/g, "th").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i").replace(/[^a-z0-9]/g, "");
  return ({ besiktasjk: "besiktas", besiktasjkfootballclub: "besiktas" })[name] || name;
}
function countryOfCompetition(competition) {
  if (!competition || typeof competition !== "object") return null;
  const competitionCode = String(competition.cid || "").trim().toUpperCase();
  const names = {
    turkey:"Türkiye", england:"İngiltere", "united kingdom":"İngiltere", spain:"İspanya",
    germany:"Almanya", italy:"İtalya", france:"Fransa", netherlands:"Hollanda",
    portugal:"Portekiz", belgium:"Belçika", brazil:"Brezilya", argentina:"Arjantin",
    china:"Çin", scotland:"İskoçya", denmark:"Danimarka", norway:"Norveç",
    sweden:"İsveç", finland:"Finlandiya", austria:"Avusturya", switzerland:"İsviçre",
    poland:"Polonya", czechia:"Çekya", "czech republic":"Çekya", hungary:"Macaristan",
    ukraine:"Ukrayna", "saudi arabia":"Suudi Arabistan", japan:"Japonya",
    "south korea":"Güney Kore", australia:"Avustralya", mexico:"Meksika",
    canada:"Kanada", greece:"Yunanistan", ireland:"İrlanda", russia:"Rusya",
    romania:"Romanya", croatia:"Hırvatistan", serbia:"Sırbistan"
  };
  const codes = {
    TR:"Türkiye", TUR:"Türkiye", ENG:"İngiltere", GB:"İngiltere", GBR:"İngiltere", INT:"Uluslararası", MK:"Kuzey Makedonya", AL:"Arnavutluk", BA:"Bosna-Hersek", BG:"Bulgaristan", RS:"Sırbistan", HR:"Hırvatistan", RO:"Romanya", SI:"Slovenya", SK:"Slovakya", CY:"Kıbrıs", IS:"İzlanda", EE:"Estonya", LV:"Letonya", LT:"Litvanya", GE:"Gürcistan", AM:"Ermenistan", AZ:"Azerbaycan", IL:"İsrail", SA:"Suudi Arabistan", AE:"BAE", QA:"Katar", MA:"Fas", DZ:"Cezayir", EG:"Mısır", ZA:"Güney Afrika", IN:"Hindistan", IR:"İran", CO:"Kolombiya", CL:"Şili", EC:"Ekvador", PE:"Peru", UY:"Uruguay", PY:"Paraguay", CR:"Kosta Rika", PA:"Panama", JM:"Jamaika", GH:"Gana", NG:"Nijerya", SN:"Senegal", CI:"Fildişi Sahili", CM:"Kamerun", KE:"Kenya", NZ:"Yeni Zelanda", TH:"Tayland", VN:"Vietnam", ID:"Endonezya", MY:"Malezya", SG:"Singapur", HK:"Hong Kong", TW:"Tayvan", UZ:"Özbekistan", KZ:"Kazakistan", KG:"Kırgızistan", TJ:"Tacikistan", MN:"Moğolistan", NP:"Nepal", BD:"Bangladeş", PK:"Pakistan", LK:"Sri Lanka", MM:"Myanmar", KH:"Kamboçya", LA:"Laos", JO:"Ürdün", LB:"Lübnan", KW:"Kuveyt", BH:"Bahreyn", OM:"Umman", IQ:"Irak", SY:"Suriye", YE:"Yemen", TN:"Tunus", LY:"Libya", SD:"Sudan", ET:"Etiyopya", UG:"Uganda", TZ:"Tanzanya", ZM:"Zambiya", ZW:"Zimbabve", AO:"Angola", MZ:"Mozambik", MG:"Madagaskar", BO:"Bolivya", VE:"Venezuela", GT:"Guatemala", HN:"Honduras", SV:"El Salvador", NI:"Nikaragua", DO:"Dominik Cumhuriyeti", HT:"Haiti", TT:"Trinidad ve Tobago", BB:"Barbados", BS:"Bahamalar", CU:"Küba", PR:"Porto Riko", US:"ABD", CA:"Kanada", MX:"Meksika", BR:"Brezilya", AR:"Arjantin", CO:"Kolombiya", JP:"Japonya", KR:"Güney Kore", AU:"Avustralya", NZ:"Yeni Zelanda",
    ES:"İspanya", ESP:"İspanya", DE:"Almanya", GER:"Almanya", IT:"İtalya", ITA:"İtalya",
    FR:"Fransa", FRA:"Fransa", NL:"Hollanda", NED:"Hollanda", PT:"Portekiz", POR:"Portekiz",
    BE:"Belçika", BEL:"Belçika", BR:"Brezilya", BRA:"Brezilya", AR:"Arjantin", ARG:"Arjantin",
    DK:"Danimarka", DEN:"Danimarka", NO:"Norveç", NOR:"Norveç", SE:"İsveç", SWE:"İsveç",
    FI:"Finlandiya", FIN:"Finlandiya", PL:"Polonya", POL:"Polonya", CZ:"Çekya", CZE:"Çekya",
    GR:"Yunanistan", GRE:"Yunanistan", RU:"Rusya", RUS:"Rusya", UA:"Ukrayna", UKR:"Ukrayna"
  };
  const iconCode = String(competition.cid || "").toUpperCase();
  const iconFile = String(competition.ic || "").split("/").pop().replace(/\.png(?:\?.*)?$/i, "").toUpperCase();
  const flagCodes = {
    INT:"Uluslararası", MK:"Kuzey Makedonya", UG:"Uganda", BY:"Belarus",
    WAL:"Galler", GB:"İngiltere", UY:"Uruguay", BG:"Bulgaristan",
    AL:"Arnavutluk", AM:"Ermenistan", AZ:"Azerbaycan", BA:"Bosna-Hersek",
    CY:"Kıbrıs", EE:"Estonya", GE:"Gürcistan", IL:"İsrail", IS:"İzlanda",
    KZ:"Kazakistan", LT:"Litvanya", LU:"Lüksemburg", LV:"Letonya",
    MD:"Moldova", ME:"Karadağ", MT:"Malta", RS:"Sırbistan",
    SI:"Slovenya", SK:"Slovakya", XK:"Kosova", ZA:"Güney Afrika",
    NG:"Nijerya", GH:"Gana", KE:"Kenya", MA:"Fas", EG:"Mısır",
    TN:"Tunus", DZ:"Cezayir", CI:"Fildişi Sahili", CM:"Kamerun",
    CL:"Şili", CO:"Kolombiya", EC:"Ekvador", PE:"Peru", PY:"Paraguay",
    VE:"Venezuela", JP:"Japonya", KR:"Güney Kore", CN:"Çin",
    TH:"Tayland", VN:"Vietnam", ID:"Endonezya", IN:"Hindistan",
    SA:"Suudi Arabistan", AE:"BAE", QA:"Katar", AU:"Avustralya",
    NZ:"Yeni Zelanda", CA:"Kanada", US:"ABD", MX:"Meksika"
  };
  // Bayrak dosyası yarışmanın ülkesini daha iyi ayırt eder; INT cid altında
  // ülke bazlı organizasyonlar (ör. MK) bulunabildiği için önce onu kullan.
  if (flagCodes[iconFile]) return flagCodes[iconFile];
  if (flagCodes[iconCode]) return flagCodes[iconCode];
  if (codes[competitionCode]) return codes[competitionCode];
  const queue = [{ value: competition, depth: 0 }];
  while (queue.length) {
    const current = queue.shift();
    if (!current.value || typeof current.value !== "object" || current.depth > 3) continue;
    for (const [key, value] of Object.entries(current.value)) {
      if (/country|nation|region/i.test(key)) {
        const raw = typeof value === "object" && value
          ? (value.name || value.n || value.title || value.code)
          : value;
        if (typeof raw === "string" && raw.trim() && !/^\\d+$/.test(raw.trim())) {
          const candidate = raw.trim();
          if (codes[candidate.toUpperCase()]) return codes[candidate.toUpperCase()];
          if (!/^[a-z]{2,3}$/i.test(candidate)) return names[candidate.toLowerCase()] || candidate;
        }
      }
      if (value && typeof value === "object") queue.push({ value, depth: current.depth + 1 });
    }
  }
  return null;
}
function slug(value) {
  return normalize(value).slice(0, 48) || "unknown";
}
function hasExistingOddsForMatch(rows, match, kickoff, provider = "iddaa") {
  return (rows || []).some(row => {
    const markets = (row.bookmakers || []).flatMap(book => book.markets || []);
    const hasSelections = markets.some(market => (market.outcomes || []).length > 0);
    const rowKickoff = Date.parse(row.kickoff || "");
    return row.sourceProvider === provider && hasSelections &&
      normalize(row.home) === normalize(match.home) &&
      normalize(row.away) === normalize(match.away) &&
      Number.isFinite(rowKickoff) &&
      Math.abs(rowKickoff - kickoff) < 4 * 60 * 60 * 1000;
  });
}

function marketKey(name, type, subtype) {
  const n = String(name || "").toLocaleLowerCase("tr");
  if (/maç sonucu|mac sonucu|maç sonucu 1x2/.test(n)) return "h2h_3_way";
  if (/çifte şans|cifte sans/.test(n)) return "double_chance";
  if (/beraberlikte iade|beraberlikte bahis yok|draw no bet/.test(n)) return "draw_no_bet";
  if (/karşılıklı gol|karsilikli gol|iki takım da gol/.test(n)) return "btts";
  if (/ilk yarı.*(alt|üst)|ilk yarı toplam gol/.test(n)) return "alternate_totals_h1";
  if (/ikinci yarı.*(alt|üst)|2\. yarı toplam gol/.test(n)) return "alternate_totals_h2";
  if (/toplam gol|gol altı\/üstü|gol alti\/ustu|altı\/üstü/.test(n) && !/korner|kart/.test(n)) return "alternate_totals";
  if (/korner/.test(n) && /alt|üst|toplam/.test(n)) return "alternate_totals_corners";
  if (/kart/.test(n)) return "iddaa_cards_" + type + "_" + subtype;
  if (/doğru skor|dogru skor/.test(n)) return "iddaa_correct_score_" + type + "_" + subtype;
  if (/handikap/.test(n)) return "iddaa_handicap_" + type + "_" + subtype;
  // Farklı bahis başlıkları aynı type/subtype değerini paylaşabilir.
  // Pazar adını anahtara dahil ederek seçeneklerin birleşip kaybolmasını önle.
  return "iddaa_market_" + slug(n);
}
function marketCategoryName(config, line) {
  let name = String(config?.n || "").replace(/\{0\}/g, line == null ? "" : String(line)).replace(/\{h\}/g, line == null ? "" : String(line)).trim();
  return name || "İddaa Bahis " + (config?.mst || "Pazar");
}
function clearProviderFailures(odds, sourceProvider) {
  if (!Array.isArray(odds.failures)) odds.failures = [];
  odds.failures = odds.failures.filter(row => row.sourceProvider !== sourceProvider);
  return odds.failures;
}
function recordProviderFailure(odds, sourceProvider, failure) {
  if (!Array.isArray(odds.failures)) odds.failures = [];
  const row = { ...failure, sourceProvider };
  odds.failures.push(row);
  return row;
}
function mapOutcome(name, key, home, away) {
  const value = String(name || "").trim();
  if (key === "h2h_3_way") {
    if (value === "1") return home;
    if (value === "0" || value.toLocaleLowerCase("tr") === "x") return "Beraberlik";
    if (value === "2") return away;
  }
  if (key === "double_chance") {
    return ({ "1X":"1X", "1/0":"1X", "X1":"1X", "12":"12", "1/2":"12", "2X":"X2", "0/2":"X2", "X2":"X2" })[value.toUpperCase()] || value;
  }
  if (/^(Evet|Hayır)$/i.test(value)) return value.toLocaleLowerCase("tr") === "evet" ? "Var" : "Yok";
  return value;
}

async function main() {
  const [eventFeed, configData, competitions] = await Promise.all([
    getJSON(BASE + "/events?st=1&type=0&version=0"),
    getJSON(BASE + "/get_market_config"),
    getJSON(BASE + "/competitions")
  ]);
  const events = Array.isArray(eventFeed?.events)
    ? eventFeed.events
    : Array.isArray(eventFeed) ? eventFeed : [];
  const marketConfigs = configData?.m || {};
  const competitionMap = new Map((Array.isArray(competitions) ? competitions : []).map(item => [Number(item.i), item]));
  const latest = read(LATEST_PATH, { matches: [] });
  const odds = read(ODDS_PATH, { results: [], failures: [] });
  // A successful run replaces stale IDDAA failures; fresh per-event failures are re-added below.
  clearProviderFailures(odds, "iddaa");
  const matches = Array.isArray(latest.matches) ? latest.matches : [];
  odds.results = (odds.results || []).filter(row => String(row.sourceProvider || "").toLowerCase() !== "bsd");
  odds.failures = (odds.failures || []).filter(row => String(row.sourceProvider || "").toLowerCase() !== "bsd");
  const resultMap = new Map((odds.results || []).map(row => [row.sourceProvider + "|" + row.eventId, row]));
  const now = Date.now();
  const cutoff = now + 7 * 24 * 60 * 60 * 1000;
  let footballEvents = 0, matchedEvents = 0, addedFixtures = 0, marketCount = 0, outcomeCount = 0;
  const metadataDiagnostics = [];

  for (const event of events) {
    if (Number(event.sid) !== 1 || event.il === true || !event.hn || !event.an) continue;
    const kickoffMs = Number(event.d) * 1000;
    if (!Number.isFinite(kickoffMs) || kickoffMs < now - 4 * 60 * 60 * 1000 || kickoffMs > cutoff) continue;
    footballEvents++;
    const homeKey = normalize(event.hn), awayKey = normalize(event.an);
    let match = matches.find(item =>
      normalize(item.home) === homeKey &&
      normalize(item.away) === awayKey &&
      Math.abs(Date.parse(item.date) - kickoffMs) < 4 * 60 * 60 * 1000
    );
    const competition = competitionMap.get(Number(event.ci));
    const eventCountry = countryOfCompetition(competition);
    const eventLeagueName = competition?.n || competition?.sn || null;
    if (!eventCountry && metadataDiagnostics.length < 12) {
      metadataDiagnostics.push({
        eventId: event.i,
        competitionId: event.ci,
        home: event.hn,
        away: event.an,
        competition,
        eventKeys: Object.keys(event)
      });
    }
    if (!match) {
      const leagueName = eventLeagueName || "Lig adı doğrulanıyor";
      const country = eventCountry;
      match = {
        id: "iddaa-" + event.i,
        eventId: String(event.i),
        iddaaEventId: String(event.i),
        sourceProvider: "iddaa",
        league: country ? country + " · " + leagueName : leagueName,
        leagueName: competition?.n || competition?.sn || null,
        ...(country ? { country } : {}),
        leagueSlug: "iddaa-" + (event.ci || slug(leagueName)),
        home: event.hn,
        away: event.an,
        date: new Date(kickoffMs).toISOString(),
        status: "Scheduled",
        completed: false,
        homeScore: null,
        awayScore: null,
        winner: null,
        markets: []
      };
      matches.push(match);
      addedFixtures++;
    } else {
      match.iddaaEventId = String(event.i);
      const resolvedCountry = eventCountry;
      if (!match.country && resolvedCountry) match.country = resolvedCountry;
      if (!match.leagueName && eventLeagueName) {
        match.leagueName = eventLeagueName;
      }
    }
    const eventId = String(event.i);
    const previous = resultMap.get("iddaa|" + eventId);
    const hasStoredMarkets = Boolean(previous?.bookmakers?.some(book => (book.markets || []).some(market => (market.outcomes || []).length)));
    if (hasStoredMarkets || hasExistingOddsForMatch(odds.results, match, kickoffMs, "iddaa")) continue;
    matchedEvents++;

    let eventMarkets = event.m || [];
    try {
      const detail = await getJSON(BASE + "/event/" + encodeURIComponent(event.i));
      if (Array.isArray(detail?.m)) eventMarkets = detail.m;
    } catch (error) {
      recordProviderFailure(odds, "iddaa", {
        eventId,
        match: event.hn + " - " + event.an,
        attemptedAt: new Date().toISOString(),
        error: error.message,
        fallbackUsed: eventMarkets.length > 0
      });
      console.log("iddaa detay pazarı alınamadı:", event.hn, "-", event.an, error.message);
    }
    const markets = [];
    for (const market of eventMarkets) {
      if (market.s === 0 || !Array.isArray(market.o) || !market.o.length) continue;
      const cfg = marketConfigs[market.t + "_" + market.st] || marketConfigs[market.st + "_" + market.t] || null;
      const name = marketCategoryName(cfg, market.sov);
      const key = marketKey(name, market.t, market.st);
      const pointNumber = market.sov == null || market.sov === "" ? null : Number(String(market.sov).replace(",", "."));
      const point = Number.isFinite(pointNumber) ? pointNumber : null;
      const outcomes = market.o.map(outcome => ({
        sourceProvider: "iddaa",
        providerSelectionId: outcome.i ?? outcome.id ?? outcome.oi ?? null,
        name: mapOutcome(outcome.n, key, match.home, match.away),
        price: Number(outcome.odd) > 1 ? Number(outcome.odd) : null,
        point,
        description: null,
        sourceBookmakerCount: 1,
        updatedAt: new Date().toISOString()
      })).filter(outcome => outcome.name);
      if (!outcomes.length) continue;
      markets.push({
        sourceProvider: "iddaa",
        period: market.period ?? market.periodName ?? market.period_name ?? null,
        providerMarketId: market.i != null ? String(market.i) : market.id != null ? String(market.id) :
          (market.t != null || market.st != null) ? [market.t, market.st].filter(value => value != null).join("_") : null,
        providerMarketType: String(market.t ?? ""),
        providerMarketSubType: String(market.st ?? ""),
        key,
        name,
        point,
        updatedAt: new Date().toISOString(),
        outcomes
      });
      marketCount++;
      outcomeCount += outcomes.length;
    }
    if (!markets.length) continue;
    resultMap.set("iddaa|" + eventId, {
      sourceProvider: "iddaa",
      league: match.leagueSlug,
      competition: competition?.n || competition?.sn || match.league,
      match: match.home + " - " + match.away,
      home: match.home,
      away: match.away,
      eventId,
      kickoff: match.date,
      updatedAt: new Date().toISOString(),
      checkedAt: new Date().toISOString(),
      bookmakerCount: 1,
      requestedMarkets: [...new Set(markets.map(item => item.key))],
      returnedMarkets: [...new Set(markets.map(item => item.key))],
      bookmakers: [{ name: "iddaa.com", key: "iddaa", updatedAt: new Date().toISOString(), markets }]
    });
  }

  latest.matches = matches;
  latest.updatedAt = latest.updatedAt || new Date().toISOString();
  odds.updatedAt = new Date().toISOString();
  odds.source = "Nesine + iddaa.com + The Odds API";
  odds.results = [...resultMap.values()];
  odds.iddaa = { fetchedAt: new Date().toISOString(), footballEvents, matchedEvents, addedFixtures, markets: marketCount, outcomes: outcomeCount };
  fs.writeFileSync(LATEST_PATH, JSON.stringify(latest, null, 2) + "\n");
  fs.writeFileSync(ODDS_PATH, JSON.stringify(odds, null, 2) + "\n");
  console.log("IDDAA FUTBOL VERİSİ TAMAMLANDI");
  console.log("Futbol etkinliği (7 gün):", footballEvents);
  console.log("Eşleşen/eklenen maç:", matchedEvents, "/", addedFixtures);
  console.log("Pazar:", marketCount, "seçenek:", outcomeCount);
  console.log("iddaa oranı bulunan maç:", [...resultMap.values()].filter(row => row.sourceProvider === "iddaa").length);
  if (metadataDiagnostics.length) console.log("IDDAA ÜLKE/LİG ALANI TEŞHİS ÖRNEKLERİ:", JSON.stringify(metadataDiagnostics, null, 2));
}
if (require.main === module) main().catch(error => { console.error(error); process.exit(1); });
module.exports = { normalize, marketKey, mapOutcome, countryOfCompetition, clearProviderFailures, recordProviderFailure };
