"use strict";
const assert = require("node:assert/strict");
const { isCompletedMatchForSettlement } = require("./match-settlement.js");
const now = Date.parse("2026-11-30T21:00:00Z");
assert.equal(isCompletedMatchForSettlement({ date: "2026-11-30T21:30:00Z", completed: true }, now), false,
  "Başlangıcı gelecekte olan maç tamamlandı işaretli olsa bile sonuçlandırılmamalı.");
assert.equal(isCompletedMatchForSettlement({ date: "2026-11-30T20:45:00Z", status: "Final" }, now), false,
  "Maç başlangıcından bir saat geçmeden final etiketi tek başına yeterli olmamalı.");
assert.equal(isCompletedMatchForSettlement({ date: "2026-11-30T19:00:00Z", status: "Final" }, now), true);
assert.equal(isCompletedMatchForSettlement({ date: "2026-11-30T19:00:00Z", completed: true }, now), true);
assert.equal(isCompletedMatchForSettlement({ date: "2026-11-30T19:00:00Z", status: "scheduled" }, now), false);
console.log("BAŞARILI: Gelecek ve erken maçlar yanlışlıkla sonuçlandırılmıyor.");
