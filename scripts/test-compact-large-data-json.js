"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { compactDataFiles } = require("./compact-large-data-json.js");

const root = fs.mkdtempSync(path.join(os.tmpdir(), "tahminsel-compact-"));
try {
  const original = {
    version: 1,
    results: Array.from({length:20}, (_, index) => ({
      id: index + 1,
      home: "Takım " + index,
      away: "Rakip " + index,
      markets: [{name:"Toplam Gol", outcomes:[{name:"Üst 2.5",price:1.91},{name:"Alt 2.5",price:1.87}]}]
    }))
  };
  const target = path.join(root, "market-odds.json");
  fs.writeFileSync(target, JSON.stringify(original, null, 2), "utf8");
  const before = fs.statSync(target).size;
  const results = compactDataFiles({root, files:["market-odds.json","missing.json"]});
  const after = fs.statSync(target).size;
  assert.equal(results.length, 1);
  assert.ok(after < before, "JSON boşlukları kaldırılınca dosya küçülmeli.");
  assert.deepEqual(JSON.parse(fs.readFileSync(target,"utf8")), original,
    "Kompaktlaştırma veri içeriğini değiştirmemeli.");
} finally {
  fs.rmSync(root, {recursive:true,force:true});
}
console.log("Large JSON compaction tests passed.");
