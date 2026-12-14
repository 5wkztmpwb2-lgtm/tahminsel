"use strict";

const NESINE_RESULT_RETENTION_DAYS = 7;

const fs = require("node:fs");
const path = require("node:path");
const { canonicalLeagueSlug } = require("./mackolik-fixtures.js");

const ROOT = path.join(__dirname, "..", "data");
const LATEST_PATH = path.join(ROOT, "latest.json");
const ODDS_PATH = path.join(ROOT, "market-odds.json");
const URL = "https://bulten.nesine.com/api/bulten/getprebultenfull";
const HEADERS = {
  Accept: "application/json, text/plain, */*",
  Origin: "https://www.nesine.com",
  Referer: "https://www.nesine.com/iddaa/futbol",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
};

function read(file, fallback) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
}
function normalize(value) {
  const name = String(value || "").toLocaleLowerCase("tr")
    .replace(/[ø]/g, "o").replace(/[æ]/g, "ae").replace(/[å]/g, "aa").replace(/[ä]/g, "a").replace(/[ö]/g, "o").replace(/[ð]/g, "d").replace(/[þ]/g, "th").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i").replace(/[^a-z0-9]/g, "");
  return ({ besiktasjk: "besiktas", besiktasjkfootballclub: "besiktas" })[name] || name;
}
function findExistingFixture(matches, event, eventCountry, eventLeagueName, kickoff) {
  if (!Number.isFinite(kickoff)) return null;
  const incoming = {
    home: String(event?.HN || ""),
    away: String(event?.AN || ""),
    country: String(eventCountry || ""),
    leagueName: String(eventLeagueName || ""),
    leagueSlug: "nesine-" + normalize(eventCountry || "unresolved") + "-" + normalize(eventLeagueName || "unresolved").slice(0, 30),
    date: new Date(kickoff).toISOString()
  };
  const incomingLeague = canonicalLeagueSlug(incoming);
  if (!incomingLeague || !incoming.home || !incoming.away) return null;
  const candidates = (Array.isArray(matches) ? matches : []).filter(item => {
    const existingLeague = canonicalLeagueSlug(item);
    const existingKickoff = Date.parse(item?.date || item?.kickoff || "");
    return existingLeague === incomingLeague &&
      normalize(item?.home) === normalize(incoming.home) &&
      normalize(item?.away) === normalize(incoming.away) &&
      Number.isFinite(existingKickoff) &&
      Math.abs(existingKickoff - kickoff) <= 5 * 60 * 1000;
  });
  return candidates.length === 1 ? candidates[0] : null;
}
function kickoffOf(event) {
  const timestamp = Number(event.ESD || event.ED);
  if (Number.isFinite(timestamp) && timestamp > 1000000000000) return timestamp;
  if (Number.isFinite(timestamp) && timestamp > 1000000000) return timestamp * 1000;
  const date = String(event.D || "").trim();
  const time = String(event.T || "00:00").trim();
  const match = date.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (match) return Date.parse(match[3] + "-" + match[2] + "-" + match[1] + "T" + time + ":00+03:00");
  return NaN;
}
function countryOf(event) {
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
    TR:"Türkiye", TUR:"Türkiye", ENG:"İngiltere", GB:"İngiltere", GBR:"İngiltere",
    ES:"İspanya", ESP:"İspanya", DE:"Almanya", GER:"Almanya", IT:"İtalya", ITA:"İtalya",
    FR:"Fransa", FRA:"Fransa", NL:"Hollanda", NED:"Hollanda", PT:"Portekiz", POR:"Portekiz",
    BE:"Belçika", BEL:"Belçika", BR:"Brezilya", BRA:"Brezilya", AR:"Arjantin", ARG:"Arjantin",
    CN:"Çin", CHN:"Çin", US:"ABD", USA:"ABD", SC:"İskoçya", SCO:"İskoçya",
    DK:"Danimarka", DEN:"Danimarka", NO:"Norveç", NOR:"Norveç", SE:"İsveç", SWE:"İsveç",
    FI:"Finlandiya", FIN:"Finlandiya", AT:"Avusturya", AUT:"Avusturya", CH:"İsviçre", SUI:"İsviçre",
    PL:"Polonya", POL:"Polonya", CZ:"Çekya", CZE:"Çekya", HU:"Macaristan", HUN:"Macaristan",
    UA:"Ukrayna", UKR:"Ukrayna", SA:"Suudi Arabistan", KSA:"Suudi Arabistan",
    JP:"Japonya", JPN:"Japonya", KR:"Güney Kore", KOR:"Güney Kore", AU:"Avustralya", AUS:"Avustralya",
    MX:"Meksika", MEX:"Meksika", CA:"Kanada", CAN:"Kanada", GR:"Yunanistan", GRE:"Yunanistan",
    IE:"İrlanda", IRL:"İrlanda", RU:"Rusya", RUS:"Rusya", RO:"Romanya", ROU:"Romanya",
    HR:"Hırvatistan", CRO:"Hırvatistan", RS:"Sırbistan", SRB:"Sırbistan", EC:"Ekvador", ECU:"Ekvador", BO:"Bolivya", KW:"Kuveyt", QA:"Katar", JM:"Jamaika", AE:"BAE", MK:"Kuzey Makedonya", AL:"Arnavutluk", BA:"Bosna-Hersek", BG:"Bulgaristan", SI:"Slovenya", SK:"Slovakya", CY:"Kıbrıs", IS:"İzlanda", EE:"Estonya", LV:"Letonya", LT:"Litvanya", GE:"Gürcistan", AM:"Ermenistan", AZ:"Azerbaycan", IL:"İsrail", MA:"Fas", DZ:"Cezayir", EG:"Mısır", ZA:"Güney Afrika", IN:"Hindistan", IR:"İran", CL:"Şili", PE:"Peru", UY:"Uruguay", PY:"Paraguay", GH:"Gana", NG:"Nijerya", JP:"Japonya", KR:"Güney Kore", ID:"Endonezya", VN:"Vietnam", TH:"Tayland"
  };
  const direct = [
    event.COUNTRYNAME, event.COUNTRY_NAME, event.COUNTRY,
    event.CN, event.CC, event.COUNTRYCODE, event.COUNTRY_CODE, event.COUNTRYTITLE, event.COUNTRY_TITLE,
    event.COUNTRYDESC, event.COUNTRY_DESC, event.NATION, event.CC
  ];
  for (const raw of direct) {
    if (typeof raw !== "string" || !raw.trim() || /^\d+$/.test(raw.trim())) continue;
    const value = raw.trim();
    const mapped = codes[value.toUpperCase()];
    if (mapped) return mapped;
    if (/^[a-z]{2,3}$/i.test(value)) continue;
    return value;
  }
  const queue = [{ value: event, depth: 0 }];
  while (queue.length) {
    const current = queue.shift();
    if (!current.value || typeof current.value !== "object" || current.depth > 3) continue;
    for (const [key, value] of Object.entries(current.value)) {
      if (/country|nation|region/i.test(key)) {
        const candidate = value && typeof value === "object"
          ? (value.name || value.n || value.title || value.code)
          : value;
        if (typeof candidate === "string" && candidate.trim() && !/^\d+$/.test(candidate.trim())) {
          const raw = candidate.trim();
          const mapped = codes[raw.toUpperCase()];
          if (mapped) return mapped;
          if (!/^[a-z]{2,3}$/i.test(raw)) return names[raw.toLowerCase()] || raw;
        }
      }
      if (value && typeof value === "object") queue.push({ value, depth: current.depth + 1 });
    }
  }
  return null;
}
function countryFromLeagueName(value) {
  const name = normalize(value);
  const countries = {
    northmacedonia: "Kuzey Makedonya", kuzeymakedonya: "Kuzey Makedonya",
    saudiarabia: "Suudi Arabistan", suudiarabistan: "Suudi Arabistan",
    southkorea: "Güney Kore", guneykore: "Güney Kore",
    unitedstates: "ABD", unitedstatesofamerica: "ABD", usa: "ABD",
    unitedkingdom: "İngiltere", england: "İngiltere", ingiltere: "İngiltere",
    scotland: "İskoçya", iskocya: "İskoçya", wales: "Galler", galler: "Galler",
    ukraine: "Ukrayna", ukrayna: "Ukrayna", turkey: "Türkiye", turkiye: "Türkiye",
    spain: "İspanya", ispanya: "İspanya", germany: "Almanya", almanya: "Almanya",
    italy: "İtalya", italya: "İtalya", france: "Fransa", fransa: "Fransa",
    netherlands: "Hollanda", hollanda: "Hollanda", portugal: "Portekiz", portekiz: "Portekiz",
    belgium: "Belçika", belcika: "Belçika", denmark: "Danimarka", danimarka: "Danimarka",
    norway: "Norveç", norvec: "Norveç", sweden: "İsveç", isvec: "İsveç",
    finland: "Finlandiya", finlandiya: "Finlandiya", brazil: "Brezilya", brezilya: "Brezilya",
    argentina: "Arjantin", arjantin: "Arjantin", china: "Çin", cin: "Çin",
    japan: "Japonya", japonya: "Japonya", australia: "Avustralya", avustralya: "Avustralya",
    mexico: "Meksika", meksika: "Meksika", canada: "Kanada", kanada: "Kanada",
    poland: "Polonya", polonya: "Polonya", romania: "Romanya", romanya: "Romanya",
    croatia: "Hırvatistan", hirvatistan: "Hırvatistan", serbia: "Sırbistan", sirbistan: "Sırbistan",
    algeria: "Cezayir", cezayir: "Cezayir", morocco: "Fas", fas: "Fas",
    egypt: "Mısır", misir: "Mısır", uganda: "Uganda", belarus: "Belarus",
    uruguay: "Uruguay", bulgaria: "Bulgaristan", bulgaristan: "Bulgaristan",
    jamaica: "Jamaika", jamaika: "Jamaika", kuwait: "Kuveyt", kuveyt: "Kuveyt",
    northernireland: "Kuzey İrlanda", kuzeyirlanda: "Kuzey İrlanda",
    colombia: "Kolombiya", kolombiya: "Kolombiya", bolivia: "Bolivya", bolivya: "Bolivya",
    zambia: "Zambiya", zambiya: "Zambiya", unitedarabemirates: "BAE", uae: "BAE", bae: "BAE",
    qatar: "Katar", katar: "Katar", international: "Uluslararası", worldcup: "Uluslararası", fifa: "Uluslararası", afrikacaf: "Uluslararası",
    uefa: "Uluslararası", afc: "Uluslararası", caf: "Uluslararası",
    ecuador: "Ekvador", ekvador: "Ekvador", jamaica: "Jamaika", jamaika: "Jamaika",
    iran: "İran", endonezya: "Endonezya", indonesia: "Endonezya",
    kuwait: "Kuveyt", kuveyt: "Kuveyt", georgia: "Gürcistan", gurcistan: "Gürcistan",
    northernireland: "Kuzey İrlanda", kuzeyirlanda: "Kuzey İrlanda",
    colombia: "Kolombiya", kolombiya: "Kolombiya", bolivia: "Bolivya", bolivya: "Bolivya",
    zambia: "Zambiya", zambiya: "Zambiya",
    bosniaandherzegovina: "Bosna-Hersek", bosnahersek: "Bosna-Hersek",
    chile: "Şili", sili: "Şili", guatemala: "Guatemala", costarica: "Kosta Rika"
  };
  for (const [prefix, country] of Object.entries(countries)) {
    if (name === prefix || name.startsWith(prefix)) return country;
  }
  if (/worldcup|dunyakup|kadinlar.*kup|women.*worldcup|fifa.*qualif/.test(name)) return "Uluslararası";
  return null;
}

function countryFromTeams(home, away) {
  const teams = normalize(String(home || "") + " " + String(away || ""));
  if (/cartagines|alajuelense|saprissa|herediano|guanacasteca|municipalliberia/.test(teams)) return "Kosta Rika";
  if (/guastatoya|xelaju|deportivomixco|antiguagfc|comunicaciones|cobanimperial/.test(teams)) return "Guatemala";
  return null;
}

function leagueNameOf(event, leagueCatalog) {
  const direct = [
    event.LN, event.LEAGUE, event.LE, event.COMPETITIONNAME,
    event.COMPETITION_NAME, event.TOURNAMENTNAME, event.TOURNAMENT_NAME,
    event.GROUPNAME, event.GN, event.LT, event.N
  ];
  for (const raw of direct) {
    if (typeof raw === "string" && raw.trim() &&
        !/^\d+$/.test(raw.trim()) &&
        !/^(nesine futbol|futbol)$/i.test(raw.trim())) return raw.trim();
  }
  const queue = [{ value: event, depth: 0 }];
  while (queue.length) {
    const current = queue.shift();
    if (!current.value || typeof current.value !== "object" || current.depth > 3) continue;
    for (const [key, value] of Object.entries(current.value)) {
      if (/league|competition|tournament|championship|division/i.test(key) &&
          typeof value === "string" && value.trim() && !/^\d+$/.test(value.trim())) return value.trim();
      if (value && typeof value === "object") queue.push({ value, depth: current.depth + 1 });
    }
  }
  const catalogEntry = leagueCatalog?.get?.(String(event.LC));
  if (catalogEntry) {
    for (const raw of [catalogEntry.N, catalogEntry.NAME, catalogEntry.LEAGUENAME]) {
      if (typeof raw === "string" && raw.trim() && !Number.isFinite(Number(raw.trim()))) return raw.trim();
    }
  }
  return null;
}
function hasExistingOddsForMatch(rows, match, kickoff, provider = "Nesine") {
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

function marketKey(market, index) {
  const code = market.MST ?? market.MTID ?? market.MT ?? market.NO ?? market.ID ?? index;
  return "nesine_market_" + String(code).replace(/[^a-zA-Z0-9_-]/g, "_");
}
function buildMarketGroupIndex(filterData) {
  const index = new Map();
  const queue = [filterData];
  const visited = new Set();
  while (queue.length) {
    const current = queue.shift();
    if (!current || typeof current !== "object" || visited.has(current)) continue;
    visited.add(current);
    if (Array.isArray(current)) {
      queue.push(...current);
      continue;
    }
    if (Array.isArray(current.outcomeGroups)) {
      for (const group of current.outcomeGroups) {
        if (!group || typeof group !== "object") continue;
        const identifiers = [
          group.key, group.id, group.ID, group.MST, group.marketId,
          group.marketID, group.outcomeGroupId, group.outcomeGroupID,
          group.code, group.value
        ];
        for (const identifier of identifiers) {
          if (identifier !== undefined && identifier !== null && String(identifier).trim()) {
            index.set(String(identifier), group);
          }
        }
      }
    }
    for (const value of Object.values(current)) {
      if (value && typeof value === "object") queue.push(value);
    }
  }
  return index;
}

function cleanMarketName(value) {
  return String(value || "")
    .replace(/\s*\(\{\{\s*SOV\s*\}\}\)\s*/gi, "")
    .replace(/\{\{\s*SOV\s*\}\}/gi, "")
    .trim();
}

function marketGroupName(group) {
  for (const value of [group?.ctitle, group?.title, group?.name, group?.marketName, group?.label]) {
    const name = cleanMarketName(value);
    if (name) return name;
  }
  return null;
}

function isGenericMarketName(value) {
  const key = normalize(value);
  return /^(?:nesine)?pazari?[0-9]+$|^market[0-9]+$/.test(key);
}

function fallbackMarketName(marketId) {
  const id = String(marketId ?? "");
  const names = {
    "3": "Çifte Şans",
    "92": "Çifte Şans",
    "60": "İlk Yarı Gol",
    "86": "Maç Sonu Doğru Skor",
    "100": "Maç Handikapı",
    "101": "Toplam Gol",
    "603": "Ev Sahibi Gol",
    "604": "Deplasman Gol",
    "717": "İlk Yarı Doğru Skor",
    "792": "Oyuncu Bahisleri",
    "794": "Oyuncu Bahisleri",
    "797": "Oyuncu Bahisleri",
    "798": "Oyuncu Bahisleri",
    "799": "Oyuncu Bahisleri",
    "830": "Maç Özel Bahisleri",
    "855": "Oyuncu Bahisleri",
    "858": "Oyuncu Bahisleri",
    "859": "Oyuncu Bahisleri",
    "890": "Oyuncu Bahisleri",
    "937": "Kombine İstatistik Bahisleri",
    "942": "Oyuncu Bahisleri"
  };
  return names[id] || null;
}

function marketNameOf(market, group, fallbackId) {
  const direct = cleanMarketName(market?.MN);
  const groupName = marketGroupName(group);
  const fallbackName = fallbackMarketName(fallbackId);
  const generic = isGenericMarketName(direct);
  if (generic && groupName) return groupName;
  if (generic && fallbackName) return fallbackName;
  if (generic) return direct;
  return direct || groupName || fallbackName || ("Nesine Pazarı " + fallbackId);
}

function buildObservedMarketNameIndex(events, marketGroups) {
  const names = new Map();
  const conflicts = new Set();
  for (const event of events || []) {
    const markets = Array.isArray(event?.MA) ? event.MA : Array.isArray(event?.MSA) ? event.MSA : [];
    for (const market of markets) {
      const id = market?.MST ?? market?.NO;
      if (id === undefined || id === null) continue;
      const group = resolveMarketGroup(market, marketGroups);
      const name = marketNameOf(market, group, id);
      if (!name || isGenericMarketName(name)) continue;
      const key = String(id);
      if (names.has(key) && names.get(key) !== name) {
        names.delete(key);
        conflicts.add(key);
      } else if (!conflicts.has(key)) {
        names.set(key, name);
      }
    }
  }
  return names;
}

function backfillStoredMarketNames(rows, marketGroups, observedNames = new Map()) {
  let updated = 0;
  for (const row of rows || []) {
    for (const book of row.bookmakers || []) {
      for (const market of book.markets || []) {
        const match = String(market.key || "").match(/^nesine_market_(.+)$/);
        if (!match) continue;
        const group = marketGroups.get(match[1]);
        const name = cleanMarketName(observedNames.get(match[1]) || fallbackMarketName(match[1]) || marketGroupName(group));
        const currentName = cleanMarketName(market.name);
        if (name && (!market.name || isGenericMarketName(market.name) || currentName !== market.name)) {
          market.name = name;
          updated++;
        }
      }
    }
  }
  return updated;
}

function resolveMarketGroup(market, marketGroups) {
  const identifiers = [
    market?.MST, market?.MTID, market?.MT, market?.MSTID, market?.GROUPID,
    market?.GROUP_ID, market?.MKTID, market?.NO, market?.ID,
    market?.MARKETID, market?.MARKET_ID, market?.OGID, market?.OUTCOMEGROUPID,
    market?.OUTCOME_GROUP_ID
  ];
  for (const identifier of identifiers) {
    if (identifier !== undefined && identifier !== null && marketGroups.has(String(identifier))) {
      return marketGroups.get(String(identifier));
    }
  }
  return null;
}

function buildMarkets(event, marketGroups) {
  const source = Array.isArray(event.MA) && event.MA.length
    ? event.MA
    : Array.isArray(event.MSA) ? event.MSA : [];
  const markets = [];
  for (let index = 0; index < source.length; index++) {
    const market = source[index];
    const selections = Array.isArray(market.OCA) ? market.OCA : [];
    if (!selections.length) continue;
    const group = resolveMarketGroup(market, marketGroups);
    const masks = Array.isArray(group?.outcomeMasks) ? group.outcomeMasks : [];
    const maskMap = new Map(masks.filter(mask => mask.outcomeID != null).map(mask => [String(mask.outcomeID), mask]));
    const lineValue = market.SOV;
    const parsedLine = lineValue == null || lineValue === "" ? null : Number(String(lineValue).replace(",", "."));
    const point = Number.isFinite(parsedLine) ? parsedLine : null;
    const outcomes = selections.map(selection => {
      const rawPrice = Number(selection.O);
      const mask = maskMap.get(String(selection.N));
      return {
        sourceProvider: "Nesine",
        providerSelectionId: selection.N ?? selection.ID ?? selection.OID ?? null,
        name: String(selection.ON ?? mask?.title ?? selection.N ?? "").trim(),
        price: Number.isFinite(rawPrice) && rawPrice > 1 ? rawPrice : null,
        point,
        description: null,
        sourceBookmakerCount: 1,
        updatedAt: new Date().toISOString()
      };
    }).filter(outcome => outcome.name);
    if (!outcomes.length) continue;
    markets.push({
      sourceProvider: "Nesine",
      providerMarketId: String(market.MST ?? market.MTID ?? market.MT ?? market.NO ?? market.ID ?? ""),
      providerMarketGroupId: market.MTID ?? market.MSTID ?? market.GROUPID ?? null,
      key: marketKey(market, index),
      name: marketNameOf(market, group, market.MST ?? market.NO ?? index),
      period: market.PERIOD ?? market.period ?? market.periodName ?? market.period_name ?? null,
      point,
      updatedAt: new Date().toISOString(),
      outcomes
    });
  }
  return markets;
}

function buildNesineOpenFixtures(results, now = Date.now()) {
  const fixtures = new Map();
  for (const row of Array.isArray(results) ? results : []) {
    if (String(row?.sourceProvider || "").toLowerCase() !== "nesine") continue;
    const kickoff = Date.parse(row.kickoff || "");
    if (!Number.isFinite(kickoff) || kickoff < now) continue;
    const home = String(row.home || "").trim();
    const away = String(row.away || "").trim();
    if (!home || !away) continue;
    const hasRealOdds = (row.bookmakers || [])
      .filter(book => String(book.key || book.name || "").toLowerCase() === "nesine")
      .flatMap(book => book.markets || [])
      .some(market => (market.outcomes || []).some(outcome =>
        Number.isFinite(Number(outcome.price)) && Number(outcome.price) > 1
      ));
    if (!hasRealOdds) continue;
    const eventId = String(row.eventId || "");
    const key = eventId || [normalize(home), normalize(away), new Date(kickoff).toISOString().slice(0, 16)].join("|");
    if (fixtures.has(key)) continue;
    fixtures.set(key, {
      eventId: eventId || null,
      league: row.league || "",
      leagueSlug: row.league || "",
      leagueName: row.leagueName || row.competition || row.league || "",
      competition: row.competition || row.leagueName || row.league || "",
      country: row.country || "",
      home,
      away,
      kickoff: new Date(kickoff).toISOString()
    });
  }
  return [...fixtures.values()].sort((a, b) =>
    Date.parse(a.kickoff) - Date.parse(b.kickoff) ||
    a.home.localeCompare(b.home, "tr")
  );
}

async function main() {
  const response = await fetch(URL, { headers: HEADERS, signal: AbortSignal.timeout(45000) });
  const body = await response.text();
  if (!response.ok) throw new Error("Nesine bülten HTTP " + response.status + ": " + body.slice(0, 250));
  const feed = JSON.parse(body);
  const events = Array.isArray(feed?.sg?.EA) ? feed.sg.EA : [];
  const leagueCatalogRows = Array.isArray(feed?.sg?.LA) ? feed.sg.LA : [];
  const leagueCatalog = new Map(leagueCatalogRows.map(item => [String(item.LID), item]));
  const filterResponse = await fetch("https://bulten.nesine.com/api/bulten/GetOutcomeGroupFilters?sportId=1", {
    headers: HEADERS,
    signal: AbortSignal.timeout(30000)
  });
  if (!filterResponse.ok) throw new Error("Nesine pazar sözlüğü HTTP " + filterResponse.status);
  const filterData = await filterResponse.json();
  const marketGroups = buildMarketGroupIndex(filterData);
  const diagnosticIds = new Set(["719", "91", "89", "821", "60", "101", "723"]);
  const diagnosticMarkets = events.flatMap(event =>
    (Array.isArray(event.MA) ? event.MA : Array.isArray(event.MSA) ? event.MSA : [])
      .filter(market => diagnosticIds.has(String(market.MST ?? market.NO ?? "")))
      .slice(0, 2)
      .map(market => ({ home: event.HN, away: event.AN, market }))
  ).slice(0, 12);
  console.log("Nesine ham pazar alanları:", JSON.stringify(diagnosticMarkets));
  console.log("Nesine sözlük grup şeması:", JSON.stringify(
    [...marketGroups.entries()].slice(0, 8).map(([key, group]) => ({
      key, fields: Object.keys(group), title: marketGroupName(group), sample: group
    }))
  ));
  const latest = read(LATEST_PATH, { matches: [] });
  const odds = read(ODDS_PATH, { results: [], failures: [] });
  const matches = Array.isArray(latest.matches) ? latest.matches : [];
  const existingNesine = (odds.results || []).filter(row => row.sourceProvider === "Nesine");
  const observedMarketNames = buildObservedMarketNameIndex(events, marketGroups);
  const repairedStoredMarketNames = backfillStoredMarketNames(existingNesine, marketGroups, observedMarketNames);
  const storedNesineMarketIds = [...new Set(existingNesine.flatMap(row =>
    (row.bookmakers || []).flatMap(book => (book.markets || []).map(market =>
      String(market.key || "").replace(/^nesine_market_/, "")
    ))
  ))];
  const matchedNesineMarketIds = storedNesineMarketIds.filter(id => marketGroups.has(id));
  console.log("Nesine pazar sözlüğü teşhisi:", marketGroups.size, "sözlük grubu |",
    storedNesineMarketIds.length, "mevcut pazar kimliği |",
    matchedNesineMarketIds.length, "eşleşen kimlik");
  if (marketGroups.size && matchedNesineMarketIds.length < storedNesineMarketIds.length) {
    console.log("Sözlük anahtar örnekleri:", JSON.stringify([...marketGroups.keys()].slice(0, 20)));
    console.log("Kayıt pazar kimliği örnekleri:", JSON.stringify(storedNesineMarketIds.slice(0, 40)));
    console.log("Eşleşen pazar kimlikleri:", JSON.stringify(matchedNesineMarketIds));
  }
  const results = (odds.results || []).filter(row => !["Nesine", "BSD"].includes(String(row.sourceProvider || "")));
  const existingNesineIds = new Set(existingNesine.map(row => String(row.eventId || "")));
  const now = Date.now();
  const matched = [];
  let footballEvents = 0, marketCount = 0, outcomeCount = 0, addedFixtures = 0;
  let refreshedExistingNesine = 0;
  const metadataDiagnostics = [];

  for (const event of events) {
    if (Number(event.TYPE) !== 1 || !event.HN || !event.AN) continue;
    const kickoff = kickoffOf(event);
    if (!Number.isFinite(kickoff) || kickoff < now - 4 * 60 * 60 * 1000) continue;
    footballEvents++;
    const leagueCatalogEntry = leagueCatalog.get(String(event.LC));
    const eventLeagueName = leagueNameOf(event, leagueCatalog);
    const rawEventCountry = countryOf(event) ||
      (leagueCatalogEntry ? countryOf(leagueCatalogEntry) : null);
    const eventCountry = /futbol[- ]genel|unknown/i.test(String(rawEventCountry || ""))
      ? countryFromLeagueName(eventLeagueName) || countryFromTeams(event.HN, event.AN)
      : rawEventCountry || countryFromLeagueName(eventLeagueName) || countryFromTeams(event.HN, event.AN);
    if ((!eventCountry || !eventLeagueName) && metadataDiagnostics.length < 12) {
      metadataDiagnostics.push({
        eventId: event.C || event.NID || null,
        home: event.HN,
        away: event.AN,
        keys: Object.keys(event),
        metadata: Object.fromEntries(Object.entries(event).filter(([key]) =>
          /country|nation|region|league|competition|tournament|group|series|class|category/i.test(key) ||
          ["LC", "LE", "BC", "BP", "BS", "NS", "OLE", "BRID"].includes(key)
        )),
        leagueCatalogEntry
      });
    }
    let match = findExistingFixture(matches, event, eventCountry, eventLeagueName, kickoff);
    if (!match) {
      const country = eventCountry;
      const leagueName = eventLeagueName;
      const displayLeague = leagueName || "Lig adı doğrulanıyor";
      match = {
        id: "nesine-" + String(event.C || event.NID),
        eventId: String(event.C || event.NID),
        nesineEventId: String(event.C || event.NID),
        sourceProvider: "Nesine",
        league: country ? country + " · " + displayLeague : displayLeague,
        leagueName: leagueName || null,
        ...(country ? { country } : {}),
        leagueSlug: "nesine-" + normalize(country || "unresolved") + "-" + normalize(leagueName || "unresolved").slice(0, 30),
        home: event.HN,
        away: event.AN,
        date: new Date(kickoff).toISOString(),
        status: "Scheduled",
        completed: false,
        homeScore: null,
        awayScore: null,
        winner: null,
        markets: []
      };
      matches.push(match);
      addedFixtures++;
    }
    match.nesineEventId = String(event.C || event.NID);
    // Metadata her çalışmada güncellenir; mevcut oran bulundu diye ülke/lig
    // eşleştirmesini atlamak, fikstürleri kalıcı "unresolved" bırakıyordu.
    const resolvedCountry = eventCountry;
    const resolvedLeagueName = eventLeagueName;
    if (resolvedCountry) match.country = resolvedCountry;
    if (resolvedLeagueName) match.leagueName = resolvedLeagueName;
    if (match.country || match.leagueName) {
      const displayLeague = match.leagueName || "Lig adı doğrulanıyor";
      match.league = match.country ? match.country + " · " + displayLeague : displayLeague;
      match.leagueSlug = "nesine-" + normalize(match.country || "unresolved") + "-" +
        normalize(match.leagueName || "unresolved").slice(0, 30);
    }
    const storedRow = existingNesine.find(row =>
      String(row.eventId || "") === String(event.C || event.NID)
    );
    if (storedRow) {
      storedRow.league = match.leagueSlug;
      storedRow.competition = match.league;
      storedRow.country = match.country || null;
      storedRow.leagueName = match.leagueName || null;
    }
    const storedHasGenericNames = (storedRow?.bookmakers || []).some(book =>
      (book.markets || []).some(market =>
        isGenericMarketName(market.name || "")
      )
    );
    if (storedRow && !storedHasGenericNames) continue;
    if (!storedRow && (existingNesineIds.has(String(event.C || event.NID)) ||
        hasExistingOddsForMatch(odds.results, match, kickoff, "Nesine"))) continue;
    const markets = buildMarkets(event, marketGroups);
    if (!markets.length) continue;
    marketCount += markets.length;
    outcomeCount += markets.reduce((sum, market) => sum + market.outcomes.length, 0);
    if (storedRow) {
      refreshedExistingNesine++;
      const bookmaker = (storedRow.bookmakers || []).find(book => book.key === "nesine") || storedRow.bookmakers?.[0];
      if (bookmaker) bookmaker.markets = markets;
      storedRow.requestedMarkets = markets.map(market => market.key);
      storedRow.returnedMarkets = markets.map(market => market.key);
      storedRow.updatedAt = new Date().toISOString();
      storedRow.checkedAt = new Date().toISOString();
      continue;
    }
    const record = {
      sourceProvider: "Nesine",
      league: match.leagueSlug || ("nesine-" + normalize(eventCountry || "unresolved") + "-" + normalize(eventLeagueName || "unresolved").slice(0, 30)),
      leagueSlug: match.leagueSlug || ("nesine-" + normalize(eventCountry || "unresolved") + "-" + normalize(eventLeagueName || "unresolved").slice(0, 30)),
      leagueName: match.leagueName || eventLeagueName || null,
      country: match.country || eventCountry || null,
      competition: match.league || ((eventCountry ? eventCountry + " · " : "") + (eventLeagueName || "Lig adı doğrulanıyor")),
      match: match.home + " - " + match.away,
      home: match.home,
      away: match.away,
      eventId: String(event.C || event.NID),
      kickoff: match.date,
      updatedAt: new Date().toISOString(),
      checkedAt: new Date().toISOString(),
      bookmakerCount: 1,
      requestedMarkets: markets.map(market => market.key),
      returnedMarkets: markets.map(market => market.key),
      bookmakers: [{
        name: "Nesine",
        key: "nesine",
        updatedAt: new Date().toISOString(),
        markets
      }]
    };
    results.push(record);
    matched.push(record);
  }

  for (const match of matches) {
    if (match.country === "Diğer" || match.country === null) delete match.country;
  }
  latest.matches = matches;
  latest.updatedAt = latest.updatedAt || new Date().toISOString();
  odds.updatedAt = new Date().toISOString();
  odds.source = "Nesine + iddaa.com + The Odds API";
  // Finished matches are no longer needed for upcoming picks; without pruning this file
  // grows past GitHub's 100 MB limit and the whole data-update workflow fails.
  const retentionCutoff = Date.now() - NESINE_RESULT_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const mergedResults = [...existingNesine, ...results];
  odds.results = mergedResults.filter(row => {
    const kickoffMs = Date.parse(row?.kickoff || "");
    return !Number.isFinite(kickoffMs) || kickoffMs >= retentionCutoff;
  });
  console.log("Saklama süresi dışındaki eski maç oranları temizlendi:", mergedResults.length - odds.results.length);
  const genericNesineMarketNamesRemaining = existingNesine.reduce((total, row) =>
    total + (row.bookmakers || []).reduce((bookTotal, book) =>
      bookTotal + (book.markets || []).filter(market => isGenericMarketName(market.name || "")).length, 0), 0);
  const fallbackMarketNamesApplied = existingNesine.reduce((total, row) =>
    total + (row.bookmakers || []).reduce((bookTotal, book) =>
      bookTotal + (book.markets || []).filter(market => {
        const id = String(market.key || "").replace(/^nesine_market_/, "");
        return Boolean(fallbackMarketName(id)) && market.name === fallbackMarketName(id);
      }).length, 0), 0);
  odds.nesine = {
    fetchedAt: new Date().toISOString(),
    footballEvents,
    matchedEvents: matched.length,
    addedFixtures,
    markets: marketCount,
    outcomes: outcomeCount,
    fallbackMarketNamesApplied,
    genericMarketNamesRemaining: genericNesineMarketNamesRemaining
  };
  fs.writeFileSync(LATEST_PATH, JSON.stringify(latest, null, 2) + "\n");
  fs.writeFileSync(ODDS_PATH, JSON.stringify(odds, null, 2) + "\n");
  const openFixtures = buildNesineOpenFixtures(odds.results);
  fs.writeFileSync(path.join(ROOT, "nesine-open-fixtures.json"), JSON.stringify({version:1,updated_at:new Date().toISOString(),fixtures_count:openFixtures.length,fixtures:openFixtures}, null, 2) + "\n");
  console.log("NESİNE BAHSE AÇIK FİKSTÜRLER:", openFixtures.length);
  const nesineFixtures = matches.filter(match => match.sourceProvider === "Nesine" || match.nesineEventId);
  const missingNesineCountry = nesineFixtures.filter(match => !match.country).length;
  const missingNesineLeague = nesineFixtures.filter(match => !match.leagueName || match.leagueName === "Lig adı doğrulanıyor").length;
  console.log("Nesine ülke/lig metadata:", nesineFixtures.length,
    "fikstür | ülke eksik:", missingNesineCountry,
    "| lig adı eksik:", missingNesineLeague);
  if (missingNesineCountry || missingNesineLeague) {
    console.log("Nesine çözülemeyen metadata örnekleri:", JSON.stringify(
      nesineFixtures.filter(match => !match.country || !match.leagueName)
        .slice(0, 20).map(match => ({
          home: match.home, away: match.away, country: match.country || null,
          league: match.leagueName || match.league || null, leagueSlug: match.leagueSlug
        })), null, 2
    ));
  }
  console.log("NESİNE GERÇEK BÜLTEN VERİSİ TAMAMLANDI");
  console.log("Bültendeki gelecek futbol etkinliği:", footballEvents);
  console.log("Daha önce oranı alınmış maçlar atlandı:", existingNesine.length);
  console.log("Pazar:", marketCount, "seçenek:", outcomeCount);
  console.log("Önceden kaydedilmiş Nesine pazar adları düzeltildi:", repairedStoredMarketNames);
  console.log("Gerçek adı çözülemeyen genel Nesine pazar etiketi:", genericNesineMarketNamesRemaining);
  console.log("ID eşleştirmesiyle adlandırılan Nesine pazarları:", fallbackMarketNamesApplied);
  console.log("Pazar sözlüğüyle yeniden işlenen eski Nesine maçları:", refreshedExistingNesine);
  console.log("Oranlı maç:", matched.length, "yeni fikstür:", addedFixtures);
  if (metadataDiagnostics.length) console.log("NESİNE ÜLKE/LİG ALANI TEŞHİS ÖRNEKLERİ:", JSON.stringify(metadataDiagnostics, null, 2));
  for (const row of matched.slice(0, 12)) {
    const count = row.bookmakers[0].markets.reduce((sum, market) => sum + market.outcomes.length, 0);
    console.log(row.match + " | " + count + " seçenek | " + row.bookmakers[0].markets.length + " pazar | Nesine");
  }
}

if (require.main === module) main().catch(error => {
  console.error("NESİNE VERİ TOPLAMA HATASI:", error.message);
  process.exitCode = 1;
});

module.exports = { normalize, kickoffOf, findExistingFixture, buildMarkets, buildNesineOpenFixtures, countryOf, leagueNameOf, countryFromLeagueName, countryFromTeams, buildMarketGroupIndex, buildObservedMarketNameIndex, marketGroupName, marketNameOf, fallbackMarketName, isGenericMarketName, backfillStoredMarketNames };
