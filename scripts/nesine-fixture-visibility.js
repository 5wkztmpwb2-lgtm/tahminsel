"use strict";

function normalizeTeam(value) {
  return String(value || "").toLocaleLowerCase("tr").normalize("NFD")
    .replace(/[\\u0300-\\u036f]/g, "").replace(/ı/g, "i")
    .replace(/[^a-z0-9]/g, "");
}

function hasRealNesineOdds(row) {
  if (!row || row.sourceProvider !== "Nesine") return false;
  return (row.bookmakers || []).some(book =>
    String(book.key || "").toLowerCase() === "nesine" &&
    (book.markets || []).some(market =>
      (market.outcomes || []).some(outcome => {
        const price = Number(outcome.price);
        return Number.isFinite(price) && price > 1;
      })
    )
  );
}

function annotateNesineAvailability(matches, oddsRows) {
  const fixtures = (oddsRows || []).filter(hasRealNesineOdds).map(row => ({
    home: normalizeTeam(row.home),
    away: normalizeTeam(row.away),
    kickoff: Date.parse(row.kickoff || ""),
    updatedAt: row.updatedAt || null
  })).filter(row => row.home && row.away && Number.isFinite(row.kickoff));

  return (matches || []).map(match => {
    const kickoff = Date.parse(match.date || "");
    const home = normalizeTeam(match.home);
    const away = normalizeTeam(match.away);
    const fixture = Number.isFinite(kickoff) ? fixtures.find(row =>
      row.home === home && row.away === away &&
      Math.abs(row.kickoff - kickoff) <= 4 * 60 * 60 * 1000
    ) : null;
    return {
      ...match,
      nesineOddsOpen: Boolean(fixture),
      nesineOddsUpdatedAt: fixture ? fixture.updatedAt : null
    };
  });
}

module.exports = { normalizeTeam, hasRealNesineOdds, annotateNesineAvailability };
