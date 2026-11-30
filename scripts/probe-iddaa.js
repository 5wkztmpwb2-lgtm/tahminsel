const urls = [
  "https://www.iddaa.com/program/futbol",
  "https://sportsbookv2.iddaa.com/sportsbook/get_market_config",
  "https://sportsbookv2.iddaa.com/sportsbook/competitions"
];
async function main() {
  for (const url of urls) {
    try {
      const r = await fetch(url, {headers:{
        "Accept":"application/json, text/plain, */*",
        "Origin":"https://www.iddaa.com",
        "Referer":"https://www.iddaa.com/program/futbol",
        "User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
      },signal:AbortSignal.timeout(25000)});
      const body=await r.text();
      console.log("\nURL:",url,"HTTP:",r.status,"TYPE:",r.headers.get("content-type"),"BYTES:",Buffer.byteLength(body));
      console.log("BODY:",body.slice(0,3500).replace(/\s+/g," "));
    } catch(e) { console.log("\nURL:",url,"ERROR:",e.message); }
  }
}
main().catch(e=>{console.error(e);process.exit(1)});

// Probe workflow trigger.
const extraUrls = [
  "https://sportsbookv2.iddaa.com/sportsbook/upcoming-events-for-widget",
  "https://sportsbookv2.iddaa.com/sportsbook/live-events-for-widget",
  "https://sportsbookv2.iddaa.com/sportsbook/get-populer-bets?limit=3"
];
async function inspectFeeds() {
  for (const url of extraUrls) {
    try {
      const r=await fetch(url,{headers:{"Accept":"application/json, text/plain, */*","Origin":"https://www.iddaa.com","Referer":"https://www.iddaa.com/program/futbol","User-Agent":"Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36"},signal:AbortSignal.timeout(25000)});
      const body=await r.text();
      console.log("\\nFEED:",url,"HTTP:",r.status,"BYTES:",Buffer.byteLength(body));
      try {
        const data=JSON.parse(body);
        console.log("ROOT:",Object.keys(data||{}));
        const root=data?.data??data;
        if(Array.isArray(root)) {
          console.log("ARRAY:",root.length,"FIRST:",JSON.stringify(root[0]||{}).slice(0,7000));
        } else {
          for(const [k,v] of Object.entries(root||{})) {
            if(Array.isArray(v)) console.log("ARRAY FIELD:",k,"COUNT:",v.length,"FIRST:",JSON.stringify(v[0]||{}).slice(0,7000));
          }
          console.log("OBJECT:",JSON.stringify(root).slice(0,3000));
        }
      } catch { console.log("BODY:",body.slice(0,3000).replace(/\\s+/g," ")); }
    } catch(e) { console.log("FEED ERROR:",url,e.message); }
  }
}
inspectFeeds().catch(e=>{console.error(e);process.exit(1)});

async function discoverIddaaRoutes() {
  const html = await (await fetch("https://www.iddaa.com/program/futbol", {headers:{"User-Agent":"Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36"},signal:AbortSignal.timeout(25000)})).text();
  const chunks = html.split('src="').slice(1).map(value => value.split('"')[0]).filter(value => value.includes("/_next/") && value.includes(".js")).map(value => new URL(value, "https://www.iddaa.com").href);
  const routes = new Set();
  for (const url of chunks) {
    try {
      const code = await (await fetch(url,{headers:HEADERS,signal:AbortSignal.timeout(20000)})).text();
      for (const match of (code.match(/.{0,180}sportsbook.{0,180}/g) || [])) routes.add(match);
    } catch {}
  }
  console.log("DISCOVERED SPORTSBOOK ROUTES:", [...routes].slice(0,250));
}
discoverIddaaRoutes().catch(error => console.log("ROUTE DISCOVERY ERROR:",error.message));

async function inspectFeaturedFootballEvents() {
  const response = await fetch("https://sportsbookv2.iddaa.com/sportsbook/events?st=1&type=0&version=0", {
    headers: {"User-Agent":"Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36","Accept":"application/json"},
    signal: AbortSignal.timeout(30000)
  });
  const payload = await response.json();
  const events = payload?.data?.events || [];
  console.log("FULL IDDAA EVENT CATALOG:", events.length);
  for (const event of events.filter(item => /besiktas|galatasaray|goztepe|trabzonspor/i.test((item.hn||"")+" "+(item.an||"")))) {
    const detailResponse = await fetch("https://sportsbookv2.iddaa.com/sportsbook/event/" + event.i, {
      headers: {"User-Agent":"Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36","Accept":"application/json"},
      signal: AbortSignal.timeout(30000)
    });
    const detail = await detailResponse.json();
    const markets = detail?.data?.m || event.m || [];
    const outcomes = markets.reduce((sum, market) => sum + (market.o?.length || 0), 0);
    console.log("FEATURED IDDAA EVENT:", event.hn, "-", event.an, "eventId:", event.i, "markets:", markets.length, "outcomes:", outcomes, "detailHTTP:", detailResponse.status);
  }
}
inspectFeaturedFootballEvents().catch(error => console.log("FEATURED EVENT CHECK ERROR:", error.message));
