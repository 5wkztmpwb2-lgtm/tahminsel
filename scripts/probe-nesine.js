const url = "https://bulten.nesine.com/api/bulten/getprebultenfull";

async function main() {
  const response = await fetch(url, {
    headers: {
      "Accept": "application/json, text/plain, */*",
      "Origin": "https://www.nesine.com",
      "Referer": "https://www.nesine.com/iddaa/futbol",
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
    },
    signal: AbortSignal.timeout(30000)
  });
  const body = await response.text();
  console.log("HTTP:", response.status, "content-type:", response.headers.get("content-type"), "bytes:", Buffer.byteLength(body));
  if (!response.ok) throw new Error("Nesine HTTP " + response.status + ": " + body.slice(0, 300));
  let data;
  try { data = JSON.parse(body); } catch { throw new Error("Nesine JSON dönmedi: " + body.slice(0, 300)); }
  console.log("TOP KEYS:", Object.keys(data || {}).join(", "));
  function inspect(value, path = "root", depth = 0) {
    if (depth > 3 || value == null) return;
    if (Array.isArray(value)) {
      console.log(path + " ARRAY length=" + value.length);
      if (value[0] && typeof value[0] === "object") {
        console.log(path + "[0] KEYS:", Object.keys(value[0]).join(", "));
        inspect(value[0], path + "[0]", depth + 1);
      }
      return;
    }
    if (typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        if (Array.isArray(child) || (child && typeof child === "object")) inspect(child, path + "." + key, depth + 1);
      }
    }
  }
  inspect(data);
  console.log("FIRST EVENT SAMPLE:", JSON.stringify(data.sg?.EA?.[0] || {}, null, 2).slice(0, 10000));
  console.log("FIRST LEAGUE SAMPLE:", JSON.stringify(data.sg?.LA?.[0] || {}, null, 2).slice(0, 3000));
}
main().catch(error => { console.error(error.stack || error); process.exit(1); });
