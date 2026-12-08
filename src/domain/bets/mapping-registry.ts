import type { CanonicalMarket, MarketMappingResult, SourceMarketLabel } from "./types.js";
import { findConflictingRawLabels, hasVerifiedCatalogEvidence, isEuropeanHalfLine, isEuropeanHandicapLine, validateProductionMapping } from "./validation.js";
import { parseNesineComboSelection } from "./nesine-combo-parser.js";
import { NESINE_OFFICIAL_DICTIONARY_MAPPING_EXTENSIONS } from "./nesine-official-dictionary-mappings.js";
import type { ComboCondition } from "./types.js";

function validText(value: unknown): value is string {
 return typeof value === "string" && value.trim().length > 0;
}
function key(bookmaker:string,market:string,selection:string):string {
 return [bookmaker,market,selection].map(x=>x.trim().toLocaleLowerCase("tr-TR").replace(/\s+/g," ")).join("::");
}

function escapeRegExp(value:string):string {
 return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
export function matchDynamicSelectionTemplate(template:string,actual:string,marketId?:string):{threshold?:number;participantName?:string;teamName?:string;scoreline?:string;comboConditions?:readonly ComboCondition[];timeWindow?:{startMinute:number;endMinute:number}}|null {
 const tokenPattern=/\{\{(player|team|threshold|score|combo|time_window)\}\}/g;
 const tokens=[...template.matchAll(tokenPattern)];
 if(tokens.length===0)return null;
 let pattern="^";
 let cursor=0;
 for(const token of tokens){
  const index=token.index??0;
  pattern+=escapeRegExp(template.slice(cursor,index));
  pattern+=token[1]==="threshold" ? "(\\d+)" : token[1]==="score" ? "(\\d{1,2}:\\d{1,2}|diğer)" : token[1]==="time_window" ? "(\\d{2}:\\d{2}-\\d{2}:\\d{2})" : "(.+?)";
  cursor=index+token[0].length;
 }
 pattern+=escapeRegExp(template.slice(cursor))+"$";
 const match=actual.trim().match(new RegExp(pattern,"i"));
 if(!match)return null;
 let group=1;
 let threshold:number|undefined;
 let participantName:string|undefined;
 let teamName:string|undefined;
 let scoreline:string|undefined;
 let comboConditions:readonly ComboCondition[]|undefined;
 let timeWindow:{startMinute:number;endMinute:number}|undefined;
 for(const token of tokens){
  const captured=match[group++]!.trim();
  if(token[1]==="threshold"){
   threshold=Number(captured);
   if(!Number.isSafeInteger(threshold)||threshold<0)return null;
  } else if(token[1]==="player"){
   if(["-","—","–","yok","gol olmaz","hiçbiri","toplam"].includes(captured.toLocaleLowerCase("tr-TR")))return null;
   participantName=captured;
  } else if(token[1]==="team"){
   const periodPrefix=captured.toLocaleLowerCase("tr-TR").replace(/\s+/g," ").trim();
   if(/^(?:iy|1\.?\s*y(?:arı)?|2\.?\s*y(?:arı)?|ilk\s*yarı|ikinci\s*yarı)\b/.test(periodPrefix)) return null;
    if((marketId==="team-goal-kicks" || marketId==="first-half-team-goal-kicks" || marketId==="team-tackles" || marketId==="team-possession" || marketId==="team-interceptions" || marketId==="team-successful-dribbles" || marketId==="team-aerial-duels-won" || marketId==="team-throw-ins") && /^toplam\b/.test(periodPrefix)) return null;
   teamName=captured.trim().replace(/[’'](?:nin|nın|nun|nün|in|ın|un|ün|s)$/i,"").trim();
  } else if(token[1]==="score"){
   scoreline=captured;
  } else if(token[1]==="combo"){
   const parsed=parseNesineComboSelection(captured);
   if(parsed.status!=="parsed")return null;
   comboConditions=parsed.conditions;
  } else if(token[1]==="time_window"){
   const [startText,endText]=captured.split("-");
   const parseMinute=(value:string):number|null=>{
    const parts=/^(\d{2}):(\d{2})$/.exec(value);
    if(!parts)return null;
    const minutes=Number(parts[1]),seconds=Number(parts[2]);
    // Nesine publishes match-clock intervals as MM:SS (for example 05:00 = minute 5).
    // The canonical settlement window is minute-based, so only exact minute boundaries are accepted.
    return seconds===0&&minutes<=90?minutes:null;
   };
   const startMinute=parseMinute(startText!);
   const endMinute=parseMinute(endText!);
   if(startMinute===null||endMinute===null||endMinute<=startMinute)return null;
   timeWindow={startMinute,endMinute};
  }
 }
 return {
  ...(threshold!==undefined?{threshold}:{}),
  ...(participantName?{participantName}:{}),
  ...(teamName?{teamName}:{}),
  ...(scoreline?{scoreline}:{}),
  ...(comboConditions?{comboConditions}:{}),
  ...(timeWindow?{timeWindow}:{})
 };
}

function matchDynamicMarketNameOrdinalTemplate(template:string,actual:string):number|null {
 const token="{{ordinal}}";
 const index=template.indexOf(token);
 if(index<0 || template.indexOf(token,index+token.length)>=0)return null;
 const pattern="^"+escapeRegExp(template.slice(0,index))+"(\\\\d+)"+escapeRegExp(template.slice(index+token.length))+"$";
 const match=actual.trim().match(new RegExp(pattern,"i"));
 if(!match)return null;
 const ordinal=Number(match[1]);
 return Number.isSafeInteger(ordinal)&&ordinal>=1?ordinal:null;
}

/** Exact source-label resolver with explicit, verified dynamic player/team threshold templates. */
export class BettingMappingRegistry {
 private readonly exactIndex = new Map<string, SourceMarketLabel[]>();
 private readonly marketIndex = new Map<string, SourceMarketLabel[]>();
 private readonly mappings: readonly SourceMarketLabel[];
 private readonly catalog: readonly CanonicalMarket[];
 private readonly validRegistryInput: boolean;
 constructor(mappings:readonly SourceMarketLabel[],catalog:readonly CanonicalMarket[]) {
  this.validRegistryInput = Array.isArray(mappings) && Array.isArray(catalog);
  this.mappings = Array.isArray(mappings) ? [...mappings,...NESINE_OFFICIAL_DICTIONARY_MAPPING_EXTENSIONS] : [];
  this.catalog = Array.isArray(catalog) ? catalog : [];
  if(this.validRegistryInput) for(const mapping of this.mappings) {
   if(!mapping || typeof mapping!=="object" || !validText(mapping.bookmaker) || !validText(mapping.rawMarketName) || !validText(mapping.rawSelectionName)) continue;
   const mappingKey=key(mapping.bookmaker,mapping.rawMarketName,mapping.rawSelectionName);
   const existing=this.exactIndex.get(mappingKey);
   if(existing) existing.push(mapping);
   else this.exactIndex.set(mappingKey,[mapping]);
   const marketKey=key(mapping.bookmaker,mapping.rawMarketName,"");
   const marketRows=this.marketIndex.get(marketKey);
   if(marketRows) marketRows.push(mapping);
   else this.marketIndex.set(marketKey,[mapping]);
  }
 }
 resolve(bookmaker:SourceMarketLabel["bookmaker"],rawMarketName:string,rawSelectionName:string,line?:number,threshold?:number,halfLines?:{firstHalf:number;secondHalf:number}):MarketMappingResult {
  if (!validText(bookmaker) || !validText(rawMarketName) || !validText(rawSelectionName) ||
      !this.validRegistryInput) {
   return {status:"unknown",reason:"Source identity or registry data is malformed"};
  }
  const exactCandidates=this.exactIndex.get(key(bookmaker,rawMarketName,rawSelectionName)) ?? [];
  let candidates=exactCandidates;
  let templateMarketOrdinal:number|undefined;
  if(candidates.length===0){
   const ordinalMatches=this.mappings
    .filter(mapping=>mapping.bookmaker===bookmaker &&
      mapping.rawMarketName.includes("{{ordinal}}") &&
      key(mapping.bookmaker,"",mapping.rawSelectionName)===key(bookmaker,"",rawSelectionName))
    .map(mapping=>({mapping,ordinal:matchDynamicMarketNameOrdinalTemplate(mapping.rawMarketName,rawMarketName)}))
    .filter((entry):entry is {mapping:SourceMarketLabel;ordinal:number}=>entry.ordinal!==null);
   if(ordinalMatches.length>1)return {status:"conflicted",reason:"Multiple ordinal market-name templates match the same source market"};
   if(ordinalMatches.length===1){
    candidates=[ordinalMatches[0]!.mapping];
    templateMarketOrdinal=ordinalMatches[0]!.ordinal;
   }
  }
  let templateThreshold:number|undefined;
  let templateParticipantName:string|undefined;
  let templateTeamName:string|undefined;
  let templateScoreline:string|undefined;
  let templateComboConditions:readonly ComboCondition[]|undefined;
  let templateTimeWindow:{startMinute:number;endMinute:number}|undefined;
  if(candidates.length===0){
   const templates=this.marketIndex.get(key(bookmaker,rawMarketName,"")) ?? [];
   const matches=templates
    .map(mapping=>({mapping,capture:matchDynamicSelectionTemplate(mapping.rawSelectionName,rawSelectionName,mapping.marketId)}))
    .filter((entry):entry is {mapping:SourceMarketLabel;capture:{threshold?:number;participantName?:string;teamName?:string;scoreline?:string;comboConditions?:readonly ComboCondition[];timeWindow?:{startMinute:number;endMinute:number}}}=>entry.capture!==null);
   if(matches.length===0)return {status:"unknown",reason:"No exact or verified dynamic source-specific mapping exists"};
   if(matches.length>1)return {status:"conflicted",reason:"Multiple dynamic source templates match the same operator selection"};
   candidates=[matches[0]!.mapping];
   templateThreshold=matches[0]!.capture.threshold;
   templateParticipantName=matches[0]!.capture.participantName;
   templateTeamName=matches[0]!.capture.teamName;
   templateScoreline=matches[0]!.capture.scoreline;
   templateComboConditions=matches[0]!.capture.comboConditions;
   templateTimeWindow=matches[0]!.capture.timeWindow;
  }
  if(findConflictingRawLabels(candidates).length>0)return {status:"conflicted",reason:"The same raw operator label points to conflicting canonical destinations"};
  if(threshold!==undefined && templateThreshold!==undefined && threshold!==templateThreshold)return {status:"unknown",reason:"Parsed source threshold conflicts with the supplied threshold"};
  if(line!==undefined && templateMarketOrdinal!==undefined && line!==templateMarketOrdinal)return {status:"unknown",reason:"Supplied ordinal conflicts with the ordinal captured from the source market name"};
  const resolvedThreshold=threshold??templateThreshold??(candidates.length===1?candidates[0]?.threshold:undefined);
  const resolvedLine=line??templateMarketOrdinal;
  const exactLine=resolvedLine===undefined?[]:candidates.filter(m=>m.line===resolvedLine);
  const generic=candidates.filter(m=>m.line===undefined);
  const lineMatching=exactLine.length>0?exactLine:generic;
  const exactThreshold=resolvedThreshold===undefined?lineMatching:lineMatching.filter(m=>m.threshold===resolvedThreshold);
  const genericThreshold=resolvedThreshold===undefined?[]:lineMatching.filter(m=>m.threshold===undefined);
  const matching=resolvedThreshold===undefined?lineMatching:(exactThreshold.length>0?exactThreshold:genericThreshold);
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
   if(resolvedThreshold!==undefined || !resolvedHalfLines ||
      !isEuropeanHalfLine(resolvedHalfLines.firstHalf) || !isEuropeanHalfLine(resolvedHalfLines.secondHalf) ||
      ![0.5,1.5,2.5,3.5].includes(resolvedHalfLines.firstHalf) || ![0.5,1.5,2.5,3.5].includes(resolvedHalfLines.secondHalf) ||
      (configuredHalfLines && (resolvedHalfLines.firstHalf!==configuredHalfLines.firstHalf || resolvedHalfLines.secondHalf!==configuredHalfLines.secondHalf)) ||
      (line!==undefined && (line!==resolvedHalfLines.firstHalf || line!==resolvedHalfLines.secondHalf))) {
    return {status:"unknown",marketId:mapping.marketId,selectionId:mapping.selectionId,reason:"Both-halves markets require one shared or two separately supplied supported European goal lines from the bulletin"};
   }
  } else if(halfLines!==undefined) {
   return {status:"unknown",reason:"Independent half-goal lines are accepted only by both-halves markets"};
  }
  if(market.linePolicy==="european_half" && resolvedLine===undefined && !(market.selectionModel==="both_halves_over_under" && halfLines!==undefined))return {status:"unknown",reason:"Dynamic European half-line value is required"};
  if(market.linePolicy==="european_handicap" && resolvedLine===undefined)return {status:"unknown",reason:"Dynamic integer/half handicap value is required"};
  if(market.linePolicy==="european_half_handicap" && resolvedLine===undefined)return {status:"unknown",reason:"Signed European half-point handicap value is required"};
  if(market.linePolicy==="integer" && resolvedLine===undefined)return {status:"unknown",reason:"Exact integer market ordinal is required"};
  if(resolvedLine!==undefined && market.linePolicy==="european_half" && !isEuropeanHalfLine(resolvedLine))return {status:"unknown",reason:"Only European half-point lines are supported"};
  if(resolvedLine!==undefined && market.linePolicy==="european_handicap" && !isEuropeanHandicapLine(resolvedLine))return {status:"unknown",reason:"Handicap must be an integer or European half-point line"};
  if(resolvedLine!==undefined && market.linePolicy==="european_half_handicap" && ![0.5,1.5,2.5,3.5].includes(Math.abs(resolvedLine)))return {status:"unknown",reason:"Two-way corner handicap supports only signed 0.5, 1.5, 2.5 and 3.5 European lines"};
  if(resolvedLine!==undefined && market.linePolicy==="integer" && (!Number.isInteger(resolvedLine) || resolvedLine<1))return {status:"unknown",reason:"Market ordinal must be a positive integer"};
  if(resolvedLine!==undefined && market.linePolicy===undefined && market.selectionModel!=="both_halves_over_under")return {status:"unknown",reason:"This market does not accept a dynamic line"};
  if(market.selectionModel==="player_selection" && resolvedThreshold!==undefined)return {status:"unknown",reason:"Player-name selections do not accept numeric thresholds"};
  if(market.selectionModel==="over_under_line" && resolvedThreshold!==undefined)return {status:"unknown",reason:"Over/under line markets do not accept a separate numeric threshold"};
  if(market.selectionModel==="handicap_result"){
   if(resolvedThreshold!==undefined || line===undefined || (mapping.selectionId==="X" && !Number.isInteger(line)))return {status:"unknown",reason:"Handicap draw is available only on integer handicap lines"};
  } else if(market.selectionModel!==undefined && market.selectionModel!=="player_selection" && market.selectionModel!=="over_under_line" && market.selectionModel!=="both_halves_over_under"){
   const validThreshold=market.thresholdPolicy==="integer_at_least"
    ? Number.isInteger(resolvedThreshold) && resolvedThreshold! >= 0
    : market.thresholdPolicy==="percentage_point"
     ? Number.isInteger(resolvedThreshold) && resolvedThreshold! >= 0 && resolvedThreshold! <= 100
     : false;
   if(!validThreshold)return {status:"unknown",reason:"Dynamic numeric threshold is required and must match the market threshold policy"};
  }
  if(market.selectionModel===undefined && resolvedThreshold!==undefined)return {status:"unknown",reason:"This market does not accept a dynamic numeric threshold"};
  if(mapping.line!==undefined && mapping.line!==resolvedLine)return {status:"unknown",reason:"Source mapping line does not match the requested line"};
  const resolvedMapping:SourceMarketLabel={
   ...mapping,
   rawSelectionName,
   ...(resolvedLine!==undefined && market.selectionModel!=="both_halves_over_under"?{line:resolvedLine}:{}),
   ...(resolvedThreshold!==undefined?{threshold:resolvedThreshold}:{}),
   ...(market.selectionModel==="both_halves_over_under" && resolvedHalfLines
    ? {firstHalfLine:resolvedHalfLines.firstHalf,secondHalfLine:resolvedHalfLines.secondHalf}
    : halfLines?{firstHalfLine:halfLines.firstHalf,secondHalfLine:halfLines.secondHalf}:{})
  };
  const gate=validateProductionMapping(resolvedMapping,this.catalog);
  if(!gate.ready)return {status:"unknown",marketId:mapping.marketId,selectionId:mapping.selectionId,reason:gate.reason ?? "Mapping gate rejected row"};
  return {
   status:"matched",marketId:mapping.marketId,selectionId:mapping.selectionId,
   ...(resolvedLine!==undefined?{line:resolvedLine}:{}),
   ...(resolvedThreshold!==undefined?{threshold:resolvedThreshold}:{}),
   ...(templateParticipantName?{participantName:templateParticipantName}:{}),
   ...(templateTeamName?{teamName:templateTeamName}:{}),
   ...(templateScoreline?{scoreline:templateScoreline}:{}),
   ...(templateComboConditions?{comboConditions:templateComboConditions}:{}),
   ...(templateTimeWindow?{timeWindow:templateTimeWindow}:{}),
   ...(market.selectionModel==="both_halves_over_under" && resolvedHalfLines
    ? {firstHalfLine:resolvedHalfLines.firstHalf,secondHalfLine:resolvedHalfLines.secondHalf}
    : halfLines?{firstHalfLine:halfLines.firstHalf,secondHalfLine:halfLines.secondHalf}:{})
  };
 }
 getConflicts():SourceMarketLabel[]{
  return Array.isArray(this.mappings) ? findConflictingRawLabels(this.mappings) : [];
 }
}
