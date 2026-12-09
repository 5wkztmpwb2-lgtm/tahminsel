const fs = require("node:fs");
const path = require("node:path");

const BASE = "https://sports.bzzoiro.com/api/v2";
const KEY = process.env.BSD_API_KEY;
const CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/leagues.json"), "utf8"));
const LEAGUES = CONFIG.leagues.filter(item => item && item.enabled !== false);
const LATEST = path.join(process.cwd(), "data", "latest.json");
const MACKOLIK_HEALTH = path.join(process.cwd(), "data", "mackolik-health.json");
const DAYS_AHEAD = 30;
const PAGE_SIZE = 200;

function norm(value) {
  const name = String(value || "").toLowerCase().replace(/[ø]/g, "o").replace(/[æ]/g, "ae").replace(/[å]/g, "aa").replace(/[ä]/g, "a").replace(/[ö]/g, "o").replace(/[ð]/g, "d").replace(/[þ]/g, "th").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  return ({ besiktasjk: "besiktas", besiktasjkfootballclub: "besiktas" })[name] || name;
}
const COUNTRY_ALIASES = {
  ingiltere: "england", ispanya: "spain", almanya: "germany",
  italya: "italy", fransa: "france", hollanda: "netherlands",
  portekiz: "portugal", belcika: "belgium", norvec: "norway",
  isvec: "sweden", finlandiya: "finland", danimarka: "denmark",
  iskocya: "scotland", irlanda: "ireland", brezilya: "brazil",
  arjantin: "argentina", cin: "china", avusturya: "austria",
  isvicre: "switzerland", turkiye: "turkey", yunanistan: "greece",
  kibris: "cyprus", rusya: "russia", abd: "usa"
};
const LEAGUE_ALIASES = {
  "eng.1":["premierleague"],"eng.2":["championship","eflchampionship"],
  "eng.3":["leagueone","eflleagueone"],"eng.4":["leaguetwo","eflleaguetwo"],
  "eng.5":["nationalleague"],"esp.1":["laliga"],"esp.2":["laliga2","segundadivision"],
  "ger.1":["bundesliga"],"ger.2":["2bundesliga"],"ger.3":["3liga"],
  "ita.1":["seriea"],"ita.2":["serieb"],"fra.1":["ligue1"],"fra.2":["ligue2"],
  "ned.1":["eredivisie"],"ned.2":["eerstedivisie"],"ned.3":["tweededivisie"],
  "por.1":["primeiraliga","ligaportugal"],"por.2":["ligaportugal2"],
  "bel.1":["proleague","firstdivisiona"],"nor.1":["eliteserien"],
  "nor.2":["1division","1divisjon","firstdivision","obosligaen"],"nor.3":["2division","2divisjon","seconddivision","postnordligaen","3division","thirddivision"],
  "swe.1":["allsvenskan"],"swe.2":["superettan"],"fin.1":["veikkausliiga"],
  "den.1":["superliga","danishsuperliga"],"sco.1":["premiership","scottishpremiership"],
  "sco.2":["championship"],"sco.3":["leagueone"],"sco.4":["leaguetwo"],
  "irl.1":["premierdivision"],"bra.1":["seriea","brasileiraoseriea"],
  "bra.2":["serieb","brasileiraoserieb"],"arg.1":["primeradivision","ligaprofesional"],
  "chn.1":["superleague","chinasuperleague"],"aut.1":["bundesliga"],
  "sui.1":["superleague"],"tur.1":["superlig","trendyolsuperlig","turkishsuperlig","turkishsuperleague","superleague"],"gre.1":["superleague"],
  "cyp.1":["firstdivision"],"rus.1":["premierleague"],"usa.1":["mls"],
  "eng.w.1":["womenssuperleague"],"uefa.champions":["uefachampionsleague","championsleague"],
  "uefa.europa":["uefaeuropaleague","europaleague"],
  "uefa.europa.conf":["uefaeuropaconferenceleague","conferenceleague"]
};

async function getJSON(url) {
  const response = await fetch(url, {
    headers: { Authorization: "Token " + KEY, Accept: "application/json" },
    signal: AbortSignal.timeout(30000)
  });
  const body = await response.text();
  let data;
  try { data = JSON.parse(body); } catch { throw new Error("BSD geçersiz JSON: HTTP " + response.status); }
  if (!response.ok) throw new Error("BSD HTTP " + response.status + ": " + (data.detail || data.error || "İstek başarısız"));
  return data;
}
function countryKey(value) {
  const raw = norm(typeof value === "object" ? (value.name || value.display_name) : value);
  return COUNTRY_ALIASES[raw] || raw;
}
function leagueKey(value) {
  return norm(typeof value === "object" ? (value.name || value.display_name) : value);
}
function getLeagueId(item) {
  return String(item.league?.id ?? item.league_id ?? item.competition?.id ?? "");
}
function getLeagueName(item) {
  return item.league?.name || item.league_name || item.competition?.name || "";
}
function getCountry(item) {
  return item.league?.country?.name || item.league?.country || item.country?.name ||
    item.country || item.competition?.country?.name || item.country_name || "";
}
function getTeam(value) {
  return typeof value === "object" ? (value.name || value.display_name || value.short_name || "") : String(value || "");
}
function getKickoff(item) {
  return item.event_date || item.date || item.kickoff || item.start_time || "";
}
async function getPages(pathname, params) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const url = new URL(BASE + pathname);
    Object.entries({ ...params, limit: PAGE_SIZE, offset }).forEach(([key,value]) => url.searchParams.set(key, String(value)));
    const payload = await getJSON(url.toString());
    const page = Array.isArray(payload) ? payload : (payload.results || []);
    rows.push(...page);
    if (Array.isArray(payload) || !payload.next || page.length === 0) break;
  }
  return rows;
}
function matchesConfiguredLeagueName(config, value) {
  const name = leagueKey(value);
  const accepted = [leagueKey(config.name), ...(LEAGUE_ALIASES[config.slug] || []).map(norm)];
  return accepted.some(alias => name === alias || (alias.length >= 7 && name.includes(alias)));
}
function matchConfiguredLeague(item, providerLeagueById) {
  const byId = providerLeagueById.get(getLeagueId(item));
  if (byId) return byId;
  const country = countryKey(getCountry(item));
  return LEAGUES.find(config =>
    countryKey(config.country) === country && matchesConfiguredLeagueName(config, getLeagueName(item))
  ) || null;
}
function getSeasonIdentity(item) {
  const value = item?.seasonId ?? item?.season_id ?? item?.season?.id ?? item?.season?.year ?? item?.season;
  return value == null || String(value).trim() === "" ? "" : String(value).trim();
}
function sameFixture(a,b,league) {
  const seasonA = getSeasonIdentity(a);
  const seasonB = getSeasonIdentity(b);
  const kickoffA = Date.parse(a?.date);
  const kickoffB = Date.parse(b?.date);
  return Boolean(seasonA && seasonB && seasonA === seasonB) &&
    a.leagueSlug === league.slug &&
    norm(a.home) === norm(b.home) && norm(a.away) === norm(b.away) &&
    Number.isFinite(kickoffA) && Number.isFinite(kickoffB) &&
    Math.abs(kickoffA - kickoffB) <= 5 * 60 * 1000;
}

function enrichMatchLeagueIdentity(match) {
  const config = LEAGUES.find(item => item.slug === match?.leagueSlug);
  if (!config) return match;
  return {
    ...match,
    country: config.country,
    leagueName: config.name,
    league: config.country + " · " + config.name
  };
}

async function main() {
  if (!KEY) {
    console.log("BSD_API_KEY bulunamadı; alternatif fikstür kaynağı atlandı.");
    return;
  }
  if (!fs.existsSync(LATEST)) throw new Error("data/latest.json bulunamadı.");
  const database = JSON.parse(fs.readFileSync(LATEST, "utf8"));
  const matches = Array.isArray(database.matches) ? database.matches : [];
  const now = new Date();
  const from = now.toISOString().slice(0,10);
  const to = new Date(now.getTime() + DAYS_AHEAD * 86400000).toISOString().slice(0,10);
  console.log("BSD fikstür aralığı: " + from + " – " + to);

  const [providerLeagues, events] = await Promise.all([
    getPages("/leagues/", {}),
    getPages("/events/", { date_from: from, date_to: to, status: "upcoming" })
  ]);

  const providerLeagueById = new Map();
  for (const provider of providerLeagues) {
    const country = countryKey(provider.country?.name || provider.country_name || provider.country);
    const name = leagueKey(provider.name || provider.display_name);
    const config = LEAGUES.find(item => {
      return countryKey(item.country) === country && matchesConfiguredLeagueName(item, name);
    });
    if (config && provider.id != null) providerLeagueById.set(String(provider.id), config);
  }

  const addedByLeague = {};
  const matchedEventsByLeague = {};
  const unmatched = [];
  for (const event of events) {
    const league = matchConfiguredLeague(event, providerLeagueById);
    if (!league) {
      if (unmatched.length < 50) unmatched.push({ league: getLeagueName(event), country: getCountry(event) });
      continue;
    }
    const home = getTeam(event.home_team || event.home);
    const away = getTeam(event.away_team || event.away);
    const date = getKickoff(event);
    if (!home || !away || !Number.isFinite(Date.parse(date))) continue;
    matchedEventsByLeague[league.slug] = (matchedEventsByLeague[league.slug] || 0) + 1;

    const seasonId = getSeasonIdentity(event);
    const candidate = {
      leagueSlug: league.slug, home, away, date, seasonId
    };
    const duplicate = matches.find(match => sameFixture(match, candidate, league));
    if (duplicate) {
      duplicate.bsdEventId = String(event.id);
      duplicate.sourceProviders = [...new Set([...(duplicate.sourceProviders || ["ESPN"]), "BSD"])];
      continue;
    }

    matches.push({
      id: league.slug + "-bsd-" + event.id,
      eventId: String(event.id),
      bsdEventId: String(event.id),
      sourceProvider: "BSD",
      sourceProviders: ["BSD"],
      league: league.country + " · " + league.name,
      country: league.country,
      leagueName: league.name,
      leagueSlug: league.slug,
      seasonId: seasonId || null,
      home,
      away,
      homeTeamId: event.home_team?.id || event.home?.id || null,
      awayTeamId: event.away_team?.id || event.away?.id || null,
      date,
      status: event.status || "Scheduled",
      completed: false,
      homeScore: event.home_score ?? null,
      awayScore: event.away_score ?? null,
      winner: null,
      markets: []
    });
    addedByLeague[league.slug] = (addedByLeague[league.slug] || 0) + 1;
  }

  const deduplicated = [];
  for (const match of matches.sort((a,b) => Date.parse(a.date || 0) - Date.parse(b.date || 0))) {
    const duplicateIndex = deduplicated.findIndex(existing => {
      const seasonA = getSeasonIdentity(existing);
      const seasonB = getSeasonIdentity(match);
      const kickoffA = Date.parse(existing.date);
      const kickoffB = Date.parse(match.date);
      const sameTeams = norm(existing.home) === norm(match.home) && norm(existing.away) === norm(match.away);
      const closeKickoff = Number.isFinite(kickoffA) && Number.isFinite(kickoffB) &&
        Math.abs(kickoffA - kickoffB) <= 5 * 60 * 1000;
      const nesineAlias = String(existing.leagueSlug || "").startsWith("nesine-") || String(match.leagueSlug || "").startsWith("nesine-");
      return Boolean(seasonA && seasonB && seasonA === seasonB) &&
        sameTeams && closeKickoff && (existing.leagueSlug === match.leagueSlug || nesineAlias);
    });
    if (duplicateIndex < 0) {
      deduplicated.push(match);
      continue;
    }
    const existing = deduplicated[duplicateIndex];
    const existingIsNesineOnly = String(existing.leagueSlug || "").startsWith("nesine-");
    const matchIsNesineOnly = String(match.leagueSlug || "").startsWith("nesine-");
    const preferred = existingIsNesineOnly && !matchIsNesineOnly ? match : existing;
    const secondary = preferred === existing ? match : existing;
    deduplicated[duplicateIndex] = {
      ...secondary,
      ...preferred,
      bsdEventId: preferred.bsdEventId || secondary.bsdEventId || null,
      nesineEventId: preferred.nesineEventId || secondary.nesineEventId || null,
      iddaaEventId: preferred.iddaaEventId || secondary.iddaaEventId || null,
      sourceProviders: [...new Set([
        ...(existing.sourceProviders || []), ...(match.sourceProviders || []),
        existing.sourceProvider, match.sourceProvider
      ].filter(Boolean))]
    };
  }
  database.matches = deduplicated.map(enrichMatchLeagueIdentity);
  database.matches_count = database.matches.length;
  database.fixture_horizon_days = DAYS_AHEAD;
  const mackolikHealth = (() => { try { return JSON.parse(fs.readFileSync(MACKOLIK_HEALTH, "utf8")); } catch { return { status: "not_checked", fallbackActive: true }; } })();
  database.fixture_sources = {
    primary: "Maçkolik",
    primary_status: mackolikHealth.status,
    primary_checked_at: mackolikHealth.checkedAt || null,
    primary_matches_mapped: mackolikHealth.matchesMapped || 0,
    fallback_active: mackolikHealth.fallbackActive !== false,
    fallback: "ESPN + Bzzoiro Sports Data",
    fallback_checked_at: new Date().toISOString(),
    fallback_events_received: events.length,
    fallback_matches_added: Object.values(addedByLeague).reduce((a,b) => a+b,0),
    fallback_matches_by_league: addedByLeague,
    provider_leagues_matched: providerLeagueById.size,
    provider_events_unmapped_sample: unmatched
  };
  database.league_fixture_coverage = Object.fromEntries(LEAGUES.map(league => {
    const count = matches.filter(match =>
      match.leagueSlug === league.slug && !match.completed &&
      Date.parse(match.date) >= now.getTime() &&
      Date.parse(match.date) <= now.getTime() + DAYS_AHEAD * 86400000
    ).length;
    return [league.slug, { upcoming_30d: count, status: count ? "fixtures_found" : "no_fixture_in_30d" }];
  }));
  fs.writeFileSync(LATEST, JSON.stringify(database, null, 2) + "\n");
  console.log(JSON.stringify({
    bsdEvents: events.length,
    configuredProviderLeagues: providerLeagueById.size,
    fallbackMatchesAdded: database.fixture_sources.fallback_matches_added,
    addedByLeague,
    leaguesWithFixtures: Object.values(database.league_fixture_coverage).filter(item => item.upcoming_30d > 0).length,
    leaguesWithoutFixturesIn30d: Object.values(database.league_fixture_coverage).filter(item => item.upcoming_30d === 0).length,
    unmatchedSample: unmatched.slice(0,10)
  }, null, 2));
}
if (require.main === module) {
  main().catch(error => { console.error("BSD fikstür birleştirme hatası:", error); process.exitCode = 1; });
}

module.exports = { norm, countryKey, leagueKey, matchesConfiguredLeagueName, matchConfiguredLeague, sameFixture, getSeasonIdentity, enrichMatchLeagueIdentity, LEAGUES, LEAGUE_ALIASES };
