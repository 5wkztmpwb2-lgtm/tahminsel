const fs = require("node:fs");
const path = require("node:path");
const BetRules = require("./bet-market-rules");

const BASE = "https://sports.bzzoiro.com/api/v2";
const API_KEY = process.env.BSD_API_KEY;
const HOURS_AHEAD = 72;
const RETRY_AFTER_MS = 60 * 60 * 1000;
const PARSER_VERSION = 9;

const dataDir = path.join(process.cwd(), "data");
const latestPath = path.join(dataDir, "latest.json");
const oddsPath = path.join(dataDir, "market-odds.json");
const availabilityPath = path.join(dataDir, "market-availability.json");

function read(file, fallback = {}) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
}

function hasExistingOddsForMatch(rows, match, kickoff) {
  return (rows || []).some(row => {
    const markets = (row.bookmakers || []).flatMap(book => book.markets || []);
    const hasSelections = markets.some(market => (market.outcomes || []).length > 0);
    const rowKickoff = Date.parse(row.kickoff || "");
    return hasSelections &&
      languageKey(row.home) === languageKey(match.home) &&
      languageKey(row.away) === languageKey(match.away) &&
      Number.isFinite(rowKickoff) &&
      Math.abs(rowKickoff - kickoff) < 4 * 60 * 60 * 1000;
  });
}

function parseQuota(value) {
  const match = String(value || "").match(/r=(\d+)/);
  return match ? Number(match[1]) : null;
}

async function getJSON(endpoint) {
  const response = await fetch(BASE + endpoint, {
    headers: { Authorization: "Token " + API_KEY, Accept: "application/json" },
    signal: AbortSignal.timeout(25000)
  });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); }
  catch { throw new Error("BSD geçersiz JSON döndürdü (HTTP " + response.status + ")."); }
  const quota = {
    remaining: parseQuota(response.headers.get("RateLimit")),
    policy: response.headers.get("RateLimit-Policy"),
    retryAfter: response.headers.get("Retry-After")
  };
  if (!response.ok) {
    const error = new Error("BSD HTTP " + response.status + ": " + (data.detail || data.error || "İstek başarısız"));
    error.quota = quota;
    throw error;
  }
  return { data, quota };
}

async function getAllPaginatedRows(requestPage, pageSize = 200, maxPages = 100) {
  const rows = [];
  let quota = null;
  for (let pageIndex = 0; pageIndex < maxPages; pageIndex++) {
    const response = await requestPage(pageIndex * pageSize, pageSize);
    quota = response.quota || quota;
    const payload = response.data;
    const page = Array.isArray(payload) ? payload : (payload.results || []);
    rows.push(...page);
    if (Array.isArray(payload) || !payload.next || page.length === 0) {
      return { rows, quota, pages: pageIndex + 1 };
    }
  }
  throw new Error("BSD sayfalama güvenlik sınırını aştı; eksik veri kaydedilmesin diye işlem durduruldu.");
}

function isExpectedPendingFailure(failure) {
  return /BSD henüz bu maç için oran yayımlamadı/i.test(String(failure?.error || ""));
}
function annotateBsdFailure(failure) {
  if (isExpectedPendingFailure(failure)) return { ...failure };
  return { ...failure, sourceProvider: failure?.sourceProvider || "BSD" };
}
function filterBsdFailures(failures) {
  return (Array.isArray(failures) ? failures : []).filter(row =>
    !row?.sourceProvider || String(row.sourceProvider).toLowerCase() === "bsd"
  );
}

function languageKey(value) {
  return String(value || "").trim().toLowerCase()
    .replace(/[ı]/g, "i").replace(/[ø]/g, "o").replace(/[æ]/g, "ae").replace(/[å]/g, "aa").replace(/[ä]/g, "a").replace(/[ö]/g, "o").replace(/[ð]/g, "d").replace(/[þ]/g, "th").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function normalizeOutcome(rawOutcome, key, match, row = {}) {
  const value = languageKey(rawOutcome);
  const compact = value.replace(/\s/g, "");
  const home = ["home", "home win", "1", "local", "casa", "domicile", "heim", "equipo local", "squadra di casa"].includes(value);
  const away = ["away", "away win", "2", "visitor", "visiting", "visitante", "ospite", "trasferta", "auswaerts", "equipo visitante"].includes(value);
  const draw = ["draw", "tie", "x", "0", "empate", "pareggio", "nul", "remis", "unentschieden"].includes(value);

  // Translate common selection words even when the provider market is unknown.
  if (["over", "more than", "mas de", "oltre", "piu di", "piu", "superior", "acima de", "uber", "plus", "above", "sopra"].includes(value)) return "Üst";
  if (["under", "less than", "menos de", "meno di", "sotto", "inferior", "abaixo de", "unter", "minus", "below"].includes(value)) return "Alt";
  if (["yes", "y", "true", "var", "evet", "si", "oui", "ja", "sim", "оба"].includes(value)) return "Var";
  if (["no", "n", "false", "yok", "hayir", "non", "nein", "nao"].includes(value)) return "Yok";
  if (draw && (key.startsWith("h2h_3_way") || key.startsWith("bsd_"))) return "Beraberlik";

  if (["h2h_3_way", "h2h_3_way_h1", "h2h_3_way_h2", "draw_no_bet", "clean_sheet", "win_to_nil"].includes(key)) {
    if (home) return match.home;
    if (away) return match.away;
    if (draw && key.startsWith("h2h_3_way")) return "Beraberlik";
  }
  if (key.startsWith("alternate_totals") || key === "alternate_totals_corners") {
    if (/^(over|more than|mas de|oltre|piu di|superior|acima de|uber|plus|above)$/.test(value)) return "Üst";
    if (/^(under|less than|menos de|meno di|sotto|inferior|abaixo de|unter|minus|below)$/.test(value)) return "Alt";
  }
  if (key.startsWith("btts")) {
    if (["yes", "y", "true", "var", "evet", "si", "oui", "ja", "sim", "оба"].includes(value)) return "Var";
    if (["no", "n", "false", "yok", "hayir", "non", "nein", "nao"].includes(value)) return "Yok";
  }
  if (key === "double_chance") {
    const aliases = {
      "1x": "1X", "home or draw": "1X", "local or draw": "1X", "casa o empate": "1X", "1 o x": "1X",
      "x2": "X2", "draw or away": "X2", "empate o visitante": "X2", "x o 2": "X2",
      "12": "12", "home or away": "12", "local or visitante": "12", "1 o 2": "12"
    };
    return aliases[value] || compact.toUpperCase();
  }
  if (key === "halftime_fulltime") {
    const translate = part => {
      const p = languageKey(part);
      if (["home", "1", "local", "casa", "heim", "domicile"].includes(p)) return "1";
      if (["draw", "x", "0", "tie", "empate", "pareggio", "remis", "nul", "unentschieden"].includes(p)) return "X";
      if (["away", "2", "visitor", "visitante", "ospite", "trasferta", "auswaerts"].includes(p)) return "2";
      return null;
    };
    const parts = String(rawOutcome || "").split(/[\/\-]/).map(translate);
    if (parts.length === 2 && parts.every(Boolean)) return parts.join("/");
  }
  return String(rawOutcome || "").trim();
}

function normalizeMarket(row, match) {
  const raw = languageKey(row.market || row.market_key || row.market_name || "");
  const period = languageKey(row.period || row.time_period || "");
  const combined = raw + " " + period;
  const isFirst = /first|1st|half.?1|h1|primo tempo|primer tiempo|erste halbzeit|premiere mi.?temps|ilk yari|iy\b/.test(combined);
  const isSecond = /second|2nd|half.?2|h2|secondo tempo|zweite halbzeit|deuxieme mi.?temps|ikinci yari|i?y\s*2/.test(combined);
  const suffix = isFirst ? "_h1" : isSecond ? "_h2" : "";
  const lineRaw = row.line ?? row.point ?? row.handicap ?? row.total ?? null;
  let key = null;
  let point = lineRaw == null ? null : Number(lineRaw);

  // Canonicalize common Turkish and English provider market labels before
  // falling back to a source-specific key. Keep unknown markets intact.
  if (/^(1x2|match result|match winner|match_result|1x2 result|risultato finale|esito finale|resultado del partido|spielausgang|mac sonucu|mac sonucu 1x2)$/.test(raw)) key = "h2h_3_way" + suffix;
  else if (/draw.?no.?bet|dnb|empate no apuesta|rembours/.test(raw)) key = "draw_no_bet";
  else if (/double.?chance|doppia.?chance|doble.?oportunidad|cifte sans/.test(raw)) key = "double_chance";
  else if (/first.?half.*result.*btts|btts.*first.?half.*result|ilk yari.*sonuc.*karsilikli gol|iy.*sonuc.*kg/.test(raw)) key = "first_half_result_btts";
  else if (/both.?halves.*btts|btts.*both.?halves|her iki yari.*karsilikli gol/.test(raw)) key = "both_halves_btts";
  else if (/btts|both.?teams|entrambe.*segn|ambos.*marcan|beide.*treffen|karsilikli gol|^kg$|^kg var yok$/.test(raw)) key = "btts" + suffix;
  else if (/correct.?score|dogru skor/.test(raw)) key = isFirst ? "correct_score_h1" : "correct_score";
  else if (/clean.?sheet|team.?to.?score.?no|keep.?a.?clean/.test(raw)) key = "clean_sheet";
  else if (/win.?to.?nil|win.?without.?conceding/.test(raw)) key = "win_to_nil";
  else if (/total.?corners|corners_total|totale.*corner|toplam korner|korner sayisi/.test(raw)) key = "alternate_totals_corners";
  else if (/total.?yellow.?cards|yellow.?cards.?total|sari kart sayisi|toplam sari kart/.test(raw)) key = "alternate_totals_yellow_cards";
  else if (/total.?red.?cards|red.?cards.?total|kirmizi kart sayisi|toplam kirmizi kart/.test(raw)) key = "alternate_totals_red_cards";
  else if (/total.?cards|cards_total|total.?bookings|bookings_total|kart sayisi|toplam kart/.test(raw)) key = "alternate_totals_cards";
  else if (/total.?shots.?on.?target|shots.?on.?target.?total|isabetli sut sayisi|toplam isabetli sut/.test(raw)) key = "alternate_totals_shots_on_target";
  else if (/total.?shots|shots_total|sut sayisi|toplam sut/.test(raw)) key = "alternate_totals_shots";
  else if (/total.?fouls|fouls_total|faul sayisi|toplam faul/.test(raw)) key = "alternate_totals_fouls";
  else if (/total.?offsides|offsides_total|ofsayt sayisi|toplam ofsayt/.test(raw)) key = "alternate_totals_offsides";
  else if (/throw.?ins|throw.?ins.?total|tac atisi|toplam tac/.test(raw)) key = "alternate_totals_throw_ins";
  else if (/goal.?kicks|goal.?kicks.?total|aut atisi|toplam aut/.test(raw)) key = "alternate_totals_goal_kicks";
  else if (/saves.?total|total.?saves|kaleci kurtaris|toplam.*kaleci kurtaris|toplam kurtaris/.test(raw)) key = "alternate_totals_saves";
  else if (/half.?time.?full.?time|ht.?ft|intervallo.?finale|descanso.?final|ilk yari.?mac sonucu|iy.?ms/.test(raw)) key = "halftime_fulltime";
  else if (/first.?half.*home.*goal|ilk yari.*ev sahibi.*gol/.test(raw)) key = "first_half_home_goal";
  else if (/first.?half.*away.*goal|ilk yari.*deplasman.*gol/.test(raw)) key = "first_half_away_goal";
  else if (/home.?team.*total.?goals|ev sahibi.*toplam gol/.test(raw)) key = "home_team_total_goals";
  else if (/away.?team.*total.?goals|deplasman.*toplam gol/.test(raw)) key = "away_team_total_goals";
  else if (/^(over under|overunder|total goals|goals total|toplam gol|gol sayisi|gol alt ust)$/.test(raw) || /over.?under|total.?goals|goals_total|totale.*gol|total.*goles|gesamt.*tore|toplam gol|gol sayisi/.test(raw)) {
    key = suffix ? "alternate_totals" + suffix : "alternate_totals";
    if (point == null) {
      const matchLine = raw.match(/(?:over.?under|total.?goals|goals_total|total.?goles|toplam.?gol|gol.?sayisi)[ _-]?(\\d{1,2})(?:[._-]?(\\d))?/);
      if (matchLine) {
        const whole = matchLine[1];
        const decimal = matchLine[2];
        if (decimal !== undefined) point = Number(whole) + Number("0." + decimal);
        else if (whole.length >= 2) point = Number(whole.slice(0, -1)) + Number("0." + whole.slice(-1));
        else point = Number(whole);
      }
    }
  }

  // Preserve every additional provider market instead of dropping unknown market types.
  if (!key) key = "bsd_" + (raw || "unknown").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

  const rawOutcome = String(row.outcome || row.outcome_name || row.selection || "").trim();
  const name = normalizeOutcome(rawOutcome, key, match, row);
  if (!name) return null;
  const rawPrice = row.decimal_odds ?? row.price ?? row.odds;
  const parsedPrice = rawPrice === null || rawPrice === undefined || rawPrice === ""
    ? null
    : Number(rawPrice);
  const price = Number.isFinite(parsedPrice) && parsedPrice > 1
    ? parsedPrice
    : null;

  return {
    sourceProvider: "BSD",
    providerMarketId: row.market_id ?? row.marketId ?? row.market_type_id ?? null,
    period: row.period ?? row.time_period ?? null,
    key, marketName: String(row.market || row.market_key || row.market_name || key).trim(), point: Number.isFinite(point) ? point : null, name, price,
    description: row.team || row.description || null,
    bookmakerCount: Number(row.bookmaker_count || 0),
    updatedAt: row.updated_at || null
  };
}

function toBookmakers(rows, match) {
  const groups = new Map();
  for (const row of rows) {
    const normalized = normalizeMarket(row, match);
    if (!normalized) continue;
    const groupKey = normalized.key + "|" + (normalized.period || "full_time") + "|" + (normalized.point ?? "none") + "|" + (normalized.description || "");
    if (!groups.has(groupKey)) groups.set(groupKey, {
      sourceProvider: "BSD",
      providerMarketId: normalized.providerMarketId,
      period: normalized.period,
      key: normalized.key,
      name: normalized.marketName,
      point: normalized.point,
      description: normalized.description,
      outcomes: []
    });
    const group = groups.get(groupKey);
    group.outcomes.push({
      sourceProvider: "BSD",
      name: normalized.name,
      price: normalized.price,
      point: normalized.point,
      description: normalized.description,
      sourceBookmakerCount: normalized.bookmakerCount,
      updatedAt: normalized.updatedAt
    });
  }
  const markets = [...groups.values()].map(group => ({
    sourceProvider: group.sourceProvider,
    providerMarketId: group.providerMarketId == null ? null : String(group.providerMarketId),
    period: group.period,
    key: group.key,
    name: group.name,
    updatedAt: group.outcomes.map(x => x.updatedAt).filter(Boolean).sort().at(-1) || null,
    outcomes: group.outcomes
  }));
  return markets.length ? [{
    name: "BSD Ortalama Piyasa Oranı",
    key: "bsd-consensus",
    updatedAt: markets.map(x => x.updatedAt).filter(Boolean).sort().at(-1) || null,
    markets
  }] : [];
}

async function main() {
  if (!API_KEY) throw new Error("BSD_API_KEY GitHub Secret bulunamadı.");
  if (!fs.existsSync(latestPath)) throw new Error("data/latest.json bulunamadı.");

  const latest = read(latestPath);
  const previousOdds = read(oddsPath, { results: [], failures: [] });
  const previousAvailability = read(availabilityPath, { results: [], failures: [] });
  const now = Date.now();
  const end = now + HOURS_AHEAD * 60 * 60 * 1000;
  const fixtures = (latest.matches || []).filter(match => {
    const kickoff = Date.parse(match.date);
    return !match.completed && Number.isFinite(kickoff) && kickoff >= now &&
      kickoff <= end && (match.bsdEventId || match.sourceProvider === "BSD" && match.eventId);
  });

  const oldResults = (previousOdds.results || []).filter(row => row.sourceProvider === "BSD");
  const otherProviderResults = (previousOdds.results || []).filter(row => row.sourceProvider && row.sourceProvider !== "BSD");
  const oldFailures = filterBsdFailures(previousOdds.failures || []);
  const parserChanged = Number(previousOdds.parserVersion || 0) !== PARSER_VERSION;
  const resultMap = new Map(oldResults.map(row => [String(row.eventId), row]));
  const failureMap = new Map(oldFailures.map(row => [String(row.eventId || ""), row]));
  const availabilityResults = [];
  const failures = [];
  let quotaRemaining = previousOdds.quota?.remaining ?? previousAvailability.quota?.remaining ?? null;
  let requested = 0;
  let priced = 0;

  for (const match of fixtures) {
    const eventId = String(match.bsdEventId || match.eventId);
    const kickoff = Date.parse(match.date);
    const old = resultMap.get(eventId);
    const priorFailure = failureMap.get(eventId);
    const lastAttempt = Date.parse(priorFailure?.attemptedAt || "");
    const hasExistingMarkets = Boolean(old?.bookmakers?.some(book => (book.markets || []).some(market => (market.outcomes || []).length)));
    if (hasExistingMarkets && !parserChanged) {
      availabilityResults.push({ league: match.leagueSlug, match: old.match, home: match.home, away: match.away, eventId, kickoff: match.date, marketKeys: old.returnedMarkets || [] });
      continue;
    }
    if (!parserChanged && hasExistingOddsForMatch(previousOdds.results, match, kickoff)) continue;
    const previousAuthFailure = /HTTP 401|Invalid token/i.test(priorFailure?.error || "");
    if (!previousAuthFailure && Number.isFinite(lastAttempt) && now - lastAttempt < RETRY_AFTER_MS) {
      if (old) {
        availabilityResults.push({
          league: match.leagueSlug, match: match.home + " - " + match.away,
          home: match.home, away: match.away, eventId,
          kickoff: match.date, marketKeys: old.returnedMarkets || []
        });
      } else if (priorFailure) {
        failures.push(annotateBsdFailure(priorFailure));
      }
      continue;
    }

    requested++;
    try {
      const paged = await getAllPaginatedRows((offset, limit) =>
        getJSON("/odds/?event_id=" + encodeURIComponent(eventId) + "&limit=" + limit + "&offset=" + offset)
      );
      quotaRemaining = paged.quota?.remaining ?? quotaRemaining;
      const rows = paged.rows;
      const bookmakers = toBookmakers(rows, match);
      const marketKeys = [...new Set(bookmakers.flatMap(book => book.markets.map(market => market.key)))];
      const rawMarketNames = [...new Set(rows.map(row =>
        String(row.market || row.market_key || row.market_name || "bilinmiyor")
      ))];

      if (bookmakers.length) {
        const record = {
          sourceProvider: "BSD",
          league: match.leagueSlug,
          match: match.home + " - " + match.away,
          home: match.home,
          away: match.away,
          eventId,
          kickoff: match.date,
          updatedAt: new Date().toISOString(),
          checkedAt: new Date().toISOString(),
          bookmakerCount: Math.max(0, ...rows.map(row => Number(row.bookmaker_count || 0))),
          semanticAudit: BetRules.auditMarkets(bookmakers.flatMap(book => book.markets || []), match),
          rawMarketNames,
          requestedMarkets: marketKeys,
          returnedMarkets: marketKeys,
          bookmakers
        };
        resultMap.set(eventId, record);
        priced++;
        availabilityResults.push({
          league: match.leagueSlug, match: record.match,
          home: match.home, away: match.away, eventId,
          kickoff: match.date, marketKeys
        });
        console.log(match.home + " - " + match.away + ": " + rows.length + " ham seçenek, " + marketKeys.length + " pazar türü, " + paged.pages + " sayfa alındı. Ham pazarlar: " + rawMarketNames.join(", "));
      } else {
        failures.push({
          eventId, league: match.leagueSlug, match: match.home + " - " + match.away,
          error: "BSD henüz bu maç için oran yayımlamadı.",
          attemptedAt: new Date().toISOString()
        });
        console.log(match.home + " - " + match.away + ": oran henüz açılmamış.");
        if (old) availabilityResults.push({
          league: match.leagueSlug, match: old.match, home: match.home,
          away: match.away, eventId, kickoff: match.date,
          marketKeys: old.returnedMarkets || []
        });
      }
    } catch (error) {
      if (Number.isFinite(Number(error.quota?.remaining))) quotaRemaining = Number(error.quota.remaining);
      failures.push(annotateBsdFailure({
        eventId, league: match.leagueSlug, match: match.home + " - " + match.away,
        error: error.message, attemptedAt: new Date().toISOString()
      }));
      console.log(match.home + " - " + match.away + ": " + error.message);
      if (old) availabilityResults.push({
        league: match.leagueSlug, match: old.match, home: match.home,
        away: match.away, eventId, kickoff: match.date,
        marketKeys: old.returnedMarkets || []
      });
      if (/taster_exhausted|rate_limited/i.test(error.message)) break;
    }
  }

  // Re-audit cached records as well, so the semantic report updates without
  // spending another provider API request for already-collected odds.
  const retained = [...resultMap.values()].map(record => {
    const match = { home: record.home, away: record.away };
    const markets = (record.bookmakers || []).flatMap(book => book.markets || []);
    return {
      ...record,
      semanticAudit: BetRules.auditMarkets(markets, match),
      rawMarketNames: record.rawMarketNames || [...new Set(markets.map(market => market.name).filter(Boolean))]
    };
  });
  const semanticTotals = retained.reduce((total, record) => {
    const audit = record.semanticAudit || {};
    total.markets += Number(audit.total || 0);
    total.recognized += Number(audit.recognizedCount || 0);
    total.unrecognized += Number(audit.unrecognizedCount || 0);
    return total;
  }, { markets: 0, recognized: 0, unrecognized: 0 });
  const outputOdds = {
    updatedAt: new Date().toISOString(),
    source: "Bzzoiro Sports Data",
    parserVersion: PARSER_VERSION,
    bsd: {
      fetchedAt: new Date().toISOString(),
      testedMatches: retained.length,
      attemptedMatches: fixtures.length,
      pendingMatches: failures.length,
      markets: semanticTotals.markets,
      recognizedMarkets: semanticTotals.recognized,
      unrecognizedMarkets: semanticTotals.unrecognized
    },
    nesine: previousOdds.nesine || null,
    iddaa: previousOdds.iddaa || null,
    quota: { remaining: quotaRemaining },
    testedMatches: retained.length,
    attemptedMatches: fixtures.length,
    pendingMatches: failures.length,
    semanticAudit: { ...semanticTotals, coveragePercent: semanticTotals.markets ? Number((semanticTotals.recognized / semanticTotals.markets * 100).toFixed(2)) : 0 },
    results: [...retained, ...otherProviderResults],
    failures
  };
  const outputAvailability = {
    updatedAt: new Date().toISOString(),
    source: "Bzzoiro Sports Data",
    quota: { remaining: quotaRemaining },
    eligibleFixtures: fixtures.length,
    results: availabilityResults,
    failures
  };

  fs.writeFileSync(oddsPath, JSON.stringify(outputOdds, null, 2) + "\n");
  fs.writeFileSync(availabilityPath, JSON.stringify(outputAvailability, null, 2) + "\n");

  console.log("--------------------------------");
  console.log("BSD GERÇEK ORAN TOPLAMA TAMAMLANDI");
  console.log("72 saat içindeki maç: " + fixtures.length);
  console.log("Bu çalışmada istek: " + requested);
  console.log("Oran bulunan maç: " + retained.length);
  console.log("Bahis anlamlandırma: " + semanticTotals.recognized + "/" + semanticTotals.markets + " tanındı; " + semanticTotals.unrecognized + " tanınmayan pazar raporlandı.");
  console.log("Bekleyen maç: " + failures.length);
  console.log("BSD günlük kalan istek: " + (quotaRemaining ?? "Yanıtta bildirilmedi"));
}

if (require.main === module) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = {
  languageKey,
  normalizeMarket,
  toBookmakers,
  getAllPaginatedRows,
  isExpectedPendingFailure,
  annotateBsdFailure,
  filterBsdFailures
};
