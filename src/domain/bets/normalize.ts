import type { MarketMappingResult } from "./types.js";
const HFT: Record<string,string> = {
 "1/1":"1-1","1/0":"1-X","1/X":"1-X","1/2":"1-2",
 "0/1":"X-1","X/1":"X-1","0/0":"X-X","X/0":"X-X","X/X":"X-X",
 "0/2":"X-2","X/2":"X-2","2/1":"2-1","2/0":"2-X","2/X":"2-X","2/2":"2-2"
};
export function normalizeHalfTimeFullTimeSelection(raw:string):MarketMappingResult {
 const key=raw.trim().toUpperCase().replace(/\s+/g,"");
 const selectionId=HFT[key];
 return selectionId?{status:"matched",marketId:"half-time-full-time",selectionId}:{status:"unknown",reason:\`Unrecognized HFT selection: \${raw}\`};
}
export function normalizeBinaryYesNo(raw:string):"yes"|"no"|null {
 const key=raw.trim().toLocaleLowerCase("tr-TR");
 if(["var","evet","yes"].includes(key))return "yes";
 if(["yok","hayır","hayir","no"].includes(key))return "no";
 return null;
}
/** Source-scoped parser for the official six-way first-half result + BTTS market. */
export function normalizeFirstHalfResultAndBttsSelection(raw:string):MarketMappingResult {
 const value=raw.trim().toLocaleLowerCase("tr-TR").replace(/\s+/g," ").replace(/\+/g," ve ");
 const match=value.match(/^(1|0|x|2) ve (var|yok|evet|hayır|hayir)$/);
 if(!match)return {status:"unknown",reason:\`Unrecognized first-half result + BTTS selection: \${raw}\`};
 const result=match[1]==="0"||match[1]==="x"?"X":match[1]!;
 const btts=["var","evet"].includes(match[2]!)?"yes":"no";
 return {status:"matched",marketId:"first-half-result-and-btts",selectionId:\`\${result}-\${btts}\`};
}
/** Source-scoped parser for Bilyoner's four-way first/second-half BTTS market. */
export function normalizeFirstSecondHalfBttsSelection(raw:string):MarketMappingResult {
 const parts=raw.trim().toLocaleLowerCase("tr-TR").split(/[\/|]+|\s+ve\s+/).map(x=>x.trim());
 if(parts.length!==2)return {status:"unknown",reason:\`Unrecognized first/second-half BTTS selection: \${raw}\`};
 const yesNo=(x:string)=>["evet","var","yes"].includes(x)?"yes":["hayır","hayir","yok","no"].includes(x)?"no":null;
 const first=yesNo(parts[0]!);const second=yesNo(parts[1]!);
 if(!first||!second)return {status:"unknown",reason:\`Unrecognized first/second-half BTTS selection: \${raw}\`};
 return {status:"matched",marketId:"first-second-half-btts-combination",selectionId:\`\${first}-\${second}\`};
}
