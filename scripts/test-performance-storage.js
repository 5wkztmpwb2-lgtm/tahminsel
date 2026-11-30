"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { readJson, writeJson } = require("./performance-storage.js");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tahminsel-performance-"));
try {
  const fallback = { snapshots: [] };
  assert.deepEqual(readJson(dir, "history.json", fallback), fallback);

  const historical = {
    version: 2,
    snapshots: Array.from({ length: 100 }, (_, index) => ({
      id: "match-" + index,
      market: "İlk yarı KG var",
      selection: "Var",
      status: "pending",
      note: "Bu kayıt sıkıştırma sırasında aynen korunmalıdır."
    }))
  };

  fs.writeFileSync(path.join(dir, "history.json"), JSON.stringify(historical) + "\n");
  assert.deepEqual(readJson(dir, "history.json", fallback), historical);

  const result = writeJson(dir, "history.json", historical, { gzip: true });
  assert.equal(result.compressed, true);
  assert.ok(result.storedBytes < result.bytes);
  assert.equal(fs.existsSync(path.join(dir, "history.json")), false);
  assert.equal(fs.existsSync(path.join(dir, "history.json.gz")), true);
  assert.deepEqual(readJson(dir, "history.json", fallback), historical);

  const updated = { ...historical, generatedAt: "2026-12-01T00:00:00.000Z" };
  writeJson(dir, "history.json", updated, { gzip: true });
  assert.deepEqual(readJson(dir, "history.json", fallback), updated);
  console.log("Performans geçmişi sıkıştırma ve geriye dönük okuma testleri başarılı.");
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
