"use strict";

const BASE = "https://www.livesport.com";
const HOME_PATH = "/en/";
const USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function request(url, headers = {}) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      "Accept": "text/html,application/xhtml+xml,application/json,text/plain,*/*",
      "Accept-Language": "en-US,en;q=0.9,tr;q=0.8",
      "Referer": BASE + HOME_PATH,
      "Origin": BASE,
      ...headers
    },
    signal: AbortSignal.timeout(20000),
    redirect: "follow"
  });
  return { status: response.status, url: response.url, text: await response.text() };
}

async function findSignature(html) {
  const inline = [...html.matchAll(/(?:x-fsign|xFsign|fsign)[^\w]{0,20}["']([A-Za-z0-9_-]{6,40})["']/gi)]
    .map(match => match[1]);
  if (inline.length) return inline[0];

  const scripts = [...html.matchAll(/<script[^>]+src=["']([^"']+\.js(?:\?[^"']*)?)["']/gi)]
    .map(match => new URL(match[1], BASE).href)
    .slice(0, 25);

  for (const url of scripts) {
    try {
      const result = await request(url, { "Accept": "*/*" });
      if (result.status !== 200) continue;
      const match = result.text.match(/(?:x-fsign|xFsign|fsign)[^\w]{0,30}["']([A-Za-z0-9_-]{6,40})["']/i)
        || result.text.match(/["']SW9D1eZo["']/);
      if (match) return match[1] || match[0].replace(/["']/g, "");
    } catch (_) {}
  }
  return "SW9D1eZo";
}

async function main() {
  const homepage = await request(BASE + HOME_PATH);
  console.log("HOMEPAGE", JSON.stringify({
    status: homepage.status,
    finalUrl: homepage.url,
    bytes: Buffer.byteLength(homepage.text),
    htmlTitle: (homepage.text.match(/<title[^>]*>(.*?)<\/title>/i) || [])[1] || null
  }));

  if (homepage.status < 200 || homepage.status >= 400) {
    throw new Error("Livesport ana sayfası erişilemedi: HTTP " + homepage.status);
  }

  const signature = await findSignature(homepage.text);
  console.log("SIGNATURE", signature === "SW9D1eZo" ? "known-public-fallback" : "extracted-from-public-site");

  const endpoints = [
    "/x/feed/f_1_0_3_en-us_1",
    "/x/feed/f_1_0_3_en_1"
  ];

  let success = false;
  let firstFeed = "";
  for (const endpoint of endpoints) {
    try {
      const result = await request(BASE + endpoint, {
        "x-fsign": signature,
        "Accept": "*/*",
        "Cache-Control": "no-cache"
      });
      const trimmed = result.text.trim();
      const looksLikeFeed = result.status === 200 && trimmed.length > 100 &&
        !/^\s*</.test(trimmed) && !/not found|forbidden|unauthorized/i.test(trimmed.slice(0, 500));
      console.log("FEED", JSON.stringify({
        endpoint,
        status: result.status,
        bytes: Buffer.byteLength(result.text),
        contentType: result.text.trim().startsWith("{") ? "json" : "text-feed-or-html",
        looksLikeFeed,
        sample: trimmed.slice(0, 180)
      }));
      if (looksLikeFeed) { success = true; firstFeed = trimmed; }
    } catch (error) {
      console.log("FEED_ERROR", endpoint, error.message);
    }
  }

  if (success) {
    const matchIds = [...firstFeed.matchAll(/AA÷([A-Za-z0-9]+)/g)]
      .map(match => match[1]).filter((value, index, all) => all.indexOf(value) === index);
    console.log("MATCH_IDS", JSON.stringify({ count: matchIds.length, sample: matchIds.slice(0, 5) }));
    const firstMatchRecord = firstFeed.split("~").find(record => /(?:^|¬)AA÷/.test(record)) || "";
    console.log("MATCH_RECORD_SAMPLE", firstMatchRecord.slice(0, 1100));
    const eventId = matchIds[0];
    if (eventId) {
      for (const detailFeed of ["df_st_1_", "df_li_1_", "df_sui_1_", "df_tl_1_"]) {
        try {
          const result = await request(BASE + "/x/feed/" + detailFeed + eventId, {
            "x-fsign": signature,
            "Accept": "*/*",
            "Cache-Control": "no-cache"
          });
          const body = result.text.trim();
          console.log("DETAIL", JSON.stringify({
            feed: detailFeed,
            eventId,
            status: result.status,
            bytes: Buffer.byteLength(body),
            nonEmpty: body.length > 0,
            sample: body.slice(0, 140)
          }));
        } catch (error) {
          console.log("DETAIL_ERROR", detailFeed, error.message);
        }
      }

      let lineupMatch = null;
      for (const candidateId of matchIds.slice(0, 40)) {
        try {
          const result = await request(BASE + "/x/feed/df_li_1_" + candidateId, {
            "x-fsign": signature,
            "Accept": "*/*"
          });
          const body = result.text.trim();
          if (result.status === 200 && body.length > 20 && body !== "0") {
            lineupMatch = { eventId: candidateId, bytes: Buffer.byteLength(body), sample: body.slice(0, 180) };
            break;
          }
        } catch (_) {}
      }
      console.log("LINEUP_SAMPLE", JSON.stringify(lineupMatch || { available: false, checked: Math.min(40, matchIds.length) }));

      let playerStatsSample = null;
      let playerStatsDetail = null;
      for (const candidateId of matchIds.slice(0, 24)) {
        try {
          const playerUrl = "https://1.ds.lsapp.eu/pq_graphql?_hash=epmsd&eventId=" + encodeURIComponent(candidateId) + "&providerId=7";
          const result = await request(playerUrl, {
            "x-fsign": signature,
            "Accept": "application/json, text/plain, */*",
            "Referer": BASE + "/en/"
          });
          const body = result.text.trim();
          let parsed = null;
          try { parsed = JSON.parse(body); } catch (_) {}
          const eventData = parsed?.data?.findEventPMSById || null;
          const entries = eventData?.stats?.entries || [];
          const ratings = eventData?.ratings || [];
          if (entries.length || ratings.length) {
            playerStatsSample = {
              eventId: candidateId,
              status: result.status,
              bytes: Buffer.byteLength(body),
              statEntries: entries.length,
              ratings: ratings.length
            };
            playerStatsDetail = {
              firstEntry: entries[0] || null,
              firstRating: ratings[0] || null
            };
            break;
          }
        } catch (_) {}
      }
      console.log("PLAYER_STATS_SAMPLE", JSON.stringify(playerStatsSample || {
        available: false,
        checked: Math.min(24, matchIds.length),
        note: "No player-stat entries or ratings found in this sample."
      }));
      console.log("PLAYER_STATS_FIELDS", JSON.stringify(playerStatsDetail));
      if (playerStatsSample) {
        for (const projectId of [1, 2]) {
          try {
            const lineupUrl = "https://1.ds.lsapp.eu/pq_graphql?_hash=dlie2&eventId=" + encodeURIComponent(playerStatsSample.eventId) + "&projectId=" + projectId;
            const result = await request(lineupUrl, {
              "x-fsign": signature,
              "Accept": "application/json, text/plain, */*",
              "Referer": BASE + "/en/"
            });
            const body = result.text.trim();
            let parsed = null;
            try { parsed = JSON.parse(body); } catch (_) {}
            const eventDetail = parsed?.data?.findEventById || null;
            console.log("LINEUP_GRAPHQL", JSON.stringify({
              projectId,
              status: result.status,
              bytes: Buffer.byteLength(body),
              dataKeys: Object.keys(parsed?.data || {}),
              eventKeys: Object.keys(eventDetail || {}),
              participants: (eventDetail?.eventParticipants || []).slice(0, 2).map(item => ({
                keys: Object.keys(item || {}),
                sample: JSON.stringify(item).slice(0, 700),
                firstPlayer: item?.lineup?.players?.[0] || null
              }))
            }));
          } catch (error) {
            console.log("LINEUP_GRAPHQL_ERROR", projectId, error.message);
          }
        }
      };
    }
  }

  if (!success) {
    throw new Error("Livesport sayfası açıldı ancak doğrulanabilir maç akışı alınamadı.");
  }
  console.log("LIVESPORT_CONNECTIVITY_TEST=PASS");
}

main().catch(error => {
  console.error("LIVESPORT_CONNECTIVITY_TEST=FAIL", error.message);
  process.exit(1);
});
