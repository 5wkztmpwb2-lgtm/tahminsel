import { writeFileSync } from "node:fs";
import { INITIAL_MARKET_CATALOG } from "../src/domain/bets/catalog.js";
import { PRODUCTION_SOURCE_MARKET_MAPPINGS } from "../src/domain/bets/production-mappings.js";
import { buildMarketMappingReadiness, summarizeMarketMappingReadiness } from "../src/domain/bets/mapping-readiness.js";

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
};
writeFileSync("market-readiness.json", JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report.summary, null, 2));
