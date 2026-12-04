"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { compactJsonFile, compactDataDirectory } = require("./compact-large-data");

const root = fs.mkdtempSync(path.join(os.tmpdir(), "tahminsel-compact-test-"));
try {
  const sample = {
    version: 1,
    matches: Array.from({ length: 250 }, (_, index) => ({
      id: "match-" + index,
      home: "Home Team " + index,
      away: "Away Team " + index,
      markets: Array.from({ length: 8 }, (__, marketIndex) => ({
        key: "market-" + marketIndex,
        outcomes: [
          { name: "Over", price: 1.91 },
          { name: "Under", price: 1.95 }
        ]
      }))
    }))
  };
  const file = path.join(root, "large.json");
  fs.writeFileSync(file, JSON.stringify(sample, null, 2) + "\n");
  const result = compactJsonFile(file);
  assert.equal(result.changed, true);
  assert.ok(result.afterBytes < result.beforeBytes);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")), sample,
    "JSON compaction must preserve every data value.");

  const compactAgain = compactJsonFile(file);
  assert.equal(compactAgain.changed, false,
    "A second compaction must be idempotent.");

  const invalidFile = path.join(root, "invalid.json");
  fs.writeFileSync(invalidFile, "{ invalid json }");
  assert.throws(() => compactJsonFile(invalidFile), SyntaxError);
  assert.equal(fs.readFileSync(invalidFile, "utf8"), "{ invalid json }",
    "Invalid JSON must never be overwritten.");
  fs.rmSync(invalidFile);

  const directoryReport = compactDataDirectory(root, 0);
  assert.equal(directoryReport.filesChecked, 1);
  assert.ok(directoryReport.filesCompacted >= 0);

  console.log("Large JSON compaction integrity tests: PASS");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
