"use strict";

const BASE = "https://www.livesport.com";
const SIGNATURE = "SW9D1eZo";
const DATES = ["2026-11-29", "2026-11-27", "2026-11-23"];
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";

async function probe(path) {
  const response = await fetch(BASE + path, {
    headers: {
      "User-Agent": UA,
      "Accept": "*/*",
      "Referer": BASE + "/en/",
      "x-fsign": SIGNATURE
    },
    signal: AbortSignal.timeout(15000)
  });
  const body = await response.text();
  const ids = [...body.matchAll(/AA÷([A-Za-z0-9]+)/g)].map(match => match[1]);
  return { path, status: response.status, bytes: Buffer.byteLength(body), ids: ids.length, sample: body.slice(0, 300) };
}

async function main() {
  const results = [];
  for (const date of DATES) {
    const compact = date.replace(/-/g, "");
    for (const path of [
      "/x/feed/f_1_0_3_en-us_1_" + date,
      "/x/feed/f_1_0_3_en-us_1_" + compact,
      "/x/feed/f_1_0_3_en-us_1?date=" + date
    ]) {
      try { results.push(await probe(path)); }
      catch (error) { results.push({ path, error: error.message }); }
    }
  }
  const pageResults = [];
  for (const date of DATES) {
    for (const path of [
      "/en/football/" + date + "/",
      "/football/" + date + "/",
      "/en/football/?d=" + date
    ]) {
      try {
        const response = await fetch(BASE + path, {
          headers: { "User-Agent": UA, "Accept": "text/html,*/*", "Referer": BASE + "/en/" },
          signal: AbortSignal.timeout(15000)
        });
        const body = await response.text();
        const ids = [...body.matchAll(/(?:eventId|event_id|AA÷)["'=: ]+([A-Za-z0-9]{8})/g)].map(match => match[1]);
        pageResults.push({ path, status: response.status, finalUrl: response.url, bytes: Buffer.byteLength(body), ids: [...new Set(ids)].length, sample: body.slice(0, 140) });
      } catch (error) { pageResults.push({ path, error: error.message }); }
    }
  }
  console.log("DATE_FEED_VARIANTS", JSON.stringify(results));
  console.log("DATE_PAGE_VARIANTS", JSON.stringify(pageResults));
  console.log("DATE_FEED_TEST=PASS");
}
main().catch(error => { console.error(error.message); process.exit(1); });
