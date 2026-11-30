"use strict";
const fs = require("node:fs");
const path = require("node:path");

function writeSystemStatus(dataDir, metadata = {}) {
  const root = path.resolve(dataDir);
  fs.mkdirSync(root, { recursive: true });
  const file = path.join(root, "system-status.json");
  let previous = { history: [] };
  if (fs.existsSync(file)) {
    try { previous = JSON.parse(fs.readFileSync(file, "utf8")); }
    catch { previous = { history: [] }; }
  }
  const record = {
    updatedAt: metadata.updatedAt || new Date().toISOString(),
    workflow: String(metadata.workflow || "Tahminsel"),
    runId: metadata.runId ? String(metadata.runId) : null,
    runNumber: metadata.runNumber ? String(metadata.runNumber) : null,
    status: ["success", "failure", "cancelled"].includes(metadata.status) ? metadata.status : "unknown",
    event: metadata.event || null,
    branch: metadata.branch || null,
    commit: metadata.commit || null,
    summary: metadata.summary || null
  };
  const history = Array.isArray(previous.history) ? previous.history : [];
  history.push(record);
  const output = { schemaVersion: 1, updatedAt: record.updatedAt, latest: record, history: history.slice(-500) };
  const temp = file + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(output, null, 2) + "\n");
  fs.renameSync(temp, file);
  return output;
}
if (require.main === module) {
  const output = writeSystemStatus(process.argv[2] || "data", {
    workflow: process.env.TAHMINSEL_WORKFLOW,
    runId: process.env.TAHMINSEL_RUN_ID,
    runNumber: process.env.TAHMINSEL_RUN_NUMBER,
    status: process.env.TAHMINSEL_STATUS,
    event: process.env.TAHMINSEL_EVENT,
    branch: process.env.TAHMINSEL_BRANCH,
    commit: process.env.TAHMINSEL_COMMIT,
    summary: process.env.TAHMINSEL_SUMMARY
  });
  console.log("Sistem işlem kaydı yazıldı: " + output.latest.workflow + " · " + output.latest.status);
}
module.exports = { writeSystemStatus };
