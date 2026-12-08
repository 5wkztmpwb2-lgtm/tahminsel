import { writeFileSync } from "node:fs";
import { INITIAL_MARKET_CATALOG } from "../src/domain/bets/catalog.js";
import { PRODUCTION_SOURCE_MARKET_MAPPINGS } from "../src/domain/bets/production-mappings.js";
import { buildMarketMappingReadiness } from "../src/domain/bets/mapping-readiness.js";
import { getMarketUiCategory, MARKET_UI_CATEGORY_LABELS } from "../src/domain/bets/market-ui-category.js";

const rows = buildMarketMappingReadiness(
  INITIAL_MARKET_CATALOG,
  PRODUCTION_SOURCE_MARKET_MAPPINGS,
  ["nesine"],
);
const readinessByMarket = new Map(rows.map((row) => [row.marketId, row]));
const blockedMarkets = new Map([
  ["both-halves-under", {
    reason: "Nesine akışında 1/2 seçim kodlarının Evet/Hayır anlamı resmî sözlükte doğrulanmadı; iki seçenek de gizli tutuluyor.",
    selectionCount: 2,
  }],
  ["both-halves-over", {
    reason: "Nesine akışında 1/2 seçim kodlarının Evet/Hayır anlamı resmî sözlükte doğrulanmadı; iki seçenek de gizli tutuluyor.",
    selectionCount: 2,
  }],
  ["total-cards-points", {
    reason: "Nesine kaynağı kart sayısını değil kart puanını sunuyor. Resmî kart sayım kuralı puan hesabını doğrulamadığı için 1,5–6,5 çizgilerindeki Alt/Üst seçenekleri gizli tutuluyor.",
    selectionCount: 12,
  }],
]);
const mappedMarketIds = new Set(
  PRODUCTION_SOURCE_MARKET_MAPPINGS
    .filter((mapping) => mapping.bookmaker === "nesine")
    .map((mapping) => mapping.marketId),
);
// Include every Nesine-verified catalog market, even when no production label
// mapping exists yet. This makes verified-but-unmatched markets visible as
// "missing" instead of silently counting them among markets not offered.
// Unverified catalog rows remain out of selectable market rows; only the explicit
// quarantine list below is surfaced as a blocked, non-selectable status row.
const catalogVerifiedMarketIds = new Set(
  rows.filter((row) => row.catalogVerified).map((row) => row.marketId),
);
const supportedMarketIds = new Set([
  ...mappedMarketIds,
  ...catalogVerifiedMarketIds,
  ...blockedMarkets.keys(),
]);
const supportedMarkets = INITIAL_MARKET_CATALOG.filter((market) => supportedMarketIds.has(market.id));
const verifiedMappedMarketCount = rows.filter((row) =>
  row.catalogVerified && row.mappedSelectionIds.length > 0,
).length;
const verifiedUnmappedMarketCount = rows.filter((row) =>
  row.catalogVerified && row.mappedSelectionIds.length === 0,
).length;
const quarantinedMarketCount = INITIAL_MARKET_CATALOG.length -
  verifiedMappedMarketCount - verifiedUnmappedMarketCount;
const summary = {
  bookmaker: "nesine",
  totalMarkets: supportedMarkets.length,
  verifiedMappedMarketCount,
  verifiedUnmappedMarketCount,
  quarantinedMarketCount,
  ready: 0,
  partial: 0,
  missing: 0,
  unverified: 0,
  conflicted: 0,
  catalogUnverified: 0,
  blocked: 0,
  productionReady: false,
};
const markets = supportedMarkets.map((market) => {
  const category = getMarketUiCategory(market);
  const blocked = blockedMarkets.get(market.id);
  const readiness = readinessByMarket.get(market.id);
  const status = blocked ? "blocked" : readiness?.status ?? "missing";
  if (status === "blocked") summary.blocked += 1;
  else if (status === "ready") summary.ready += 1;
  else if (status === "partial") summary.partial += 1;
  else if (status === "missing") summary.missing += 1;
  else if (status === "unverified") summary.unverified += 1;
  else if (status === "conflicted") summary.conflicted += 1;
  else if (status === "catalog_unverified") summary.catalogUnverified += 1;
  return {
    id: market.id,
    label: market.labelTr,
    family: market.family,
    category,
    categoryLabel: MARKET_UI_CATEGORY_LABELS[category],
    status,
    reason: blocked?.reason,
    catalogVerified: readiness?.catalogVerified ?? false,
    requiredSelectionCount: blocked?.selectionCount ?? readiness?.requiredSelectionIds.length ?? 0,
    mappedSelectionCount: readiness?.mappedSelectionIds.length ?? 0,
    missingSelectionCount: blocked?.selectionCount ?? readiness?.missingSelectionIds.length ?? 0,
    missingSelectionIds: blocked ? [] : readiness?.missingSelectionIds ?? [],
    invalidMappingCount: readiness?.invalidMappingCount ?? 0,
    conflictCount: readiness?.conflictCount ?? 0,
  };
});
summary.productionReady =
  summary.ready === summary.totalMarkets &&
  summary.blocked === 0 &&
  summary.partial === 0 &&
  summary.missing === 0 &&
  summary.unverified === 0 &&
  summary.conflicted === 0 &&
  summary.catalogUnverified === 0;

const report = {
  status: "success",
  source: "Nesine-supported canonical markets + explicitly blocked ambiguous outcome and settlement markets",
  updatedAt: new Date().toISOString(),
  summary: [summary],
  totalCatalogMarkets: INITIAL_MARKET_CATALOG.length,
  hiddenNotOfferedMarketCount: INITIAL_MARKET_CATALOG.length - supportedMarkets.length,
  catalogAudit: {
    total: rows.length,
    unverifiedCount: rows.filter((row) => !row.catalogVerified).length,
    unverifiedMarkets: rows
      .filter((row) => !row.catalogVerified)
      .map((row) => {
        const market = INITIAL_MARKET_CATALOG.find((item) => item.id === row.marketId);
        return {
          id: row.marketId,
          label: market?.labelTr ?? row.marketId,
          family: market?.family ?? "unknown",
          status: row.status,
          hasProductionMapping: mappedMarketIds.has(row.marketId),
          requiredSelectionIds: row.requiredSelectionIds,
          mappedSelectionIds: row.mappedSelectionIds,
          missingSelectionIds: row.missingSelectionIds,
          invalidMappingCount: row.invalidMappingCount,
          conflictCount: row.conflictCount,
        };
      }),
  },
  markets,
};
writeFileSync("market-readiness.json", JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report.summary, null, 2));
console.log("NESINE_MARKETS_BLOCKED=" + JSON.stringify(markets.filter((market) => market.status === "blocked").map(({ id, label, categoryLabel, reason }) => ({ id, label, categoryLabel, reason }))));
console.log("NESINE_MARKETS_MISSING=" + JSON.stringify(markets.filter((market) => market.status === "missing" || market.status === "partial").map(({ id, label, categoryLabel, requiredSelectionCount, mappedSelectionCount, missingSelectionIds, invalidMappingCount, conflictCount }) => ({ id, label, categoryLabel, requiredSelectionCount, mappedSelectionCount, missingSelectionIds, invalidMappingCount, conflictCount }))));
console.log("NESINE_MARKETS_UNVERIFIED=" + JSON.stringify(markets.filter((market) => ["unverified", "catalog_unverified", "conflicted", "partial"].includes(market.status)).map(({ id, label, categoryLabel, status }) => ({ id, label, categoryLabel, status }))));
console.log("NESINE_CATALOG_UNVERIFIED_COUNT=" + report.catalogAudit.unverifiedCount);
console.log("NESINE_CATALOG_UNVERIFIED=" + JSON.stringify(report.catalogAudit.unverifiedMarkets));
console.log("NESINE_MARKETS_NOT_OFFERED_HIDDEN=" + report.hiddenNotOfferedMarketCount);
