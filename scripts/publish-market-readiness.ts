import { writeFileSync } from "node:fs";
import { INITIAL_MARKET_CATALOG } from "../src/domain/bets/catalog.js";
import { PRODUCTION_SOURCE_MARKET_MAPPINGS } from "../src/domain/bets/production-mappings.js";
import { buildMarketMappingReadiness, summarizeMarketMappingReadiness } from "../src/domain/bets/mapping-readiness.js";
import { getMarketUiCategory, MARKET_UI_CATEGORY_LABELS } from "../src/domain/bets/market-ui-category.js";

const rows = buildMarketMappingReadiness(
  INITIAL_MARKET_CATALOG,
  PRODUCTION_SOURCE_MARKET_MAPPINGS,
  ["nesine"],
);
const report = {
  status: "success",
  source: "canonical catalog + production source mappings",
  updatedAt: new Date().toISOString(),
  summary: summarizeMarketMappingReadiness(rows),
  totalCatalogMarkets: INITIAL_MARKET_CATALOG.length,
  markets: INITIAL_MARKET_CATALOG.map((market) => {
    const readiness = rows.find((row) => row.bookmaker === "nesine" && row.marketId === market.id);
    return {
      id: market.id,
      label: market.labelTr,
      family: market.family,
      category: getMarketUiCategory(market),
      categoryLabel: MARKET_UI_CATEGORY_LABELS[getMarketUiCategory(market)],
      status: readiness?.status ?? "missing",
      catalogVerified: readiness?.catalogVerified ?? false,
      requiredSelectionCount: readiness?.requiredSelectionIds.length ?? 0,
      mappedSelectionCount: readiness?.mappedSelectionIds.length ?? 0,
      missingSelectionCount: readiness?.missingSelectionIds.length ?? 0,
    };
  }),
};
writeFileSync("market-readiness.json", JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report.summary, null, 2));
console.log("NESINE_MARKETS_MISSING=" + JSON.stringify(report.markets.filter((market) => market.status === "missing").map(({ id, label, categoryLabel, requiredSelectionCount }) => ({ id, label, categoryLabel, requiredSelectionCount }))));
console.log("NESINE_MARKETS_UNVERIFIED=" + JSON.stringify(report.markets.filter((market) => market.status === "catalog_unverified").map(({ id, label, categoryLabel }) => ({ id, label, categoryLabel }))));
