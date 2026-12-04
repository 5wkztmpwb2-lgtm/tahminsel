import {describe,expect,it} from "vitest";
import {normalizeBinaryYesNo,normalizeFirstHalfResultAndBttsSelection,normalizeFirstSecondHalfBttsSelection,normalizeHalfTimeFullTimeSelection} from "../src/domain/bets/index.js";
describe("source label normalization",()=>{
 it.each([["1/1","1-1"],["1/0","1-X"],["1/X","1-X"],["1/2","1-2"],["0/1","X-1"],["X/1","X-1"],["0/0","X-X"],["0/X","X-X"],["0/2","X-2"],["2/1","2-1"],["2/0","2-X"],["2/2","2-2"]])("normalizes HFT %s",(raw,expected)=>expect(normalizeHalfTimeFullTimeSelection(raw)).toEqual({status:"matched",marketId:"half-time-full-time",selectionId:expected}));
 it("does not guess unknown HFT labels",()=>expect(normalizeHalfTimeFullTimeSelection("1/3").status).toBe("unknown"));
 it.each([["Var","yes"],["Evet","yes"],["Yok","no"],["Hayır","no"]])("normalizes binary label %s",(raw,expected)=>expect(normalizeBinaryYesNo(raw)).toBe(expected));
 it("normalizes all six first-half result + BTTS selections and maps 0 to draw only here",()=>{
  expect(normalizeFirstHalfResultAndBttsSelection("0 ve Var").selectionId).toBe("X-yes");
  expect(normalizeFirstHalfResultAndBttsSelection("X ve Var").selectionId).toBe("X-yes");
  expect(normalizeFirstHalfResultAndBttsSelection("X ve Yok").selectionId).toBe("X-no");
  expect(normalizeFirstHalfResultAndBttsSelection("0-0").status).toBe("unknown");
  expect(normalizeFirstHalfResultAndBttsSelection("2 ve Yok").selectionId).toBe("2-no");
  expect(normalizeFirstHalfResultAndBttsSelection("1 ve Var").selectionId).toBe("1-yes");
 });
 it("normalizes the four first/second-half BTTS selections",()=>{
  expect(normalizeFirstSecondHalfBttsSelection("Evet / Evet").selectionId).toBe("yes-yes");
  expect(normalizeFirstSecondHalfBttsSelection("Hayır / Evet").selectionId).toBe("no-yes");
  expect(normalizeFirstSecondHalfBttsSelection("Hayır / Hayır").selectionId).toBe("no-no");
  expect(normalizeFirstSecondHalfBttsSelection("Evet / Hayır").selectionId).toBe("yes-no");
 });
 it("rejects ambiguous market labels",()=>{expect(normalizeBinaryYesNo("Olabilir")).toBeNull();expect(normalizeFirstHalfResultAndBttsSelection("1 & 2").status).toBe("unknown");});
});
