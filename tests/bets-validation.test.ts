import { describe, expect, it } from "vitest";
import { auditCanonicalMarketCatalog, findConflictingRawLabels, validateProductionMapping, INITIAL_MARKET_CATALOG } from "../src/domain/bets/index.js";
import type { CanonicalMarket, SourceMarketLabel } from "../src/domain/bets/index.js";

const evidence = { bookmaker: "iddaa" as const, sourceUrl: "https://www.iddaa.com/yardim/futbol", checkedAt: "2026-12-04T00:00:00Z" };
const catalog: CanonicalMarket[] = [{
  id: "match-result", family: "match_result", labelTr: "Maç Sonucu", verification: "verified", evidence: [evidence],
  selections: [{ id: "1", labelTr: "1", verification: "verified", evidence: [evidence] }]
}];
const mapping: SourceMarketLabel = {
  bookmaker: "iddaa", rawMarketName: "Maç Sonucu", rawSelectionName: "1",
  marketId: "match-result", selectionId: "1", verification: "verified", evidence: [evidence]
};

describe("production mapping gate", () => {
  it("accepts a verified mapping with evidence at every level", () => {
    expect(validateProductionMapping(mapping, catalog)).toEqual({ ready: true });
  });
  it("blocks unverified mappings", () => {
    expect(validateProductionMapping({ ...mapping, verification: "unverified" }, catalog).ready).toBe(false);
  });
  it("accepts Nesine both-halves outcomes with the official shared 1.5 line", () => {
    const market = INITIAL_MARKET_CATALOG.find(item => item.id === "both-halves-over")!;
    const candidate: SourceMarketLabel = {
      bookmaker: "nesine", rawMarketName: "İki Yarı da 1,5 Üst", rawSelectionName: "Evet",
      marketId: "both-halves-over", selectionId: "yes", firstHalfLine: 1.5, secondHalfLine: 1.5, verification: "verified",
      evidence: [{ bookmaker: "nesine", sourceUrl: "https://www.nesine.com/iddaa/futbol", checkedAt: "2026-12-08T01:29:57Z" }],
    };
    expect(validateProductionMapping(candidate, [market])).toEqual({ ready: true });
    expect(validateProductionMapping({ ...candidate, firstHalfLine: 1.75 }, [market]).ready).toBe(false);
    expect(validateProductionMapping({ ...candidate, secondHalfLine: 4.5 }, [market]).ready).toBe(false);
  });
  it("requires two independent supported European goal lines for both-halves markets", () => {
    const iddaa = { bookmaker: "iddaa" as const, sourceUrl: "https://www.iddaa.com/yardim/futbol", checkedAt: "2026-12-08T00:00:00Z" };
    const market: CanonicalMarket = {
      id: "both-halves-over", family: "goals", labelTr: "İki Yarı da Üst",
      verification: "verified", evidence: [iddaa], selectionModel: "both_halves_over_under",
      selectionTemplates: [
        { id: "yes", labelTr: "Evet", verification: "verified", evidence: [iddaa] },
        { id: "no", labelTr: "Hayır", verification: "verified", evidence: [iddaa] },
      ],
      selections: [],
    };
    const candidate: SourceMarketLabel = {
      bookmaker: "iddaa", rawMarketName: "İki Yarı da Üst", rawSelectionName: "Evet",
      marketId: "both-halves-over", selectionId: "yes", verification: "verified", evidence: [iddaa],
      firstHalfLine: 0.5, secondHalfLine: 1.5,
    };
    expect(validateProductionMapping(candidate, [market])).toEqual({ ready: true });
    const missingSecondLine = { ...candidate };
    delete missingSecondLine.secondHalfLine;
    expect(validateProductionMapping(missingSecondLine, [market]).ready).toBe(false);
    expect(validateProductionMapping({ ...candidate, firstHalfLine: 1.75 }, [market]).ready).toBe(false);
    expect(validateProductionMapping({ ...candidate, secondHalfLine: 4.5 }, [market]).ready).toBe(false);
  });
  it("blocks missing canonical markets and selections", () => {
    expect(validateProductionMapping({ ...mapping, marketId: "missing" }, catalog).ready).toBe(false);
    expect(validateProductionMapping({ ...mapping, selectionId: "missing" }, catalog).ready).toBe(false);
  });
  it("rejects duplicate canonical market IDs instead of selecting the first match", () => {
    const duplicate = [...catalog, { ...catalog[0]!, labelTr: "Duplicate market" }];
    expect(validateProductionMapping(mapping, duplicate)).toEqual({
      ready: false, reason: "Canonical market ID is ambiguous"
    });
  });
  it("rejects duplicate canonical selection IDs inside a market", () => {
    const duplicate: CanonicalMarket[] = [{
      ...catalog[0]!,
      selections: [...catalog[0]!.selections, { ...catalog[0]!.selections[0]!, labelTr: "Duplicate selection" }]
    }];
    expect(validateProductionMapping(mapping, duplicate)).toEqual({
      ready: false, reason: "Canonical selection ID is ambiguous"
    });
  });
  it("blocks empty raw source labels", () => {
    expect(validateProductionMapping({ ...mapping, rawMarketName: "  " }, catalog)).toEqual({
      ready: false, reason: "Raw source market and selection labels are required"
    });
    expect(validateProductionMapping({ ...mapping, rawSelectionName: "" }, catalog).ready).toBe(false);
  });
  it("rejects unsupported bookmaker identifiers before evidence lookup", () => {
    expect(validateProductionMapping({ ...mapping, bookmaker: "unknown" as SourceMarketLabel["bookmaker"] }, catalog)).toEqual({
      ready: false, reason: "Mapping or catalog data is malformed"
    });
  });
  it("rejects evidence records with unsupported bookmaker identifiers", () => {
    const malformed = [{ ...evidence, bookmaker: "unknown" }];
    expect(validateProductionMapping({ ...mapping, evidence: malformed as SourceMarketLabel["evidence"] }, catalog).ready).toBe(false);
  });
  it("blocks mappings without source evidence", () => {
    expect(validateProductionMapping({ ...mapping, evidence: [] }, catalog).ready).toBe(false);
  });
  it("blocks a verified market without bookmaker-specific canonical evidence", () => {
    const withoutMarketEvidence = catalog.map(({ evidence: _evidence, ...market }) => market);
    expect(validateProductionMapping(mapping, withoutMarketEvidence).ready).toBe(false);
  });
  it("blocks canonical market evidence attributed to another bookmaker", () => {
    const mismatched = catalog.map((market) => ({
      ...market,
      evidence: [{ ...evidence, bookmaker: "bilyoner" as const, sourceUrl: "https://www.bilyoner.com/rules" }],
    }));
    expect(validateProductionMapping(mapping, mismatched).ready).toBe(false);
  });
  it("rejects evidence attributed to a different bookmaker", () => {
    expect(validateProductionMapping({ ...mapping, evidence: [{ ...evidence, bookmaker: "bilyoner" }] }, catalog).ready).toBe(false);
  });
  it("rejects timestamps without an explicit timezone or ISO time", () => {
    for (const checkedAt of ["2026-12-04", "2026-12-04T00:00:00", "2026-02-30T00:00:00Z", "2026-12-04T25:00:00Z", "2026-12-04T00:00:00+25:00", "2026-12-04T00:00:00+14:01", "yesterday"]) {
      expect(validateProductionMapping({ ...mapping, evidence: [{ ...evidence, checkedAt }] }, catalog).ready).toBe(false);
    }
  });
  it("rejects malformed evidence timestamps", () => {
    expect(validateProductionMapping({ ...mapping, evidence: [{ ...evidence, checkedAt: "not-a-date" }] }, catalog).ready).toBe(false);
  });
  it("rejects evidence URLs hosted outside the named bookmaker's official domain", () => {
    expect(validateProductionMapping({ ...mapping, evidence: [{ ...evidence, sourceUrl: "https://example.com/iddaa/rules" }] }, catalog)).toMatchObject({
      ready: false,
      reason: "Evidence must use the bookmaker's official domain and a valid checked-at timestamp",
    });
  });
  it("accepts official bookmaker subdomains", () => {
    expect(validateProductionMapping({ ...mapping, evidence: [{ ...evidence, sourceUrl: "https://help.iddaa.com/rules" }] }, catalog)).toEqual({ ready: true });
  });
  it("rejects insecure HTTP even on the bookmaker's official domain", () => {
    expect(validateProductionMapping({ ...mapping, evidence: [{ ...evidence, sourceUrl: "http://www.iddaa.com/rules" }] }, catalog)).toMatchObject({
      ready: false,
      reason: "Evidence must use the bookmaker's official domain and a valid checked-at timestamp",
    });
  });
  it("rejects official evidence URLs containing query strings or fragments", () => {
    for (const sourceUrl of [
      "https://www.iddaa.com/rules?redirect=https://attacker.example",
      "https://www.iddaa.com/rules#unverified-section",
    ]) {
      expect(validateProductionMapping({ ...mapping, evidence: [{ ...evidence, sourceUrl }] }, catalog).ready).toBe(false);
    }
  });
  it("rejects official-looking URLs containing embedded credentials", () => {
    expect(validateProductionMapping({ ...mapping, evidence: [{ ...evidence, sourceUrl: "https://attacker@www.iddaa.com/rules" }] }, catalog).ready).toBe(false);
  });
  it("rejects non-standard ports on official domains", () => {
    expect(validateProductionMapping({ ...mapping, evidence: [{ ...evidence, sourceUrl: "https://www.iddaa.com:8443/rules" }] }, catalog).ready).toBe(false);
  });
  it("detects raw source labels mapped to different canonical selections", () => {
    const conflicting: SourceMarketLabel[] = [mapping, { ...mapping, selectionId: "X" }];
    expect(findConflictingRawLabels(conflicting)).toHaveLength(2);
  });
  it("detects conflicts despite case and repeated whitespace differences", () => {
    const variant: SourceMarketLabel = { ...mapping, rawMarketName: "maç   sonucu", selectionId: "X" };
    expect(findConflictingRawLabels([mapping, variant])).toHaveLength(2);
  });
  it("does not flag repeated identical mappings", () => {
    expect(findConflictingRawLabels([mapping, mapping])).toHaveLength(0);
  });
  it("ignores malformed runtime rows while checking raw-label conflicts", () => {
    const malformed = [
      null,
      { ...mapping, rawMarketName: null },
      { ...mapping, bookmaker: "unknown" },
    ] as unknown as SourceMarketLabel[];
    expect(() => findConflictingRawLabels(malformed)).not.toThrow();
    expect(findConflictingRawLabels(malformed)).toHaveLength(0);
    expect(findConflictingRawLabels(null as unknown as SourceMarketLabel[])).toEqual([]);
  });
  it("rejects malformed runtime mapping objects without throwing", () => {
    expect(() => validateProductionMapping(null as unknown as SourceMarketLabel, catalog)).not.toThrow();
    expect(validateProductionMapping(null as unknown as SourceMarketLabel, catalog).ready).toBe(false);
    expect(validateProductionMapping({ ...mapping, evidence: null as unknown as SourceMarketLabel["evidence"] }, catalog).ready).toBe(false);
  });
  it("rejects malformed canonical evidence collections without throwing", () => {
    const malformedMarket = [{ ...catalog[0], evidence: [null] }] as unknown as CanonicalMarket[];
    const malformedSelection = [{ ...catalog[0], selections: [{ ...catalog[0]!.selections[0]!, evidence: null }] }] as unknown as CanonicalMarket[];
    expect(() => validateProductionMapping(mapping, malformedMarket)).not.toThrow();
    expect(validateProductionMapping(mapping, malformedMarket).ready).toBe(false);
    expect(() => validateProductionMapping(mapping, malformedSelection)).not.toThrow();
    expect(validateProductionMapping(mapping, malformedSelection).ready).toBe(false);
  });

describe("whole canonical market catalog audit", () => {
  it("accepts a fully verified catalog with official evidence at market and selection levels", () => {
    expect(auditCanonicalMarketCatalog(catalog)).toEqual([]);
  });

  it("rejects duplicate market IDs and duplicate selection IDs", () => {
    const duplicateMarket = [...catalog, { ...catalog[0]!, labelTr: "Kopya market" }];
    expect(auditCanonicalMarketCatalog(duplicateMarket).map(issue => issue.code)).toContain("duplicate_market_id");

    const duplicateSelection: CanonicalMarket[] = [{
      ...catalog[0]!,
      selections: [...catalog[0]!.selections, { ...catalog[0]!.selections[0]!, labelTr: "Kopya seçim" }]
    }];
    expect(auditCanonicalMarketCatalog(duplicateSelection).map(issue => issue.code)).toContain("duplicate_selection_id");
  });

  it("requires dynamic markets to use templates and an explicit threshold policy", () => {
    const dynamic: CanonicalMarket = {
      id: "dynamic-shots", family: "shots", labelTr: "Şut eşiği", verification: "unverified",
      selections: [], selectionModel: "match_threshold", selectionTemplates: [],
    };
    const codes = auditCanonicalMarketCatalog([dynamic]).map(issue => issue.code);
    expect(codes).toContain("dynamic_market_missing_threshold_policy");
    expect(codes).toContain("dynamic_market_missing_selection_templates");
  });

  it("audits and validates dynamic European over-under lines without integer thresholds", () => {
    const dynamic: CanonicalMarket = {
      id: "dynamic-line-shots", family: "shots", labelTr: "Toplam Şut Alt/Üst", verification: "verified",
      linePolicy: "european_half", selectionModel: "over_under_line", selections: [], evidence: [evidence],
      selectionTemplates: [
        { id: "under", labelTr: "Alt", verification: "verified", evidence: [evidence] },
        { id: "over", labelTr: "Üst", verification: "verified", evidence: [evidence] },
      ],
    };
    expect(auditCanonicalMarketCatalog([dynamic])).toEqual([]);
    const valid: SourceMarketLabel = {
      ...mapping, rawMarketName: "Toplam Şut", rawSelectionName: "Üst",
      marketId: dynamic.id, selectionId: "over", line: 22.5,
    };
    expect(validateProductionMapping(valid, [dynamic]).ready).toBe(true);
    expect(validateProductionMapping({ ...valid, line: 22.25 }, [dynamic]).ready).toBe(false);
    expect(validateProductionMapping({ ...valid, threshold: 22 }, [dynamic]).ready).toBe(false);
    const withoutLine: SourceMarketLabel = { ...valid };
    delete withoutLine.line;
    expect(validateProductionMapping(withoutLine, [dynamic]).ready).toBe(false);
  });

  it("accepts positive integer goal ordinals for goal-method markets", () => {
    const market = INITIAL_MARKET_CATALOG.find(item => item.id === "goal-method")!;
    const nesineEvidence = (market.evidence ?? []).filter(item => item.bookmaker === "nesine");
    const candidate: SourceMarketLabel = {
      bookmaker: "nesine",
      rawMarketName: "{{handicap}}. Gol Nasıl Atılır?",
      rawSelectionName: "Şut",
      marketId: "goal-method",
      selectionId: "shot",
      line: 1,
      verification: "verified",
      evidence: nesineEvidence,
    };
    expect(validateProductionMapping(candidate, INITIAL_MARKET_CATALOG).ready).toBe(true);
    expect(validateProductionMapping({...candidate,line:1.5}, INITIAL_MARKET_CATALOG).ready).toBe(false);
    expect(validateProductionMapping({...candidate,line:0}, INITIAL_MARKET_CATALOG).ready).toBe(false);
  });

  it("accepts positive integer goal ordinals for goal-method markets", () => {
    const market = INITIAL_MARKET_CATALOG.find(item => item.id === "goal-method")!;
    const nesineEvidence = (market.evidence ?? []).filter(item => item.bookmaker === "nesine");
    const candidate: SourceMarketLabel = {
      bookmaker: "nesine",
      rawMarketName: "{{handicap}}. Gol Nasıl Atılır?",
      rawSelectionName: "Şut",
      marketId: "goal-method",
      selectionId: "shot",
      line: 1,
      verification: "verified",
      evidence: nesineEvidence,
    };
    expect(validateProductionMapping(candidate, INITIAL_MARKET_CATALOG).ready).toBe(true);
    expect(validateProductionMapping({...candidate,line:1.5}, INITIAL_MARKET_CATALOG).ready).toBe(false);
    expect(validateProductionMapping({...candidate,line:0}, INITIAL_MARKET_CATALOG).ready).toBe(false);
  });

  it("requires an explicit numeric threshold for every threshold-based market mapping", () => {
    const dynamic: CanonicalMarket = {
      id: "dynamic-shots", family: "shots", labelTr: "Takım şut eşiği", verification: "verified",
      evidence: [evidence], selectionModel: "match_threshold", thresholdPolicy: "integer_at_least", selections: [],
      selectionTemplates: [{ id: "at-least", labelTr: "En az", verification: "verified", evidence: [evidence] }],
    };
    const base: SourceMarketLabel = {
      ...mapping, rawMarketName: "Toplam Şut", rawSelectionName: "En az", marketId: dynamic.id, selectionId: "at-least",
    };
    expect(validateProductionMapping(base, [dynamic])).toMatchObject({ ready: false });
    expect(validateProductionMapping({ ...base, threshold: 18 }, [dynamic])).toEqual({ ready: true });
    expect(validateProductionMapping({ ...base, threshold: -1 }, [dynamic]).ready).toBe(false);
    expect(validateProductionMapping({ ...base, threshold: 18.5 }, [dynamic]).ready).toBe(false);
  });

  it("rejects static selections attached to a dynamic threshold market", () => {
    const dynamic: CanonicalMarket = {
      id: "dynamic-shots", family: "shots", labelTr: "Şut eşiği", verification: "unverified",
      selectionModel: "match_threshold", thresholdPolicy: "integer_at_least",
      selections: [{ id: "10+", labelTr: "10+", verification: "unverified", evidence: [] }],
      selectionTemplates: [{ id: "at-least", labelTr: "En az eşik", verification: "unverified", evidence: [] }],
    };
    expect(auditCanonicalMarketCatalog([dynamic]).map(issue => issue.code)).toContain("dynamic_market_has_static_selections");
  });

  it("requires verified markets and selections to carry valid official evidence", () => {
    const missingEvidence: CanonicalMarket = {
      ...catalog[0]!, evidence: [],
      selections: [{ ...catalog[0]!.selections[0]!, evidence: [] }]
    };
    const codes = auditCanonicalMarketCatalog([missingEvidence]).map(issue => issue.code);
    expect(codes).toContain("verified_market_missing_evidence");
    expect(codes).toContain("verified_selection_missing_evidence");
  });

  it("rejects unsupported settlement, time-scope and line policies", () => {
    const invalid = {
      ...catalog[0]!,
      settlementPolicy: "asian_cards",
      timeScope: "full_match_including_penalties",
      linePolicy: "asian_quarter",
    } as unknown as CanonicalMarket;
    const codes = auditCanonicalMarketCatalog([invalid]).map(issue => issue.code);
    expect(codes).toContain("invalid_settlement_policy");
    expect(codes).toContain("invalid_time_scope");
    expect(codes).toContain("invalid_line_policy");
  });

  it("fails safely when the catalog is not an array", () => {
    expect(auditCanonicalMarketCatalog(null as unknown as CanonicalMarket[])).toEqual([{
      code: "invalid_market_identity", message: "Catalog must be an array"
    }]);
  });
});

});