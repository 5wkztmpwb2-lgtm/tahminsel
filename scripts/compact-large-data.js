"use strict";

const fs = require("node:fs");
const path = require("node:path");

const DATA_DIR = path.join(process.cwd(), "data");
const DEFAULT_THRESHOLD_BYTES = 25 * 1024 * 1024;
const MAX_SAFE_GITHUB_FILE_BYTES = 95 * 1024 * 1024;

function compactJsonFile(filePath) {
  const original = fs.readFileSync(filePath, "utf8");
  const parsed = JSON.parse(original);
  const compact = JSON.stringify(parsed) + "\n";
  const beforeBytes = Buffer.byteLength(original);
  const afterBytes = Buffer.byteLength(compact);
  if (afterBytes >= beforeBytes) {
    return { file: filePath, beforeBytes, afterBytes: beforeBytes, savedBytes: 0, changed: false };
  }

  const temporaryPath = filePath + ".compact-tmp";
  try {
    fs.writeFileSync(temporaryPath, compact, "utf8");
    // Re-parse the temporary output before replacing the source file.
    JSON.parse(fs.readFileSync(temporaryPath, "utf8"));
    fs.renameSync(temporaryPath, filePath);
  } catch (error) {
    try { fs.rmSync(temporaryPath, { force: true }); } catch {}
    throw error;
  }
  return {
    file: filePath,
    beforeBytes,
    afterBytes,
    savedBytes: beforeBytes - afterBytes,
    changed: true
  };
}

function findJsonFiles(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...findJsonFiles(absolutePath));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".json")) files.push(absolutePath);
  }
  return files;
}

function compactDataDirectory(directory = DATA_DIR, thresholdBytes = DEFAULT_THRESHOLD_BYTES) {
  if (!fs.existsSync(directory)) throw new Error("Data directory not found: " + directory);
  const results = [];
  for (const filePath of findJsonFiles(directory)) {
    const size = fs.statSync(filePath).size;
    if (size < thresholdBytes) continue;
    results.push(compactJsonFile(filePath));
  }
  const oversized = results.filter(result => result.afterBytes >= MAX_SAFE_GITHUB_FILE_BYTES);
  if (oversized.length) {
    throw new Error("JSON dosyaları GitHub güvenli dosya sınırını aşıyor: " +
      oversized.map(item => item.file + " (" + item.afterBytes + " bytes)").join(", "));
  }
  return {
    filesChecked: findJsonFiles(directory).length,
    filesCompacted: results.filter(result => result.changed).length,
    beforeBytes: results.reduce((sum, result) => sum + result.beforeBytes, 0),
    afterBytes: results.reduce((sum, result) => sum + result.afterBytes, 0),
    savedBytes: results.reduce((sum, result) => sum + result.savedBytes, 0),
    results
  };
}

if (require.main === module) {
  try {
    const report = compactDataDirectory();
    for (const item of report.results) {
      const beforeMb = (item.beforeBytes / 1024 / 1024).toFixed(2);
      const afterMb = (item.afterBytes / 1024 / 1024).toFixed(2);
      console.log((item.changed ? "SIKIŞTIRILDI" : "ZATEN KOMPAKT"), item.file, beforeMb + " MB -> " + afterMb + " MB");
    }
    console.log("Büyük JSON dosyaları:", report.filesCompacted, "| kazanılan alan:", (report.savedBytes / 1024 / 1024).toFixed(2), "MB");
  } catch (error) {
    console.error("Büyük veri dosyaları sıkıştırılamadı:", error.message);
    process.exitCode = 1;
  }
}

module.exports = { compactJsonFile, compactDataDirectory, findJsonFiles, DEFAULT_THRESHOLD_BYTES, MAX_SAFE_GITHUB_FILE_BYTES };
