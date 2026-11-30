"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { writeSystemStatus } = require("./write-system-status.js");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "tahminsel-status-test-"));
try {
  let state = writeSystemStatus(root, { workflow: "Veri güncelleme", runId: 123, status: "success", branch: "main", updatedAt: "2026-12-01T00:00:00Z" });
  assert.equal(state.latest.status, "success");
  state = writeSystemStatus(root, { workflow: "Oran güncelleme", runId: 124, status: "failure", updatedAt: "2026-12-01T00:15:00Z" });
  assert.equal(state.latest.status, "failure");
  assert.equal(state.history.length, 2);
  const disk = JSON.parse(fs.readFileSync(path.join(root, "system-status.json"), "utf8"));
  assert.equal(disk.history[0].runId, "123");
  assert.equal(disk.latest.workflow, "Oran güncelleme");
  console.log("BAŞARILI: işlem durumları zaman damgasıyla kaydediliyor ve geçmiş korunuyor.");
} finally { fs.rmSync(root, { recursive: true, force: true }); }
