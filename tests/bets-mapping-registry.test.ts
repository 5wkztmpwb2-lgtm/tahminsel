import {describe,expect,it} from "vitest";
import {BettingMappingRegistry} from "../src/domain/bets/index.js";
import type {CanonicalMarket,SourceMarketLabel} from "../src/domain/bets/index.js";
const ev={bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol",checkedAt:"2026-12-04T00:00:00Z"};
const market:CanonicalMarket={id:"match-result",family:"match_result",labelTr:"Maç Sonucu",verification:"verified",selections:[{id:"1",labelTr:"Ev Sahibi",verification:"verified",evidence:[ev]}]};
const row:SourceMarketLabel={bookmaker:"iddaa",rawMarketName:"Maç Sonucu",rawSelectionName:"1",marketId:"match-result",selectionId:"1",verification:"verified",evidence:[ev]};
describe("exact bookmaker mapping registry",()=>{
 it("resolves only exact bookmaker scoped labels",()=>{const r=new BettingMappingRegistry([row],[market]);expect(r.resolve("iddaa"," maç sonucu ","1").status).toBe("matched");expect(r.resolve("bilyoner","Maç Sonucu","1").status).toBe("unknown");});
 it("does not fuzzy-match labels",()=>expect(new BettingMappingRegistry([row],[market]).resolve("iddaa","Maç Sonuç","1").status).toBe("unknown"));
 it("keeps unverified rows out of production",()=>expect(new BettingMappingRegistry([{...row,verification:"unverified"}],[market]).resolve("iddaa","Maç Sonucu","1").status).toBe("unknown"));
 it("detects conflicting exact mappings",()=>{const other:SourceMarketLabel={...row,selectionId:"X"};expect(new BettingMappingRegistry([row,other],[market]).resolve("iddaa","Maç Sonucu","1").status).toBe("conflicted");});
});
