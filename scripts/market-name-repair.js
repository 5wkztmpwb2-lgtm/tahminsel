"use strict";

function normalize(value) {
  return String(value || "").toLocaleLowerCase("tr").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i")
    .replace(/[^a-z0-9]/g, "");
}

function isGenericMarketName(value) {
  const key = normalize(value);
  return /^(?:nesine)?pazari?[0-9]+$|^market[0-9]+$/.test(key);
}

function hasMarketPlaceholder(value) {
  return /\\{\\{\\s*SOV\\s*\\}\\}/i.test(String(value || ""));
}

function cleanMarketName(value) {
  return String(value || "")
    .replace(/\\s*\\(\\{\\{\\s*SOV\\s*\\}\\}\\)\\s*/gi, "")
    .replace(/\\{\\{\\s*SOV\\s*\\}\\}/gi, "")
    .trim();
}

function repairNesineSnapshotMarketNames(snapshots, oddsResults) {
  let updated = 0;
  const rows = Array.isArray(oddsResults) ? oddsResults : [];
  for (const snapshot of snapshots || []) {
    if (snapshot.sourceProvider !== "Nesine" || (!isGenericMarketName(snapshot.market) && !hasMarketPlaceholder(snapshot.market))) continue;
    const kickoff = Date.parse(snapshot.kickoff || "");
    const fixture = rows.find(row =>
      row.sourceProvider === "Nesine" &&
      normalize(row.home) === normalize(snapshot.home) &&
      normalize(row.away) === normalize(snapshot.away) &&
      Number.isFinite(kickoff) &&
      Number.isFinite(Date.parse(row.kickoff || "")) &&
      Math.abs(Date.parse(row.kickoff) - kickoff) <= 4 * 60 * 60 * 1000
    );
    if (!fixture) continue;
    const marketKey = String(snapshot.marketKey || "").replace(/^odds:/, "");
    const market = (fixture.bookmakers || [])
      .filter(book => book.key === "nesine")
      .flatMap(book => book.markets || [])
      .find(item => String(item.key || "") === marketKey);
    if (!market?.name || isGenericMarketName(market.name)) continue;
    snapshot.market = cleanMarketName(market.name);
    updated++;
  }
  return updated;
}

module.exports = { normalize, isGenericMarketName, repairNesineSnapshotMarketNames };
