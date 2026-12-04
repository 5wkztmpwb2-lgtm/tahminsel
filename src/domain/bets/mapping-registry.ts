import type { CanonicalMarket, MarketMappingResult, SourceMarketLabel } from "./types.js";
import { findConflictingRawLabels, validateProductionMapping } from "./validation.js";

function key(bookmaker:string,market:string,selection:string):string {
 return [bookmaker,market,selection].map(x=>x.trim().toLocaleLowerCase("tr-TR").replace(/\s+/g," ")).join("::");
}

/** Exact source-label resolver. No fuzzy matching or cross-bookmaker alias leakage. */
export class BettingMappingRegistry {
 constructor(private readonly mappings:readonly SourceMarketLabel[],private readonly catalog:readonly CanonicalMarket[]) {}
 resolve(bookmaker:SourceMarketLabel["bookmaker"],rawMarketName:string,rawSelectionName:string):MarketMappingResult {
  const matching=this.mappings.filter(m=>key(m.bookmaker,m.rawMarketName,m.rawSelectionName)===key(bookmaker,rawMarketName,rawSelectionName));
  if(matching.length===0)return {status:"unknown",reason:"No exact source-specific mapping exists"};
  const destinations=new Set(matching.map(m=>m.marketId+"::"+m.selectionId));
  if(destinations.size!==1)return {status:"conflicted",reason:"Same source label maps to multiple canonical outcomes"};
  const mapping=matching[0]!;
  const gate=validateProductionMapping(mapping,this.catalog);
  if(!gate.ready)return {status:"unknown",marketId:mapping.marketId,selectionId:mapping.selectionId,reason:gate.reason ?? "Mapping gate rejected row"};
  return {status:"matched",marketId:mapping.marketId,selectionId:mapping.selectionId};
 }
 getConflicts():SourceMarketLabel[]{return findConflictingRawLabels(this.mappings);}
}
