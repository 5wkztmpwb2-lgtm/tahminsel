"use strict";
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const REQUIRED_FILES = [
  "latest.json",
  "match-archive.json",
  "market-odds.json",
  "bot-performance.json",
  "bot-performance-summary.json",
  "coupons.json",
  "system-status.json"
];

function walkJson(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walkJson(full));
    else if (entry.isFile() && (entry.name.endsWith(".json") || entry.name.endsWith(".json.gz"))) files.push(full);
  }
  return files;
}

function verifyDataDirectory(directory) {
  if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory()) {
    throw new Error("Yedek içindeki data klasörü bulunamadı.");
  }
  const files = walkJson(directory);
  const relative = new Set(files.map(file => path.relative(directory, file).split(path.sep).join("/").replace(/\.gz$/, "")));
  const missing = REQUIRED_FILES.filter(file => !relative.has(file));
  if (missing.length) throw new Error("Zorunlu yedek dosyaları eksik: " + missing.join(", "));
  for (const file of files) {
    try {
      const buffer = fs.readFileSync(file);
      const raw = file.endsWith(".json.gz") ? zlib.gunzipSync(buffer).toString("utf8") : buffer.toString("utf8");
      JSON.parse(raw);
    } catch (error) {
      throw new Error("Geçersiz JSON: " + path.relative(directory, file) + " · " + error.message);
    }
  }
  return { jsonFiles: files.length, requiredFiles: REQUIRED_FILES.length };
}

if (require.main === module) {
  const directory = process.argv[2];
  try {
    const result = verifyDataDirectory(directory);
    console.log("Yedek geri yükleme doğrulaması başarılı:", JSON.stringify(result));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { verifyDataDirectory, REQUIRED_FILES };
