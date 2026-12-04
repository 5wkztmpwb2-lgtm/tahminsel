"use strict";

const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_FILES = [
  "market-odds.json",
  "match-features.json",
  "match-archive.json"
];

function compactDataFiles({ root = path.join(process.cwd(), "data"), files = DEFAULT_FILES } = {}) {
  const results = [];
  for (const file of files) {
    const target = path.join(root, file);
    if (!fs.existsSync(target)) continue;
    const beforeBytes = fs.statSync(target).size;
    const parsed = JSON.parse(fs.readFileSync(target, "utf8"));
    const compact = JSON.stringify(parsed) + "\n";
    const temporary = target + ".compact.tmp";
    fs.writeFileSync(temporary, compact, "utf8");
    fs.renameSync(temporary, target);
    const afterBytes = fs.statSync(target).size;
    results.push({
      file,
      beforeBytes,
      afterBytes,
      savedBytes: beforeBytes - afterBytes,
      reductionPercent: beforeBytes ? Number(((beforeBytes - afterBytes) / beforeBytes * 100).toFixed(2)) : 0
    });
  }
  return results;
}

if (require.main === module) {
  try {
    const results = compactDataFiles();
    for (const item of results) {
      console.log(
        "JSON COMPACT",
        item.file,
        item.beforeBytes + " -> " + item.afterBytes + " bytes",
        "saved " + item.savedBytes + " bytes (" + item.reductionPercent + "%)"
      );
      if (item.file === "market-odds.json" && item.afterBytes >= 100 * 1024 * 1024) {
        throw new Error("market-odds.json still exceeds GitHub's 100 MB file limit after compaction.");
      }
    }
    console.log("Large JSON compaction complete.");
  } catch (error) {
    console.error("Large JSON compaction failed:", error);
    process.exitCode = 1;
  }
}

module.exports = { DEFAULT_FILES, compactDataFiles };
