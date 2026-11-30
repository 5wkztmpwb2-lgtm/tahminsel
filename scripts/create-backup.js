"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
function filesUnder(root, base = root) {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const absolute = path.join(root, entry.name);
    if (entry.isSymbolicLink()) throw new Error("Yedekleme sembolik bağlantıları kabul etmez: " + absolute);
    if (entry.isDirectory()) return filesUnder(absolute, base);
    if (!entry.isFile()) return [];
    return [path.relative(base, absolute).split(path.sep).join("/")];
  }).sort();
}
function createBackup(sourceDir, outputDir, createdAt = new Date().toISOString()) {
  const source = path.resolve(sourceDir);
  const output = path.resolve(outputDir);
  if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) throw new Error("Kaynak veri klasörü bulunamadı.");
  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });
  const copiedData = path.join(output, "data");
  fs.cpSync(source, copiedData, { recursive: true });
  const files = filesUnder(copiedData).map(relative => {
    const bytes = fs.readFileSync(path.join(copiedData, relative));
    if (relative.endsWith(".json")) JSON.parse(bytes.toString("utf8"));
    return { path: relative, size: bytes.length, sha256: crypto.createHash("sha256").update(bytes).digest("hex") };
  });
  const manifest = { schemaVersion: 1, createdAt, fileCount: files.length, totalBytes: files.reduce((sum, file) => sum + file.size, 0), files };
  fs.writeFileSync(path.join(output, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  return manifest;
}
if (require.main === module) {
  const manifest = createBackup(process.argv[2] || "data", process.argv[3] || "backup-output");
  console.log("Yedek doğrulandı: " + manifest.fileCount + " dosya · " + manifest.totalBytes + " bayt");
}
module.exports = { createBackup, filesUnder };
