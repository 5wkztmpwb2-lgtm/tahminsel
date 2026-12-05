"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { readJson: readStoredJson } = require("./performance-storage.js");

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

function buildStatus({ runs = [], data = {}, now = new Date() } = {}) {
  const freshness = [
    { id: "fixtures", label: "Fikstür ve maç arşivi", updatedAt: data.latest?.updated_at || data.latest?.generatedAt || null, maxAgeHours: 12 },
    { id: "odds", label: "Gerçek bahis oranları", updatedAt: data.odds?.updatedAt || data.odds?.generatedAt || null, maxAgeHours: 2 },
    { id: "bot", label: "Bot tahmin ve başarı verisi", updatedAt: data.performance?.generatedAt || null, maxAgeHours: 2 },
    { id: "coupons", label: "Sistem kupon havuzu", updatedAt: data.coupons?.generatedAt || null, maxAgeHours: 26 },
  ].map(item => ({ ...item, ...ageStatus(item.updatedAt, item.maxAgeHours, now) }));

  const mackolik = data.mackolik || {};
  const mackolikStatus = mackolik.status === "healthy" ? "success" :
    ["blocked", "error", "reachable_no_mapped_matches"].includes(mackolik.status) ? "warning" : "unknown";
  const oddsFreshness = freshness.find(item => item.id === "odds");
  const bsdRows = Object.values(data.latest?.stats_history || {}).flat().filter(row =>
    row && (row.bsd_stats_source === "BSD" || row.sourceProvider === "BSD" || row.source === "BSD")
  ).length;
  const bsdAudit = data.bsdArchive || {};
  const bsdBackfill = bsdAudit.backfillCheckpointTotals || {};
  const bsdArchiveCount = Number(bsdAudit.archiveRowsScanned || 0);
  const bsdStatsCount = Number(bsdAudit.finishedMatchesWithStats || 0);
  const bsdCoverage = Number(bsdAudit.finishedMatchStatsCoveragePercent || 0);
  const bsdPendingSeasons = Number(bsdBackfill.pendingSeasons || 0);
  const sources = [
    {
      id: "mackolik",
      label: "Maçkolik fikstür ve canlı maçlar",
      status: mackolikStatus,
      checkedAt: mackolik.checkedAt || null,
      detail: mackolik.status === "healthy"
        ? String(mackolik.matchesMapped || 0) + " maç eşleştirildi; geçmişi ayrı Maçkolik arşivinde."
        : mackolik.status === "blocked"
          ? "Maçkolik erişimi engellendi; fikstür kaynağı doğrulanamıyor."
          : mackolik.status === "error"
            ? "Maçkolik bağlantı hatası."
            : mackolik.status === "reachable_no_mapped_matches"
              ? "Kaynağa ulaşıldı ancak lig eşleşmesi bulunamadı."
              : "Henüz kontrol edilmedi."
    },
    {
      id: "bsd",
      label: "BSD Supabase tarihsel arşivi",
      status: bsdArchiveCount > 0 ? (bsdPendingSeasons > 0 ? "warning" : "success") : bsdRows > 0 ? "success" : "unknown",
      checkedAt: bsdAudit.generatedAt || data.latest?.updated_at || data.latest?.generatedAt || null,
      detail: bsdArchiveCount > 0
        ? bsdArchiveCount.toLocaleString("tr-TR") + " arşiv maçı · " + bsdStatsCount.toLocaleString("tr-TR") + " istatistikli (%" + bsdCoverage.toFixed(2) + ") · backfill " + Number(bsdBackfill.checkpointArchivedMatches || bsdArchiveCount).toLocaleString("tr-TR") + " / " + Number(bsdBackfill.expectedFinishedMatches || 0).toLocaleString("tr-TR") + " · " + bsdPendingSeasons + " sezon bekliyor."
        : String(bsdRows) + " BSD kaynaklı yerel istatistik kaydı; Supabase denetim özeti bekleniyor."
    },
    {
      id: "nesine",
      label: "Nesine bahis oranları",
      status: oddsFreshness?.status === "success" ? "success" : oddsFreshness?.status === "stale" ? "warning" : "unknown",
      checkedAt: oddsFreshness?.updatedAt || null,
      detail: "Oranlar yalnızca Nesine verisinden alınır; oran uydurulmaz."
    }
  ];

  const latestRunsByWorkflow = new Map();
  const orderedRuns = (Array.isArray(runs) ? runs : []).slice().sort((a, b) =>
    Date.parse(b?.created_at || "") - Date.parse(a?.created_at || "")
  );
  for (const run of orderedRuns) {
    if (!run || run.head_branch !== "main" ||
        String(run.name || "").includes("Sistem Durumu Güncellemesi") ||
        ["cancelled", "skipped"].includes(run.conclusion)) continue;
    const name = String(run.name || "Tahminsel işlemi");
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
  const sourceWarning = sources.some(item => item.status === "warning");
  const overallStatus = recentFailure || staleData || sourceWarning ? "warning" : unknownData ? "unknown" : "success";
  const signature = JSON.stringify({
    freshness: freshness.map(item => [item.id, item.updatedAt, item.status]),
    sources: sources.map(item => [item.id, item.status, item.checkedAt, item.detail]),
    operations: operations.map(item => [item.id, item.status, item.conclusion, item.updatedAt])
  });

  return {
    version: 1,
    generatedAt: now.toISOString(),
    overallStatus,
    freshness,
    sources,
    operations,
    signature
  };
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
    bsdArchive: readJson("bsd-archive-status.json"),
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
    freshness: next.freshness.map(item => ({ id: item.id, status: item.status }))
  }, null, 2));
}

if (require.main === module) main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

module.exports = { buildStatus, ageStatus };
