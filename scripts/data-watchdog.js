"use strict";

const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

const ACTIVE_STATES = new Set(["queued", "in_progress", "waiting", "requested", "pending"]);

function ageMinutes(timestamp, nowMs = Date.now()) {
  const parsed = Date.parse(timestamp || "");
  if (!Number.isFinite(parsed)) return Infinity;
  return Math.max(0, (nowMs - parsed) / 60000);
}

function hasActiveRun(runs) {
  return (Array.isArray(runs) ? runs : []).some(run =>
    ACTIVE_STATES.has(String(run?.status || "").toLowerCase())
  );
}

function shouldDispatch(timestamp, runs, thresholdMinutes, nowMs = Date.now()) {
  return ageMinutes(timestamp, nowMs) > thresholdMinutes && !hasActiveRun(runs);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}

function workflowRuns(repository, workflow) {
  const output = execFileSync("gh", [
    "run", "list",
    "--repo", repository,
    "--workflow", workflow,
    "--branch", "main",
    "--limit", "10",
    "--json", "status"
  ], { encoding: "utf8" });
  const runs = JSON.parse(output);
  if (!Array.isArray(runs)) throw new Error("GitHub Actions çalışma listesi geçersiz: " + workflow);
  return runs;
}

function dispatch(repository, workflow) {
  console.log("Güncellik eşiği aşıldı; iş akışı başlatılıyor:", workflow);
  execFileSync("gh", [
    "workflow", "run", workflow,
    "--repo", repository,
    "--ref", "main"
  ], { stdio: "inherit" });
}

function main() {
  const repository = process.env.GITHUB_REPOSITORY;
  if (!repository) throw new Error("GITHUB_REPOSITORY gerekli.");

  const health = readJson("data/mackolik-health.json");
  const live = readJson("data/mackolik-live.json");
  const dataRuns = workflowRuns(repository, "update-data.yml");
  const liveRuns = workflowRuns(repository, "mackolik-live.yml");

  const dataAge = ageMinutes(health.checkedAt);
  const liveAge = ageMinutes(live.checkedAt);
  const dispatchData = shouldDispatch(health.checkedAt, dataRuns, 20);
  const dispatchLive = shouldDispatch(live.checkedAt, liveRuns, 10);

  console.log(JSON.stringify({
    mainData: {
      checkedAt: health.checkedAt || null,
      ageMinutes: Number.isFinite(dataAge) ? Math.round(dataAge) : null,
      activeRun: hasActiveRun(dataRuns),
      dispatchRequired: dispatchData
    },
    liveFeed: {
      checkedAt: live.checkedAt || null,
      ageMinutes: Number.isFinite(liveAge) ? Math.round(liveAge) : null,
      status: live.status || "unknown",
      activeRun: hasActiveRun(liveRuns),
      dispatchRequired: dispatchLive
    }
  }, null, 2));

  if (!dispatchData && !dispatchLive) {
    console.log("Ana veri hattı ve canlı akış güncel veya zaten çalışıyor; yeni tetikleme yapılmadı.");
    return;
  }

  // İki akış aynı veri dosyalarını güncellediği için GitHub concurrency grubu
  // bunları sıraya alır; gözcü yalnızca eksik olan akışı tetikler.
  if (dispatchData) dispatch(repository, "update-data.yml");
  if (dispatchLive) dispatch(repository, "mackolik-live.yml");
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error("Tahminsel veri gözcüsü başarısız:", error);
    process.exitCode = 1;
  }
}

module.exports = { ageMinutes, hasActiveRun, shouldDispatch };
