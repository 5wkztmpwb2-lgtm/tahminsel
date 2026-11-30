"use strict";
function isCompletedMatchForSettlement(match, now = Date.now()) {
  const kickoff = Date.parse(match?.date || "");
  if (!Number.isFinite(kickoff) || kickoff > now - 60 * 60 * 1000) return false;
  const status = String(match?.status || "").toLowerCase();
  return match?.completed === true || match?.completed === "true" ||
    /^(post|final|full time|after extra time|after penalties)$/.test(status);
}
module.exports = { isCompletedMatchForSettlement };
