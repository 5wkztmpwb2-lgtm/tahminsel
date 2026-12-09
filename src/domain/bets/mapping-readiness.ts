import type { Bookmaker, CanonicalMarket, SourceMarketLabel } from "./types.js";
import { auditCanonicalMarketCatalog, findConflictingRawLabels, getCanonicalMarketSelections, hasVerifiedCatalogEvidence, validateProductionMapping } from "./validation.js";

export type MappingReadiness = "ready" | "partial" | "missing" | "unverified" | "conflicted" | "catalog_unverified";

export interface MarketMappingReadiness {
  bookmaker: Bookmaker;
  marketId: string;
  status: MappingReadiness;
  catalogVerified: boolean;
  requiredSelectionIds: string[];
  mappedSelectionIds: string[];
  missingSelectionIds: string[];
  invalidMappingCount: number;
  conflictCount: number;
}

/**
 * Audits source-specific market coverage without promoting or mutating mappings.
 * Dynamic-line markets require reusable Alt/Üst source mappings here; each
 * actual requested line is separately validated by BettingMappingRegistry.
 */
export function buildMarketMappingReadiness(
  catalog: readonly CanonicalMarket[],
  mappings: readonly SourceMarketLabel[],
  bookmakers: readonly Bookmaker[] = ["nesine"],
): MarketMappingReadiness[] {
  const safeCatalog = Array.isArray(catalog)
    ? catalog.filter((market): market is CanonicalMarket =>
        typeof market === "object" && market !== null &&
        typeof market.id === "string" && Array.isArray(market.selections) &&
        (market.selectionModel === undefined || Array.isArray(market.selectionTemplates)) &&
        market.selections.every((selection: CanonicalMarket["selections"][number]) =>
          typeof selection === "object" && selection !== null &&
          typeof selection.id === "string"
        ),
      )
    : [];
  const safeMappings = Array.isArray(mappings)
    ? mappings.filter((row): row is SourceMarketLabel =>
        typeof row === "object" && row !== null &&
        typeof row.bookmaker === "string" &&
        typeof row.rawMarketName === "string" &&
        typeof row.rawSelectionName === "string" &&
        typeof row.marketId === "string" &&
        typeof row.selectionId === "string" &&
        typeof row.verification === "string" &&
        Array.isArray(row.evidence),
      )
    : [];
  const safeBookmakers = Array.isArray(bookmakers)
    ? [...new Set(bookmakers.filter((bookmaker): bookmaker is Bookmaker =>
        ["nesine", "iddaa", "bilyoner", "oley", "misli"].includes(bookmaker),
      ))]
    : [];
  const conflicts = findConflictingRawLabels(safeMappings,catalog);
  const catalogIssues = auditCanonicalMarketCatalog(safeCatalog);
  const invalidMarketIds = new Set(catalogIssues.flatMap((issue) => issue.marketId ? [issue.marketId] : []));
  const marketIdCounts = new Map<string, number>();
  for (const market of safeCatalog) marketIdCounts.set(market.id, (marketIdCounts.get(market.id) ?? 0) + 1);
  const ambiguousMarketIds = new Set([...marketIdCounts].filter(([, count]) => count > 1).map(([id]) => id));
  const rows: MarketMappingReadiness[] = [];

  for (const bookmaker of safeBookmakers) {
    for (const market of safeCatalog) {
      const sourceRows = safeMappings.filter((row) =>
        row.bookmaker === bookmaker && row.marketId === market.id,
      );
      const conflictRows = sourceRows.filter((row) => conflicts.includes(row));
      const validRows = sourceRows.filter((row) =>
        validateProductionMapping(row, safeCatalog, { allowReusableDynamicParameters: true }).ready,
      );
      const mappedSelectionIds = [...new Set(validRows.map((row) => row.selectionId))].sort();
      // A market can contain a single conflicted outcome while other outcomes remain
      // independently verified. Readiness must preserve those valid selections.
      const requiredSelectionIds = getCanonicalMarketSelections(market)
        .filter((selection) => selection.verification === "verified" &&
          hasVerifiedCatalogEvidence(market, bookmaker, selection.id))
        .map((selection) => selection.id)
        .sort();
      const missingSelectionIds = requiredSelectionIds.filter((id) => !mappedSelectionIds.includes(id));
      const invalidMappingCount = sourceRows.length - validRows.length;
      let status: MappingReadiness;
      const catalogVerified = market.verification === "verified" &&
        !ambiguousMarketIds.has(market.id) &&
        !invalidMarketIds.has(market.id) &&
        requiredSelectionIds.length > 0;

      // Surface source-label conflicts even while catalog semantics remain unverified.
      if (conflictRows.length > 0) {
        status = "conflicted";
      } else if (market.verification === "conflicted") {
        status = "conflicted";
      } else if (ambiguousMarketIds.has(market.id) || !catalogVerified) {
        status = "catalog_unverified";
      } else if (sourceRows.length === 0) {
        status = "missing";
      } else if (requiredSelectionIds.length === 0) {
        status = mappedSelectionIds.length > 0 ? "partial" : "unverified";
      } else if (missingSelectionIds.length === 0 && invalidMappingCount === 0) {
        status = "ready";
      } else if (mappedSelectionIds.length > 0) {
        status = "partial";
      } else if (invalidMappingCount > 0) {
        status = "unverified";
      } else {
        status = "missing";
      }

      rows.push({
        bookmaker,
        marketId: market.id,
        status,
        catalogVerified,
        requiredSelectionIds,
        mappedSelectionIds,
        missingSelectionIds,
        invalidMappingCount,
        conflictCount: conflictRows.length,
      });
    }
  }

  return rows;
}


export interface MarketMappingReadinessSummary {
  bookmaker: Bookmaker;
  totalMarkets: number;
  ready: number;
  partial: number;
  missing: number;
  unverified: number;
  conflicted: number;
  catalogUnverified: number;
  productionReady: boolean;
}

/** Summarizes the detailed audit without weakening any market-level gate. */
export function summarizeMarketMappingReadiness(
  rows: readonly MarketMappingReadiness[],
): MarketMappingReadinessSummary[] {
  const summaries = new Map<Bookmaker, MarketMappingReadinessSummary>();
  for (const row of rows) {
    if (!row || !["nesine", "iddaa", "bilyoner", "oley", "misli"].includes(row.bookmaker) ||
        !["ready", "partial", "missing", "unverified", "conflicted", "catalog_unverified"].includes(row.status)) {
      continue;
    }
    let summary = summaries.get(row.bookmaker);
    if (!summary) {
      summary = {
        bookmaker: row.bookmaker,
        totalMarkets: 0,
        ready: 0,
        partial: 0,
        missing: 0,
        unverified: 0,
        conflicted: 0,
        catalogUnverified: 0,
        productionReady: false,
      };
      summaries.set(row.bookmaker, summary);
    }
    summary.totalMarkets += 1;
    if (row.status === "catalog_unverified") summary.catalogUnverified += 1;
    else summary[row.status] += 1;
  }
  for (const summary of summaries.values()) {
    summary.productionReady = summary.totalMarkets > 0 &&
      summary.ready === summary.totalMarkets;
  }
  return [...summaries.values()];
}
