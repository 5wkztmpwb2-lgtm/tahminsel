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
  for (const event of events.slice(0, 2)) {
    for (const [side, slug, teamId, path] of [
      ["home", event.WU, event.AU, event.WU],
      ["away", event.WV, event.AV, event.WV]
    ]) {
      const candidates = [];
      if (path && path.startsWith("/")) candidates.push(BASE + path.replace(/\/$/, "") + "/results/");
      if (slug && teamId) candidates.push(BASE + "/team/" + slug + "/" + teamId + "/results/");
      for (const url of [...new Set(candidates)]) {
        try {
          const page = await get(url, "text/html,*/*");
          const ids = [...page.body.matchAll(/(?:AA÷|eventId.{0,10}[\\"'])([A-Za-z0-9]{8})/g)].map(match => match[1]);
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
  }
  console.log("TEAM_FEED_SAMPLES", JSON.stringify(samples));
  console.log("TEAM_HISTORY_PAGES", JSON.stringify(targets));
  console.log("TEAM_HISTORY_TEST=PASS");
}
main().catch(error => { console.error("TEAM_HISTORY_TEST=FAIL", error.message); process.exit(1); });
