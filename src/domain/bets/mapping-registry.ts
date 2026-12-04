import type { CanonicalMarket, MarketMappingResult, SourceMarketLabel } from "./types.js";
import { findConflictingRawLabels, validateProductionMapping } from "./validation.js";

function validText(value: unknown): value is string {
 return typeof value === "string" && value.trim().length > 0;
}
function key(bookmaker:string,market:string,selection:string):string {
 return [bookmaker,market,selection].map(x=>x.trim().toLocaleLowerCase("tr-TR").replace(/\s+/g," ")).join("::");
}

/** Exact source-label resolver. No fuzzy matching or cross-bookmaker alias leakage. */
export class BettingMappingRegistry {
 constructor(private readonly mappings:readonly SourceMarketLabel[],private readonly catalog:readonly CanonicalMarket[]) {}
 resolve(bookmaker:SourceMarketLabel["bookmaker"],rawMarketName:string,rawSelectionName:string):MarketMappingResult {
  if (!validText(bookmaker) || !validText(rawMarketName) || !validText(rawSelectionName) ||
      !Array.isArray(this.mappings) || !Array.isArray(this.catalog)) {
   return {status:"unknown",reason:"Source identity or registry data is malformed"};
  }
  const matching=this.mappings.filter((m) =>
   typeof m === "object" && m !== null &&
   validText(m.bookmaker) && validText(m.rawMarketName) && validText(m.rawSelectionName) &&
   key(m.bookmaker,m.rawMarketName,m.rawSelectionName)===key(bookmaker,rawMarketName,rawSelectionName)
  );
  if(matching.length===0)return {status:"unknown",reason:"No exact source-specific mapping exists"};
  if(matching.length>1)return {status:"conflicted",reason:"Duplicate source label mappings are ambiguous, even when their destinations match"};
  const mapping=matching[0]!;
  const gate=validateProductionMapping(mapping,this.catalog);
  if(!gate.ready)return {status:"unknown",marketId:mapping.marketId,selectionId:mapping.selectionId,reason:gate.reason ?? "Mapping gate rejected row"};
  return {status:"matched",marketId:mapping.marketId,selectionId:mapping.selectionId};
 }
 getConflicts():SourceMarketLabel[]{
  return Array.isArray(this.mappings) ? findConflictingRawLabels(this.mappings) : [];
 }
}
