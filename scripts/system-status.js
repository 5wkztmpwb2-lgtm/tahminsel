"use strict";
const fs = require("node:fs");
const path = require("node:path");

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
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8")); }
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
  const providerCheck = (data.providerAudit?.providers || []).find(item => item.provider === "mackolik_livedata");
  const providerFreshness = {
    id: "providers",
    label: "Maçkolik ve kaynak bağlantısı",
    updatedAt: data.providerAudit?.generatedAt || null,
    maxAgeHours: 12,
    ...ageStatus(data.providerAudit?.generatedAt, 12, now)
  };
  if (providerFreshness.status === "success" && providerCheck?.status !== "feed_ok") {
    providerFreshness.status = "warning";
  }
  freshness.push(providerFreshness);

  const operations = runs
    .filter(run => run && run.head_branch === "main" && !String(run.name || "").includes("Sistem Durumu Güncellemesi"))
    .slice(0, 30)
    .map(run => ({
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

  const latestByWorkflow = new Map();
  for (const item of operations) if (!latestByWorkflow.has(item.name)) latestByWorkflow.set(item.name, item);
  const recentFailure = [...latestByWorkflow.values()].some(item =>
    item.status === "completed" && item.conclusion !== "success" &&
    Date.parse(item.updatedAt || item.createdAt || "") >= now.getTime() - 24 * 3600000
  );
  const staleData = freshness.some(item => item.status === "stale");
  const providerWarning = freshness.some(item => item.id === "providers" && item.status === "warning");
  const unknownData = freshness.some(item => item.status === "unknown");
  const overallStatus = recentFailure || staleData || providerWarning ? "warning" : unknownData ? "unknown" : "success";
  const signature = JSON.stringify({
    freshness: freshness.map(item => [item.id, item.updatedAt, item.status]),
    operations: operations.map(item => [item.id, item.status, item.conclusion, item.updatedAt])
  });

  return {
    version: 1,
    generatedAt: now.toISOString(),
    overallStatus,
    freshness,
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
    providerAudit: readJson("provider-audit.json"),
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
