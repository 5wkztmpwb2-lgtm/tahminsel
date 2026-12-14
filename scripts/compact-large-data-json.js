"use strict";

const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_FILES = [
  "market-odds.json",
  "match-features.json",
  "match-archive.json"
];

const MAX_MARKET_ODDS_BYTES = 95 * 1024 * 1024;

/**
 * Safety net: if the compact JSON is still too large for GitHub, drop the results with the
 * oldest kickoff until it fits. Finished matches are not needed for upcoming picks.
 */
function trimOldestResults(parsed, maxBytes) {
  if (!parsed || !Array.isArray(parsed.results)) return JSON.stringify(parsed) + "\n";
  let compact = JSON.stringify(parsed) + "\n";
  if (Buffer.byteLength(compact) <= maxBytes) return compact;
  const sorted = [...parsed.results].sort((a, b) => {
    const left = Date.parse(a?.kickoff || ""), right = Date.parse(b?.kickoff || "");
    return (Number.isFinite(right) ? right : 0) - (Number.isFinite(left) ? left : 0);
  });
  // Newest first; binary search for the largest prefix that fits.
  let low = 0, high = sorted.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const size = Buffer.byteLength(JSON.stringify({ ...parsed, results: sorted.slice(0, mid) }) + "\n");
    if (size <= maxBytes) low = mid; else high = mid - 1;
  }
  const kept = new Set(sorted.slice(0, low));
  compact = JSON.stringify({ ...parsed, results: parsed.results.filter(row => kept.has(row)) }) + "\n";
  console.log("market-odds.json trimmed to " + low + " newest results to fit the size limit.");
  return compact;
}

function compactDataFiles({ root = path.join(process.cwd(), "data"), files = DEFAULT_FILES } = {}) {
  const results = [];
  for (const file of files) {
    const target = path.join(root, file);
    if (!fs.existsSync(target)) continue;
    const beforeBytes = fs.statSync(target).size;
    const parsed = JSON.parse(fs.readFileSync(target, "utf8"));
    const compact = file === "market-odds.json" ? trimOldestResults(parsed, MAX_MARKET_ODDS_BYTES) : JSON.stringify(parsed) + "\n";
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

module.exports = { DEFAULT_FILES, compactDataFiles, trimOldestResults };
