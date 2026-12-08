import { writeFileSync } from "node:fs";
import { INITIAL_MARKET_CATALOG } from "../src/domain/bets/catalog.js";
import { PRODUCTION_SOURCE_MARKET_MAPPINGS } from "../src/domain/bets/production-mappings.js";
import { buildMarketMappingReadiness, summarizeMarketMappingReadiness } from "../src/domain/bets/mapping-readiness.js";
import { auditCanonicalMarketCatalog, getCanonicalMarketSelections, hasVerifiedCatalogEvidence } from "../src/domain/bets/validation.js";

const rows = buildMarketMappingReadiness(
  INITIAL_MARKET_CATALOG,
  PRODUCTION_SOURCE_MARKET_MAPPINGS,
  ["nesine"],
);
const summary = summarizeMarketMappingReadiness(rows);
const catalogAuditIssues = auditCanonicalMarketCatalog(INITIAL_MARKET_CATALOG);
const productionReady = summary.length === 1 && summary.every((item) => item.productionReady);
const report = {
  // "audit_complete" means the report was generated; it does not imply production readiness.
  status: "audit_complete",
  reportSchemaVersion: 2,
  productionStatus: productionReady ? "production_ready" : "blocked",
  source: "canonical catalog + production source mappings",
  evidenceScope: "official rule/catalog evidence only; not a live Nesine feed-capture attestation",
  bookmaker: "nesine",
  updatedAt: new Date().toISOString(),
  summary,
  readyMarkets: rows.filter((row) => row.status === "ready").map((row) => row.marketId),
  catalogBlockers: rows.filter((row) => row.status === "catalog_unverified").map((row) => {
    const market = INITIAL_MARKET_CATALOG.find((item) => item.id === row.marketId);
    if (!market) return { marketId: row.marketId, reason: "catalog_entry_not_found" };
    const selections = getCanonicalMarketSelections(market);
    return {
      marketId: market.id,
      marketVerification: market.verification,
      selectionModel: market.selectionModel ?? "static",
      marketEvidenceBookmakers: [...new Set((market.evidence ?? []).map((item) => item.bookmaker))],
      unverifiedSelections: selections
        .filter((selection) => selection.verification !== "verified" || !hasVerifiedCatalogEvidence(market, "nesine", selection.id))
        .map((selection) => ({
          id: selection.id,
          verification: selection.verification,
          evidenceBookmakers: [...new Set((selection.evidence ?? []).map((item) => item.bookmaker))],
        })),
      catalogAuditIssues: catalogAuditIssues.filter((issue) => issue.marketId === market.id).map((issue) => issue.code),
    };
  }),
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
