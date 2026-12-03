"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const { validateDataDir } = require("./validate-data.js");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "tahminsel-data-validation-"));
function write(dir, file, value) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, file), typeof value === "string" ? value : JSON.stringify(value));
}
function validData(dir) {
  write(dir, "latest.json", { updated_at: "2026-12-01T00:00:00Z", matches: [{ id: "1", home: "A", away: "B", date: "2026-12-02T18:00:00Z" }], stats_history: {} });
  write(dir, "match-archive.json", { matches: [] });
  write(dir, "market-odds.json", { results: [] });
  write(dir, "leagues.json", { leagues: [] });
  write(dir, "bot-performance.json", { snapshots: [] });
  write(dir, "bot-performance-summary.json", { summary: {} });
  write(dir, "coupons.json", { coupons: [], archive: [] });
  write(dir, "system-status.json", { overallStatus: "success", generatedAt: "2026-12-01T00:00:00Z" });
  write(dir, "provider-health.json", { providers: { nesine: { status: "success" } } });
}
try {
  const good = path.join(root, "good");
  validData(good);
  assert.equal(validateDataDir(good).valid, true);
  const compressed = path.join(root, "compressed");
  validData(compressed);
  const performancePath = path.join(compressed, "bot-performance.json");
  const performanceData = fs.readFileSync(performancePath);
  fs.writeFileSync(performancePath + ".gz", zlib.gzipSync(performanceData));
  fs.unlinkSync(performancePath);
  assert.equal(validateDataDir(compressed).valid, true, "Sıkıştırılmış bot geçmişi zorunlu veri dosyası olarak doğrulanmalı.");
  const duplicate = path.join(root, "duplicate");
  validData(duplicate);
  const latest = JSON.parse(fs.readFileSync(path.join(duplicate, "latest.json"), "utf8"));
  latest.matches.push({ ...latest.matches[0] });
  write(duplicate, "latest.json", latest);
  assert.throws(() => validateDataDir(duplicate), /yinelenen maç kimliği/);
  const invalidProvider = path.join(root, "invalid-provider");
  validData(invalidProvider);
  write(invalidProvider, "provider-health.json", { providers: { nesine: { status: "green" } } });
  assert.throws(() => validateDataDir(invalidProvider), /Geçersiz sağlayıcı sağlık durumu/);
  const malformed = path.join(root, "malformed");
  validData(malformed);
  write(malformed, "market-odds.json", "{broken");
  assert.throws(() => validateDataDir(malformed), /market-odds.json/);
  console.log("BAŞARILI: JSON bütünlüğü, zorunlu veri şeması ve yinelenen maç kimliği testleri geçti.");
} finally { fs.rmSync(root, { recursive: true, force: true }); }
