"use strict";

const BASE = "https://www.livesport.com";
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";
async function get(url, accept = "*/*") {
  const response = await fetch(url, {
    headers: { "User-Agent": UA, "Accept": accept, "Referer": BASE + "/en/", "Origin": BASE, "x-fsign": "SW9D1eZo" },
    signal: AbortSignal.timeout(10000)
  });
  const body = await response.text();
  return { status: response.status, url: response.url, body };
}
function fields(block) {
  const out = {};
  for (const item of block.split("¬")) {
    const i = item.indexOf("÷");
    if (i > 0) out[item.slice(0, i)] = item.slice(i + 1);
  }
  return out;
}
async function main() {
  const feed = await get(BASE + "/x/feed/f_1_0_3_en-us_1");
  if (feed.status !== 200) throw new Error("feed HTTP " + feed.status);
  const events = feed.body.split("~").map(fields).filter(item => item.AA);
  const samples = events.slice(0, 8).map(item => ({
    id: item.AA, home: item.AE, away: item.AF, homeTeamId: item.AU, awayTeamId: item.AV,
    homePath: item.WU, awayPath: item.WV, tournament: item.ZA, date: item.AD
  }));
  const targets = [];
  const event = events.find(item => /rosario-central/i.test(item.WU || "")) || events[5] || events[0];
  const graph = await get("https://1.ds.lsapp.eu/pq_graphql?_hash=dlie2&eventId=" + encodeURIComponent(event.AA) + "&projectId=1");
  const h2h = await get(BASE + "/x/feed/df_hh_1_" + encodeURIComponent(event.AA));
  const h2hIds = [...h2h.body.matchAll(/AA÷([A-Za-z0-9]{8})/g)].map(match => match[1]);
  let graphData = {};
  try { graphData = JSON.parse(graph.body)?.data?.findEventById || {}; } catch {}
  const participantIds = (graphData.eventParticipants || []).map(item => ({
    id: item.id, name: item.name, type: item.type, slug: item.slug, url: item.url
  }));
  for (const [side, slug] of [["home", event.WU], ["away", event.WV]]) {
    const participant = participantIds.find(item =>
      (side === "home" && /HOME/i.test(JSON.stringify(item.type))) ||
      (side === "away" && /AWAY/i.test(JSON.stringify(item.type)))
    );
    const candidates = [];
    if (slug && participant?.id) candidates.push(BASE + "/en/team/" + slug + "/" + participant.id + "/results/");
    if (slug && participant?.id) candidates.push(BASE + "/en/team/" + slug + "/" + participant.id + "/");
    for (const url of [...new Set(candidates)]) {
      try {
        const page = await get(url, "text/html,*/*");
        const ids = [...page.body.matchAll(/AA÷([A-Za-z0-9]+)/g)].map(match => match[1]);
        targets.push({
          side, url: page.url, status: page.status, bytes: Buffer.byteLength(page.body),
          matchIds: [...new Set(ids)].slice(0, 12),
          snippets: ["results", "eventId", "AA÷", "teamPage"].map(needle => {
            const i = page.body.indexOf(needle);
            return i >= 0 ? page.body.slice(Math.max(0, i - 80), i + 180) : null;
          }).filter(Boolean).slice(0, 3)
        });
      } catch (error) { targets.push({ side, url, error: error.message }); }
    }
  }
  console.log("TEAM_FEED_SAMPLES", JSON.stringify(samples));
  console.log("TEAM_RAW_BLOCK", feed.body.split("~").find(block => block.includes("AA÷"))?.slice(0, 1200));
  const { parseH2HFeed, fetchLivesportEvent } = require("./livesport-player-data.js");
  const parsedHistory = parseH2HFeed(h2h.body, 5);
  const sectionCounts = Object.fromEntries(Object.entries(parsedHistory.teams).map(([team, matches]) => [team, matches.length]));
  const firstSection = Object.values(parsedHistory.teams)[0] || [];
  const previousMatch = firstSection.find(item => item.id !== event.AA);
  let historicalDetail = null;
  if (previousMatch) {
    const detail = await fetchLivesportEvent(previousMatch.id, previousMatch);
    historicalDetail = {
      id: detail.id,
      date: detail.date,
      home: detail.home,
      away: detail.away,
      players: detail.players.length,
      playersWithStats: detail.players.filter(player => Object.keys(player.statistics || {}).length > 0).length,
      playersWithRatings: detail.players.filter(player => Number.isFinite(player.statistics?.rating)).length
    };
    if (detail.players.length < 18) throw new Error("Historical match player detail coverage below 18 players.");
  }
  if (Object.keys(parsedHistory.teams).length < 2 || !previousMatch) {
    throw new Error("Recent matches for both teams were not parsed.");
  }
  console.log("TEAM_GRAPHQL_PARTICIPANTS", JSON.stringify(participantIds));
  console.log("MATCH_H2H_FEED", JSON.stringify({status:h2h.status,bytes:Buffer.byteLength(h2h.body),matchIds:[...new Set(h2hIds)].slice(0,30),sample:h2h.body.slice(0,1800)}));
  console.log("RECENT_TEAM_SECTIONS", JSON.stringify(sectionCounts));
  console.log("HISTORICAL_PLAYER_DETAIL", JSON.stringify(historicalDetail));
  console.log("TEAM_HISTORY_PAGES", JSON.stringify(targets));
  console.log("TEAM_HISTORY_TEST=PASS");
}
main().catch(error => { console.error("TEAM_HISTORY_TEST=FAIL", error.message); process.exit(1); });
