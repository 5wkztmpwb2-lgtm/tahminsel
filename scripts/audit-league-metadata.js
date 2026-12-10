"use strict";

const fs = require("node:fs");
const path = require("node:path");

const DATA = path.join(process.cwd(), "data");
const latest = JSON.parse(fs.readFileSync(path.join(DATA, "latest.json"), "utf8"));
const catalog = JSON.parse(fs.readFileSync(path.join(DATA, "leagues.json"), "utf8"));
const archiveData = JSON.parse(fs.readFileSync(path.join(DATA, "match-archive-lite.json"), "utf8"));

const COUNTRY_BY_PREFIX = {
  eng:"İngiltere", esp:"İspanya", ger:"Almanya", ita:"İtalya", fra:"Fransa",
  ned:"Hollanda", por:"Portekiz", bel:"Belçika", tur:"Türkiye", nor:"Norveç",
  swe:"İsveç", fin:"Finlandiya", den:"Danimarka", sco:"İskoçya", irl:"İrlanda",
  bra:"Brezilya", arg:"Arjantin", chn:"Çin", aut:"Avusturya", sui:"İsviçre",
  gre:"Yunanistan", cyp:"Kıbrıs", rus:"Rusya", usa:"ABD", pol:"Polonya",
  bul:"Bulgaristan", rou:"Romanya", cro:"Hırvatistan", srb:"Sırbistan",
  cze:"Çekya", hun:"Macaristan", ukr:"Ukrayna", isr:"İsrail", jpn:"Japonya",
  kor:"Güney Kore", aus:"Avustralya", mex:"Meksika", can:"Kanada",
  sau:"Suudi Arabistan", uae:"BAE", qat:"Katar", mar:"Fas", alg:"Cezayir",
  egy:"Mısır", rsa:"Güney Afrika", ind:"Hindistan", irn:"İran", col:"Kolombiya",
  chi:"Şili", ecu:"Ekvador", per:"Peru", uru:"Uruguay", par:"Paraguay",
  uefa:"Avrupa", afc:"Asya", fifa:"Uluslararası"
};

function clean(value) {
  return String(value || "").trim().toLocaleLowerCase("tr")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i").replace(/[^a-z0-9]+/g, " ").trim();
}

function teamKey(value) {
  const name = clean(value).replace(/\s+/g, "");
  const aliases = {
    manutd:"manchesterunited", manchesterunitedfc:"manchesterunited",
    mancity:"manchestercity", spurs:"tottenhamhotspur", tottenham:"tottenhamhotspur",
    wolves:"wolverhamptonwanderers", westham:"westhamunited", inter:"internazionale",
    intermilan:"internazionale", bayernmunich:"fcbayernmunchen", psg:"parissaintgermain",
    ajaxamsterdam:"ajax", psv:"psveindhoven", sportinglisbon:"sportingcp",
    benfica:"slbenfica", porto:"fcporto", besiktasjk:"besiktas",
    besiktasjkfootballclub:"besiktas",
    liverpoolfc:"liverpool", barrowafc:"barrow", falkirkfc:"falkirk",
    dundeefc:"dundee", stlouiscity:"stlouiscitysc", houstondynamo:"houstondynamofc",
    sgdynamodresden:"dynamodresden", redbullsalzburg:"fcredbullsalzburg",
    almerecityfc:"almerecity", jongazalkmaar:"jongaz", usboulognecotedopale:"usboulogne",
    dijon:"dijonfco", sochaux:"fcsochaux", annecyfc:"annecy", stadelavallois:"laval",
    sctelstar:"telstar", athleticopr:"athleticoparanaense",
    kaagentreserveu23:"kaagentu23", ksclokeren:"lokeren"
  };
  return aliases[name] || name;
}

function audit(latestData, leagueData, now = Date.now()) {
  const leagues = Array.isArray(leagueData.leagues) ? leagueData.leagues : [];
  const matches = Array.isArray(latestData.matches) ? latestData.matches : [];
  const bySlug = new Map();
  const duplicateSlugs = [];
  for (const league of leagues) {
    const slug = String(league.slug || "").trim();
    if (!slug) continue;
    if (bySlug.has(slug)) duplicateSlugs.push(slug);
    else bySlug.set(slug, league);
  }

  const fixtures = matches.filter(match => {
    const kickoff = Date.parse(match.date || "");
    return Number.isFinite(kickoff) && kickoff >= now && kickoff <= now + 30 * 86400000;
  });
  const statsHistoryRows = Object.values(latestData.stats_history || {}).flat();
  const archiveHistoryRows = (archiveData.matches || []).map(item => ({
    date: String(item.date || "").slice(0, 10),
    home: item.home,
    away: item.away,
    ft_home: item.homeScore,
    ft_away: item.awayScore
  }));
  const allHistoryRows = [...statsHistoryRows, ...archiveHistoryRows]
    .filter(row => row && row.home && row.away && row.date &&
      row.ft_home !== null && row.ft_home !== undefined && row.ft_home !== "" &&
      row.ft_away !== null && row.ft_away !== undefined && row.ft_away !== "" &&
      Number.isFinite(Number(row.ft_home)) && Number.isFinite(Number(row.ft_away)));
  const homeHistoryIndex = new Map();
  const awayHistoryIndex = new Map();
  for (const row of allHistoryRows) {
    const homeKey = teamKey(row.home), awayKey = teamKey(row.away);
    if (!homeHistoryIndex.has(homeKey)) homeHistoryIndex.set(homeKey, []);
    if (!awayHistoryIndex.has(awayKey)) awayHistoryIndex.set(awayKey, []);
    homeHistoryIndex.get(homeKey).push(row);
    awayHistoryIndex.get(awayKey).push(row);
  }
  const missingSlug = [];
  const missingLeague = [];
  const missingCountry = [];
  const countryMismatch = [];
  const unresolvedSlugs = new Map();
  const countryCounts = new Map();
  const leagueCounts = new Map();
  let fixturesWithBothTeamHistory = 0;
  let fixturesUsingCrossLeagueHistory = 0;
  const fixturesMissingTeamHistory = [];

  for (const match of fixtures) {
    const slug = String(match.leagueSlug || "").trim();
    const rawLeague = String(match.leagueName || match.league || "").trim();
    if (!slug) missingSlug.push(match);
    if (!rawLeague || /^\d+$/.test(rawLeague) || /^(nesine futbol|unknown|other|lig adı doğrulanıyor)$/i.test(rawLeague)) {
      missingLeague.push({ slug, match: match.home + " - " + match.away, rawLeague });
    }
    const meta = bySlug.get(slug);
    const prefix = slug.split(/[.-]/)[0].toLowerCase();
    const expectedCountry = COUNTRY_BY_PREFIX[prefix] || null;
    const sourceHint = (slug + " " + rawLeague + " " + match.home + " " + match.away).toLocaleLowerCase("tr");
    const sourceCountry = /afc|asya|asean|southeast.?asia/.test(sourceHint) ? "Asya"
      : /uluslararasi|dunya.?kup|world.?cup|fifa.*qualif|kadinlar.*kup|women.*world.?cup/.test(sourceHint) ? "Uluslararası"
      : /venezuela/.test(sourceHint) ? "Venezuela"
      : /filipinler|philippines/.test(sourceHint) ? "Filipinler"
      : /kenya/.test(sourceHint) ? "Kenya"
      : /ozbekistan|uzbekistan/.test(sourceHint) ? "Özbekistan"
      : /ruanda|rwanda/.test(sourceHint) ? "Ruanda"
      : /urdun|jordan/.test(sourceHint) ? "Ürdün"
      : /honduras/.test(sourceHint) ? "Honduras"
      : /guatemala|guastatoya|xelaju|deportivo.?mixco/.test(sourceHint) ? "Guatemala"
      : /costa.?rica|cartagines|alajuelense|saprissa|herediano|guanacasteca/.test(sourceHint) ? "Kosta Rika"
      : /nikaragua|nicaragua|unan managua|real esteli|diriangen/.test(sourceHint) ? "Nikaragua"
      : /myanmar|ispe|shan utd/.test(sourceHint) ? "Myanmar"
      : /lubnan|lebanon|al ansar|jwaaya/.test(sourceHint) ? "Lübnan"
      : /irak|iraq|al jawiya|zakho/.test(sourceHint) ? "Irak"
      : /tanzanya|tanzania|tabora utd|polisi tanzania|mbeya city|pamba sc/.test(sourceHint) ? "Tanzanya"
      : /botsvana|botswana|township rollers|tonota|prisons xi/.test(sourceHint) ? "Botsvana"
      : /malezya|malaysia|k red warrior|n sembilan|penang fa|imigresen|melaka|selangor fa|brunei dpmm/.test(sourceHint) ? "Malezya"
      : /karadag|montenegro|fk jezero|otrant olympic/.test(sourceHint) ? "Karadağ"
      : /malta|birzebbuga|balzan|marsaxlokk|valletta/.test(sourceHint) ? "Malta"
      : /bahreyn|bahrain|al khalidiyah|malkiya|manama club|east riffa|al muharraq|aali|al rifaa|al hidd/.test(sourceHint) ? "Bahreyn"
      : /umman|oman|al nasr/.test(sourceHint) ? "Umman"
      : /el.?salvador|elsalvador|firpo/.test(sourceHint) ? "El Salvador"
      : /moldova|chisinau|petrocub|sheriff|milsami|dacia buiucani/.test(sourceHint) ? "Moldova"
      : /tayvan|taiwan|kaohsiung|taichung|tainan city|ac taipei/.test(sourceHint) ? "Tayvan"
      : /andorra|escaldes|santa coloma|penya d/.test(sourceHint) ? "Andorra"
      : /yeni zelanda|new zealand|wellington|napier city|auckland city|ferrymead|miramar rangers|eastern suburbs/.test(sourceHint) ? "Yeni Zelanda"
      : /hong kong|hongkong|resources capital|yuen long/.test(sourceHint) ? "Hong Kong"
      : /tunus|tunisia|hammam sousse|etoile sahel|zarzis|sakiet edayer/.test(sourceHint) ? "Tunus"
      : /kosova|kosovo|ballkani|malisheva|vushtrria|feronikeli|llapi|drenica/.test(sourceHint) ? "Kosova"
      : /etiyopya|ethiopia|welwalu|adigrat|ethiopian insurance|bahir dar|nigd bank|adama city|gamo chencha|hawassa kenema|sheger ketema|sidama bunna/.test(sourceHint) ? "Etiyopya"
      : /senegal|guediawaye|walidaan|hlm|as pikine/.test(sourceHint) ? "Senegal"
      : null;
    const rawCountry = meta?.country || match.country || match.countryName || expectedCountry;
    const actualCountry = /^futbol[- ]genel$/i.test(String(rawCountry || "").trim())
      ? sourceCountry
      : rawCountry || sourceCountry;
    if (!actualCountry || /^(ülke bilgisi doğrulanıyor|unknown|other|futbol[- ]genel)$/i.test(String(actualCountry).trim())) {
      missingCountry.push({ slug, league: rawLeague, match: match.home + " - " + match.away });
    } else {
      countryCounts.set(actualCountry, (countryCounts.get(actualCountry) || 0) + 1);
    }
    if (meta && expectedCountry && clean(meta.country) !== clean(expectedCountry) && prefix !== "uefa") {
      countryMismatch.push({ slug, catalogCountry: meta.country, expectedCountry, league: meta.name });
    }
    if (!meta) {
      const key = slug || "(slug yok)";
      unresolvedSlugs.set(key, (unresolvedSlugs.get(key) || 0) + 1);
    }
    if (slug) leagueCounts.set(slug, (leagueCounts.get(slug) || 0) + 1);
    const targetDate = String(match.date || "").slice(0, 10);
    const homeKey = teamKey(match.home), awayKey = teamKey(match.away);
    const homeAll = (homeHistoryIndex.get(homeKey) || []).filter(row => String(row.date) < targetDate);
    const awayAll = (awayHistoryIndex.get(awayKey) || []).filter(row => String(row.date) < targetDate);
    const leagueRows = Array.isArray(latestData.stats_history?.[slug]) ? latestData.stats_history[slug] : [];
    const homeInLeague = leagueRows.filter(row => teamKey(row.home) === homeKey && String(row.date) < targetDate);
    const awayInLeague = leagueRows.filter(row => teamKey(row.away) === awayKey && String(row.date) < targetDate);
    if (homeAll.length && awayAll.length) {
      fixturesWithBothTeamHistory++;
      if (!homeInLeague.length || !awayInLeague.length) fixturesUsingCrossLeagueHistory++;
    } else {
      fixturesMissingTeamHistory.push({ league: rawLeague, home: match.home, away: match.away, homeHistory: homeAll.length, awayHistory: awayAll.length });
    }
  }

  const missingHistoryByLeague = new Map();
  fixturesMissingTeamHistory.forEach(item => {
    const key = item.league || "Lig adı doğrulanıyor";
    missingHistoryByLeague.set(key, (missingHistoryByLeague.get(key) || 0) + 1);
  });

  return {
    generatedAt: new Date(now).toISOString(),
    fixturesNext30Days: fixtures.length,
    configuredLeagues: leagues.length,
    fixtureLeagueCount: leagueCounts.size,
    statsHistoryLeagueCount: Object.keys(latestData.stats_history || {}).length,
    duplicateCatalogSlugs: [...new Set(duplicateSlugs)],
    missingSlugCount: missingSlug.length,
    missingLeagueNameCount: missingLeague.length,
    missingCountryCount: missingCountry.length,
    countryMismatchCount: countryMismatch.length,
    metadataCompleteFixtureCount: fixtures.length - missingLeague.length - missingCountry.length,
    metadataCompletePercent: fixtures.length ? Number(((fixtures.length - missingLeague.length - missingCountry.length) * 100 / fixtures.length).toFixed(2)) : 0,
    unconfiguredLeagueCount: unresolvedSlugs.size,
    unconfiguredLeagueSlugs: [...unresolvedSlugs.entries()].sort((a,b) => b[1]-a[1]).slice(0,40).map(([slug,fixtures])=>({slug,fixtures})),
    countryCounts: Object.fromEntries([...countryCounts.entries()].sort((a,b)=>a[0].localeCompare(b[0],"tr"))),
    fixturesWithBothTeamHistory,
    teamHistoryCoveragePercent: fixtures.length ? Number((fixturesWithBothTeamHistory * 100 / fixtures.length).toFixed(2)) : 0,
    fixturesUsingCrossLeagueHistory,
    fixturesMissingTeamHistoryCount: fixturesMissingTeamHistory.length,
    fixturesMissingTeamHistoryByLeague: [...missingHistoryByLeague.entries()]
      .sort((a,b) => b[1]-a[1]).slice(0,25).map(([league,fixtures])=>({league,fixtures})),
    fixturesMissingTeamHistoryExamples: fixturesMissingTeamHistory.slice(0,20),
    examples: {
      missingLeague: missingLeague.slice(0,15),
      missingCountry: missingCountry.slice(0,15),
      countryMismatch: countryMismatch.slice(0,15)
    }
  };
}

if (require.main === module) {
  const report = audit(latest, catalog);
  console.log("TAHMİNSEL ÜLKE VE LİG METADATA DENETİMİ");
  console.log(JSON.stringify(report, null, 2));
  if (report.duplicateCatalogSlugs.length || report.countryMismatchCount || report.missingSlugCount || report.missingLeagueNameCount || report.missingCountryCount) process.exitCode = 1;
}

module.exports = { audit, COUNTRY_BY_PREFIX, clean };
