"use strict";

const fs = require("node:fs");
const path = require("node:path");

const PROVIDERS = [
  { key: "nesine", label: "Nesine", names: ["Nesine"], summary: "nesine" },
  { key: "bsd", label: "BSD", names: ["BSD"], summary: "bsd" },
  { key: "iddaa", label: "İddaa", names: ["iddaa", "İddaa"], summary: "iddaa" },
  { key: "bilyoner", label: "Bilyoner", names: ["Bilyoner"], summary: "bilyoner" }
];

function rowsFor(odds, names) {
  return (Array.isArray(odds?.results) ? odds.results : []).filter(row =>
    names.some(name => String(row.sourceProvider || "").toLowerCase() === name.toLowerCase())
  );
}

function marketsFor(rows) {
  const keys = new Set();
  for (const row of rows) {
    for (const bookmaker of row.bookmakers || []) {
      for (const market of bookmaker.markets || []) {
        if (market.key) keys.add(String(market.key));
      }
    }
  }
  return keys.size;
}

function buildProviderHealth({ outcomes = {}, odds = {}, previous = {}, now = new Date() } = {}) {
  const providers = {};
  const previousProviders = previous.providers || {};
  for (const provider of PROVIDERS) {
    const outcome = String(outcomes[provider.key] || "unknown").toLowerCase();
    const rows = rowsFor(odds, provider.names);
    const meta = odds[provider.summary] || {};
    const prior = previousProviders[provider.key] || {};
    const recentFailure = (odds.failures || []).filter(item =>
      provider.names.some(name => String(item.sourceProvider || "").toLowerCase() === name.toLowerCase()) &&
      Date.parse(item.attemptedAt || "") >= now.getTime() - 30 * 60000
    ).sort((a, b) => Date.parse(b.attemptedAt || "") - Date.parse(a.attemptedAt || ""))[0];
    const failed = outcome === "failure" || Boolean(recentFailure && provider.key === "bilyoner");
    const status = failed ? "warning" : outcome === "success" ? "success" : "unknown";
    const records = rows.length;
    const marketCount = marketsFor(rows);
    const error = recentFailure?.error || null;
    const detail = failed
      ? (error || "Sağlayıcı toplama adımı başarısız oldu.")
      : records
        ? records + " maç kaydı, " + marketCount + " pazar türü mevcut."
        : "Bağlantı adımı başarılı; bu çalışmada eşleşen oran kaydı oluşmadı.";
    providers[provider.key] = {
      label: provider.label,
      status,
      outcome,
      checkedAt: now.toISOString(),
      lastSuccessAt: status === "success" ? now.toISOString() : prior.lastSuccessAt || null,
      records,
      markets: marketCount,
      fetchedAt: meta.fetchedAt || null,
      detail,
      error
    };
  }
  return { version: 1, generatedAt: now.toISOString(), providers };
}

function readJson(file, fallback = {}) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

function main(root = path.join(process.cwd(), "data"), env = process.env) {
  const odds = readJson(path.join(root, "market-odds.json"), { results: [], failures: [] });
  const previous = readJson(path.join(root, "provider-health.json"), {});
  const health = buildProviderHealth({
    odds,
    previous,
    outcomes: {
      nesine: env.NESINE_OUTCOME,
      bsd: env.BSD_OUTCOME,
      iddaa: env.IDDAA_OUTCOME,
      bilyoner: env.BILYONER_OUTCOME
    }
  });
  fs.writeFileSync(path.join(root, "provider-health.json"), JSON.stringify(health, null, 2) + "\n");
  console.log("Bahis sağlayıcı sağlık kaydı güncellendi:", JSON.stringify(
    Object.fromEntries(Object.entries(health.providers).map(([key, value]) => [key, {
      status: value.status, records: value.records, markets: value.markets, detail: value.detail
    }])), null, 2
  ));
  return health;
}

if (require.main === module) {
  try { main(); }
  catch (error) {
    console.error("Sağlayıcı sağlık kaydı oluşturulamadı:", error);
    process.exitCode = 1;
  }
}

module.exports = { PROVIDERS, rowsFor, marketsFor, buildProviderHealth, main };
