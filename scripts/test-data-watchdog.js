"use strict";

const assert = require("node:assert/strict");
const { ageMinutes, hasActiveRun, shouldDispatch } = require("./data-watchdog");

const now = Date.parse("2026-12-04T12:00:00.000Z");

assert.equal(ageMinutes("2026-12-04T11:50:00.000Z", now), 10);
assert.equal(ageMinutes("not-a-date", now), Infinity);
assert.equal(ageMinutes("2026-12-04T12:01:00.000Z", now), 0);

assert.equal(hasActiveRun([{ status: "completed" }, { status: "in_progress" }]), true);
assert.equal(hasActiveRun([{ status: "completed" }, { status: "failure" }]), false);
assert.equal(hasActiveRun(null), false);

assert.equal(shouldDispatch("2026-12-04T11:39:00.000Z", [], 20, now), true);
assert.equal(shouldDispatch("2026-12-04T11:40:00.000Z", [], 20, now), false);
assert.equal(shouldDispatch("2026-12-04T11:00:00.000Z", [{ status: "queued" }], 20, now), false);
assert.equal(shouldDispatch(null, [], 10, now), true);

console.log("Tahminsel veri gözcüsü testleri başarılı.");
