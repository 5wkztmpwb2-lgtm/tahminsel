import {describe,expect,it} from "vitest";
import {BettingMappingRegistry,INITIAL_MARKET_CATALOG} from "../src/domain/bets/index.js";
import type {CanonicalMarket,SourceMarketLabel} from "../src/domain/bets/index.js";
const ev={bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol",checkedAt:"2026-12-04T00:00:00Z"};
const market:CanonicalMarket={id:"match-result",family:"match_result",labelTr:"Maç Sonucu",verification:"verified",evidence:[ev],selections:[{id:"1",labelTr:"Ev Sahibi",verification:"verified",evidence:[ev]}]};
const row:SourceMarketLabel={bookmaker:"iddaa",rawMarketName:"Maç Sonucu",rawSelectionName:"1",marketId:"match-result",selectionId:"1",verification:"verified",evidence:[ev]};
describe("exact bookmaker mapping registry",()=>{
 it("resolves only exact bookmaker scoped labels",()=>{const r=new BettingMappingRegistry([row],[market]);expect(r.resolve("iddaa"," maç sonucu ","1").status).toBe("matched");expect(r.resolve("bilyoner","Maç Sonucu","1").status).toBe("unknown");});
 it("does not fuzzy-match labels",()=>expect(new BettingMappingRegistry([row],[market]).resolve("iddaa","Maç Sonuç","1").status).toBe("unknown"));
 it("keeps unverified rows out of production",()=>expect(new BettingMappingRegistry([{...row,verification:"unverified"}],[market]).resolve("iddaa","Maç Sonucu","1").status).toBe("unknown"));
 it("detects conflicting exact mappings",()=>{const other:SourceMarketLabel={...row,selectionId:"X"};expect(new BettingMappingRegistry([row,other],[market]).resolve("iddaa","Maç Sonucu","1").status).toBe("conflicted");});
 it("detects conflicts even when raw labels differ only by whitespace",()=>{const other:SourceMarketLabel={...row,rawMarketName:"Maç   Sonucu",selectionId:"X"};expect(new BettingMappingRegistry([row,other],[market]).resolve("iddaa","Maç Sonucu","1").status).toBe("conflicted");});

 it("requires an explicit European half line for dynamic Alt/Üst markets",()=>{
  const dynamic=INITIAL_MARKET_CATALOG.find(item=>item.id==="total-goals-over-under")!;
  const nesineEvidence={bookmaker:"nesine" as const,sourceUrl:"https://www.nesine.com/iddaa/futbol",checkedAt:"2026-12-05T00:00:00Z"};
  const rows:SourceMarketLabel[]=["under","over"].map(selectionId=>({bookmaker:"nesine",rawMarketName:"Toplam Gol Alt/Üst",rawSelectionName:selectionId==="under"?"Alt":"Üst",marketId:"total-goals-over-under",selectionId,verification:"verified",evidence:[nesineEvidence]}));
  const registry=new BettingMappingRegistry(rows,[dynamic]);
  expect(registry.resolve("nesine","Toplam Gol Alt/Üst","Alt").status).toBe("unknown");
  expect(registry.resolve("nesine","Toplam Gol Alt/Üst","Alt",0.5)).toEqual({status:"matched",marketId:"total-goals-over-under",selectionId:"under",line:0.5});
  expect(registry.resolve("nesine","Toplam Gol Alt/Üst","Üst",2.5)).toEqual({status:"matched",marketId:"total-goals-over-under",selectionId:"over",line:2.5});
  expect(registry.resolve("nesine","Toplam Gol Alt/Üst","Alt",1.75).status).toBe("unknown");
  expect(registry.resolve("nesine","Toplam Gol Alt/Üst","Alt",2).status).toBe("unknown");
 });
 it("does not treat different lines as permission for conflicting Alt/Üst meanings",()=>{
  const dynamic=INITIAL_MARKET_CATALOG.find(item=>item.id==="total-goals-over-under")!;
  const nesineEvidence={bookmaker:"nesine" as const,sourceUrl:"https://www.nesine.com/iddaa/futbol",checkedAt:"2026-12-05T00:00:00Z"};
  const conflicting:SourceMarketLabel[]=[
   {bookmaker:"nesine",rawMarketName:"Toplam Gol Alt/Üst",rawSelectionName:"Alt",marketId:dynamic.id,selectionId:"under",line:1.5,verification:"verified",evidence:[nesineEvidence]},
   {bookmaker:"nesine",rawMarketName:"Toplam Gol Alt/Üst",rawSelectionName:"Alt",marketId:dynamic.id,selectionId:"over",line:2.5,verification:"verified",evidence:[nesineEvidence]}
  ];
  const registry=new BettingMappingRegistry(conflicting,[dynamic]);
  expect(registry.resolve("nesine","Toplam Gol Alt/Üst","Alt",2.5).status).toBe("conflicted");
  expect(registry.getConflicts()).toHaveLength(2);
 });
 it("allows the same Alt/Üst meaning to be mapped at multiple European lines",()=>{
  const dynamic=INITIAL_MARKET_CATALOG.find(item=>item.id==="total-goals-over-under")!;
  const nesineEvidence={bookmaker:"nesine" as const,sourceUrl:"https://www.nesine.com/iddaa/futbol",checkedAt:"2026-12-05T00:00:00Z"};
  const rows:SourceMarketLabel[]=[1.5,2.5].map(line=>({bookmaker:"nesine",rawMarketName:"Toplam Gol Alt/Üst",rawSelectionName:"Alt",marketId:dynamic.id,selectionId:"under",line,verification:"verified",evidence:[nesineEvidence]}));
  const registry=new BettingMappingRegistry(rows,[dynamic]);
  expect(registry.getConflicts()).toHaveLength(0);
  expect(registry.resolve("nesine","Toplam Gol Alt/Üst","Alt",1.5).status).toBe("matched");
  expect(registry.resolve("nesine","Toplam Gol Alt/Üst","Alt",2.5).status).toBe("matched");
 });
 it("rejects line values on markets without an explicit dynamic-line policy",()=>{
  const registry=new BettingMappingRegistry([row], [market]);
  expect(registry.resolve("iddaa","Maç Sonucu","1",1.5).status).toBe("unknown");
 });
 it("keeps every HFT outcome blocked until its canonical market and selection are verified",()=>{
  const hft:CanonicalMarket={
   id:"half-time-full-time",family:"half_time_full_time",labelTr:"İlk Yarı / Maç Sonucu",verification:"unverified",
   selections:[
    ["1-1","1/1"],["1-X","1/0"],["1-2","1/2"],["X-1","0/1"],["X-X","0/0"],["X-2","0/2"],["2-1","2/1"],["2-X","2/0"],["2-2","2/2"]
   ].map(([id,labelTr])=>({id:id!,labelTr:labelTr!,verification:"unverified" as const,evidence:[]}))
  };
  expect(hft.selections).toHaveLength(9);
  const hftRow:SourceMarketLabel={bookmaker:"bilyoner",rawMarketName:"İlk Yarı / Maç Sonucu",rawSelectionName:"1/0",marketId:"half-time-full-time",selectionId:"1-X",verification:"verified",evidence:[{bookmaker:"bilyoner",sourceUrl:"https://yardim.bilyoner.com/hc/tr/articles/20499263696017-Yeni-Bahis-Marketleri",checkedAt:"2026-12-04T00:00:00Z"}]};
  const result=new BettingMappingRegistry([hftRow],[hft]).resolve("bilyoner","İlk Yarı / Maç Sonucu","1/0");
  expect(result.status).toBe("unknown");
  expect(result.reason).toContain("must all be verified");
 });
});
