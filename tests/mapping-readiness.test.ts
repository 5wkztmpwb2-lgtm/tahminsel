import { describe, expect, it } from "vitest";
import { buildMarketMappingReadiness, summarizeMarketMappingReadiness } from "../src/domain/bets/mapping-readiness.js";
import { INITIAL_MARKET_CATALOG } from "../src/domain/bets/catalog.js";
import type { Bookmaker, CanonicalMarket, SourceMarketLabel } from "../src/domain/bets/types.js";

const evidence = {
  bookmaker: "iddaa" as const,
  sourceUrl: "https://www.iddaa.com/yardim/futbol",
  checkedAt: "2026-12-04T00:00:00Z",
};
const catalog: CanonicalMarket[] = [{
  id: "match-result",
  family: "match_result",
  labelTr: "Maç Sonucu",
  verification: "verified",
  evidence: [evidence],
  selections: [
    { id: "1", labelTr: "Ev sahibi", verification: "verified", evidence: [evidence] },
    { id: "X", labelTr: "Beraberlik", verification: "verified", evidence: [evidence] },
    { id: "2", labelTr: "Deplasman", verification: "verified", evidence: [evidence] },
  ],
}];
const row = (rawSelectionName: string, selectionId: string): SourceMarketLabel => ({
  bookmaker: "iddaa",
  rawMarketName: "Maç Sonucu",
  rawSelectionName,
  marketId: "match-result",
  selectionId,
  verification: "verified",
  evidence: [evidence],
});

describe("market mapping readiness audit", () => {
  it("summarizes Nesine market coverage without counting blocked markets as ready", () => {
    const rows = buildMarketMappingReadiness(INITIAL_MARKET_CATALOG, []);
    const summary = summarizeMarketMappingReadiness(rows);
    expect(summary).toHaveLength(1);
    expect(summary[0]?.bookmaker).toBe("nesine");
    expect(summary[0]?.totalMarkets).toBe(rows.length);
    expect(summary[0]?.ready).toBe(20);
    expect(rows.find(row => row.marketId === "goal-time")?.status).toBe("ready");
    expect(rows.find(row => row.marketId === "total-goalkeeper-saves")?.status).toBe("ready");
    expect(summary[0]?.productionReady).toBe(false);
    expect(summary[0]!.ready + summary[0]!.missing + summary[0]!.catalogUnverified +
      summary[0]!.conflicted + summary[0]!.partial + summary[0]!.unverified)
      .toBe(summary[0]!.totalMarkets);
  });

  it("marks a bookmaker production-ready only when every audited market is ready", () => {
    const readyRows = buildMarketMappingReadiness(catalog, [
      row("1", "1"), row("0", "X"), row("2", "2"),
    ], ["iddaa"]);
    expect(summarizeMarketMappingReadiness(readyRows)[0]).toMatchObject({
      totalMarkets: 1, ready: 1, productionReady: true,
    });
    expect(summarizeMarketMappingReadiness([
      ...readyRows,
      { ...readyRows[0]!, marketId: "another-market", status: "missing" as const },
    ])[0]).toMatchObject({
      totalMarkets: 2, ready: 1, missing: 1, productionReady: false,
    });
  });

  it("counts verified reusable player and team threshold templates as ready", () => {
    const nesineEvidence = {
      bookmaker: "nesine" as const,
      sourceUrl: "https://sc.nesine.com/10911828458/www/docs/Iddaa_Oyun_Kurallari.pdf",
      checkedAt: "2026-12-08T00:00:00Z",
    };
    const playerMarket: CanonicalMarket = {
      id: "player-shots", family: "player_stats", labelTr: "Oyuncu Şut Çeker",
      verification: "verified", evidence: [nesineEvidence],
      selectionModel: "player_threshold", thresholdPolicy: "integer_at_least",
      selections: [],
      selectionTemplates: [{
        id: "player", labelTr: "Kaynakta belirtilen oyuncu",
        verification: "verified", evidence: [nesineEvidence],
      }],
    };
    const teamMarket: CanonicalMarket = {
      id: "team-shots", family: "team_stats", labelTr: "Takım Şut",
      verification: "verified", evidence: [nesineEvidence],
      selectionModel: "team_threshold", thresholdPolicy: "integer_at_least",
      selections: [],
      selectionTemplates: [{
        id: "at-least", labelTr: "En az belirtilen eşik",
        verification: "verified", evidence: [nesineEvidence],
      }],
    };
    const rows: SourceMarketLabel[] = [
      {
        bookmaker: "nesine", rawMarketName: "Oyuncu Şut Çeker",
        rawSelectionName: "{{player}} {{threshold}}+", marketId: "player-shots",
        selectionId: "player", verification: "verified", evidence: [nesineEvidence],
      },
      {
        bookmaker: "nesine", rawMarketName: "Takım Şut",
        rawSelectionName: "{{team}} {{threshold}}+", marketId: "team-shots",
        selectionId: "at-least", verification: "verified", evidence: [nesineEvidence],
      },
    ];
    const readiness = buildMarketMappingReadiness([playerMarket, teamMarket], rows, ["nesine"]);
    expect(readiness.map(item => item.status)).toEqual(["ready", "ready"]);
    expect(readiness.every(item => item.catalogVerified)).toBe(true);
  });

  it("ignores malformed rows and returns an empty summary for empty input", () => {
    expect(summarizeMarketMappingReadiness([])).toEqual([]);
    expect(summarizeMarketMappingReadiness([null] as never)).toEqual([]);
  });

  it("defaults production readiness to Nesine only", () => {
    const report = buildMarketMappingReadiness(INITIAL_MARKET_CATALOG, []);
    expect([...new Set(report.map((item) => item.bookmaker))]).toEqual(["nesine"]);
  });

  it("emits one readiness row per bookmaker when inputs contain duplicates", () => {
    const report = buildMarketMappingReadiness(catalog, [], ["iddaa", "iddaa", "bilyoner", "bilyoner"]);
    expect(report).toHaveLength(2);
    expect(report.map((item) => item.bookmaker)).toEqual(["iddaa", "bilyoner"]);
  });

  it("does not reuse one bookmaker's catalog evidence for another bookmaker", () => {
    const report = buildMarketMappingReadiness(catalog, [], ["iddaa", "bilyoner"]);
    expect(report.find((item) => item.bookmaker === "iddaa")?.catalogVerified).toBe(true);
    expect(report.find((item) => item.bookmaker === "bilyoner")?.catalogVerified).toBe(false);
    expect(report.find((item) => item.bookmaker === "bilyoner")?.status).toBe("catalog_unverified");
  });

  it("does not mark catalog evidence verified when its URL is not on the bookmaker's official domain", () => {
    const invalidCatalog = catalog.map(market => ({
      ...market,
      evidence: [{ ...evidence, sourceUrl: "https://example.com/fake-iddaa-help" }],
      selections: market.selections.map(selection => ({
        ...selection,
        evidence: [{ ...evidence, sourceUrl: "https://example.com/fake-iddaa-help" }],
      })),
    }));
    const report = buildMarketMappingReadiness(invalidCatalog, [], ["iddaa"]);
    expect(report[0]).toMatchObject({ catalogVerified: false, status: "catalog_unverified" });
  });

  it("fails closed on malformed catalog evidence without throwing", () => {
    const malformed = [{
      ...catalog[0],
      evidence: [null],
      selections: [{ ...catalog[0]!.selections[0]!, evidence: null }],
    }] as unknown as CanonicalMarket[];
    expect(() => buildMarketMappingReadiness(malformed, [], ["iddaa"])).not.toThrow();
    expect(buildMarketMappingReadiness(malformed, [], ["iddaa"])[0]).toMatchObject({
      catalogVerified: false,
      status: "catalog_unverified",
    });
  });

  it("rejects selection evidence with missing timezone or invalid calendar dates", () => {
    for (const checkedAt of ["2026-12-04T00:00:00", "2026-02-30T00:00:00Z", "2026-12-04"]) {
      const invalidCatalog = catalog.map((market) => ({
        ...market,
        selections: market.selections.map((selection, index) => ({
          ...selection,
          evidence: index === 0 ? [{ ...evidence, checkedAt }] : selection.evidence,
        })),
      }));
      const report = buildMarketMappingReadiness(invalidCatalog, [], ["iddaa"]);
      expect(report[0]).toMatchObject({ catalogVerified: false, status: "catalog_unverified" });
    }
  });

  it("rejects mixed valid and invalid evidence instead of accepting one valid record", () => {
    const mixedCatalog = catalog.map((market) => ({
      ...market,
      selections: market.selections.map((selection, index) => ({
        ...selection,
        evidence: index === 0
          ? [evidence, { ...evidence, checkedAt: "2026-12-04T00:00:00" }]
          : selection.evidence,
      })),
    }));
    const report = buildMarketMappingReadiness(mixedCatalog, [], ["iddaa"]);
    expect(report[0]).toMatchObject({ catalogVerified: false, status: "catalog_unverified" });
  });

  it("does not report duplicate canonical market IDs as verified", () => {
    const duplicate = [...catalog, { ...catalog[0]!, labelTr: "Duplicate market" }];
    const report = buildMarketMappingReadiness(duplicate, [], ["iddaa"]);
    expect(report).toHaveLength(2);
    expect(report.every((item) => item.catalogVerified === false && item.status === "catalog_unverified")).toBe(true);
  });

  it("does not report duplicate canonical selection IDs as verified", () => {
    const duplicate: CanonicalMarket[] = [{
      ...catalog[0]!,
      selections: [...catalog[0]!.selections, { ...catalog[0]!.selections[0]!, labelTr: "Duplicate selection" }],
    }];
    const report = buildMarketMappingReadiness(duplicate, [], ["iddaa"]);
    expect(report[0]).toMatchObject({ catalogVerified: false, status: "catalog_unverified" });
  });

  it("reports dynamic European line markets ready only after both Alt and Üst source labels are verified",()=>{
    const market=INITIAL_MARKET_CATALOG.find(item=>item.id==="total-goals-over-under")!;
    const nesineEvidence={bookmaker:"nesine" as const,sourceUrl:"https://www.nesine.com/iddaa/futbol",checkedAt:"2026-12-05T00:00:00Z"};
    const mappings:SourceMarketLabel[]=["under","over"].map(selectionId=>({bookmaker:"nesine",rawMarketName:"Toplam Gol Alt/Üst",rawSelectionName:selectionId==="under"?"Alt":"Üst",marketId:market.id,selectionId,verification:"verified",evidence:[nesineEvidence]}));
    const report=buildMarketMappingReadiness([market],mappings,["nesine"]);
    expect(report[0]).toMatchObject({status:"ready",catalogVerified:true,mappedSelectionIds:["over","under"],missingSelectionIds:[]});
  });
  it("reports absent operator mappings as missing", () => {
    const report = buildMarketMappingReadiness(catalog, [], ["iddaa"]);
    expect(report[0]).toMatchObject({
      status: "missing",
      missingSelectionIds: ["1", "2", "X"],
      mappedSelectionIds: [],
    });
  });

  it("reports partial coverage without treating it as production-ready", () => {
    const report = buildMarketMappingReadiness(catalog, [row("1", "1")], ["iddaa"]);
    expect(report[0]).toMatchObject({
      status: "partial",
      mappedSelectionIds: ["1"],
      missingSelectionIds: ["2", "X"],
    });
  });

  it("reports ready only when every canonical outcome has verified source evidence", () => {
    const report = buildMarketMappingReadiness(catalog, [
      row("1", "1"), row("0", "X"), row("2", "2"),
    ], ["iddaa"]);
    expect(report[0]).toMatchObject({
      status: "ready",
      mappedSelectionIds: ["1", "2", "X"],
      missingSelectionIds: [],
      invalidMappingCount: 0,
      conflictCount: 0,
    });
  });

  it("marks conflicting raw labels as conflicted", () => {
    const report = buildMarketMappingReadiness(catalog, [
      row("1", "1"), row("1", "X"), row("0", "X"), row("2", "2"),
    ], ["iddaa"]);
    expect(report[0]).toMatchObject({ status: "conflicted", conflictCount: 2 });
  });

  it("distinguishes present but unverified source labels from absent mappings", () => {
    const unverifiedRow = { ...row("1", "1"), verification: "unverified" as const };
    const report = buildMarketMappingReadiness(catalog, [unverifiedRow], ["iddaa"]);
    expect(report[0]).toMatchObject({
      status: "unverified",
      mappedSelectionIds: [],
      invalidMappingCount: 1,
    });
  });

  it("surfaces source-label conflicts even when canonical semantics are unverified", () => {
    const unverified = catalog.map((market) => ({
      ...market,
      verification: "unverified" as const,
      selections: market.selections.map((selection) => ({
        ...selection, verification: "unverified" as const, evidence: [],
      })),
    }));
    const report = buildMarketMappingReadiness(unverified, [
      row("1", "1"), row("1", "X"),
    ], ["iddaa"]);
    expect(report[0]).toMatchObject({
      status: "conflicted",
      catalogVerified: false,
      conflictCount: 2,
    });
  });

  it("keeps the entire market blocked when canonical semantics are unverified", () => {
    const unverified = catalog.map((market) => ({
      ...market,
      verification: "unverified" as const,
      selections: market.selections.map((selection) => ({
        ...selection, verification: "unverified" as const, evidence: [],
      })),
    }));
    const report = buildMarketMappingReadiness(unverified, [
      row("1", "1"), row("0", "X"), row("2", "2"),
    ], ["iddaa"]);
    expect(report[0]?.status).toBe("catalog_unverified");
  });

  it("ignores malformed runtime mapping and catalog entries without throwing", () => {
    const malformedCatalog = [null, {
      ...catalog[0]!,
      selections: [null, { id: "1" }],
    }] as unknown as CanonicalMarket[];
    const malformedMappings = [null, {
      ...row("1", "1"),
      rawMarketName: null,
    }] as unknown as SourceMarketLabel[];
    expect(() => buildMarketMappingReadiness(
      malformedCatalog,
      malformedMappings,
      ["iddaa"],
    )).not.toThrow();
    expect(buildMarketMappingReadiness(
      malformedCatalog,
      malformedMappings,
      ["iddaa"],
    )).toEqual([]);
  });

  it("returns an empty audit for non-array runtime inputs", () => {
    expect(() => buildMarketMappingReadiness(
      null as unknown as CanonicalMarket[],
      null as unknown as SourceMarketLabel[],
      null as unknown as Bookmaker[],
    )).not.toThrow();
    expect(buildMarketMappingReadiness(
      null as unknown as CanonicalMarket[],
      null as unknown as SourceMarketLabel[],
      null as unknown as Bookmaker[],
    )).toEqual([]);
  });
});
