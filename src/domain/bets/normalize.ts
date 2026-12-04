import type { Bookmaker, MarketMappingResult } from "./types.js";

const HFT: Record<string,string> = {
 "1/1":"1-1","1/X":"1-X","1/2":"1-2",
 "X/1":"X-1","X/X":"X-X","X/2":"X-2",
 "2/1":"2-1","2/X":"2-X","2/2":"2-2"
};
const SUPPORTED_BOOKMAKERS = ["nesine","iddaa","bilyoner","oley","misli"] as const;
function validBookmaker(value: unknown): value is Bookmaker {
 return typeof value === "string" && (SUPPORTED_BOOKMAKERS as readonly string[]).includes(value);
}
const ZERO_DRAW_HFT: Record<string,string> = {
 "1/0":"1-X","0/1":"X-1","0/0":"X-X","0/2":"X-2","2/0":"2-X"
};

/** Syntactic HFT parser. Zero-draw aliases are enabled only for operators whose official rules publish 0 for a draw. */
export function normalizeHalfTimeFullTimeSelection(bookmaker:Bookmaker,raw:string):MarketMappingResult {
 if(!validBookmaker(bookmaker) || typeof raw !== "string" || raw.trim().length === 0) {
  return {status:"unknown",reason:"Invalid bookmaker or HFT selection label"};
 }
 const key=raw.trim().toUpperCase().replace(/\s+/g,"");
 const supportsZeroDraw=bookmaker==="iddaa"||bookmaker==="bilyoner";
 const selectionId=HFT[key]??(supportsZeroDraw?ZERO_DRAW_HFT[key]:undefined);
 return selectionId?{status:"matched",marketId:"half-time-full-time",selectionId}:{status:"unknown",reason:"Unrecognized HFT selection for "+bookmaker+": "+raw};
}
export function normalizeBinaryYesNo(raw:string):"yes"|"no"|null {
 if(typeof raw !== "string" || raw.trim().length === 0) return null;
 const key=raw.trim().toLocaleLowerCase("tr-TR");
 if(["var","evet","yes"].includes(key))return "yes";
 if(["yok","hayır","hayir","no"].includes(key))return "no";
 return null;
}
/** Syntactic parser for the six-way first-half result + first-half BTTS market. This does not authorize a source mapping; production acceptance is gated by BettingMappingRegistry. */
export function normalizeFirstHalfResultAndBttsSelection(bookmaker:Bookmaker,raw:string):MarketMappingResult {
 if(!validBookmaker(bookmaker) || typeof raw !== "string" || raw.trim().length === 0) {
  return {status:"unknown",reason:"Invalid bookmaker or first-half result + BTTS label"};
 }
 const value=raw.trim().toLocaleLowerCase("tr-TR").replace(/\s+/g," ").replace(/\+/g," ve ");
 const match=value.match(/^(1|0|x|2) ve (var|yok|evet|hayır|hayir)$/);
 if(!match)return {status:"unknown",reason:"Unrecognized first-half result + BTTS selection: "+raw};
 // 0 and X are equivalent draw tokens in this market; source-specific production
 // activation is still controlled separately by the verified mapping registry.
 const result=match[1]==="0"||match[1]==="x"?"X":match[1]!;
 const btts=["var","evet"].includes(match[2]!)?"yes":"no";
 return {status:"matched",marketId:"first-half-result-and-btts",selectionId:result+"-"+btts};
}
/** Bilyoner-specific four-way first/second-half BTTS market parser. */
export function normalizeFirstSecondHalfBttsSelection(bookmaker:Bookmaker,raw:string):MarketMappingResult {
 if(!validBookmaker(bookmaker) || typeof raw !== "string" || raw.trim().length === 0) {
  return {status:"unknown",reason:"Invalid bookmaker or first/second-half BTTS label"};
 }
 if(bookmaker!=="bilyoner")return {status:"unknown",reason:"This four-way market parser is currently verified only for Bilyoner"};
 const parts=raw.trim().toLocaleLowerCase("tr-TR").split(/[\\/|]+|\s+ve\s+/).map(x=>x.trim());
 if(parts.length!==2)return {status:"unknown",reason:"Unrecognized first/second-half BTTS selection: "+raw};
 const yesNo=(x:string)=>["evet","var","yes"].includes(x)?"yes":["hayır","hayir","yok","no"].includes(x)?"no":null;
 const first=yesNo(parts[0]!);const second=yesNo(parts[1]!);
 if(!first||!second)return {status:"unknown",reason:"Unrecognized first/second-half BTTS selection: "+raw};
 return {status:"matched",marketId:"first-second-half-btts-combination",selectionId:first+"-"+second};
}
