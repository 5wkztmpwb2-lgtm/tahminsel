import { writeFileSync } from "node:fs";
import { INITIAL_MARKET_CATALOG } from "../src/domain/bets/catalog.js";
import { PRODUCTION_SOURCE_MARKET_MAPPINGS } from "../src/domain/bets/production-mappings.js";
import { buildMarketMappingReadiness, summarizeMarketMappingReadiness } from "../src/domain/bets/mapping-readiness.js";

const rows = buildMarketMappingReadiness(
  INITIAL_MARKET_CATALOG,
  PRODUCTION_SOURCE_MARKET_MAPPINGS,
  ["nesine"],
);
const summary = summarizeMarketMappingReadiness(rows);
const productionReady = summary.length === 1 && summary.every((item) => item.productionReady);
const report = {
  // "audit_complete" means the report was generated; it does not imply production readiness.
  status: "audit_complete",
  productionStatus: productionReady ? "production_ready" : "blocked",
  source: "canonical catalog + production source mappings",
  evidenceScope: "official rule/catalog evidence only; not a live Nesine feed-capture attestation",
  bookmaker: "nesine",
  updatedAt: new Date().toISOString(),
  summary,
  readyMarkets: rows.filter((row) => row.status === "ready").map((row) => row.marketId),
  blockedMarkets: rows.filter((row) => row.status !== "ready").map((row) => ({
    marketId: row.marketId,
    status: row.status,
    catalogVerified: row.catalogVerified,
    missingSelectionIds: row.missingSelectionIds,
    invalidMappingCount: row.invalidMappingCount,
    conflictCount: row.conflictCount,
  })),
  totals: {
    catalogMarkets: INITIAL_MARKET_CATALOG.length,
    auditedMarketRows: rows.length,
    ready: rows.filter((row) => row.status === "ready").length,
    partial: rows.filter((row) => row.status === "partial").length,
    missing: rows.filter((row) => row.status === "missing").length,
    unverified: rows.filter((row) => row.status === "unverified").length,
    conflicted: rows.filter((row) => row.status === "conflicted").length,
    catalogUnverified: rows.filter((row) => row.status === "catalog_unverified").length,
  },
};
writeFileSync("market-readiness.json", JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
