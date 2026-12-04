import type { Bookmaker, MarketMappingResult } from "./types.js";
const HFT: Record<string,string> = {
 "1/1":"1-1","1/X":"1-X","1/2":"1-2",
 "X/1":"X-1","X/X":"X-X","X/2":"X-2",
 "2/1":"2-1","2/X":"2-X","2/2":"2-2"
};
const BILYONER_HFT_ZERO: Record<string,string> = {
 "1/0":"1-X","0/1":"X-1","0/0":"X-X","0/2":"X-2","2/0":"2-X"
};
const MISLI_HFT_ZERO: Record<string,string> = {
 "1/0":"1-X","0/1":"X-1","0/0":"X-X","0/2":"X-2","2/0":"2-X"
};
/** HFT parser: 0 means draw only for Bilyoner, whose official HFT rules document that convention. */
export function normalizeHalfTimeFullTimeSelection(bookmaker:Bookmaker,raw:string):MarketMappingResult {
 const key=raw.trim().toUpperCase().replace(/\\s+/g,"");
 const selectionId=HFT[key] ?? (bookmaker==="bilyoner" ? BILYONER_HFT_ZERO[key] : bookmaker==="misli" ? MISLI_HFT_ZERO[key] : undefined);
 return selectionId?{status:"matched",marketId:"half-time-full-time",selectionId}:{status:"unknown",reason:"Unrecognized or unverified HFT selection for "+bookmaker+": "+raw};
}
export function normalizeBinaryYesNo(raw:string):"yes"|"no"|null {
 const key=raw.trim().toLocaleLowerCase("tr-TR");
 if(["var","evet","yes"].includes(key))return "yes";
 if(["yok","hayır","hayir","no"].includes(key))return "no";
 return null;
}
/** Source-scoped parser for Bilyoner's six-way first-half result + first-half BTTS market. */
export function normalizeFirstHalfResultAndBttsSelection(bookmaker:Bookmaker,raw:string):MarketMappingResult {
 const value=raw.trim().toLocaleLowerCase("tr-TR").replace(/\\s+/g," ").replace(/\\+/g," ve ");
 const match=value.match(/^(1|0|x|2) ve (var|yok|evet|hayır|hayir)$/);
 if(!match)return {status:"unknown",reason:"Unrecognized first-half result + BTTS selection: "+raw};
 if(match[1]==="0" && bookmaker!=="bilyoner")return {status:"unknown",reason:"0-to-draw is not verified for "+bookmaker+" in this market"};
 const result=match[1]==="0"||match[1]==="x"?"X":match[1]!;
 const btts=["var","evet"].includes(match[2]!)?"yes":"no";
 return {status:"matched",marketId:"first-half-result-and-btts",selectionId:result+"-"+btts};
}
/** Bilyoner-specific four-way first/second-half BTTS market parser. */
export function normalizeFirstSecondHalfBttsSelection(bookmaker:Bookmaker,raw:string):MarketMappingResult {
 if(bookmaker!=="bilyoner")return {status:"unknown",reason:"This four-way market parser is currently verified only for Bilyoner"};
 const parts=raw.trim().toLocaleLowerCase("tr-TR").split(/[\\/|]+|\\s+ve\\s+/).map(x=>x.trim());
 if(parts.length!==2)return {status:"unknown",reason:"Unrecognized first/second-half BTTS selection: "+raw};
 const yesNo=(x:string)=>["evet","var","yes"].includes(x)?"yes":["hayır","hayir","yok","no"].includes(x)?"no":null;
 const first=yesNo(parts[0]!);const second=yesNo(parts[1]!);
 if(!first||!second)return {status:"unknown",reason:"Unrecognized first/second-half BTTS selection: "+raw};
 return {status:"matched",marketId:"first-second-half-btts-combination",selectionId:first+"-"+second};
}
