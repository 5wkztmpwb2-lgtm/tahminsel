"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
function verifyBackup(backupDir) {
  const root = path.resolve(backupDir);
  const manifestPath = path.join(root, "manifest.json");
  const dataDir = path.join(root, "data");
  if (!fs.existsSync(manifestPath) || !fs.existsSync(dataDir)) throw new Error("Yedek manifesti veya data klasörü eksik.");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.files) || manifest.fileCount !== manifest.files.length) throw new Error("Yedek manifesti geçersiz.");
  const expectedPaths = new Set();
  let totalBytes = 0;
  for (const item of manifest.files) {
    if (expectedPaths.has(item.path)) throw new Error("Yedek manifestinde yinelenen dosya var: " + item.path);
    expectedPaths.add(item.path);
    totalBytes += Number(item.size) || 0;
  }
  if (totalBytes !== manifest.totalBytes) throw new Error("Yedek toplam boyutu manifest ile uyuşmuyor.");
  const actualPaths = [];
  const walk = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error("Yedekte sembolik bağlantı kabul edilmez.");
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) actualPaths.push(path.relative(dataDir, full).split(path.sep).join("/"));
    }
  };
  walk(dataDir);
  actualPaths.sort();
  const listedPaths = [...expectedPaths].sort();
  if (JSON.stringify(actualPaths) !== JSON.stringify(listedPaths)) throw new Error("Yedek dosya listesi manifest ile uyuşmuyor.");
  for (const item of manifest.files) {
    if (!item || typeof item.path !== "string" || path.isAbsolute(item.path) || item.path.split(/[\\/]/).includes("..")) throw new Error("Yedek içinde güvenli olmayan dosya yolu var.");
    const full = path.join(dataDir, item.path);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) throw new Error("Yedek dosyası eksik: " + item.path);
    const bytes = fs.readFileSync(full);
    const hash = crypto.createHash("sha256").update(bytes).digest("hex");
    if (bytes.length !== item.size || hash !== item.sha256) throw new Error("Yedek bütünlük doğrulaması başarısız: " + item.path);
    if (item.path.endsWith(".json")) JSON.parse(bytes.toString("utf8"));
  }
  return manifest;
}
function restoreBackup(backupDir, targetDir) {
  const manifest = verifyBackup(backupDir);
  const target = path.resolve(targetDir);
  const stage = target + ".restore-staging";
  const previous = target + ".before-restore";
  if (fs.existsSync(previous)) throw new Error("Önceki geri yüklemenin rollback klasörü korunuyor; yeni geri yükleme başlatılmadı.");
  fs.rmSync(stage, { recursive: true, force: true });
  fs.cpSync(path.join(path.resolve(backupDir), "data"), stage, { recursive: true });
  let movedCurrent = false;
  try {
    if (fs.existsSync(target)) { fs.renameSync(target, previous); movedCurrent = true; }
    fs.renameSync(stage, target);
    // Keep the previous data directory until post-restore validation succeeds.
  } catch (error) {
    fs.rmSync(target, { recursive: true, force: true });
    if (movedCurrent && fs.existsSync(previous)) fs.renameSync(previous, target);
    throw error;
  }
  return manifest;
}
if (require.main === module) {
  const manifest = restoreBackup(process.argv[2] || "backup-output", process.argv[3] || "data");
  console.log("Geri yükleme doğrulandı: " + manifest.fileCount + " dosya · " + manifest.createdAt);
}
module.exports = { verifyBackup, restoreBackup };
