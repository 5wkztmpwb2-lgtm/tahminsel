"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { readJson: readStoredJson } = require("./performance-storage.js");
const { PROVIDERS } = require("./provider-registry.js");

const ROOT = path.join(process.cwd(), "data");
const LABELS = {
  "Tahminsel Otomatik Veri Güncelleme": "Maç verileri ve arşiv",
  "Tahminsel Bot Başarı Takibi": "Bot tahminleri ve sonuçları",
  "Tahminsel BSD Oranlarını Manuel Güncelle": "Bahis oranları",
  "Tahminsel Harici Veri Kaynakları Bağlantı Denetimi": "Veri sağlayıcı bağlantıları",
  "Tahminsel Otomatik Testler": "Otomatik testler",
  "Tahminsel Kupon Testleri": "Kupon testleri",
  "Tahminsel Gece Yedekleme": "Gece yedeklemesi",
  "Tahminsel Gece Yedeği": "Gece yedeklemesi",
  "Tahminsel Yedekten Geri Yükleme": "Yedekten geri yükleme"
};

function readJson(file, fallback = {}) {
  try { return readStoredJson(ROOT, file, fallback); }
  catch { return fallback; }
}

function ageStatus(stamp, maxAgeHours, now) {
  const time = Date.parse(stamp || "");
  if (!Number.isFinite(time)) return { status: "unknown", ageMinutes: null };
  const ageMinutes = Math.max(0, Math.round((now.getTime() - time) / 60000));
  return { status: ageMinutes <= maxAgeHours * 60 ? "success" : "stale", ageMinutes };
}

function newestTimestamp(...values) {
  const valid = values.filter(Boolean).map(value => ({ value, time: Date.parse(value) }))
    .filter(item => Number.isFinite(item.time)).sort((a, b) => b.time - a.time);
  return valid[0]?.value || null;
}

function buildStatus({ runs = [], data = {}, now = new Date() } = {}) {
  const latest = data.latest || {};
  const mackolik = data.mackolik || {};
  const bsd = data.bsd || {};
  const feed = data.mackolikFeed || {};
  const fixtureUpdatedAt = newestTimestamp(
    latest.updated_at,
    latest.fixture_sources?.primary_checked_at,
    latest.fixture_sources?.fallback_checked_at,
    mackolik.checkedAt,
    feed.updatedAt
  );
  const freshness = [
    { id: "fixtures", label: "Fikstür ve maç arşivi", updatedAt: fixtureUpdatedAt, maxAgeHours: 0.5 },
    { id: "odds", label: "Gerçek bahis oranları", updatedAt: data.odds?.updatedAt || data.odds?.generatedAt || null, maxAgeHours: 2 },
    { id: "bot", label: "Bot tahmin ve başarı verisi", updatedAt: data.performance?.generatedAt || null, maxAgeHours: 2 },
    { id: "coupons", label: "Sistem kupon havuzu", updatedAt: data.coupons?.generatedAt || null, maxAgeHours: 26 }
  ].map(item => ({ ...item, ...ageStatus(item.updatedAt, item.maxAgeHours, now) }));

  const mackolikAge = ageStatus(mackolik.checkedAt, 0.5, now);
  const mackolikHealthy = mackolik.status === "healthy" && mackolikAge.status === "success";
  const sources = [
    {
      id: "mackolik",
      label: "Maçkolik ana maç kaynağı",
      status: mackolikHealthy ? "success" : "warning",
      checkedAt: mackolik.checkedAt || null,
      detail: mackolikHealthy
        ? String(mackolik.matchesMapped || 0) + " maç eşleştirildi."
        : "Maçkolik kontrolü başarısız veya 30 dakikadan eski; yedek akış kontrol ediliyor."
    }
  ];

  const espnAge = ageStatus(latest.updated_at, 0.75, now);
  const espnTotal = Number(latest.requests_total || 0);
  const espnFailed = Number(latest.requests_failed || 0);
  const espnHealthy = espnAge.status === "success" && espnTotal > 0 &&
    espnFailed >= 0 && espnFailed / espnTotal <= 0.05;

  const bsdAge = ageStatus(bsd.checkedAt, 6, now);
  const bsdHealthy = bsdAge.status === "success" && bsd.authenticated === true &&
    bsd.eventsEndpoint?.success === true;

  sources.push({
    id: "espn",
    label: "ESPN yedek maç kaynağı",
    status: espnHealthy ? "success" : "warning",
    checkedAt: latest.updated_at || null,
    detail: "ESPN: " + (espnHealthy ? espnTotal + " istekte " + espnFailed + " hata" : "güncellik veya istek başarı kontrolü başarısız")
  });
  sources.push({
    id: "bsd",
    label: "BSD veri ve istatistik kaynağı",
    status: bsdHealthy ? "success" : "warning",
    checkedAt: bsd.checkedAt || null,
    detail: bsdHealthy
      ? "Kimlik doğrulama ve fikstür uç noktası başarılı; bahis oranı sağlayıcısı değildir."
      : "BSD bağlantı veya fikstür kontrolü güncel değil."
  });

  const providerStatuses = data.providerHealth?.providers;
  const expectedProviders = ["nesine"];
  const recordedProviderKeys = new Set();
  if (providerStatuses && typeof providerStatuses === "object") {
    for (const [key, provider] of Object.entries(providerStatuses)) {
      if (!PROVIDERS[key]?.enabled || PROVIDERS[key]?.role !== "bookmaker_markets_odds") continue;
      recordedProviderKeys.add(key);
      const status = provider?.status === "success" ? "success" :
        provider?.status === "warning" ? "warning" : "unknown";
      sources.push({
        id: "odds_" + key,
        label: String(provider?.label || key) + " bahis sağlayıcısı",
        status,
        checkedAt: provider?.checkedAt || null,
        detail: String(provider?.detail || "Son sağlayıcı denetim sonucu bulunamadı.")
      });
    }
  }
  for (const key of expectedProviders) {
    if (recordedProviderKeys.has(key)) continue;
    sources.push({
      id: "odds_" + key,
      label: key.charAt(0).toUpperCase() + key.slice(1) + " bahis sağlayıcısı",
      status: "unknown",
      checkedAt: null,
      detail: "Sağlayıcı sağlık kaydı bulunamadı; kaynak doğrulanmadı."
    });
  }

  const latestRunsByWorkflow = new Map();
  const orderedRuns = (Array.isArray(runs) ? runs : []).slice().sort((a, b) =>
    Date.parse(b?.created_at || "") - Date.parse(a?.created_at || "")
  );
  for (const run of orderedRuns) {
    if (!run || run.head_branch !== "main" ||
        String(run.name || "").includes("Sistem Durumu Güncellemesi") ||
        ["cancelled", "skipped"].includes(run.conclusion)) continue;
    const name = String(run.name || "Tahminsel işlemi");
    // Pages otomatik dağıtımı, bu durum dosyasının her commitinde yeniden başlar.
    // Çalışan dağıtımı değil, son tamamlanmış dağıtım sonucunu göster; aksi halde
    // durum kaydı kendi tetiklediği yeni Pages işini sürekli "bekliyor" gösterir.
    if (name.toLowerCase() === "pages build and deployment" && run.status !== "completed") continue;
    if (!latestRunsByWorkflow.has(name)) latestRunsByWorkflow.set(name, run);
  }
  const operations = [...latestRunsByWorkflow.values()].slice(0, 30).map(run => ({
    id: Number(run.id),
    name: String(run.name || "Tahminsel işlemi"),
    label: LABELS[run.name] || String(run.name || "Tahminsel işlemi"),
    branch: String(run.head_branch || ""),
    event: String(run.event || ""),
    status: String(run.status || "unknown"),
    conclusion: run.conclusion || null,
    createdAt: run.created_at || null,
    updatedAt: run.updated_at || null,
    url: run.html_url || null
  }));

  const recentFailure = operations.some(item =>
    item.status === "completed" &&
    ["failure", "timed_out", "action_required", "startup_failure"].includes(item.conclusion) &&
    Date.parse(item.updatedAt || item.createdAt || "") >= now.getTime() - 24 * 3600000
  );
  const staleData = freshness.some(item => item.status === "stale");
  const unknownData = freshness.some(item => item.status === "unknown");
  const sourceFailure = sources.some(item => item.status === "warning");
  const unknownSource = sources.some(item => item.status === "unknown");
  const overallStatus = recentFailure || staleData || sourceFailure ? "warning" : unknownData || unknownSource ? "unknown" : "success";
  const signature = JSON.stringify({
    freshness: freshness.map(item => [item.id, item.updatedAt, item.status]),
    sources: sources.map(item => [item.id, item.status, item.checkedAt, item.detail]),
    operations: operations.map(item => [item.id, item.status, item.conclusion, item.updatedAt])
  });

  return { version: 1, generatedAt: now.toISOString(), overallStatus, freshness, sources, operations, signature };
}

async function main() {
  const repository = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!repository || !token) throw new Error("GITHUB_REPOSITORY ve GITHUB_TOKEN gerekli.");
  const response = await fetch("https://api.github.com/repos/" + repository + "/actions/runs?per_page=50", {
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    }
  });
  if (!response.ok) throw new Error("GitHub Actions geçmişi alınamadı: HTTP " + response.status);
  const payload = await response.json();
  const data = {
    latest: readJson("latest.json"),
    odds: readJson("market-odds.json"),
    performance: readJson("bot-performance.json"),
    coupons: readJson("coupons.json"),
    mackolik: readJson("mackolik-health.json"),
    mackolikFeed: readJson("mackolik-feed.json"),
    bsd: readJson("bsd-api-health.json"),
    providerHealth: readJson("provider-health.json")
  };
  const next = buildStatus({ runs: payload.workflow_runs || [], data });
  const target = path.join(ROOT, "system-status.json");
  let previous = {};
  try { previous = JSON.parse(fs.readFileSync(target, "utf8")); } catch {}
  if (previous.signature === next.signature) {
    console.log("Sistem durumunda değişiklik yok; gereksiz commit oluşturulmadı.");
    return;
  }
  fs.writeFileSync(target, JSON.stringify(next, null, 2) + "\n");
  console.log("Sistem durum kaydı güncellendi:", JSON.stringify({
    overallStatus: next.overallStatus,
    operations: next.operations.length,
    freshness: freshnessSummary(next.freshness),
    sources: next.sources.map(item => ({ id: item.id, status: item.status, detail: item.detail }))
  }, null, 2));
}

function freshnessSummary(items) {
  return items.map(item => ({ id: item.id, status: item.status, ageMinutes: item.ageMinutes }));
}

if (require.main === module) main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

module.exports = { buildStatus, ageStatus, newestTimestamp };
