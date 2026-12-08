import type { CanonicalMarket, MarketMappingResult, SourceMarketLabel } from "./types.js";
import { findConflictingRawLabels, hasVerifiedCatalogEvidence, isEuropeanHalfLine, isEuropeanHandicapLine, validateProductionMapping } from "./validation.js";

function validText(value: unknown): value is string {
 return typeof value === "string" && value.trim().length > 0;
}
function key(bookmaker:string,market:string,selection:string):string {
 return [bookmaker,market,selection].map(x=>x.trim().toLocaleLowerCase("tr-TR").replace(/\s+/g," ")).join("::");
}

/** Exact source-label resolver. No fuzzy matching or cross-bookmaker alias leakage. */
export class BettingMappingRegistry {
 private readonly exactIndex = new Map<string, SourceMarketLabel[]>();
 constructor(private readonly mappings:readonly SourceMarketLabel[],private readonly catalog:readonly CanonicalMarket[]) {
  if(Array.isArray(mappings)) for(const mapping of mappings) {
   if(!mapping || typeof mapping!=="object" || !validText(mapping.bookmaker) || !validText(mapping.rawMarketName) || !validText(mapping.rawSelectionName)) continue;
   const mappingKey=key(mapping.bookmaker,mapping.rawMarketName,mapping.rawSelectionName);
   const existing=this.exactIndex.get(mappingKey);
   if(existing) existing.push(mapping);
   else this.exactIndex.set(mappingKey,[mapping]);
  }
 }
 resolve(bookmaker:SourceMarketLabel["bookmaker"],rawMarketName:string,rawSelectionName:string,line?:number,threshold?:number,halfLines?:{firstHalf:number;secondHalf:number}):MarketMappingResult {
  if (!validText(bookmaker) || !validText(rawMarketName) || !validText(rawSelectionName) ||
      !Array.isArray(this.mappings) || !Array.isArray(this.catalog)) {
   return {status:"unknown",reason:"Source identity or registry data is malformed"};
  }
  const candidates=this.exactIndex.get(key(bookmaker,rawMarketName,rawSelectionName)) ?? [];
  if(candidates.length===0)return {status:"unknown",reason:"No exact source-specific mapping exists"};
  if(findConflictingRawLabels(candidates).length>0)return {status:"conflicted",reason:"The same raw operator label points to conflicting canonical destinations"};
  const exactLine=line===undefined?[]:candidates.filter(m=>m.line===line);
  const generic=candidates.filter(m=>m.line===undefined);
  const lineMatching=exactLine.length>0?exactLine:generic;
  const exactThreshold=threshold===undefined?lineMatching:lineMatching.filter(m=>m.threshold===threshold);
  const genericThreshold=threshold===undefined?[]:lineMatching.filter(m=>m.threshold===undefined);
  const matching=threshold===undefined?lineMatching:(exactThreshold.length>0?exactThreshold:genericThreshold);
  if(matching.length===0)return {status:"unknown",reason:"No mapping exists for this exact line"};
  if(matching.length>1)return {status:"conflicted",reason:"Duplicate source label mappings are ambiguous, even when their destinations match"};
  const mapping=matching[0]!;
  const market=this.catalog.find(item=>item.id===mapping.marketId);
  if(!market)return {status:"unknown",reason:"Canonical market does not exist"};
  if(!hasVerifiedCatalogEvidence(market,bookmaker,mapping.selectionId))return {status:"unknown",marketId:mapping.marketId,selectionId:mapping.selectionId,reason:"The market and selected outcome require verified bookmaker-specific evidence"};
  let resolvedHalfLines:{firstHalf:number;secondHalf:number}|undefined;
  if(market.selectionModel==="both_halves_over_under") {
   const configuredHalfLines=mapping.firstHalfLine!==undefined && mapping.secondHalfLine!==undefined
    ? {firstHalf:mapping.firstHalfLine,secondHalf:mapping.secondHalfLine}
    : undefined;
   resolvedHalfLines=halfLines??configuredHalfLines??(line!==undefined?{firstHalf:line,secondHalf:line}:undefined);
   if(threshold!==undefined || !resolvedHalfLines ||
      !isEuropeanHalfLine(resolvedHalfLines.firstHalf) || !isEuropeanHalfLine(resolvedHalfLines.secondHalf) ||
      ![0.5,1.5,2.5,3.5].includes(resolvedHalfLines.firstHalf) || ![0.5,1.5,2.5,3.5].includes(resolvedHalfLines.secondHalf) ||
      (configuredHalfLines && (resolvedHalfLines.firstHalf!==configuredHalfLines.firstHalf || resolvedHalfLines.secondHalf!==configuredHalfLines.secondHalf)) ||
      (line!==undefined && (line!==resolvedHalfLines.firstHalf || line!==resolvedHalfLines.secondHalf))) {
    return {status:"unknown",marketId:mapping.marketId,selectionId:mapping.selectionId,reason:"Both-halves markets require one shared or two separately supplied supported European goal lines from the bulletin"};
   }
  } else if(halfLines!==undefined) {
   return {status:"unknown",reason:"Independent half-goal lines are accepted only by both-halves markets"};
  }
  if(market.linePolicy==="european_half" && line===undefined && !(market.selectionModel==="both_halves_over_under" && halfLines!==undefined))return {status:"unknown",reason:"Dynamic European half-line value is required"};
  if(market.linePolicy==="european_handicap" && line===undefined)return {status:"unknown",reason:"Dynamic integer/half handicap value is required"};
  if(market.linePolicy==="integer" && line===undefined)return {status:"unknown",reason:"Exact integer market ordinal is required"};
  if(line!==undefined && market.linePolicy==="european_half" && !isEuropeanHalfLine(line))return {status:"unknown",reason:"Only European half-point lines are supported"};
  if(line!==undefined && market.linePolicy==="european_handicap" && !isEuropeanHandicapLine(line))return {status:"unknown",reason:"Handicap must be an integer or European half-point line"};
  if(line!==undefined && market.linePolicy==="integer" && (!Number.isInteger(line) || line<1))return {status:"unknown",reason:"Market ordinal must be a positive integer"};
  if(line!==undefined && market.linePolicy===undefined && market.selectionModel!=="both_halves_over_under")return {status:"unknown",reason:"This market does not accept a dynamic line"};
  if(market.selectionModel==="player_selection" && threshold!==undefined)return {status:"unknown",reason:"Player-name selections do not accept numeric thresholds"};
  if(market.selectionModel==="over_under_line" && threshold!==undefined)return {status:"unknown",reason:"Over/under line markets do not accept a separate numeric threshold"};
  if(market.selectionModel==="handicap_result"){
   if(threshold!==undefined || line===undefined || (mapping.selectionId==="X" && !Number.isInteger(line)))return {status:"unknown",reason:"Handicap draw is available only on integer handicap lines"};
  } else if(market.selectionModel!==undefined && market.selectionModel!=="player_selection" && market.selectionModel!=="over_under_line" && market.selectionModel!=="both_halves_over_under"){
   const validThreshold=market.thresholdPolicy==="integer_at_least"
    ? Number.isInteger(threshold) && threshold! >= 0
    : market.thresholdPolicy==="percentage_point"
     ? Number.isInteger(threshold) && threshold! >= 0 && threshold! <= 100
     : false;
   if(!validThreshold)return {status:"unknown",reason:"Dynamic numeric threshold is required and must match the market threshold policy"};
  }
  if(market.selectionModel===undefined && threshold!==undefined)return {status:"unknown",reason:"This market does not accept a dynamic numeric threshold"};
  if(mapping.line!==undefined && mapping.line!==line)return {status:"unknown",reason:"Source mapping line does not match the requested line"};
  const resolvedMapping:SourceMarketLabel={
   ...mapping,
   ...(line!==undefined && market.selectionModel!=="both_halves_over_under"?{line}:{}),
   ...(threshold!==undefined?{threshold}:{}),
   ...(market.selectionModel==="both_halves_over_under"
    ? {firstHalfLine:halfLines?.firstHalf ?? mapping.firstHalfLine ?? line,secondHalfLine:halfLines?.secondHalf ?? mapping.secondHalfLine ?? line}
    : halfLines?{firstHalfLine:halfLines.firstHalf,secondHalfLine:halfLines.secondHalf}:{})
  };
  const gate=validateProductionMapping(resolvedMapping,this.catalog);
  if(!gate.ready)return {status:"unknown",marketId:mapping.marketId,selectionId:mapping.selectionId,reason:gate.reason ?? "Mapping gate rejected row"};
  return {status:"matched",marketId:mapping.marketId,selectionId:mapping.selectionId,...(line!==undefined?{line}:{}),...(threshold!==undefined?{threshold}:{}),...(market.selectionModel==="both_halves_over_under" && resolvedHalfLines
    ? {firstHalfLine:resolvedHalfLines.firstHalf,secondHalfLine:resolvedHalfLines.secondHalf}
    : halfLines?{firstHalfLine:halfLines.firstHalf,secondHalfLine:halfLines.secondHalf}:{})};
 }
 getConflicts():SourceMarketLabel[]{
  return Array.isArray(this.mappings) ? findConflictingRawLabels(this.mappings) : [];
 }
}
