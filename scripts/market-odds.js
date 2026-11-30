"use strict";

// Yalnızca geçmiş format testlerinde kullanılan saf oran ortalama yardımcısı.
// Canlı oran hattı scripts/bsd-market-odds.js üzerinden BSD kaynağını kullanır.
// Burada harici API çağrısı veya API anahtarı gereksinimi yoktur.

function cleanBookmakers(event) {
  const sourceBooks = event.bookmakers || [];
  const latestUpdate = sourceBooks
    .flatMap(book => [book.last_update, ...(book.markets || []).map(market => market.last_update)])
    .filter(Boolean)
    .sort((a, b) => Date.parse(b) - Date.parse(a))[0] || null;
  const groupedMarkets = new Map();

  for (const book of sourceBooks) {
    for (const market of book.markets || []) {
      for (const outcome of market.outcomes || []) {
        const point = outcome.point ?? null;
        if (point !== null && Math.abs(point * 2 - Math.round(point * 2)) > 0.000001) continue;
        if (["totals", "alternate_totals"].includes(market.key) && ![0.5, 1.5, 2.5, 3.5, 5.5].includes(Number(point))) continue;
        if (["totals_h1", "alternate_totals_h1", "alternate_totals_h2"].includes(market.key) && ![0.5, 1.5, 2.5, 3.5].includes(Number(point))) continue;
        const marketKey = `${market.key}|${point ?? "none"}|${outcome.description ?? ""}`;
        if (!groupedMarkets.has(marketKey)) groupedMarkets.set(marketKey, { key: market.key, point, description: outcome.description ?? null, updatedAt: market.last_update || book.last_update || null, outcomes: new Map() });
        const group = groupedMarkets.get(marketKey);
        const outcomeKey = String(outcome.name || "").toLowerCase();
        if (!group.outcomes.has(outcomeKey)) group.outcomes.set(outcomeKey, []);
        const prices = group.outcomes.get(outcomeKey);
        if (!prices.some(item => item.bookmaker === book.key)) prices.push({ bookmaker: book.key, price: Number(outcome.price) });
      }
    }
  }

  const markets = new Map();
  for (const group of groupedMarkets.values()) {
    if (!markets.has(group.key)) markets.set(group.key, []);
    for (const [name, prices] of group.outcomes) {
      const valid = prices.map(item => item.price).filter(price => Number.isFinite(price) && price > 1);
      if (!valid.length) continue;
      markets.get(group.key).push({
        name: name,
        price: Number((valid.reduce((sum, price) => sum + price, 0) / valid.length).toFixed(3)),
        point: group.point,
        description: group.description,
        sourceBookmakerCount: valid.length
      });
    }
  }

  return [{
    name: "Ortalama piyasa oranı",
    key: "market_average",
    updatedAt: latestUpdate,
    markets: [...markets.entries()].map(([key, outcomes]) => ({
      key,
      updatedAt: latestUpdate,
      outcomes
    }))
  }];

  /* Original bookmaker feed normalization retained below for reference.
  return (event.bookmakers || []).map(book => ({
    name: book.title,
    key: book.key,
    updatedAt: book.last_update || null,

    markets: (book.markets || []).map(market => ({
      key: market.key,
      updatedAt: market.last_update || null,

      outcomes: (market.outcomes || []).map(outcome => ({
        name: outcome.name,
        price: Number(outcome.price),
        point: outcome.point ?? null,
        description: outcome.description ?? null
      })).filter(outcome =>
        Number.isFinite(outcome.price) &&
        outcome.price > 1
      )
    })).filter(market =>
      market.outcomes.length > 0
    )
  })).filter(book =>
    book.markets.length > 0
  );
  */
}

module.exports = { cleanBookmakers };
