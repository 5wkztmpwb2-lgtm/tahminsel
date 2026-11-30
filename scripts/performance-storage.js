"use strict";

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

function readJson(dataDir, name, fallback) {
  const plainPath = path.join(dataDir, name);
  const gzipPath = plainPath + ".gz";
  if (fs.existsSync(gzipPath)) {
    return JSON.parse(zlib.gunzipSync(fs.readFileSync(gzipPath)).toString("utf8"));
  }
  if (fs.existsSync(plainPath)) {
    return JSON.parse(fs.readFileSync(plainPath, "utf8"));
  }
  return fallback;
}

function writeJson(dataDir, name, value, options = {}) {
  const plainPath = path.join(dataDir, name);
  const json = Buffer.from(JSON.stringify(value) + "\n", "utf8");
  if (options.gzip) {
    const gzipPath = plainPath + ".gz";
    const tempPath = gzipPath + ".tmp";
    const compressed = zlib.gzipSync(json, { level: options.level ?? 9 });
    fs.writeFileSync(tempPath, compressed);
    fs.renameSync(tempPath, gzipPath);
    if (fs.existsSync(plainPath)) fs.unlinkSync(plainPath);
    return { bytes: json.length, storedBytes: compressed.length, compressed: true };
  }
  const tempPath = plainPath + ".tmp";
  fs.writeFileSync(tempPath, json);
  fs.renameSync(tempPath, plainPath);
  return { bytes: json.length, storedBytes: json.length, compressed: false };
}

module.exports = { readJson, writeJson };
