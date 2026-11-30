"use strict";
function normalize(value) {
  return String(value || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i")
    .replace(/[^a-z0-9]/g, "");
}
function picksForMatchReview(match, snapshots) {
  const id = String(match?.id ?? "");
  const kickoff = Date.parse(match?.date || "");
  return (snapshots || []).filter(row => {
    if (id && String(row.matchId ?? "") === id) return true;
    const rowKickoff = Date.parse(row.kickoff || "");
    return normalize(row.home) === normalize(match?.home) &&
      normalize(row.away) === normalize(match?.away) &&
      Number.isFinite(kickoff) && Number.isFinite(rowKickoff) &&
      Math.abs(rowKickoff - kickoff) <= 36 * 60 * 60 * 1000;
  });
}
module.exports = { normalize, picksForMatchReview };
