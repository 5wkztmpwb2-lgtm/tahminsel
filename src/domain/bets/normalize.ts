import type { MarketMappingResult } from "./types.js";
const HFT: Record<string,string> = {
 "1/1":"1-1","1/0":"1-X","1/X":"1-X","1/2":"1-2",
 "0/1":"X-1","X/1":"X-1","0/0":"X-X","X/0":"X-X","X/X":"X-X",
 "0/2":"X-2","X/2":"X-2","2/1":"2-1","2/0":"2-X","2/X":"2-X","2/2":"2-2"
};
export function normalizeHalfTimeFullTimeSelection(raw:string):MarketMappingResult {
 const key=raw.trim().toUpperCase().replace(/\s+/g,"");
 const selectionId=HFT[key];
 return selectionId?{status:"matched",marketId:"half-time-full-time",selectionId}:{status:"unknown",reason:`Unrecognized HFT selection: ${raw}`};
}
export function normalizeBinaryYesNo(raw:string):"yes"|"no"|null {
 const key=raw.trim().toLocaleLowerCase("tr-TR");
 if(["var","evet","yes"].includes(key))return "yes";
 if(["yok","hayır","hayir","no"].includes(key))return "no";
 return null;
}
