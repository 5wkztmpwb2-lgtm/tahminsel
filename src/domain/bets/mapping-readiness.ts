import type { Bookmaker, CanonicalMarket, SourceMarketLabel } from "./types.js";
import { findConflictingRawLabels, validateProductionMapping } from "./validation.js";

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
 * Dynamic-line markets remain partial until their observed line/selection set
 * can be checked against an actual source snapshot.
 */
export function buildMarketMappingReadiness(
  catalog: readonly CanonicalMarket[],
  mappings: readonly SourceMarketLabel[],
  bookmakers: readonly Bookmaker[] = ["nesine", "iddaa", "bilyoner", "oley", "misli"],
): MarketMappingReadiness[] {
  const conflicts = findConflictingRawLabels(mappings);
  const rows: MarketMappingReadiness[] = [];

  for (const bookmaker of bookmakers) {
    for (const market of catalog) {
      const sourceRows = mappings.filter((row) =>
        row.bookmaker === bookmaker && row.marketId === market.id,
      );
      const conflictRows = sourceRows.filter((row) => conflicts.includes(row));
      const validRows = sourceRows.filter((row) =>
        validateProductionMapping(row, catalog).ready,
      );
      const mappedSelectionIds = [...new Set(validRows.map((row) => row.selectionId))].sort();
      const requiredSelectionIds = market.selections.map((selection) => selection.id).sort();
      const missingSelectionIds = requiredSelectionIds.filter((id) => !mappedSelectionIds.includes(id));
      const invalidMappingCount = sourceRows.length - validRows.length;
      let status: MappingReadiness;
      const catalogVerified = market.verification === "verified" &&
        (market.evidence ?? []).some((item) => item.bookmaker === bookmaker) &&
        market.selections.every((selection) =>
          selection.verification === "verified" &&
          selection.evidence.some((item) => item.bookmaker === bookmaker),
        );

      // Surface source-label conflicts even while catalog semantics remain unverified.
      if (conflictRows.length > 0) {
        status = "conflicted";
      } else if (!catalogVerified) {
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
