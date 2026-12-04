import {describe,expect,it} from "vitest";
import {normalizeBinaryYesNo,normalizeHalfTimeFullTimeSelection} from "../src/domain/bets/index.js";
describe("source label normalization",()=>{
 it.each([["1/1","1-1"],["1/0","1-X"],["1/X","1-X"],["1/2","1-2"],["0/1","X-1"],["X/1","X-1"],["0/0","X-X"],["0/2","X-2"],["2/1","2-1"],["2/0","2-X"],["2/2","2-2"]])("normalizes HFT %s", (raw,expected)=>expect(normalizeHalfTimeFullTimeSelection(raw)).toEqual({status:"matched",marketId:"half-time-full-time",selectionId:expected}));
 it("does not guess unknown labels",()=>expect(normalizeHalfTimeFullTimeSelection("1/3").status).toBe("unknown"));
 it.each([["Var","yes"],["Evet","yes"],["Yok","no"],["Hayır","no"]])("normalizes binary label %s",(raw,expected)=>expect(normalizeBinaryYesNo(raw)).toBe(expected));
 it("rejects ambiguous binary labels",()=>expect(normalizeBinaryYesNo("Olabilir")).toBeNull());
});
