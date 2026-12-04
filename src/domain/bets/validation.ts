import type { CanonicalMarket, SourceMarketLabel } from "./types.js";

export interface MappingValidation { ready: boolean; reason?: string }

/** Fail closed: no model may consume an unverified or unsupported mapping. */
export function validateProductionMapping(mapping: SourceMarketLabel, catalog: readonly CanonicalMarket[]): MappingValidation {
  if (!mapping.rawMarketName.trim() || !mapping.rawSelectionName.trim()) {
    return { ready: false, reason: "Raw source market and selection labels are required" };
  }
  const market = catalog.find((item) => item.id === mapping.marketId);
  if (!market) return { ready: false, reason: "Canonical market does not exist" };
  const selection = market.selections.find((item) => item.id === mapping.selectionId);
  if (!selection) return { ready: false, reason: "Canonical selection does not exist in market" };
  if (mapping.verification !== "verified" || market.verification !== "verified" || selection.verification !== "verified") {
    return { ready: false, reason: "Mapping, market, and selection must all be verified" };
  }
  if (mapping.evidence.length === 0 || selection.evidence.length === 0) {
    return { ready: false, reason: "Source evidence is required on mapping and selection" };
  }
  const evidence = [...mapping.evidence, ...selection.evidence];
  if (evidence.some((item) => {
    try {
      const url = new URL(item.sourceUrl);
      return !["https:", "http:"].includes(url.protocol) || !Number.isFinite(Date.parse(item.checkedAt)) || item.bookmaker !== mapping.bookmaker;
    } catch { return true; }
  })) return { ready: false, reason: "Evidence URL or checked-at timestamp is invalid" };
  return { ready: true };
}

/** Detect one raw operator label being assigned to multiple canonical outcomes. */
export function findConflictingRawLabels(mappings: readonly SourceMarketLabel[]): SourceMarketLabel[] {
  const destinations = new Map<string, Set<string>>();
  for (const mapping of mappings) {
    const key = [mapping.bookmaker, mapping.rawMarketName.trim().toLocaleLowerCase("tr-TR").replace(/\\s+/g, " "),
      mapping.rawSelectionName.trim().toLocaleLowerCase("tr-TR").replace(/\\s+/g, " ")].join("::");
    const destination = `${mapping.marketId}::${mapping.selectionId}`;
    const set = destinations.get(key) ?? new Set<string>();
    set.add(destination);
    destinations.set(key, set);
  }
  return mappings.filter((mapping) => {
    const key = [mapping.bookmaker, mapping.rawMarketName.trim().toLocaleLowerCase("tr-TR").replace(/\\s+/g, " "),
      mapping.rawSelectionName.trim().toLocaleLowerCase("tr-TR").replace(/\\s+/g, " ")].join("::");
    return (destinations.get(key)?.size ?? 0) > 1;
  });
}
