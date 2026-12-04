import {describe,expect,it} from "vitest";
import {BettingMappingRegistry} from "../src/domain/bets/index.js";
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
