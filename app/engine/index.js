"use strict";
const identity = require("./canonical-match-identity");
const betRules = require("./bet-market-rules");
const catalog = require("./bet-market-catalog");
const providerFixtures = require("./provider-fixture-adapter");
const observations = require("./observation-store");
const providers = require("./provider-registry");
const fieldOwnership = require("./field-ownership");
const matchHistory = require("./match-history-contract");
const teamForm = require("./team-form-analytics");
const matchContext = require("./match-context-builder");
const providerMarkets = require("./provider-market-adapter");
const coupons = require("./coupon-engine");
const probabilities = require("./probability-engine");
const marketProbabilityMapper = require("./market-probability-mapper");

// Tahminsel policy: player markets are intentionally excluded from the product.
const markets = Object.freeze(catalog.ALL_FOOTBALL_MARKETS.filter(market => !market.requires_player));
const marketById = new Map(markets.map(market => [market.market_id, market]));
function getMarketsForMatch(match) {
  return markets.filter(market => {
    if (market.requires_player) return false;
    if (market.period && match && Array.isArray(match.availablePeriods)) {
      return match.availablePeriods.includes(market.period);
    }
    return true;
  });
}
module.exports = Object.freeze({
  identity, betRules, catalog, providerFixtures, providerMarkets, coupons, probabilities, marketProbabilityMapper, observations, providers, fieldOwnership, matchHistory, teamForm, matchContext,
  MARKETS: markets,
  getMarketById: id => marketById.get(id) || null,
  getMarketsForMatch
});
