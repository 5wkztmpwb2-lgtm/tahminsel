"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(process.cwd(), "data");
const PROVIDERS = [
  { key: "nesine", label: "Nesine", source: "Nesine", env: "NESINE_OUTCOME", summary: "nesine" },
  { key: "bsd", label: "BSD", source: "BSD", env: "BSD_OUTCOME", summary: "bsd" },
  { key: "iddaa", label: "İddaa", source: "iddaa", env: "IDDAA_OUTCOME", summary: "iddaa" },
  { key: "bilyoner", label: "Bilyoner", source: "Bilyoner", env: "BILYONER_OUTCOME", summary: "bilyoner" },
  { key: "oley", label: "Oley", source: "Oley", env: "OLEY_OUTCOME", summary: "oley", enabled: false },
  { key: "misli", label: "Misli", source: "Misli", env: "MISLI_OUTCOME", summary: "misli", enabled: false }
];

function readJson(file, fallback = {}) {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8")); }
  catch { return fallback; }
}

function providerCounts(odds, provider) {
  const rows = (Array.isArray(odds?.results) ? odds.results : [])
    .filter(row => String(row?.sourceProvider || "").toLowerCase() === provider.source.toLowerCase());
  let matches = 0, markets = 0, outcomes = 0;
  for (const row of rows) {
    let matchHasUsableOdds = false;
    for (const bookmaker of row.bookmakers || []) {
      for (const market of bookmaker.markets || []) {
        const usable = (market.outcomes || []).filter(item =>
          Number(item.price ?? item.odds ?? item.odd) > 1
        );
        if (!usable.length) continue;
        matchHasUsableOdds = true;
        markets++;
        outcomes += usable.length;
      }
    }
    if (matchHasUsableOdds) matches++;
  }
  return { matches, markets, outcomes };
}

function buildProviderHealth({ outcomes = {}, odds = {}, previous = {}, now = new Date() } = {}) {
  const checkedAt = now.toISOString();
  const providers = {};
  for (const provider of PROVIDERS) {
    const stepOutcome = String(outcomes[provider.env] || "").toLowerCase();
    const counts = providerCounts(odds, provider);
    const failure = (odds.failures || []).find(item =>
      String(item?.sourceProvider || "").toLowerCase() === provider.source.toLowerCase());
    const meta = odds[provider.summary] && typeof odds[provider.summary] === "object"
      ? odds[provider.summary] : {};
    const expectedMatches = Math.max(0, ...["attemptedMatches", "matchedFixtures", "matchedEvents", "footballEvents", "eventsSeen"].map(key => Number(meta[key]) || 0));
    const fetchedAt = Date.parse(meta.fetchedAt || meta.checkedAt || "");
    const ageMinutes = Number.isFinite(fetchedAt)
      ? Math.round((now.getTime() - fetchedAt) / 60000) : null;
    const fresh = ageMinutes !== null && ageMinutes >= -5 && ageMinutes <= 45;
    let status = "unknown";
    if (stepOutcome === "success") {
      status = fresh && (counts.matches > 0 && counts.markets > 0 && counts.outcomes > 0 || expectedMatches === 0)
        ? "success" : "warning";
    } else if (stepOutcome === "failure" || stepOutcome === "cancelled" || stepOutcome === "timed_out") {
      status = "warning";
    }
    // Partial data or unrecognized provider markets must never be reported as fully healthy.
    if (failure) status = "warning";
    if (Number(meta.unrecognizedMarkets || 0) > 0) status = "warning";
    const detail = [
      counts.matches + " maç",
      counts.markets + " pazar",
      counts.outcomes + " seçenek",
      expectedMatches + " beklenen maç",
      "çalışma: " + (stepOutcome || "sonuç yok")
    ];
    if (provider.enabled === false) detail.push("collector etkin değil; kaynak doğrulanmadı");
    if (failure?.error) detail.push(String(failure.error).slice(0, 220));
    if (Number(odds[provider.summary]?.pendingMatches || 0) > 0) {
      detail.push(Number(odds[provider.summary].pendingMatches) + " maçta oran bekleniyor");
    }
    if (Number(odds[provider.summary]?.unrecognizedMarkets || 0) > 0) {
      detail.push(Number(odds[provider.summary].unrecognizedMarkets) + " pazar anlamlandırma incelemesinde");
    }
    if (stepOutcome === "success" && status === "warning") {
      detail.push("istek başarılı ancak kullanılabilir oran kaydı oluşmadı");
    }
    const old = previous.providers?.[provider.key] || {};
    providers[provider.key] = {
      label: provider.label,
      status,
      checkedAt,
      lastSuccessfulAt: status === "success" ? checkedAt : old.lastSuccessfulAt || null,
      outcome: stepOutcome || null,
      matches: counts.matches,
      markets: counts.markets,
      outcomes: counts.outcomes,
      expectedMatches,
      fetchedAt: meta.fetchedAt || meta.checkedAt || null,
      ageMinutes,
      detail: detail.join(" · ")
    };
  }
  return { version: 1, checkedAt, providers };
}

function main() {
  const odds = readJson("market-odds.json", { results: [], failures: [] });
  const previous = readJson("provider-health.json", {});
  const outcomes = Object.fromEntries(PROVIDERS.map(provider => [provider.env, process.env[provider.env]]));
  const next = buildProviderHealth({ outcomes, odds, previous });
  fs.writeFileSync(path.join(ROOT, "provider-health.json"), JSON.stringify(next, null, 2) + "\n");
  for (const [key, provider] of Object.entries(next.providers)) {
    console.log("BAHİS SAĞLAYICI", key, provider.status, provider.detail);
  }
}

if (require.main === module) {
  try { main(); }
  catch (error) {
    console.error("Bahis sağlayıcı sağlık kaydı yazılamadı:", error);
    process.exitCode = 1;
  }
}

module.exports = { PROVIDERS, providerCounts, buildProviderHealth };
