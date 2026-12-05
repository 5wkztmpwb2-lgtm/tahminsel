
const fs = require("node:fs");
const path = require("node:path");

const ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const STATS_BASE = "https://raw.githubusercontent.com/oladeeayo/open-matchday/master/data";

const DAYS_BACK = 3; // CSV statistics history handles older results; only recent finals need ESPN archiving.
const DAYS_AHEAD = 7; // Keep a one-week fixture cache; odds are refreshed separately.
// BSD fallback fixtures are merged by the update-data workflow.
const CONCURRENCY = 16;
const ARCHIVE_STATS_RETRY_DAYS = 30;
const PLAYER_STATS_BACKFILL_DAYS = 30;

const LEAGUE_CONFIG = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../data/leagues.json"), "utf8")
);
const LEAGUES = LEAGUE_CONFIG.leagues.filter(league => league.enabled !== false);
const ESPN_FIXTURE_LEAGUES = LEAGUES.filter(league => league.espnFixtures !== false);

const DATA_DIR = path.join(process.cwd(), "data");
const LATEST_FILE = path.join(DATA_DIR, "latest.json");
const ARCHIVE_FILE = path.join(DATA_DIR, "match-archive.json");
const ARCHIVE_PUBLIC_FILE = path.join(DATA_DIR, "match-archive-lite.json");

async function getJSON(url) {
  let lastError;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "Tahminsel/5.4" },
        signal: AbortSignal.timeout(12000)
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      lastError = error;

      if (/HTTP 4\d\d/.test(error.message) && !/HTTP 429/.test(error.message)) {
        throw error;
      }

      if (attempt < 2) {
        await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
      }
    }
  }

  throw lastError;
}

async function getText(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "Tahminsel/5.4" },
    signal: AbortSignal.timeout(30000)
  });

  if (!response.ok) {
    throw new Error(`CSV HTTP ${response.status}`);
  }

  return response.text();
}

function readJSONFile(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    console.error(`${path.basename(file)} okunamadı: ${error.message}`);
    throw error;
  }
}

function writeJSONFile(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2), "utf8");
}

function enrichLeagueIdentity(match) {
  const config = LEAGUES.find(item => item.slug === match?.leagueSlug);
  if (!config) {
    return {
      ...match,
      country: match.country || null,
      leagueName: match.leagueName || null
    };
  }
  return {
    ...match,
    country: config.country,
    leagueName: config.name,
    league: config.country + " · " + config.name
  };
}

function numericScore(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function dateCode(date) {
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        value += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        value += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(value);
      value = "";
    } else if (char === "\n") {
      row.push(value);
      rows.push(row);
      row = [];
      value = "";
    } else if (char !== "\r") {
      value += char;
    }
  }

  if (value.length || row.length) {
    row.push(value);
    rows.push(row);
  }

  if (!rows.length) return [];

  const headers = rows.shift();

  return rows
    .filter(item => item.length > 1)
    .map(item => {
      const result = {};

      headers.forEach((header, index) => {
        result[header] = item[index] ?? "";
      });

      return result;
    });
}

function normalizeTeamName(value) {
  const name = String(value || "")
    .toLowerCase()
    .replace(/[ø]/g, "o").replace(/[æ]/g, "ae").replace(/[å]/g, "aa").replace(/[ä]/g, "a").replace(/[ö]/g, "o").replace(/[ð]/g, "d").replace(/[þ]/g, "th").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");

  const aliases = {
    manutd: "manchesterunited",
    manchesterunitedfc: "manchesterunited",
    mancity: "manchestercity",
    spurs: "tottenhamhotspur",
    tottenham: "tottenhamhotspur",
    wolves: "wolverhamptonwanderers",
    westham: "westhamunited",
    inter: "internazionale",
    intermilan: "internazionale",
    bayernmunich: "fcbayernmunchen",
    psg: "parissaintgermain",
    ajaxamsterdam: "ajax",
    psv: "psveindhoven",
    sportinglisbon: "sportingcp",
    benfica: "slbenfica",
    porto: "fcporto",
    liverpoolfc: "liverpool", barrowafc: "barrow", falkirkfc: "falkirk",
    dundeefc: "dundee", stlouiscity: "stlouiscitysc", houstondynamo: "houstondynamofc",
    sgdynamodresden: "dynamodresden", redbullsalzburg: "fcredbullsalzburg",
    almerecityfc: "almerecity", jongazalkmaar: "jongaz", usboulognecotedopale: "usboulogne",
    dijon: "dijonfco", sochaux: "fcsochaux", annecyfc: "annecy", stadelavallois: "laval",
    sctelstar: "telstar", athleticopr: "athleticoparanaense",
    kaagentreserveu23: "kaagentu23", ksclokeren: "lokeren"
  };

  return aliases[name] || name;
}

async function getMatches(league, date) {
  const url =
    `${ESPN_BASE}/${encodeURIComponent(league.slug)}` +
    `/scoreboard?dates=${date}`;

  const data = await getJSON(url);

  return (data.events || []).map(event => {
    const competition = event.competitions?.[0];
    const competitors = competition?.competitors || [];

    const home = competitors.find(item => item.homeAway === "home");
    const away = competitors.find(item => item.homeAway === "away");

    if (!home || !away) return null;

    const homeScore = numericScore(home.score);
    const awayScore = numericScore(away.score);
    const status = event.status?.type || {};

    const completed =
      status.completed === true ||
      status.state === "post";

    return {
      id: `${league.slug}-${event.id}`,
      eventId: String(event.id),
      league: league.country ? `${league.country} · ${league.name}` : league.name,
      leagueName: league.name || null,
      country: league.country || null,
      leagueSlug: league.slug,

      home: home.team?.displayName || home.team?.name || "",
      away: away.team?.displayName || away.team?.name || "",

      homeTeamId: home.team?.id || null,
      awayTeamId: away.team?.id || null,

      date: event.date || "",
      status: status.description || "",
      completed,

      homeScore,
      awayScore,

      winner:
        completed && homeScore !== null && awayScore !== null
          ? homeScore > awayScore
            ? "home"
            : awayScore > homeScore
              ? "away"
              : "draw"
          : null,

      markets: []
    };
  }).filter(match => match && match.home && match.away);
}

async function runPool(items, worker, concurrency = CONCURRENCY) {
  const results = [];
  const failures = [];
  let index = 0;

  async function runWorker() {
    while (index < items.length) {
      const item = items[index++];

      try {
        results.push(await worker(item));
      } catch (error) {
        failures.push({
          id: item.id || null,
          league: item.league?.slug || item.leagueSlug || null,
          error: error.message
        });
      }
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(concurrency, items.length) },
      () => runWorker()
    )
  );

  return { results, failures };
}

async function getStatsHistory(league) {
  const url = `${STATS_BASE}/${league.folder}/results_2627.csv`;
  const csv = await getText(url);
  const rows = parseCSV(csv);

  return rows
    .map(row => ({
      ...row,

      ft_home: numericScore(row.ft_home),
      ft_away: numericScore(row.ft_away),

      ht_home: numericScore(row.ht_home),
      ht_away: numericScore(row.ht_away),

      home_shots: numericScore(row.home_shots),
      away_shots: numericScore(row.away_shots),

      home_target: numericScore(row.home_target),
      away_target: numericScore(row.away_target),

      home_fouls: numericScore(row.home_fouls),
      away_fouls: numericScore(row.away_fouls),

      home_corners: numericScore(row.home_corners),
      away_corners: numericScore(row.away_corners),

      home_corners_1h: numericScore(row.home_corners_1h),
      away_corners_1h: numericScore(row.away_corners_1h),

      home_corners_2h: numericScore(row.home_corners_2h),
      away_corners_2h: numericScore(row.away_corners_2h),

      home_yellow: numericScore(row.home_yellow),
      away_yellow: numericScore(row.away_yellow),

      home_red: numericScore(row.home_red),
      away_red: numericScore(row.away_red)
    }))
    .filter(row =>
      row.date &&
      row.home &&
      row.away &&
      row.ft_home !== null &&
      row.ft_away !== null
    );
}

function extractTeamStatistics(summary) {
  const teams = summary.boxscore?.teams || [];
  const output = [];

  for (const team of teams) {
    const statistics = (team.statistics || []).map(stat => ({
      name: stat.name || stat.label || stat.displayName || "",
      abbreviation: stat.abbreviation || null,
      displayValue: stat.displayValue ?? null,
      value: numericScore(stat.value),
      raw: stat
    }));

    output.push({
      teamId: team.team?.id || team.id || null,
      team: team.team?.displayName || team.team?.name || team.displayName || team.name || "",
      statistics
    });
  }

  return output;
}

function parseEventMinute(value) {
  const text = typeof value === "string"
    ? value
    : value?.displayValue || value?.clock?.displayValue || "";
  const parts = String(text).match(/\d{1,3}/g) || [];
  if (!parts.length) return null;
  const base = Number(parts[0]);
  const added = String(text).includes("+") ? Number(parts[1] || 0) : 0;
  return Number.isFinite(base + added) ? base + added : null;
}

function extractPlayerStatistics(summary) {
  const output = [];
  const groups = summary.boxscore?.players || [];

  for (const group of groups) {
    const teamName = group.team?.displayName || group.team?.name || "";
    for (const statisticGroup of group.statistics || []) {
      const labels = statisticGroup.labels || [];
      for (const athlete of statisticGroup.athletes || []) {
        const stats = athlete.stats || [];
        output.push({
          team: teamName,
          player: athlete.athlete?.displayName || athlete.athlete?.fullName || athlete.athlete?.name || "",
          playerId: athlete.athlete?.id || null,
          started: null,
          minutes: numericScore(stats[labels.findIndex(label => /minute/i.test(label))]),
          position: null,
          statistics: stats.map((value, index) => ({
            name: labels[index] || `stat_${index + 1}`,
            value
          }))
        });
      }
    }
  }

  // ESPN futbol özetlerinde oyuncu maç kadrosu çoğu zaman boxscore.players
  // yerine rosters alanında gelir. İlk 11 ve oyuna giren yedekler burada.
  const rawRosters = summary.rosters;
  const rosterGroups = Array.isArray(rawRosters)
    ? rawRosters.map((group, index) => ({
        group,
        side: index === 0 ? "home" : "away"
      }))
    : Object.entries(rawRosters || {}).map(([key, group]) => ({
        group,
        side: /away|visitor/i.test(key) ? "away" : /home|host/i.test(key) ? "home" : null
      })).filter(item => item.group && typeof item.group === "object");
  for (let teamIndex = 0; teamIndex < rosterGroups.length; teamIndex++) {
    const rosterGroup = rosterGroups[teamIndex].group || {};
    const side = rosterGroups[teamIndex].side || (teamIndex === 0 ? "home" : "away");
    const formTeam = summary.boxscore?.form?.[teamIndex]?.team;
    const boxTeam = summary.boxscore?.teams?.[teamIndex]?.team;
    const competitor = summary.header?.competitions?.[0]?.competitors?.find(item =>
      item.homeAway === side
    );
    const teamName = rosterGroup.team?.displayName || rosterGroup.team?.name ||
      formTeam?.displayName || boxTeam?.displayName ||
      competitor?.team?.displayName || (side === "home" ? summary.__match?.home : summary.__match?.away) || "";
    const rosterEntries = Array.isArray(rosterGroup.roster)
      ? rosterGroup.roster
      : Array.isArray(rosterGroup.athletes)
        ? rosterGroup.athletes
        : Array.isArray(rosterGroup.players)
          ? rosterGroup.players
          : [];

    for (const entry of rosterEntries) {
      const athlete = entry.athlete || {};
      const stats = Array.isArray(entry.stats) ? entry.stats.map(item => ({
        name: item.name || item.label || "",
        value: item.value ?? item.displayValue ?? null
      })) : [];
      const statMinutes = stats.find(item => /minute/i.test(item.name));
      const substitutionPlays = (entry.plays || []).filter(play => play.substitution);
      const subInPlay = substitutionPlays[0] || null;
      const subOutPlay = substitutionPlays[substitutionPlays.length - 1] || null;
      const subIn = entry.subbedIn && typeof entry.subbedIn === "object" && entry.subbedIn.didSub
        ? parseEventMinute(entry.subbedIn.clock)
        : entry.subbedIn === true ? parseEventMinute(subInPlay?.clock) : null;
      const subOut = entry.subbedOut && typeof entry.subbedOut === "object" && entry.subbedOut.didSub
        ? parseEventMinute(entry.subbedOut.clock)
        : entry.subbedOut === true ? parseEventMinute(subOutPlay?.clock) : null;
      let minutes = numericScore(statMinutes?.value);
      if (minutes === null) {
        if (entry.starter) minutes = subOut === null ? 90 : subOut;
        else if (subIn !== null) minutes = Math.max(0, (subOut ?? 90) - subIn);
        else minutes = 0;
      }
      output.push({
        team: teamName,
        player: athlete.displayName || athlete.fullName || athlete.name || "",
        playerId: athlete.id || null,
        started: entry.starter === true,
        minutes,
        position: entry.position?.name || entry.position?.abbreviation || null,
        subbedInAt: subIn,
        subbedOutAt: subOut,
        statistics: stats
      });
    }
  }

  const unique = new Map();
  for (const player of output.filter(item => item.player)) {
    const key = `${player.team}|${player.playerId || player.player}`;
    const previous = unique.get(key);
    const stats = new Map([
      ...(previous?.statistics || []),
      ...(player.statistics || [])
    ].map(item => [String(item.name), item]));
    unique.set(key, {
      ...(previous || {}),
      ...player,
      minutes: player.minutes ?? previous?.minutes ?? null,
      started: player.started ?? previous?.started ?? null,
      statistics: [...stats.values()]
    });
  }
  return [...unique.values()];
}

function extractPlayerEvents(summary, match) {
  const output = [];
  for (const event of Array.isArray(summary.keyEvents) ? summary.keyEvents : []) {
    const type = event.type?.type || event.type?.text || event.type || "";
    const description = [type, event.text, event.shortText].filter(Boolean).join(" ");
    const normalized = description.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    let kind = null;
    if (/own_goal/.test(normalized)) kind = "own_goal";
    else if (/penalty_goal|penalty_scored/.test(normalized)) kind = "penalty_goal";
    else if (/goal|scoring/.test(normalized)) kind = "goal";
    else if (/yellow_red_card|second_yellow/.test(normalized)) kind = "yellow_red_card";
    else if (/red_card/.test(normalized)) kind = "red_card";
    else if (/yellow_card/.test(normalized)) kind = "yellow_card";
    else if (/substitution/.test(normalized)) kind = "substitution";
    if (!kind) continue;

    const participants = (event.participants || []).map(item => ({
      name: item.athlete?.displayName || item.athlete?.fullName || item.athlete?.name || "",
      role: String(item.type?.text || item.type?.type || item.role || "").toLowerCase()
    })).filter(item => item.name);
    const playerParticipant = participants.find(item => /scorer|player|card|offender/.test(item.role)) || participants[0];
    const assistParticipant = participants.find(item => /assist/.test(item.role)) ||
      (["goal", "penalty_goal"].includes(kind) ? participants.find(item => item !== playerParticipant) : null);
    const substitutionIn = participants.find(item => /in|sub_on|player_in/.test(item.role));
    const substitutionOut = participants.find(item => /out|sub_off|player_out/.test(item.role));
    const team = event.team?.displayName || event.team?.name || "";
    const isHome = team && normalizeTeamName(team) === normalizeTeamName(match.home);
    output.push({
      type: kind,
      rawType: String(type),
      team,
      isHome: team ? isHome : null,
      player: playerParticipant?.name || null,
      assist: assistParticipant?.name || null,
      playerIn: substitutionIn?.name || (kind === "substitution" ? participants[0]?.name || null : null),
      playerOut: substitutionOut?.name || (kind === "substitution" ? participants[1]?.name || null : null),
      minute: parseEventMinute(event.clock),
      clock: event.clock?.displayValue || null,
      period: event.period?.number ?? null,
      text: event.text || event.shortText || ""
    });
  }
  return output;
}

function normalizeTeamName(value) {
  return String(value || "").toLowerCase().replace(/[ø]/g, "o").replace(/[æ]/g, "ae").replace(/[å]/g, "aa").replace(/[ä]/g, "a").replace(/[ö]/g, "o").replace(/[ð]/g, "d").replace(/[þ]/g, "th").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
}

async function getMatchStatistics(match) {
  const league = encodeURIComponent(match.leagueSlug);
  const event = encodeURIComponent(match.eventId);

  const url = `${ESPN_BASE}/${league}/summary?event=${event}`;
  const summary = await getJSON(url);

  const teamStatistics = extractTeamStatistics(summary);
  const playerStatistics = extractPlayerStatistics({
    ...summary,
    __match: match
  });
  const playerEvents = extractPlayerEvents(summary, match);

  const hasStatistics =
    teamStatistics.some(team => team.statistics.length > 0) ||
    playerStatistics.length > 0 ||
    playerEvents.length > 0;

  return {
    source: "ESPN public soccer summary API",
    fetchedAt: new Date().toISOString(),
    available: hasStatistics,
    teamStatistics,
    playerStatistics,
    playerEvents,
    playerDataStatus: playerStatistics.length || playerEvents.length ? "available" : "not_returned",
    statisticsStatus: hasStatistics ? "available" : "not_returned"
  };
}

function mergeStatistics(oldStats, newStats) {
  if (!oldStats) return newStats;
  if (!newStats) return oldStats;

  const oldTeams = oldStats.teamStatistics || [];
  const newTeams = newStats.teamStatistics || [];

  const teamMap = new Map();

  for (const team of oldTeams) {
    const key = String(team.teamId || team.team || "");
    teamMap.set(key, team);
  }

  for (const team of newTeams) {
    const key = String(team.teamId || team.team || "");
    const previous = teamMap.get(key);

    const statMap = new Map();

    for (const stat of previous?.statistics || []) {
      statMap.set(String(stat.name), stat);
    }

    for (const stat of team.statistics || []) {
      const old = statMap.get(String(stat.name));

      statMap.set(String(stat.name), {
        ...(old || {}),
        ...stat
      });
    }

    teamMap.set(key, {
      ...(previous || {}),
      ...team,
      statistics: [...statMap.values()]
    });
  }

  const playerMap = new Map();

  for (const player of [
    ...(oldStats.playerStatistics || []),
    ...(newStats.playerStatistics || [])
  ]) {
    const key = `${player.team}|${player.playerId || player.player}`;

    const previous = playerMap.get(key);
    const stats = new Map();

    for (const stat of previous?.statistics || []) {
      stats.set(String(stat.name), stat);
    }

    for (const stat of player.statistics || []) {
      stats.set(String(stat.name), stat);
    }

    playerMap.set(key, {
      ...(previous || {}),
      ...player,
      statistics: [...stats.values()]
    });
  }

  const eventMap = new Map();
  for (const event of [...(oldStats.playerEvents || []), ...(newStats.playerEvents || [])]) {
    const key = [
      event.type, event.team, event.minute, event.player, event.assist,
      event.playerIn, event.playerOut
    ].map(value => String(value ?? "")).join("|");
    eventMap.set(key, event);
  }

  const playerEvents = [...eventMap.values()];
  const hasStatistics =
    [...teamMap.values()].some(team => team.statistics?.length) ||
    playerMap.size > 0 ||
    playerEvents.length > 0;

  return {
    source: newStats.source || oldStats.source,
    fetchedAt: newStats.fetchedAt || oldStats.fetchedAt,
    available: hasStatistics,
    statisticsStatus: hasStatistics ? "available" : "not_returned",
    playerDataStatus: playerMap.size || playerEvents.length ? "available" : (newStats.playerDataStatus || oldStats.playerDataStatus || "not_returned"),
    teamStatistics: [...teamMap.values()],
    playerStatistics: [...playerMap.values()],
    playerEvents
  };
}

function mergeArchivedMatch(previous, current) {
  const oldStats = previous?.statistics || null;
  const newStats = current?.statistics || null;
  const merged = {
    ...(previous || {}),
    ...current,
    statistics: mergeStatistics(oldStats, newStats),
    firstSeenAt: previous?.firstSeenAt || new Date().toISOString()
  };
  const comparable = value => {
    if (!value) return null;
    const copy = { ...value };
    delete copy.firstSeenAt;
    delete copy.lastUpdatedAt;
    return JSON.stringify(copy);
  };
  const changed = !previous || comparable(previous) !== comparable(merged);
  merged.lastUpdatedAt = changed
    ? new Date().toISOString()
    : previous.lastUpdatedAt || new Date().toISOString();
  return merged;
}

async function getOddsForLeague(league, apiKey) {
  const params = new URLSearchParams({
    apiKey,
    regions: "eu",
    markets: "h2h,totals",
    oddsFormat: "decimal",
    dateFormat: "iso"
  });

  const url =
    `https://api.the-odds-api.com/v4/sports/${league.oddsKey}/odds?` +
    params.toString();

  const response = await fetch(url, {
    headers: { "User-Agent": "Tahminsel/5.4" },
    signal: AbortSignal.timeout(20000)
  });

  if (!response.ok) {
    throw new Error(`Odds API HTTP ${response.status}`);
  }

  return {
    events: await response.json(),
    remaining: response.headers.get("x-requests-remaining")
  };
}

function buildOddsMarkets(event) {
  const markets = [];

  for (const bookmaker of event.bookmakers || []) {
    for (const market of bookmaker.markets || []) {
      if (market.key === "h2h") {
        const outcomes = (market.outcomes || []).map(item => ({
          name:
            item.name === event.home_team
              ? "Ev Sahibi"
              : item.name === event.away_team
                ? "Deplasman"
                : item.name === "Draw"
                  ? "Beraberlik"
                  : item.name,

          odds: Number(item.price),
          model_probability: null
        }));

        if (outcomes.length) {
          markets.push({
            category: "Oranlar",
            name: bookmaker.title + " · Maç Sonucu",
            bookmaker: bookmaker.title,
            market_key: "h2h",
            outcomes
          });
        }
      }

      if (market.key === "totals") {
        const outcomes = (market.outcomes || [])
          .filter(item => Number(item.point) === 2.5)
          .map(item => ({
            name:
              String(item.name).toLowerCase() === "over"
                ? "Üst 2.5"
                : "Alt 2.5",

            odds: Number(item.price),
            model_probability: null
          }));

        if (outcomes.length) {
          markets.push({
            category: "Oranlar",
            name: bookmaker.title + " · 2.5 Gol Alt / Üst",
            bookmaker: bookmaker.title,
            market_key: "totals",
            outcomes
          });
        }
      }
    }
  }

  return markets;
}

function attachOddsToMatches(matches, events) {
  let matched = 0;

  for (const event of events) {
    const home = normalizeTeamName(event.home_team);
    const away = normalizeTeamName(event.away_team);
    const kickoff = Date.parse(event.commence_time || "");

    const match = matches.find(item => {
      if (
        normalizeTeamName(item.home) !== home ||
        normalizeTeamName(item.away) !== away
      ) {
        return false;
      }

      const matchTime = Date.parse(item.date || "");

      return (
        !Number.isFinite(kickoff) ||
        !Number.isFinite(matchTime) ||
        Math.abs(kickoff - matchTime) <= 18 * 60 * 60 * 1000
      );
    });

    if (!match) continue;

    const markets = buildOddsMarkets(event);

    if (markets.length) {
      match.markets.push(...markets);
      matched++;
    }
  }

  return matched;
}

async function main() {
  console.log("Tahminsel veri güncellemesi başladı.");

  const previousArchive = readJSONFile(ARCHIVE_FILE, {
    updated_at: null,
    source: "Tahminsel kalıcı maç arşivi",
    matches: []
  });

  const archiveMap = new Map(
    (Array.isArray(previousArchive.matches) ? previousArchive.matches : [])
      .filter(match => match && match.id)
      .map(match => [String(match.id), match])
  );

  const dates = [];

  for (let i = -DAYS_BACK; i <= DAYS_AHEAD; i++) {
    const day = new Date();
    day.setUTCDate(day.getUTCDate() + i);
    dates.push(dateCode(day));
  }

  const tasks = [];

  for (const league of ESPN_FIXTURE_LEAGUES) {
    for (const date of dates) {
      tasks.push({ league, date });
    }
  }

  console.log(`Tanımlı lig sayısı: ${LEAGUES.length}`);
  console.log(`ESPN destekli fikstür ligi: ${ESPN_FIXTURE_LEAGUES.length}`);
  console.log(`ESPN fikstür isteği: ${tasks.length}`);

  const { results: matchGroups, failures } = await runPool(
    tasks,
    task => getMatches(task.league, task.date)
  );

  const uniqueMatches = [
    ...new Map(
      matchGroups.flat().map(match => [match.id, match])
    ).values()
  ].sort((a, b) => a.date.localeCompare(b.date));

  console.log("Lig istatistik geçmişi indiriliyor...");

  const statsHistory = {};
  const statsFailures = [];

  await Promise.all(
    LEAGUES.map(async league => {
      if (league.statsHistory === false) {
        statsHistory[league.slug] = [];
        return;
      }
      try {
        statsHistory[league.slug] = await getStatsHistory(league);
        console.log(
          `${league.name}: ${statsHistory[league.slug].length} geçmiş maç`
        );
      } catch (error) {
        statsHistory[league.slug] = [];
        statsFailures.push({
          league: league.slug,
          error: error.message
        });
      }
    })
  );

  const completedMatches = uniqueMatches.filter(match =>
    match.completed &&
    match.homeScore !== null &&
    match.awayScore !== null
  );

  console.log(`Tamamlanan maç: ${completedMatches.length}`);

  // Önceden arşivlenmiş maçların skor ve kimlik bilgileri korunur.
  // Güncel ESPN sonuçları mevcutsa eski kayıtlar güncellenir.
  for (const match of completedMatches) {
    const previous = archiveMap.get(String(match.id));

    archiveMap.set(
      String(match.id),
      mergeArchivedMatch(previous, {
        ...match,
        completedAt: previous?.completedAt || new Date().toISOString(),
        archivedAt: previous?.archivedAt || new Date().toISOString(),
        archived: true
      })
    );
  }

  // İstatistikleri henüz alınmamış veya daha önce başarısız olmuş
  // tamamlanmış maçlar tekrar denenir.
  const retryCutoff =
    Date.now() - ARCHIVE_STATS_RETRY_DAYS * 24 * 60 * 60 * 1000;
  const playerBackfillCutoff =
    Date.now() - PLAYER_STATS_BACKFILL_DAYS * 24 * 60 * 60 * 1000;

  const statsCandidates = [...archiveMap.values()].filter(match => {
    if (!match.completed) return false;

    const kickoff = Date.parse(match.date || "");
    const hasStats = match.statistics?.available === true;
    const hasPlayerData =
      (match.statistics?.playerStatistics || []).length > 0 ||
      (match.statistics?.playerEvents || []).length > 0;

    if (hasStats && hasPlayerData) return false;

    if (hasStats) {
      const lastPlayerAttempt = Date.parse(match.lastPlayerStatisticsAttemptAt || "");
      const playerRetryDue = !Number.isFinite(lastPlayerAttempt) ||
        Date.now() - lastPlayerAttempt >= PLAYER_STATS_BACKFILL_DAYS * 24 * 60 * 60 * 1000;
      return Number.isFinite(kickoff) && kickoff >= playerBackfillCutoff && playerRetryDue;
    }

    const lastAttempt = Date.parse(
      match.lastStatisticsAttemptAt || match.statistics?.fetchedAt || ""
    );
    const retryDue =
      !Number.isFinite(lastAttempt) ||
      Date.now() - lastAttempt >= ARCHIVE_STATS_RETRY_DAYS * 24 * 60 * 60 * 1000;

    return (!Number.isFinite(kickoff) || kickoff >= retryCutoff) && retryDue;
  });

  console.log(`Maç istatistikleri denenecek: ${statsCandidates.length}`);

  const statsResult = await runPool(
    statsCandidates,
    async match => {
      const statistics = await getMatchStatistics(match);

      return {
        id: String(match.id),
        statistics
      };
    },
    4
  );

  for (const result of statsResult.results) {
    const previous = archiveMap.get(result.id);

    if (!previous) continue;

    archiveMap.set(result.id, {
      ...previous,
      statistics: mergeStatistics(
        previous.statistics,
        result.statistics
      ),
      lastStatisticsAttemptAt:
        result.statistics?.fetchedAt || new Date().toISOString(),
      lastPlayerStatisticsAttemptAt:
        result.statistics?.fetchedAt || new Date().toISOString(),
      lastUpdatedAt: new Date().toISOString()
    });
  }

  // Hata alan maçlar arşivden çıkarılmaz.
  for (const failure of statsResult.failures) {
    const previous = archiveMap.get(String(failure.id));

    if (previous) {
      archiveMap.set(String(failure.id), {
        ...previous,
        statistics: previous.statistics || {
          available: false,
          statisticsStatus: "pending",
          teamStatistics: [],
          playerStatistics: []
        },
        statisticsError: failure.error,
        lastStatisticsAttemptAt: new Date().toISOString(),
        lastPlayerStatisticsAttemptAt: new Date().toISOString()
      });
    }
  }

  const archiveMatches = [...archiveMap.values()]
    .map(enrichLeagueIdentity)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const archiveStatsCount = archiveMatches.filter(
    match => match.statistics?.available === true
  ).length;

  const archive = {
    updated_at: new Date().toISOString(),
    source: "ESPN public soccer API",
    description: "Tamamlanmış maçların kalıcı skor ve istatistik arşivi",
    total_matches: archiveMatches.length,
    matches_with_statistics: archiveStatsCount,
    matches_waiting_for_statistics:
      archiveMatches.length - archiveStatsCount,
    matches: archiveMatches
  };

  // Tam arşiv korunur; tarayıcıya yalnızca uygulamanın kullandığı
  // takım istatistikleri gönderilir. Oyuncu detayları ve ham API yükleri
  // ana arşivde kalır, mobil istemciye gereksiz yere indirilmez.
  writeJSONFile(ARCHIVE_FILE, archive);

  // Her biten karşılaşma bağımsız bir JSON dosyası olarak saklanır.
  // Böylece tek bir büyük arşiv dosyasına bağlı kalmadan maç bazında
  // geçmiş istatistik havuzu oluşturulur.
  const MATCH_POOL_DIR = path.join(DATA_DIR, "match-pool");
  fs.mkdirSync(MATCH_POOL_DIR, { recursive: true });
  const matchPoolIndex = archiveMatches.map(match => {
    const leagueFolder = String(match.leagueSlug || "other")
      .replace(/[^a-z0-9._-]/gi, "_");
    const matchFile = String(match.id).replace(/[^a-z0-9._-]/gi, "_") + ".json";
    const relativePath = path.posix.join("data", "match-pool", leagueFolder, matchFile);
    const absolutePath = path.join(process.cwd(), relativePath);
    const serialized = JSON.stringify(match, null, 2) + "\n";
    fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
    if (!fs.existsSync(absolutePath) ||
        fs.readFileSync(absolutePath, "utf8") !== serialized) {
      fs.writeFileSync(absolutePath, serialized, "utf8");
    }
    return {
      id: String(match.id),
      league: match.league,
      country: match.country || null,
      leagueName: match.leagueName || null,
      leagueSlug: match.leagueSlug,
      home: match.home,
      away: match.away,
      date: match.date,
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      statisticsAvailable: match.statistics?.available === true,
      teamStatisticsCount: (match.statistics?.teamStatistics || []).length,
      playerStatisticsCount: (match.statistics?.playerStatistics || []).length,
      playerEventsCount: (match.statistics?.playerEvents || []).length,
      path: relativePath
    };
  });
  writeJSONFile(path.join(MATCH_POOL_DIR, "index.json"), {
    updated_at: new Date().toISOString(),
    description: "Her karşılaşmanın tam istatistik kaydına giden bağımsız dosya dizini",
    total_matches: matchPoolIndex.length,
    matches_with_statistics: matchPoolIndex.filter(item => item.statisticsAvailable).length,
    matches: matchPoolIndex
  });

  const publicArchive = {
    updated_at: archive.updated_at,
    source: archive.source,
    description: "Uygulama için hafifletilmiş arşiv görünümü; tam arşiv ayrıca korunur.",
    total_matches: archive.total_matches,
    matches_with_statistics: archive.matches_with_statistics,
    matches: archiveMatches.map(match => ({
      id: match.id,
      eventId: match.eventId,
      league: match.league,
      country: match.country || null,
      leagueName: match.leagueName || null,
      leagueSlug: match.leagueSlug,
      home: match.home,
      away: match.away,
      homeTeamId: match.homeTeamId,
      awayTeamId: match.awayTeamId,
      date: match.date,
      completedAt: match.completedAt || null,
      archivedAt: match.archivedAt || null,
      status: match.status,
      completed: match.completed,
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      winner: match.winner,
      archived: match.archived,
      statistics: match.statistics ? {
        available: match.statistics.available === true,
        statisticsStatus: match.statistics.statisticsStatus || null,
        source: match.statistics.source || null,
        fetchedAt: match.statistics.fetchedAt || null,
        teamStatistics: (match.statistics.teamStatistics || []).map(team => ({
          teamId: team.teamId || null,
          team: team.team || "",
          statistics: (team.statistics || []).map(stat => ({
            name: stat.name || "",
            abbreviation: stat.abbreviation || null,
            displayValue: stat.displayValue ?? null,
            value: stat.value ?? null
          }))
        }))
      } : null,
      lastUpdatedAt: match.lastUpdatedAt || null
    }))
  };
  writeJSONFile(ARCHIVE_PUBLIC_FILE, publicArchive);
  const publicArchiveBytes = fs.statSync(ARCHIVE_PUBLIC_FILE).size;
  console.log(`Hafif arşiv boyutu: ${(publicArchiveBytes / 1024 / 1024).toFixed(2)} MB`);

  // Oran toplama ayrı workflow'da yürütülür. Burada ikinci kez API çağrısı
  // yapmıyoruz; böylece 500 kredilik kota fikstür güncellemesinde tüketilmez.
  const oddsCalls = 0;
  const oddsEvents = 0;
  const oddsMatched = 0;
  const oddsRemaining = null;
  const oddsFailures = [];

  const history = uniqueMatches.filter(match =>
    match.completed &&
    match.homeScore !== null &&
    match.awayScore !== null
  );

  const statsCount = Object.values(statsHistory)
    .reduce((total, rows) => total + rows.length, 0);

  const fixtureFailuresByLeague = failures.reduce((summary, failure) => {
    const league = failure.league || "unknown";
    summary[league] = (summary[league] || 0) + 1;
    return summary;
  }, {});

  const output = {
    updated_at: new Date().toISOString(),

    source: [
      "ESPN public soccer API",
      "Open Matchday historical statistics",
      "The Odds API when configured"
    ],

    leagues: LEAGUES.map(league => ({
      slug: league.slug,
      name: league.name
    })),

    days_back: DAYS_BACK,
    days_ahead: DAYS_AHEAD,

    requests_total: tasks.length,
    requests_failed: failures.length,
    fixture_failures: failures,
    fixture_failures_by_league: fixtureFailuresByLeague,

    odds_calls: oddsCalls,
    odds_events_count: oddsEvents,
    odds_matched_matches: oddsMatched,
    odds_credits_remaining: oddsRemaining,
    odds_failures: oddsFailures,

    stats_history_count: statsCount,
    stats_failures: statsFailures,

    matches_count: uniqueMatches.length,
    completed_matches_count: history.length,

    archive_matches_count: archiveMatches.length,
    archive_matches_with_statistics: archiveStatsCount,
    archive_statistics_failures: statsResult.failures.length,
    archive_missing_identity_count: archiveMatches.filter(match =>
      !match.country || !match.leagueName || !match.leagueSlug
    ).length,
    archive_missing_identity_examples: archiveMatches.filter(match =>
      !match.country || !match.leagueName || !match.leagueSlug
    ).slice(0, 10).map(match => ({
      id: match.id, home: match.home, away: match.away,
      country: match.country || null, leagueName: match.leagueName || null,
      leagueSlug: match.leagueSlug || null
    })),

    matches: uniqueMatches,
    history,

    stats_history: statsHistory
  };

  writeJSONFile(LATEST_FILE, output);

  console.log("--------------------------------");
  console.log(`Toplam maç: ${uniqueMatches.length}`);
  console.log(`Oynanmış maç: ${history.length}`);
  console.log(`Lig istatistik geçmişi: ${statsCount}`);
  console.log(`Kalıcı arşiv maç sayısı: ${archiveMatches.length}`);
  console.log(`İstatistiği bulunan arşiv maçı: ${archiveStatsCount}`);
  console.log(`İstatistik bekleyen maç: ${archiveMatches.length - archiveStatsCount}`);
  console.log(`İstatistik isteği başarısız: ${statsResult.failures.length}`);
  console.log(`Başarısız ESPN fikstür isteği: ${failures.length}`);
  console.log("Fikstür hataları liglere göre: " + JSON.stringify(fixtureFailuresByLeague));
  console.log(`Oran eşleşen maç: ${oddsMatched}`);
  console.log("latest.json, tam arşiv ve hafif istemci arşivi oluşturuldu.");
}

if (require.main === module) {
  main().catch(error => {
    console.error("Tahminsel güncelleme hatası:", error);
    process.exit(1);
  });
}

module.exports = {
  parseEventMinute,
  extractTeamStatistics,
  extractPlayerStatistics,
  extractPlayerEvents,
  getMatchStatistics,
  mergeStatistics
};
