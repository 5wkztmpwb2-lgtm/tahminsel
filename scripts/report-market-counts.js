"use strict";
const fs = require("node:fs");
const file = "data/market-odds.json";
const data = JSON.parse(fs.readFileSync(file, "utf8"));
const norm = value => { const name = String(value || "").toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/[^a-z0-9]/g, ""); return ({ besiktasjk: "besiktas", besiktasjkfootballclub: "besiktas" })[name] || name; };
const matches = new Map();
for (const result of data.results || []) {
  const id = [norm(result.home), norm(result.away), String(result.kickoff || "")].join("|");
  if (!matches.has(id)) matches.set(id, { home: result.home, away: result.away, sources: new Set(), selections: new Set(), markets: new Set() });
  const match = matches.get(id);
  match.sources.add(result.sourceProvider || "unknown");
  for (const book of result.bookmakers || []) for (const market of book.markets || []) for (const outcome of market.outcomes || []) {
    const providerSpecific = /^(iddaa_market_|bsd_)/.test(String(market.key || ""));
    const marketName = providerSpecific ? norm(market.name || market.key) : "";
    const point = outcome.point == null ? "none" : String(Number(outcome.point));
    const description = norm(outcome.description || "");
    const selection = norm(outcome.name || "");
    const marketId = [market.key, marketName, point, description].join("|");
    match.markets.add(marketId);
    match.selections.add([marketId, selection].join("|"));
  }
}
const rows = [...matches.values()].map(match => ({ ...match, sources: [...match.sources], markets: match.markets.size, selections: match.selections.size }));
rows.sort((a,b) => b.selections - a.selections);
console.log("MAÇ BAZINDA GERÇEK BAHİS SEÇENEĞİ RAPORU");
console.log("Maç sayısı:", rows.length);
for (const row of rows.slice(0, 30)) console.log(row.home + " - " + row.away + " | " + row.selections + " seçenek | " + row.markets + " pazar | " + row.sources.join("+"));
