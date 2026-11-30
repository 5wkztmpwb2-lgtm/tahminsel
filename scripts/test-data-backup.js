"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const { verifyDataDirectory, REQUIRED_FILES } = require("./verify-data-backup.js");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "tahminsel-backup-test-"));
try {
  for (const file of REQUIRED_FILES) fs.writeFileSync(path.join(root, file), JSON.stringify({ ok: true }));
  fs.mkdirSync(path.join(root, "match-pool"), { recursive: true });
  fs.writeFileSync(path.join(root, "match-pool", "part-1.json"), JSON.stringify({ matches: [] }));
  assert.deepEqual(verifyDataDirectory(root), { jsonFiles: REQUIRED_FILES.length + 1, requiredFiles: REQUIRED_FILES.length });
  const compressedRoot = path.join(root, "compressed");
  fs.mkdirSync(compressedRoot, { recursive: true });
  for (const file of REQUIRED_FILES) {
    const value = JSON.stringify({ ok: true });
    if (file === "bot-performance.json") fs.writeFileSync(path.join(compressedRoot, file + ".gz"), zlib.gzipSync(value));
    else fs.writeFileSync(path.join(compressedRoot, file), value);
  }
  assert.deepEqual(verifyDataDirectory(compressedRoot), { jsonFiles: REQUIRED_FILES.length, requiredFiles: REQUIRED_FILES.length });
  fs.writeFileSync(path.join(root, "broken.json"), "{bad json");
  assert.throws(() => verifyDataDirectory(root), /Geçersiz JSON/);
  fs.unlinkSync(path.join(root, "broken.json"));
  fs.unlinkSync(path.join(root, "coupons.json"));
  assert.throws(() => verifyDataDirectory(root), /Zorunlu yedek dosyaları eksik/);
  console.log("Tahminsel veri yedekleme ve geri yükleme testleri başarılı.");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
