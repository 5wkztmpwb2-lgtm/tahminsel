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
