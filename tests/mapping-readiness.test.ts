import { describe, expect, it } from "vitest";
import { buildMarketMappingReadiness, summarizeMarketMappingReadiness } from "../src/domain/bets/mapping-readiness.js";
import { INITIAL_MARKET_CATALOG } from "../src/domain/bets/catalog.js";
import { PRODUCTION_SOURCE_MARKET_MAPPINGS } from "../src/domain/bets/production-mappings.js";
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
    expect(summary[0]?.totalMarkets).toBe(INITIAL_MARKET_CATALOG.length);
    expect(summary[0]?.ready).toBe(0);
    expect(summary[0]?.productionReady).toBe(false);
    expect(summary[0]!.missing + summary[0]!.catalogUnverified +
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
  it("readies verified Nesine team-corner and extra-time goal templates while runtime lines remain mandatory",()=>{
    const ids=["home-team-corners-over-under","away-team-corners-over-under","extra-time-goals-over-under"];
    const rows=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG,PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"]).filter(row=>ids.includes(row.marketId));
    expect(rows).toHaveLength(3);
    for(const row of rows) expect(row).toMatchObject({
      bookmaker:"nesine",status:"ready",catalogVerified:true,
      requiredSelectionIds:["over","under"],mappedSelectionIds:["over","under"],missingSelectionIds:[],invalidMappingCount:0,
    });
  });
  it("marks exact Nesine team first-half and full-time goal lines ready",()=>{
    const report=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG,PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"]);
    for(const marketId of ["home-team-first-half-goals-over-under","away-team-first-half-goals-over-under","home-full_time-goals-over-under","away-full_time-goals-over-under"]){
      const row=report.find(item=>item.marketId===marketId);
      expect(row).toMatchObject({
        bookmaker:"nesine",marketId,status:"ready",catalogVerified:true,
        requiredSelectionIds:["over","under"],mappedSelectionIds:["over","under"],missingSelectionIds:[],
      });
    }
  });
  it("readies the Nesine first-half result/BTTS market while keeping the conflicting Iddaa outcome source-scoped",()=>{
    const report=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG,PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"]);
    const row=report.find(item=>item.marketId==="first-half-result-and-btts");
    expect(row).toMatchObject({
      bookmaker:"nesine",marketId:"first-half-result-and-btts",status:"ready",catalogVerified:true,
      requiredSelectionIds:["1-no","1-yes","2-no","2-yes","X-no","X-yes"],mappedSelectionIds:["1-no","1-yes","2-no","2-yes","X-no","X-yes"],missingSelectionIds:[],
    });
  });
  it("readies only the four officially listed 0.5 home/away team-goal markets",()=>{
    const ids=["home-team-first-half-goals-over-under","away-team-first-half-goals-over-under","home-full_time-goals-over-under","away-full_time-goals-over-under"];
    const report=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG,PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"]).filter(item=>ids.includes(item.marketId));
    expect(report).toHaveLength(4);
    for(const row of report) expect(row).toMatchObject({
      bookmaker:"nesine",status:"ready",catalogVerified:true,
      requiredSelectionIds:["over","under"],mappedSelectionIds:["over","under"],missingSelectionIds:[]
    });
  });
  it("readies Nesine both-half scoring and half-win goal markets",()=>{
    const ids=[
      "home-team-scores-both-halves","away-team-scores-both-halves",
      "home-team-wins-both-halves","away-team-wins-both-halves",
      "home-team-wins-a-half","away-team-wins-a-half",
      "most-goals-half","home-team-most-goals-half","away-team-most-goals-half",
    ];
    const report=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG,PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"])
      .filter(item=>ids.includes(item.marketId));
    expect(report).toHaveLength(ids.length);
    for(const row of report){
      expect(row).toMatchObject({bookmaker:"nesine",status:"ready",catalogVerified:true,missingSelectionIds:[]});
      expect(row.mappedSelectionIds).toEqual(row.requiredSelectionIds);
    }
  });
  it("quarantines duplicate team scored-goal aliases while keeping clean-sheet markets pending",()=>{
    const aliases=["home-first_half-to-score","away-first_half-to-score","home-second_half-to-score","away-second_half-to-score","home-full_time-to-score","away-full_time-to-score"];
    const aliasRows=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>aliases.includes(market.id)),PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"]);
    expect(aliasRows).toHaveLength(aliases.length);
    expect(aliasRows.every(row=>row.status==="catalog_unverified" && !row.catalogVerified)).toBe(true);
    const cleanSheets=["home-first_half-clean-sheet","away-first_half-clean-sheet"];
    const cleanRows=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>cleanSheets.includes(market.id)),PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"]);
    expect(cleanRows).toHaveLength(cleanSheets.length);
    expect(cleanRows.every(row=>row.status==="missing" && row.catalogVerified && row.missingSelectionIds.length===2)).toBe(true);
  });  it("keeps unsupported team-goal bands, half patterns and added-time goals blocked without exact source evidence",()=>{
    for(const marketId of ["home-first_half-goal-band","home-second_half-goal-band","home-full_time-goal-band","away-first_half-goal-band","away-second_half-goal-band","away-full_time-goal-band","home-team-concede-half-pattern","away-team-concede-half-pattern","home-half-goals-and-full-time-result","home-half-conceded-and-full-time-result","away-half-goals-and-full-time-result","away-half-conceded-and-full-time-result","home-team-goals-and-match-result","away-team-goals-and-match-result"]){
      const report=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>market.id===marketId),[],["nesine"]);
      expect(report[0]).toMatchObject({
        bookmaker:"nesine",marketId,status:"catalog_unverified",catalogVerified:false,
        requiredSelectionIds:[],mappedSelectionIds:[],missingSelectionIds:[],
      });
    }
  });
  it("requires exact Nesine mappings for verified second-half team-goal and clean-sheet markets",()=>{
    for(const marketId of ["home-second_half-goals-over-under","away-second_half-goals-over-under","home-second_half-clean-sheet","away-second_half-clean-sheet"]){
      const row=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>market.id===marketId),[],["nesine"])[0]!;
      expect(row.status).toBe("missing");
      expect(row.catalogVerified).toBe(true);
      expect(row.mappedSelectionIds).toEqual([]);
      expect(row.missingSelectionIds).toHaveLength(2);
    }
  });
  it("keeps superseded stat scopes quarantined instead of exposing duplicate markets",()=>{
    const ids=["total-goal-kicks","first-half-offsides-over-under","total-offsides-over-under","first-half-shots-over-under","total-shots-over-under","total-shots-on-target-over-under","first-half-shots-on-target-over-under","first-half-throw-ins","second-half-throw-ins","total-throw-ins","home-team-fouls","away-team-fouls","first-half-fouls-committed","second-half-fouls-committed","total-fouls"];
    const rows=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>ids.includes(market.id)),PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"]);
    expect(rows).toHaveLength(ids.length);
    expect(rows.every(row=>row.status==="catalog_unverified" && !row.catalogVerified)).toBe(true);
  });  it("requires exact Nesine yes/no selections for the verified VAR monitor market",()=>{
    const row=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>market.id==="var-review"),[],["nesine"])[0]!;
    expect(row).toMatchObject({status:"missing",catalogVerified:true,requiredSelectionIds:["no","yes"],mappedSelectionIds:[],missingSelectionIds:["no","yes"]});
  });
  it("marks observed dynamic team-stat markets ready only with verified source mappings",()=>{
    const ids=["team-shots","team-shots-on-target","team-fouls","team-offsides","team-throw-ins","team-goal-kicks"];
    const rows=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>ids.includes(market.id)),PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"]);
    expect(rows).toHaveLength(ids.length);
    expect(rows.every(row=>row.status==="ready" && row.catalogVerified && row.mappedSelectionIds.includes("at-least"))).toBe(true);
  });
  it("requires live player identity and threshold mappings for unobserved Nesine player markets",()=>{
    const readyIds=["player-shots","player-shots-on-target","player-goalkeeper-saves","player-tackles","player-offside","player-to-assist","player-fouls-committed","player-to-score-or-assist","player-to-score-and-assist","total-goalkeeper-saves"];
    const liveIds=["remaining-match-result","remaining-first-half-result","next-goal-team"];
    const cardIds=["first-half-total-cards-over-under","total-cards-points"];
    const missingIds=["player-fouls-won","player-passes-completed","player-man-of-the-match"];
    const ready=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>readyIds.includes(market.id)),PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"]);
    const missing=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>missingIds.includes(market.id)),PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"]);
    expect(ready).toHaveLength(readyIds.length);
    expect(ready.every(row=>row.status==="ready" && row.missingSelectionIds.length===0)).toBe(true);
    expect(missing).toHaveLength(missingIds.length);
    expect(missing.every(row=>row.status==="missing" && row.missingSelectionIds.includes("player"))).toBe(true);
    const live=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>liveIds.includes(market.id)),PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"]);
    expect(live).toHaveLength(liveIds.length);
    expect(live.every(row=>row.status==="ready" && row.missingSelectionIds.length===0)).toBe(true);
    const cards=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>cardIds.includes(market.id)),PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"]);
    expect(cards).toHaveLength(2);
    expect(cards[0]).toMatchObject({status:"ready",missingSelectionIds:[]});
    expect(cards[0]?.mappedSelectionIds).toEqual(expect.arrayContaining(["under","over"]));
    const varRows=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>market.id==="referee-var-review-count-over-under"),PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"]);
    expect(varRows[0]).toMatchObject({status:"ready",missingSelectionIds:[]});
    expect(varRows[0]?.mappedSelectionIds).toEqual(expect.arrayContaining(["under","over"]));
  });  it("requires exact Nesine mappings for verified period most-cards-team markets",()=>{
    for(const marketId of ["first-half-most-cards-team","second-half-most-cards-team"]){
      const row=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>market.id===marketId),[],["nesine"])[0];
      expect(row).toMatchObject({status:"missing",catalogVerified:true,requiredSelectionIds:["1","2","X"],mappedSelectionIds:[],missingSelectionIds:["1","2","X"]});
    }
  });
  it("keeps first/last goal team semantics verified but requires exact provider option mappings",()=>{
    const ids=["last-goal-team","first-goal-team-and-period","last-goal-team-and-period"];
    const report=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>ids.includes(market.id)),[],["iddaa","nesine"]);
    expect(report).toHaveLength(6);
    for(const id of ids){
      const iddaa=report.find(row=>row.marketId===id&&row.bookmaker==="iddaa")!;
      expect(iddaa.status).toBe("missing");
      expect(iddaa.catalogVerified).toBe(true);
      expect(iddaa.mappedSelectionIds).toEqual([]);
      expect(iddaa.missingSelectionIds).toHaveLength(id==="last-goal-team"?3:5);
      const nesine=report.find(row=>row.marketId===id&&row.bookmaker==="nesine")!;
      const expected= id==="last-goal-team" ? ["away","home","no_goal"] : ["away-first_half","away-second_half","home-first_half","home-second_half","no_goal"];
      expect(nesine).toMatchObject({status:"missing",catalogVerified:true,requiredSelectionIds:expected,mappedSelectionIds:[],missingSelectionIds:expected});
    }
  });
  it("requires exact Nesine mappings for verified goal-time intervals",()=>{
    const catalog=INITIAL_MARKET_CATALOG.filter(market=>market.id==="goal-time");
    const iddaa=buildMarketMappingReadiness(catalog,[],["iddaa"]);
    expect(iddaa[0]).toMatchObject({
      bookmaker:"iddaa",status:"missing",catalogVerified:true,
      requiredSelectionIds:["minute_00_05","minute_00_10","minute_00_15","minute_00_20","minute_00_25","minute_00_30"],
      mappedSelectionIds:[],missingSelectionIds:["minute_00_05","minute_00_10","minute_00_15","minute_00_20","minute_00_25","minute_00_30"]
    });
    const nesine=buildMarketMappingReadiness(catalog,PRODUCTION_SOURCE_MARKET_MAPPINGS,["nesine"]);
    expect(nesine[0]).toMatchObject({
      bookmaker:"nesine",status:"ready",catalogVerified:true,
      requiredSelectionIds:["minute_00_05","minute_00_10","minute_00_15","minute_00_20","minute_00_25","minute_00_30"],
      mappedSelectionIds:["minute_00_05","minute_00_10","minute_00_15","minute_00_20","minute_00_25","minute_00_30"],
      missingSelectionIds:[]
    });
  });
  it("keeps added-time semantics verified while requiring exact operator mappings",()=>{
    for(const marketId of ["first-half-added-time-goal","second-half-added-time-goal"]){
      const iddaa=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>market.id===marketId),[],["iddaa"]);
      expect(iddaa[0]).toMatchObject({
        bookmaker:"iddaa",marketId,status:"missing",catalogVerified:true,
        requiredSelectionIds:["no","yes"],mappedSelectionIds:[],missingSelectionIds:["no","yes"]
      });
      const nesine=buildMarketMappingReadiness(INITIAL_MARKET_CATALOG.filter(market=>market.id===marketId),[],["nesine"]);
      expect(nesine[0]).toMatchObject({
        bookmaker:"nesine",marketId,status:"missing",catalogVerified:true,
        requiredSelectionIds:["no","yes"],mappedSelectionIds:[],missingSelectionIds:["no","yes"]
      });
    }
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
