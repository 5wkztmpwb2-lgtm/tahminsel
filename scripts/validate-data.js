"use strict";
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const REQUIRED = [
  "latest.json",
  "match-archive.json",
  "market-odds.json",
  "leagues.json",
  "bot-performance.json",
  "bot-performance-summary.json",
  "coupons.json",
  "system-status.json"
];

function collectJsonFiles(root, relative = "") {
  return fs.readdirSync(path.join(root, relative), { withFileTypes: true }).flatMap(entry => {
    const child = path.posix.join(relative, entry.name);
    const absolute = path.join(root, child);
    if (entry.isSymbolicLink()) throw new Error("Veri klasöründe sembolik bağlantı bulundu: " + child);
    if (entry.isDirectory()) return collectJsonFiles(root, child);
    return entry.isFile() && (entry.name.endsWith(".json") || entry.name.endsWith(".json.gz")) ? [child] : [];
  }).sort();
}

function validateDataDir(directory) {
  const root = path.resolve(directory);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) throw new Error("Veri klasörü bulunamadı.");
  const errors = [];
  const warnings = [];
  const parsed = new Map();
  for (const relative of collectJsonFiles(root)) {
    try {
      const compressed = relative.endsWith(".json.gz");
      const logicalName = compressed ? relative.slice(0, -3) : relative;
      const buffer = fs.readFileSync(path.join(root, relative));
      const raw = compressed ? zlib.gunzipSync(buffer).toString("utf8") : buffer.toString("utf8");
      if (!raw.trim()) throw new Error("Dosya boş.");
      if (parsed.has(logicalName)) throw new Error("Aynı veri dosyasının hem sıkıştırılmış hem açık kopyası bulundu.");
      parsed.set(logicalName, JSON.parse(raw));
    } catch (error) {
      errors.push(relative + ": " + error.message);
    }
  }
  for (const file of REQUIRED) {
    if (!parsed.has(file)) errors.push("Zorunlu veri dosyası eksik veya okunamadı: " + file);
  }
  const latest = parsed.get("latest.json");
  const archive = parsed.get("match-archive.json");
  const odds = parsed.get("market-odds.json");
  const leagues = parsed.get("leagues.json");
  const performance = parsed.get("bot-performance.json");
  const summary = parsed.get("bot-performance-summary.json");
  const coupons = parsed.get("coupons.json");
  const systemStatus = parsed.get("system-status.json");
  const providerHealth = parsed.get("provider-health.json");

  if (latest) {
    if (!Array.isArray(latest.matches)) errors.push("latest.json içinde matches dizisi bulunamadı.");
    if (!latest.stats_history || typeof latest.stats_history !== "object" || Array.isArray(latest.stats_history)) errors.push("latest.json stats_history nesnesi geçersiz.");
    if (!Number.isFinite(Date.parse(latest.updated_at))) warnings.push("latest.json updated_at alanı eksik veya geçersiz.");
    if (Array.isArray(latest.matches)) {
      const ids = new Set();
      for (const [index, match] of latest.matches.entries()) {
        if (!match || match.id === null || match.id === undefined || !match.home || !match.away || !match.date) {
          errors.push("latest.matches[" + index + "] maç kimliği/takım/tarih alanları eksik.");
          continue;
        }
        const id = String(match.id);
        if (ids.has(id)) errors.push("latest.matches içinde yinelenen maç kimliği: " + id);
        ids.add(id);
        if (!Number.isFinite(Date.parse(match.date))) warnings.push("Geçersiz maç tarihi: " + id);
      }
    }
  }
  if (archive && !Array.isArray(archive.matches)) errors.push("match-archive.json matches dizisi geçersiz.");
  if (odds && !Array.isArray(odds.results)) errors.push("market-odds.json results dizisi geçersiz.");
  if (leagues && !Array.isArray(leagues.leagues)) errors.push("leagues.json leagues dizisi geçersiz.");
  if (performance && !Array.isArray(performance.snapshots)) errors.push("bot-performance.json snapshots dizisi geçersiz.");
  if (summary && typeof summary !== "object") errors.push("bot-performance-summary.json nesnesi geçersiz.");
  if (coupons && (!Array.isArray(coupons.coupons) || !Array.isArray(coupons.archive))) errors.push("coupons.json coupons/archive dizileri geçersiz.");
  if (systemStatus && typeof systemStatus !== "object") errors.push("system-status.json nesnesi geçersiz.");
  if (providerHealth) {
    if (!providerHealth.providers || typeof providerHealth.providers !== "object" || Array.isArray(providerHealth.providers)) {
      errors.push("provider-health.json providers nesnesi geçersiz.");
    } else {
      for (const [provider, item] of Object.entries(providerHealth.providers)) {
        if (!item || !["success", "warning", "unknown"].includes(item.status)) {
          errors.push("Geçersiz sağlayıcı sağlık durumu: " + provider);
        }
      }
    }
  }

  if (archive && Array.isArray(archive.matches)) {
    const keys = archive.matches.map(match =>
      [match.leagueSlug || "", String(match.home || "").toLowerCase(), String(match.away || "").toLowerCase(), String(match.date || "").slice(0, 10)].join("|")
    );
    const duplicates = keys.length - new Set(keys).size;
    if (duplicates) warnings.push("Arşivde " + duplicates + " olası eşleşme tekrarı var.");
  }

  const report = {
    valid: errors.length === 0,
    checkedJsonFiles: parsed.size,
    latestMatches: Array.isArray(latest?.matches) ? latest.matches.length : 0,
    archiveMatches: Array.isArray(archive?.matches) ? archive.matches.length : 0,
    oddsRecords: Array.isArray(odds?.results) ? odds.results.length : 0,
    providers: providerHealth?.providers ? Object.fromEntries(Object.entries(providerHealth.providers).map(([key, value]) => [key, value.status])) : {},
    leagues: Array.isArray(leagues?.leagues) ? leagues.leagues.length : 0,
    errors,
    warnings
  };
  if (errors.length) {
    const error = new Error("Veri doğrulaması başarısız: " + errors.join(" | "));
    error.report = report;
    throw error;
  }
  return report;
}

if (require.main === module) {
  try {
    const dataDirectory=process.argv[2]||"data";
    require("./dedupe-latest-matches.js").main(dataDirectory);
    const report = validateDataDir(dataDirectory);
    console.log("TAHMİNSEL VERİ DOĞRULAMA BAŞARILI");
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    console.error(error.message);
    if (error.report) console.error(JSON.stringify(error.report, null, 2));
    process.exit(1);
  }
}
module.exports = { validateDataDir, REQUIRED };
