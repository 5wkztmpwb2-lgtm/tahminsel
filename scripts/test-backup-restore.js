"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createBackup } = require("./create-backup.js");
const { verifyBackup, restoreBackup } = require("./restore-backup.js");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "tahminsel-backup-test-"));
try {
  const source = path.join(root, "source-data"), output = path.join(root, "backup-output"), target = path.join(root, "target-data");
  fs.mkdirSync(path.join(source, "match-pool", "eng.1"), { recursive: true });
  fs.writeFileSync(path.join(source, "latest.json"), JSON.stringify({ matches: [{ id: 1 }] }));
  fs.writeFileSync(path.join(source, "match-pool", "eng.1", "one.json"), JSON.stringify({ score: "2-1" }));
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, "old.json"), JSON.stringify({ old: true }));
  const manifest = createBackup(source, output, "2026-12-01T00:00:00.000Z");
  assert.equal(manifest.fileCount, 2);
  assert.equal(verifyBackup(output).fileCount, 2);
  assert.equal(restoreBackup(output, target).fileCount, 2);
  assert.equal(fs.existsSync(path.join(target, "old.json")), false);
  assert.equal(fs.existsSync(target + ".before-restore"), true);
  assert.equal(fs.existsSync(path.join(target + ".before-restore", "old.json")), true);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(target, "latest.json"), "utf8")), { matches: [{ id: 1 }] });
  fs.writeFileSync(path.join(output, "data", "latest.json"), "{broken");
  assert.throws(() => verifyBackup(output));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(target, "latest.json"), "utf8")), { matches: [{ id: 1 }] });
  console.log("BAŞARILI: yedekleme, SHA-256 doğrulama, geri yükleme ve bozuk yedek reddi geçti.");
} finally { fs.rmSync(root, { recursive: true, force: true }); }
