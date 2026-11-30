"use strict";

const BASE = "https://www.livesport.com";
const SIGNATURE = "SW9D1eZo";
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";

async function request(url, accept = "*/*") {
  const response = await fetch(url, {
    headers: {
      "User-Agent": UA,
      "Accept": accept,
      "Referer": BASE + "/en/",
      "Origin": BASE,
      "x-fsign": SIGNATURE
    },
    signal: AbortSignal.timeout(8000)
  });
  const body = await response.text();
  return { status: response.status, url: response.url, body };
}

function extractFields(block) {
  const result = {};
  for (const item of block.split("¬")) {
    const index = item.indexOf("÷");
    if (index > 0) result[item.slice(0, index)] = item.slice(index + 1);
  }
  return result;
}

async function main() {
  const feed = await request(BASE + "/x/feed/f_1_0_3_en-us_1");
  if (feed.status !== 200) throw new Error("scoreboard feed HTTP " + feed.status);
  const competitions = [];
  for (const block of feed.body.split("~")) {
    const fields = extractFields(block);
    const path = fields.ZL;
    if (!path || !path.startsWith("/soccer/")) continue;
    if (!competitions.some(item => item.path === path)) {
      competitions.push({ path, name: fields.ZA || "", candidateId: fields.ZEE || "", alternateId: fields.ZC || "" });
    }
  }

  const results = [];
  for (const competition of competitions.slice(0, 5)) {
    const pageUrl = BASE + competition.path + "results/";
    const page = await request(pageUrl, "text/html,*/*");
    const html = page.body;
    const ids = {};
    for (const key of ["tournament_id", "season_id", "tournamentId", "seasonId", "tournamentIdEncoded", "seasonIdEncoded"]) {
      const patterns = [
        new RegExp(key + "\s*[=:]\s*[\"']?([A-Za-z0-9_-]{4,30})", "i"),
        new RegExp("[\\\"']" + key + "[\\\"']\s*:\s*[\"']?([A-Za-z0-9_-]{4,30})", "i")
      ];
      for (const pattern of patterns) {
        const match = html.match(pattern);
        if (match) { ids[key] = match[1]; break; }
      }
    }
    const context = [];
    for (const needle of ["tournament_id", "season_id", "tournamentId", "seasonId"]) {
      const at = html.indexOf(needle);
      if (at >= 0) context.push(html.slice(Math.max(0, at - 100), at + 180));
    }
    const tournamentId = (html.match(/tournamentId:\s*"([A-Za-z0-9]+)"/) || [])[1] || ids.tournamentId || "";
    const seasonId = (html.match(/seasonId:\s*(\d+)/) || [])[1] || "";
    const feedCandidates = [];
    const candidateIds = [...new Set([ids.tournament_id, tournamentId, competition.alternateId].filter(Boolean))];
    const hosts = [
      BASE,
      "https://500.flashscore.ninja/500",
      "https://2.flashscore.ninja/2"
    ];
    const feedPaths = candidateIds.flatMap(id => [
      "/x/feed/tr_1_" + id + "_" + seasonId + "_0_2_en_1",
      "/x/feed/tr_1_" + id + "_" + seasonId + "_0_2_en-us_1"
    ]);
    const probes = await Promise.all(hosts.flatMap(host => feedPaths.map(async feedPath => {
      try {
        const archive = await request(host + feedPath);
        const matchIds = [...archive.body.matchAll(/AA÷([A-Za-z0-9]+)/g)].map(match => match[1]);
        return {
          host, feedPath, status: archive.status, bytes: Buffer.byteLength(archive.body),
          matchCount: matchIds.length, sampleIds: matchIds.slice(0, 5), sample: archive.body.slice(0, 120)
        };
      } catch (error) {
        return { host, feedPath, error: error.message };
      }
    })));
    feedCandidates.push(...probes);
    const htmlMatchIds = [...html.matchAll(/AA÷([A-Za-z0-9]+)/g)].map(match => match[1]);
    const eventIdMentions = [...html.matchAll(/eventId.{0,30}/g)].slice(0, 5).map(match => match[0]);
    results.push({
      competition,
      pageStatus: page.status,
      pageUrl: page.url,
      htmlBytes: Buffer.byteLength(html),
      ids,
      tournamentId,
      seasonId,
      feedCandidates,
      context
    });
  }

  console.log("TOURNAMENT_DISCOVERY", JSON.stringify(results));
  console.log("TOURNAMENT_DISCOVERY_TEST=PASS");
}

main().catch(error => {
  console.error("TOURNAMENT_DISCOVERY_TEST=FAIL", error.message);
  process.exit(1);
});
