import {describe,expect,it} from "vitest";
import {normalizeBinaryYesNo,normalizeFirstHalfResultAndBttsSelection,normalizeFirstSecondHalfBttsSelection,normalizeHalfTimeFullTimeSelection} from "../src/domain/bets/index.js";
describe("source label normalization",()=>{
 it.each([["1/1","1-1"],["1/X","1-X"],["1/2","1-2"],["X/1","X-1"],["X/X","X-X"],["X/2","X-2"],["2/1","2-1"],["2/X","2-X"],["2/2","2-2"]])("normalizes explicit HFT draw labels %s", (raw,expected)=>expect(normalizeHalfTimeFullTimeSelection("iddaa",raw)).toEqual({status:"matched",marketId:"half-time-full-time",selectionId:expected}));
 it.each([["1/0","1-X"],["0/1","X-1"],["0/0","X-X"],["0/2","X-2"],["2/0","2-X"]])("normalizes Bilyoner's documented HFT zero alias %s",(raw,expected)=>expect(normalizeHalfTimeFullTimeSelection("bilyoner",raw)).toEqual({status:"matched",marketId:"half-time-full-time",selectionId:expected}));
 it("does not infer raw feed aliases from rulebook notation alone",()=>{
  expect(normalizeHalfTimeFullTimeSelection("misli","1/0").status).toBe("unknown");
  expect(normalizeHalfTimeFullTimeSelection("misli","0/0").status).toBe("unknown");
  expect(normalizeHalfTimeFullTimeSelection("iddaa","1/0").status).toBe("unknown");
  expect(normalizeHalfTimeFullTimeSelection("nesine","0/1").status).toBe("unknown");
  expect(normalizeHalfTimeFullTimeSelection("oley","2/0").status).toBe("unknown");
 });
 it("does not guess unknown HFT labels",()=>expect(normalizeHalfTimeFullTimeSelection("bilyoner","1/3").status).toBe("unknown"));
 it("normalizes whitespace around HFT separators",()=>expect(normalizeHalfTimeFullTimeSelection("iddaa"," 1 / 1 ").selectionId).toBe("1-1"));
 it.each([["Var","yes"],["Evet","yes"],["Yok","no"],["Hayır","no"]])("normalizes binary label %s",(raw,expected)=>expect(normalizeBinaryYesNo(raw)).toBe(expected));
 it("normalizes six first-half result + BTTS selections with bookmaker context",()=>{
  expect(normalizeFirstHalfResultAndBttsSelection("bilyoner","0 ve Var").selectionId).toBe("X-yes");
  expect(normalizeFirstHalfResultAndBttsSelection("bilyoner","X ve Var").selectionId).toBe("X-yes");
  expect(normalizeFirstHalfResultAndBttsSelection("bilyoner","X ve Yok").selectionId).toBe("X-no");
  expect(normalizeFirstHalfResultAndBttsSelection("bilyoner","0-0").status).toBe("unknown");
  expect(normalizeFirstHalfResultAndBttsSelection("bilyoner","2 ve Yok").selectionId).toBe("2-no");
  expect(normalizeFirstHalfResultAndBttsSelection("bilyoner","1+Var").selectionId).toBe("1-yes");
  expect(normalizeFirstHalfResultAndBttsSelection("bilyoner","1 ve Var").selectionId).toBe("1-yes");
  expect(normalizeFirstHalfResultAndBttsSelection("bilyoner"," 1   ve   Var ").selectionId).toBe("1-yes");
  expect(normalizeFirstHalfResultAndBttsSelection("iddaa","0 ve Var").selectionId).toBe("X-yes");
  expect(normalizeFirstHalfResultAndBttsSelection("nesine","0 ve Yok").selectionId).toBe("X-no");
  expect(normalizeFirstHalfResultAndBttsSelection("misli","X ve Var").selectionId).toBe("X-yes");
 });
 it("accepts both draw tokens for every feed parser while preserving the canonical draw ID",()=>{
  const bookmakers=["nesine","iddaa","bilyoner","oley","misli"] as const;
  for(const bookmaker of bookmakers){
   for(const drawToken of ["0","X"]){
    expect(normalizeFirstHalfResultAndBttsSelection(bookmaker,drawToken+" ve Var")).toEqual({status:"matched",marketId:"first-half-result-and-btts",selectionId:"X-yes"});
    expect(normalizeFirstHalfResultAndBttsSelection(bookmaker,drawToken+" ve Yok")).toEqual({status:"matched",marketId:"first-half-result-and-btts",selectionId:"X-no"});
   }
  }
 });
 it("normalizes the four Bilyoner first/second-half BTTS selections",()=>{
  expect(normalizeFirstSecondHalfBttsSelection("bilyoner","Evet / Evet").selectionId).toBe("yes-yes");
  expect(normalizeFirstSecondHalfBttsSelection("bilyoner","Hayır / Evet").selectionId).toBe("no-yes");
  expect(normalizeFirstSecondHalfBttsSelection("bilyoner","Hayır / Hayır").selectionId).toBe("no-no");
  expect(normalizeFirstSecondHalfBttsSelection("bilyoner","Evet / Hayır").selectionId).toBe("yes-no");
  expect(normalizeFirstSecondHalfBttsSelection("nesine","Evet / Evet").status).toBe("unknown");
 });
 it("rejects ambiguous market labels",()=>{expect(normalizeBinaryYesNo("Olabilir")).toBeNull();expect(normalizeFirstHalfResultAndBttsSelection("bilyoner","1 & 2").status).toBe("unknown");});
});
