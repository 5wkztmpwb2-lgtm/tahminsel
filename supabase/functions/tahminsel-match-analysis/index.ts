import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { issueMeaningSelectionFromProductionSource } from "./domain/engines/meaning-verified-selection.ts";
import { INITIAL_MARKET_CATALOG } from "./domain/bets/catalog.ts";
import { buildTeamHistoryNameFilter, mergeTeamHistoryRows, normalizeTeamHistoryKey } from "./domain/engines/team-history-query.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const url = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const catalog = new Map(INITIAL_MARKET_CATALOG.map((market) => [market.id, market]));

type ArchiveMatch = {
  id:string; leagueId:string; date:number; homeName:string; awayName:string;
  homeId:string; awayId:string; homeGoals:number; awayGoals:number;
  homeHt:number|null; awayHt:number|null; stats:any;
};
type Profile = {
  id:string; matches:ArchiveMatch[]; statMatches:ArchiveMatch[]; sample:number;
  gf:number; ga:number; htFor:number|null; htAgainst:number|null;
  shFor:number|null; shAgainst:number|null;
};
const aliases:Record<string,string> = {
  "bdortmund":"borussiadortmund","atlmadrid":"atleticomadrid","como1907":"como",
  "liverpool":"liverpoolfc","stuttgart":"vfbstuttgart","sbratislava":"slovanbratislava",
  "shakhtard":"shakhtardonetsk","bodoglimt":"fkbodoglimt","lask":"lasklinz",
  "psv":"psveindhoven","porto":"fcporto"
};
function norm(s:string){return normalizeTeamHistoryKey(s);}
function teamKey(s:string){const n=norm(s);return aliases[n]??n;}
function n(value:unknown):number|null{if(value===null||value===undefined||value==="")return null;const v=Number(value);return Number.isFinite(v)?v:null;}
function avg(values:number[]):number|null{return values.length?values.reduce((a,b)=>a+b,0)/values.length:null;}
function poisson(lambda:number,max=14):number[]{const l=Math.max(0.01,Math.min(8,lambda));const p=[Math.exp(-l)];for(let i=1;i<=max;i++)p.push(p[i-1]*l/i);return p;}
function sumWhere(dist:number[],fn:(k:number)=>boolean){return dist.reduce((s,p,k)=>s+(fn(k)?p:0),0);}
function resultOf(h:number,a:number):string{return h>a?"1":h<a?"2":"X";}
function matrix(home:number[],away:number[]){const out:{h:number;a:number;p:number}[]=[];for(let h=0;h<home.length;h++)for(let a=0;a<away.length;a++)out.push({h,a,p:home[h]*away[a]});return out;}
function meanOf(rows:ArchiveMatch[],teamId:string,side:"home"|"away",field:"gf"|"ga"|"htFor"|"htAgainst"|"shFor"|"shAgainst"):number|null{
 const values:number[]=[];
 for(const m of rows){const isHome=m.homeId===teamId;if((side==="home"&&!isHome)||(side==="away"&&isHome))continue;
  let v:number|null=null;
  if(field==="gf")v=isHome?m.homeGoals:m.awayGoals;
  else if(field==="ga")v=isHome?m.awayGoals:m.homeGoals;
  else if(field==="htFor")v=isHome?m.homeHt:m.awayHt;
  else if(field==="htAgainst")v=isHome?m.awayHt:m.homeHt;
  else if(field==="shFor")v=isHome?(m.homeHt===null?null:m.homeGoals-m.homeHt):(m.awayHt===null?null:m.awayGoals-m.awayHt);
  else if(field==="shAgainst")v=isHome?(m.awayHt===null?null:m.awayGoals-m.awayHt):(m.homeHt===null?null:m.homeGoals-m.homeHt);
  if(v!==null&&v>=0)values.push(v);
 }
 return avg(values);
}
function profile(teamId:string,currentSide:"home"|"away",history:ArchiveMatch[],cutoff:number):Profile|null{
 const all=history.filter(m=>m.date<cutoff&&(m.homeId===teamId||m.awayId===teamId)).sort((a,b)=>b.date-a.date);
 const venue=all.filter(m=>currentSide==="home"?m.homeId===teamId:m.awayId===teamId);
 const source=venue.length>=5?venue:all;
 if(source.length<5)return null;
 const rows=source.slice(0,10);
 const isHome=(m:ArchiveMatch)=>m.homeId===teamId;
 const gf=rows.map(m=>isHome(m)?m.homeGoals:m.awayGoals);
 const ga=rows.map(m=>isHome(m)?m.awayGoals:m.homeGoals);
 const htRows=rows.filter(m=>m.homeHt!==null&&m.awayHt!==null);
 const htFor=htRows.map(m=>isHome(m)?m.homeHt!:m.awayHt!);
 const htAgainst=htRows.map(m=>isHome(m)?m.awayHt!:m.homeHt!);
 const shFor=htRows.map(m=>isHome(m)?m.homeGoals-m.homeHt!:m.awayGoals-m.awayHt!);
 const shAgainst=htRows.map(m=>isHome(m)?m.awayGoals-m.awayHt!:m.homeGoals-m.homeHt!);
 return {id:teamId,matches:rows,statMatches:all.slice(0,20),sample:rows.length,gf:avg(gf)!,ga:avg(ga)!,htFor:htRows.length>=5?avg(htFor):null,htAgainst:htRows.length>=5?avg(htAgainst):null,shFor:htRows.length>=5?avg(shFor):null,shAgainst:htRows.length>=5?avg(shAgainst):null};
}
function statValue(m:ArchiveMatch,teamId:string,metric:string,period?:string):number|null{
 const side=m.homeId===teamId?"home":m.awayId===teamId?"away":null;if(!side)return null;
 const bucket=period?m.stats?.[period]:m.stats;
 const s=bucket?.[side];if(!s||typeof s!=="object")return null;
 if(metric==="cards"||metric==="card_points"){
  const y=n(s.yellow_cards),r=n(s.red_cards);return y===null||r===null?null:metric==="card_points"?y+2*r:y+r;
 }
 if(metric==="red_cards")return n(s.red_cards);
 const keys:Record<string,string>={corners:"corner_kicks",shots:"total_shots",shots_on_target:"shots_on_target",fouls:"fouls",offsides:"offsides",possession:"ball_possession",throw_ins:"throw_ins",goal_kicks:"goal_kicks",tackles:"tackles",interceptions:"interceptions",saves:"goalkeeper_saves",woodwork:"hit_woodwork"};
 return n(s[keys[metric]??metric]);
}
function statValues(profile:Profile,metric:string,period?:string):number[]{
 return (profile.statMatches??profile.matches).map(m=>statValue(m,profile.id,metric,period)).filter((v):v is number=>v!==null&&v>=0);
}
function statMean(profile:Profile,metric:string,period?:string):{mean:number;sample:number}|null{
 const vals=statValues(profile,metric,period);
 if(vals.length<3)return null;return {mean:avg(vals)!,sample:vals.length};
}
function primaryLeagueIdForTeam(teamId:string|null,history:ArchiveMatch[],kickoff:number):string|null{
 if(!teamId)return null;const counts=new Map<string,number>();
 for(const match of history){if(match.date>=kickoff)continue;if(match.homeId===teamId||match.awayId===teamId)counts.set(match.leagueId,(counts.get(match.leagueId)??0)+1);}
 return [...counts.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0]??null;
}
function baselineRowsFor(homeId:string|null,awayId:string|null,teamHistory:ArchiveMatch[],leagueHistory:ArchiveMatch[],kickoff:number):ArchiveMatch[]{
 const ids=[...new Set([primaryLeagueIdForTeam(homeId,teamHistory,kickoff),primaryLeagueIdForTeam(awayId,teamHistory,kickoff)].filter((v):v is string=>Boolean(v)))];
 if(ids.length===0)return [];
 return leagueHistory.filter(m=>m.date<kickoff&&ids.includes(m.leagueId)).sort((a,b)=>b.date-a.date).slice(0,2000);
}
function baselineProbability(selection:any,ctx:any):{p:number;sample:number}|null{
 const rows=(ctx.baselineRows??[]) as ArchiveMatch[];
 const id=selection.marketId,sel=String(selection.selectionId).toLowerCase();
 const line=n(selection.line),threshold=n(selection.threshold);
 const ft=rows.filter(m=>m.homeGoals>=0&&m.awayGoals>=0);
 const ht=rows.filter(m=>m.homeHt!==null&&m.awayHt!==null);
 const rate=(items:ArchiveMatch[],predicate:(m:ArchiveMatch)=>boolean):{p:number;sample:number}|null=>{
  if(items.length<50)return null;return {p:items.filter(predicate).length/items.length,sample:items.length};
 };
 const result=(m:ArchiveMatch,period:"ft"|"ht"|"sh")=>{
  const h=period==="ft"?m.homeGoals:period==="ht"?m.homeHt!:m.homeGoals-m.homeHt!;
  const a=period==="ft"?m.awayGoals:period==="ht"?m.awayHt!:m.awayGoals-m.awayHt!;
  return h>a?"1":h<a?"2":"X";
 };
 const yesNo=(p:{p:number;sample:number}|null)=>p?{p:sel==="yes"||sel==="var"||sel==="evet"?p.p:sel==="no"||sel==="yok"||sel==="hayir"?1-p.p:NaN,sample:p.sample}:null;
 if(id==="match-result")return rate(ft,m=>result(m,"ft")===sel.toUpperCase());
 if(id==="first-half-result")return rate(ht,m=>result(m,"ht")===sel.toUpperCase());
 if(id==="double-chance"){
  const p=rate(ft,m=>sel==="1x"?result(m,"ft")!=="2":sel==="x2"?result(m,"ft")!=="1":sel==="12"?result(m,"ft")!=="X":false);
  return p;
 }
 if(id==="both-teams-to-score")return yesNo(rate(ft,m=>m.homeGoals>0&&m.awayGoals>0));
 if(id==="first-half-btts")return yesNo(rate(ht,m=>m.homeHt!>0&&m.awayHt!>0));
 if(id==="second-half-btts")return yesNo(rate(ht,m=>m.homeGoals-m.homeHt!>0&&m.awayGoals-m.awayHt!>0));
 if(id==="both-halves-btts")return yesNo(rate(ht,m=>m.homeHt!>0&&m.awayHt!>0&&m.homeGoals-m.homeHt!>0&&m.awayGoals-m.awayHt!>0));
 if(id==="match-result-and-btts"||id==="first-half-result-and-btts"){
  const source=id==="match-result-and-btts"?ft:ht;
  const [outcome,yesNoSide]=sel.split("-");
  if(!["1","x","2"].includes(outcome)||!["yes","no"].includes(yesNoSide))return null;
  return rate(source,m=>{
   const h=id==="match-result-and-btts"?m.homeGoals:m.homeHt!,a=id==="match-result-and-btts"?m.awayGoals:m.awayHt!;
   const both=h>0&&a>0;return result(m,id==="match-result-and-btts"?"ft":"ht")===outcome.toUpperCase()&&(yesNoSide==="yes"?both:!both);
  });
 }
 if((id==="match-result-and-total-goals"||id==="first-half-result-and-total-goals")&&line!==null){
  const source=id==="match-result-and-total-goals"?ft:ht;
  const [outcome,side]=sel.split("-");
  if(!["1","x","2"].includes(outcome)||!["over","under"].includes(side))return null;
  return rate(source,m=>{
   const h=id==="match-result-and-total-goals"?m.homeGoals:m.homeHt!,a=id==="match-result-and-total-goals"?m.awayGoals:m.awayHt!;
   return result(m,id==="match-result-and-total-goals"?"ft":"ht")===outcome.toUpperCase()&&(side==="over"?h+a>line:h+a<=line);
  });
 }
 if(id==="total-goals-over-under-and-btts"&&line!==null){
  const [side,yesNoSide]=sel.split("-");
  if(!["over","under"].includes(side)||!["yes","no"].includes(yesNoSide))return null;
  return rate(ft,m=>{
   const over=m.homeGoals+m.awayGoals>line,both=m.homeGoals>0&&m.awayGoals>0;
   return (side==="over"?over:!over)&&(yesNoSide==="yes"?both:!both);
  });
 }
 if(id==="first-second-half-btts-combination"){
  const p=rate(ht,m=>{
   const first=m.homeHt!>0&&m.awayHt!>0,second=m.homeGoals-m.homeHt!>0&&m.awayGoals-m.awayHt!>0;
   return sel==="yes-yes"?first&&second:sel==="yes-no"?first&&!second:sel==="no-yes"?!first&&second:sel==="no-no"?!first&&!second:false;
  });return p;
 }
 if(id==="total-goals-over-under"&&line!==null)return rate(ft,m=>sel==="over"?m.homeGoals+m.awayGoals>line:m.homeGoals+m.awayGoals<=line);
 if(id==="first-half-goals-over-under"&&line!==null)return rate(ht,m=>sel==="over"?m.homeHt!+m.awayHt!>line:m.homeHt!+m.awayHt!<=line);
 if((id==="home-team-first-half-goals-over-under"||id==="away-team-first-half-goals-over-under")&&line!==null){
  return rate(ht,m=>{const goals=id.startsWith("home-")?m.homeHt!:m.awayHt!;return sel==="over"?goals>line:goals<=line;});
 }
 if(id==="home-team-scores-both-halves"||id==="away-team-scores-both-halves"){
  const p=rate(ht,m=>{const h=id.startsWith("home-");const first=h?m.homeHt!:m.awayHt!;const second=h?m.homeGoals-m.homeHt!:m.awayGoals-m.awayHt!;return first>0&&second>0;});return yesNo(p);
 }
 if(id==="total-goals-range")return rate(ft,m=>{const g=m.homeGoals+m.awayGoals;return sel==="0-1"?g<=1:sel==="2-3"?g>=2&&g<=3:sel==="4-5"?g>=4&&g<=5:sel==="6-plus"?g>=6:false;});
 if(id==="home-full_time-clean-sheet"||id==="away-full_time-clean-sheet")return yesNo(rate(ft,m=>id.startsWith("home-")?m.awayGoals===0:m.homeGoals===0));
 if(id==="which-team-scores"){
  const label=String(selection.selectionLabelTr).toLocaleLowerCase("tr-TR");
  return rate(ft,m=>label.includes("yalnız 1")?m.homeGoals>0&&m.awayGoals===0:label.includes("yalnız 2")?m.awayGoals>0&&m.homeGoals===0:label.includes("her ikisi")?m.homeGoals>0&&m.awayGoals>0:label.includes("hiçbiri")?m.homeGoals===0&&m.awayGoals===0:false);
 }
 if((id==="any-team-goals-threshold"||id==="both-teams-goals-threshold")&&(threshold!==null||line!==null)){
  const t=threshold??line!;return rate(ft,m=>id==="any-team-goals-threshold"?Math.max(m.homeGoals,m.awayGoals)>=t:m.homeGoals>=t&&m.awayGoals>=t);
 }
 if(id==="half-time-full-time"){
  const match=String(selection.selectionLabelTr).match(/(1|X|2|0)\s*[/–-]\s*(1|X|2|0)/i);
  if(!match)return null;
  const outcome=(value:string)=>value.toUpperCase()==="0"?"X":value.toUpperCase();
  return rate(ht,m=>result(m,"ht")===outcome(match[1])&&result(m,"ft")===outcome(match[2]));
 }
 if(id==="match-score"||id==="first-half-score"){
  const score=String(selection.scoreline??selection.selectionLabelTr).match(/(\d{1,2})\s*[:：-]\s*(\d{1,2})/);
  if(!score)return null;const h=Number(score[1]),a=Number(score[2]),source=id==="match-score"?ft:ht;
  return rate(source,m=>(id==="match-score"?m.homeGoals:m.homeHt)===h&&(id==="match-score"?m.awayGoals:m.awayHt)===a);
 }
 if(id==="first-half-match-score"){
  const match=sel.match(/^ht-(\d+)-(\d+)-ft-(\d+)-(\d+)$/);if(!match)return null;
  const [h1,a1,hf,af]=match.slice(1).map(Number);
  return rate(ht,m=>m.homeHt===h1&&m.awayHt===a1&&m.homeGoals===hf&&m.awayGoals===af);
 }
 return null;
}
function validationSampleFor(selection:any):number|null{
 const id=selection.marketId,sel=String(selection.selectionId).toLowerCase();
 if(id==="match-result")return 321;
 if(id==="both-teams-to-score")return 300;
 if(id==="total-goals-over-under"&&Number(selection.line)===2.5)return 300;
 if(["first-half-btts","second-half-btts","both-halves-btts"].includes(id))return 261;
 if(id==="first-second-half-btts-combination"&&sel==="yes-yes")return 261;
 return null;
}
function calibrationStatus(selection:any,model:any,ctx:any):string{
 const id=selection.marketId,sel=String(selection.selectionId).toLowerCase();
 if(!ctx.baselineComparable)return "experimental";
 if(id==="match-result")return model?"backtested_blend":"experimental";
 if(["both-teams-to-score","first-half-btts","second-half-btts","both-halves-btts"].includes(id))return "backtested_baseline";
 if(id==="first-second-half-btts-combination"&&sel==="yes-yes")return "backtested_baseline";
 if(id==="total-goals-over-under"&&Number(selection.line)===2.5)return "backtested_baseline";
 return "experimental";
}
function buildContext(fixture:any,history:ArchiveMatch[],leagueHistory:ArchiveMatch[],globalHistory:ArchiveMatch[]=[]){
 const kickoff=Date.parse(fixture.fixture_date.split(".").reverse().join("-")+"T"+fixture.kickoff+":00+03:00");
 const ids=new Map<string,Set<string>>();
 for(const m of history){for(const [name,id] of [[m.homeName,m.homeId],[m.awayName,m.awayId]] as const){const key=teamKey(name);const set=ids.get(key)??new Set<string>();set.add(id);ids.set(key,set);}}
 const getId=(name:string)=>{const found=ids.get(teamKey(name));return found&&found.size===1?[...found][0]:null;};
 const homeId=getId(fixture.home_team),awayId=getId(fixture.away_team);
 const homeLeagueId=primaryLeagueIdForTeam(homeId,history,kickoff),awayLeagueId=primaryLeagueIdForTeam(awayId,history,kickoff);
 const leagueBaselineRows=baselineRowsFor(homeId,awayId,history,leagueHistory,kickoff);
 const baselineRows=leagueBaselineRows.length>=50?leagueBaselineRows:globalHistory.filter(m=>m.date<kickoff).slice(0,2000);
 const baselineComparable=Boolean(homeLeagueId&&awayLeagueId&&baselineRows.length>=200);
 const crossLeagueBaseline=Boolean(homeLeagueId&&awayLeagueId&&homeLeagueId!==awayLeagueId);
 if(!homeId||!awayId)return {kickoff,homeId,awayId,home:null,away:null,history,baselineRows,homeLeagueId,awayLeagueId,baselineComparable,crossLeagueBaseline,homeName:fixture.home_team,awayName:fixture.away_team};
 const home=profile(homeId,"home",history,kickoff),away=profile(awayId,"away",history,kickoff);
 return {kickoff,homeId,awayId,home,away,history,baselineRows,homeLeagueId,awayLeagueId,baselineComparable,crossLeagueBaseline,homeName:fixture.home_team,awayName:fixture.away_team};
}
function makeGoalModel(ctx:any){
 if(!ctx.home||!ctx.away)return null;
 const home=ctx.home as Profile,away=ctx.away as Profile;
 const homeLambda=Math.max(.15,Math.min(4.5,(home.gf+away.ga)/2));
 const awayLambda=Math.max(.15,Math.min(4.5,(away.gf+home.ga)/2));
 if(home.htFor===null||home.htAgainst===null||away.htFor===null||away.htAgainst===null||home.shFor===null||home.shAgainst===null||away.shFor===null||away.shAgainst===null)return {
  homeLambda,awayLambda,htHome:null,htAway:null,shHome:null,shAway:null,home,away,ft:matrix(poisson(homeLambda),poisson(awayLambda)),ht:null,sh:null,sample:Math.min(home.sample,away.sample)
 };
 const htHome=Math.max(.05,Math.min(3,(home.htFor+away.htAgainst)/2));
 const htAway=Math.max(.05,Math.min(3,(away.htFor+home.htAgainst)/2));
 const shHome=Math.max(.05,Math.min(3,(home.shFor+away.shAgainst)/2));
 const shAway=Math.max(.05,Math.min(3,(away.shFor+home.shAgainst)/2));
 return {homeLambda,awayLambda,htHome,htAway,shHome,shAway,home,away,
  ft:matrix(poisson(homeLambda),poisson(awayLambda)),
  ht:matrix(poisson(htHome),poisson(htAway)),
  sh:matrix(poisson(shHome),poisson(shAway)),
  sample:Math.min(home.sample,away.sample)};
}
function probabilityFor(selection:any,ctx:any,model:any):{p:number;sample:number;validationSample?:number}|null{
 const id=selection.marketId,sel=String(selection.selectionId).toLowerCase(),line=n(selection.line),threshold=n(selection.threshold);
 if(selection.period==="unknown"&&!["any-half-draw","match-score","first-half-score","first-half-match-score"].includes(id))return null;
 const baseline=baselineProbability(selection,ctx);
 if(id==="match-result"&&baseline&&model){
  const rows=model.ft as {h:number;a:number;p:number}[];
  const modelP=rows.reduce((v,r)=>v+(resultOf(r.h,r.a)===sel.toUpperCase()?r.p:0),0);
  return {p:.7*modelP+.3*baseline.p,sample:Math.min(model.sample,baseline.sample),validationSample:321};
 }
 const baselineOnly=new Set(["match-result","double-chance","first-half-result","both-teams-to-score","first-half-btts","second-half-btts","both-halves-btts","first-second-half-btts-combination","match-result-and-btts","first-half-result-and-btts","match-result-and-total-goals","first-half-result-and-total-goals","total-goals-over-under-and-btts","total-goals-over-under","first-half-goals-over-under","home-team-first-half-goals-over-under","away-team-first-half-goals-over-under","home-team-scores-both-halves","away-team-scores-both-halves","total-goals-range","home-full_time-clean-sheet","away-full_time-clean-sheet","which-team-scores","any-team-goals-threshold","both-teams-goals-threshold","half-time-full-time"]);
 if(baseline&&baseline.sample>=50&&baselineOnly.has(id)){
  const validationSample=validationSampleFor(selection);
  return {...baseline,...(validationSample!==null?{validationSample}:{})};
 }
 if(!model)return null;
 const ft=model.ft as {h:number;a:number;p:number}[],ht=model.ht as any[]|null,sh=model.sh as any[]|null;
 const sum=(rows:any[],fn:(r:any)=>boolean)=>rows.reduce((v,r)=>v+(fn(r)?r.p:0),0);
 const binary=(p:number)=>sel==="yes"||sel==="var"||sel==="evet"?p:sel==="no"||sel==="yok"||sel==="hayir"?1-p:null;
 const goalTotal=(rows:any[],ln:number|undefined,side:string)=>{
  if(ln===undefined)return null;const over=sum(rows,r=>r.h+r.a>ln),under=1-over;
  return side==="over"?over:side==="under"?under:null;
 };
 const halfResult=(rows:any[],outcome:string)=>sum(rows,r=>resultOf(r.h,r.a)===outcome);
 const pHomeScore=1-Math.exp(-model.homeLambda),pAwayScore=1-Math.exp(-model.awayLambda);
 const pBtts=pHomeScore*pAwayScore;
 if(id==="match-result"||id==="first-half-result"||id==="second-half-result"){
  const rows=id==="match-result"?ft:id==="first-half-result"?ht:sh;if(!rows)return null;
  const p=halfResult(rows,sel.toUpperCase());return {p,sample:model.sample};
 }
 if(id==="handicap-match-result"){
  if(line===null)return null;
  const p=sum(ft,r=>resultOf(r.h+line,r.a)===sel.toUpperCase());
  return {p,sample:model.sample};
 }
 if(id==="match-result-and-total-goals"){
  if(line===null)return null;
  const [outcome,side]=sel.split("-");
  if(!["1","x","2"].includes(outcome)||!["under","over"].includes(side))return null;
  const p=sum(ft,r=>resultOf(r.h,r.a)===outcome.toUpperCase()&&(side==="over"?r.h+r.a>line:r.h+r.a<=line));
  return {p,sample:model.sample};
 }
 if(id==="any-half-draw"){
  if(!ht||!sh)return null;
  const first=halfResult(ht,"X"),second=halfResult(sh,"X");
  const v=binary(1-(1-first)*(1-second));return v===null?null:{p:v,sample:model.sample};
 }
 if(id==="winning-margin"){
  const p=sel==="x"?sum(ft,r=>r.h===r.a):
   sel==="home-1"?sum(ft,r=>r.h-r.a===1):
   sel==="home-2"?sum(ft,r=>r.h-r.a===2):
   sel==="home-3-plus"?sum(ft,r=>r.h-r.a>=3):
   sel==="away-1"?sum(ft,r=>r.a-r.h===1):
   sel==="away-2"?sum(ft,r=>r.a-r.h===2):
   sel==="away-3-plus"?sum(ft,r=>r.a-r.h>=3):NaN;
  return Number.isFinite(p)?{p,sample:model.sample}:null;
 }
 if(id==="total-goals-odd-even"||id==="first-half-score-odd-even"){
  const totalLambda=id==="total-goals-odd-even"?model.homeLambda+model.awayLambda:(model.htHome??0)+(model.htAway??0);
  if(totalLambda<=0)return null;
  const even=(1+Math.exp(-2*totalLambda))/2;
  const p=sel==="even"?even:sel==="odd"?1-even:NaN;
  return Number.isFinite(p)?{p,sample:model.sample}:null;
 }
 if(id==="double-chance"||id==="first-half-double-chance"||id==="second-half-double-chance"){
  const rows=id==="double-chance"?ft:id==="first-half-double-chance"?ht:sh;if(!rows)return null;
  const p=sel==="1x"?halfResult(rows,"1")+halfResult(rows,"X"):sel==="x2"?halfResult(rows,"X")+halfResult(rows,"2"):sel==="12"?halfResult(rows,"1")+halfResult(rows,"2"):NaN;
  return Number.isFinite(p)?{p,sample:model.sample}:null;
 }
 if(id==="half-time-full-time"){
  if(!ht||!sh)return null;
  const m=String(selection.selectionLabelTr).match(/(1|X|2|0)\s*[/–-]\s*(1|X|2|0)/i);
  if(!m)return null;
  const outcome=(value:string)=>value.toUpperCase()==="0"?"X":value.toUpperCase();
  const first=outcome(m[1]),full=outcome(m[2]);
  const p=(ht as any[]).reduce((total,h)=>total+((sh as any[]).reduce((v,s)=>v+(resultOf(h.h+s.h,h.a+s.a)===full?h.p*s.p:0),0)*(resultOf(h.h,h.a)===first?1:0)),0);
  return {p,sample:model.sample};
 }
 if(id==="both-teams-to-score"||id==="first-half-btts"||id==="second-half-btts"||id==="both-halves-btts"){
  if(id==="both-halves-btts"){
   if(!ht||!sh)return null;
   const first=sum(ht,r=>r.h>0&&r.a>0),second=sum(sh,r=>r.h>0&&r.a>0);
   const p=first*second,v=binary(p);return v===null?null:{p:v,sample:model.sample};
  }
  const rows=id==="both-teams-to-score"?ft:id==="first-half-btts"?ht:sh;
  if(!rows)return null;
  const p=sum(rows,r=>r.h>0&&r.a>0),v=binary(p);return v===null?null:{p:v,sample:model.sample};
 }
 if(id==="first-half-result-and-btts"||id==="match-result-and-btts"){
  const rows=id==="first-half-result-and-btts"?ht:ft;if(!rows)return null;
  const [outcome,yesNo]=sel.split("-");if(!["1","x","2"].includes(outcome)||!["yes","no"].includes(yesNo))return null;
  const result=halfResult(rows,outcome.toUpperCase());
  const both=sum(rows,r=>resultOf(r.h,r.a)===outcome.toUpperCase()&&r.h>0&&r.a>0);
  return {p:yesNo==="yes"?both:Math.max(0,result-both),sample:model.sample};
 }
 if(id==="first-half-result-and-total-goals"||id==="match-result-and-total-goals"){
  const rows=id==="first-half-result-and-total-goals"?ht:ft;
  if(!rows||line===null)return null;
  const [outcome,side]=sel.split("-");if(!["1","x","2"].includes(outcome)||!["under","over"].includes(side))return null;
  const p=sum(rows,r=>resultOf(r.h,r.a)===outcome.toUpperCase()&&(side==="over"?r.h+r.a>line:r.h+r.a<=line));
  return {p,sample:model.sample};
 }
 if(id==="draw-no-bet"){
  const home=sum(ft,r=>resultOf(r.h,r.a)==="1"),away=sum(ft,r=>resultOf(r.h,r.a)==="2"),decisive=home+away;
  return decisive>0?{p:sel==="1"?home/decisive:sel==="2"?away/decisive:NaN,sample:model.sample}:null;
 }
 if(id==="any-half-draw"){
  if(!ht||!sh)return null;
  const first=sum(ht,r=>r.h===r.a),second=sum(sh,r=>r.h===r.a);
  const p=1-(1-first)*(1-second);
  return {p:sel==="no"?1-p:p,sample:model.sample};
 }
 if(id==="home-team-win-to-nil"||id==="away-team-win-to-nil"){
  const homeSide=id.startsWith("home-");
  const p=sum(ft,r=>homeSide?(r.h>r.a&&r.a===0):(r.a>r.h&&r.h===0));
  const v=sel==="yes"?p:sel==="no"?1-p:null;
  return v===null?null:{p:v,sample:model.sample};
 }
 if(id==="winning-margin"){
  const p=sum(ft,r=>sel==="X"?r.h===r.a:
   sel==="home-1"?r.h-r.a===1:sel==="home-2"?r.h-r.a===2:sel==="home-3-plus"?r.h-r.a>=3:
   sel==="away-1"?r.a-r.h===1:sel==="away-2"?r.a-r.h===2:sel==="away-3-plus"?r.a-r.h>=3:false);
  return {p,sample:model.sample};
 }
 if(["total-goals-odd-even","first-half-score-odd-even","second-half-goals-odd-even","home-team-goals-odd-even","away-team-goals-odd-even"].includes(id)){
  const rows=id==="total-goals-odd-even"?ft:id==="first-half-score-odd-even"?ht:id==="second-half-goals-odd-even"?sh:ft;
  if(!rows)return null;
  const homeOnly=id==="home-team-goals-odd-even",awayOnly=id==="away-team-goals-odd-even";
  const odd=sum(rows,r=>((homeOnly?r.h:awayOnly?r.a:r.h+r.a)%2)===1);
  return {p:sel==="odd"?odd:sel==="even"?1-odd:NaN,sample:model.sample};
 }
 if(id==="total-goals-over-under-and-btts"){
  if(line===null)return null;
  const [side,yesNo]=sel.split("-");if(!["under","over"].includes(side)||!["yes","no"].includes(yesNo))return null;
  const p=sum(ft,r=>(side==="over"?r.h+r.a>line:r.h+r.a<=line)&&(yesNo==="yes"?(r.h>0&&r.a>0):!(r.h>0&&r.a>0)));
  return {p,sample:model.sample};
 }
 if(id==="first-second-half-btts-combination"){
  if(!ht||!sh)return null;
  const p1=sum(ht,r=>r.h>0&&r.a>0),p2=sum(sh,r=>r.h>0&&r.a>0);
  const ps:Record<string,number>={"yes-yes":p1*p2,"yes-no":p1*(1-p2),"no-yes":(1-p1)*p2,"no-no":(1-p1)*(1-p2)};
  return ps[sel]===undefined?null:{p:ps[sel],sample:model.sample};
 }
 if(id==="total-goals-over-under"||id==="first-half-goals-over-under"||id==="second-half-goals-over-under"){
  const rows=id==="total-goals-over-under"?ft:id==="first-half-goals-over-under"?ht:sh;if(!rows||line===null)return null;
  const p=sum(rows,r=>r.h+r.a>line);return {p:sel==="over"?p:sel==="under"?1-p:NaN,sample:model.sample};
 }
 if(id==="home-team-total-goals-over-under"||id==="away-team-total-goals-over-under"){
  if(line===null)return null;const homeSide=id.startsWith("home-");
  const p=sum(ft,r=>(homeSide?r.h:r.a)>line);return {p:sel==="over"?p:sel==="under"?1-p:NaN,sample:model.sample};
 }
 if(id==="home-team-first-half-goals-over-under"||id==="away-team-first-half-goals-over-under"){
  if(!ht||line===null)return null;
  const homeSide=id.startsWith("home-");
  const p=sum(ht,r=>(homeSide?r.h:r.a)>line);return {p:sel==="over"?p:sel==="under"?1-p:NaN,sample:model.sample};
 }
 if(id==="home-team-scores-both-halves"||id==="away-team-scores-both-halves"){
  if(!ht||!sh)return null;const homeSide=id.startsWith("home-");
  const p1=sum(ht,r=>(homeSide?r.h:r.a)>0),p2=sum(sh,r=>(homeSide?r.h:r.a)>0),p=p1*p2,v=binary(p);
  return v===null?null:{p:v,sample:model.sample};
 }
 if(id==="home-team-wins-both-halves"||id==="away-team-wins-both-halves"){
  if(!ht||!sh)return null;const outcome=id.startsWith("home-")?"1":"2";
  const p=sum(ht,r=>resultOf(r.h,r.a)===outcome)*sum(sh,r=>resultOf(r.h,r.a)===outcome);
  const v=binary(p);return v===null?null:{p:v,sample:model.sample};
 }
 if(id==="home-team-wins-a-half"||id==="away-team-wins-a-half"){
  if(!ht||!sh)return null;const outcome=id.startsWith("home-")?"1":"2";
  const p=1-(1-sum(ht,r=>resultOf(r.h,r.a)===outcome))*(1-sum(sh,r=>resultOf(r.h,r.a)===outcome));
  const v=binary(p);return v===null?null:{p:v,sample:model.sample};
 }
 if(id==="most-goals-half"||id==="home-team-most-goals-half"||id==="away-team-most-goals-half"){
  if(!ht||!sh)return null;
  const homeOnly=id==="home-team-most-goals-half",awayOnly=id==="away-team-most-goals-half";
  const val=(r:any)=>homeOnly?r.h:awayOnly?r.a:r.h+r.a;
  let first=0,equal=0,second=0;
  for(const h of ht)for(const x of sh){const a=val(h),b=val(x),p=h.p*x.p;if(a>b)first+=p;else if(a===b)equal+=p;else second+=p;}
  const p=sel==="first_half"?first:sel==="equal"?equal:sel==="second_half"?second:NaN;
  return Number.isFinite(p)?{p,sample:model.sample}:null;
 }
 if(id==="both-halves-over"||id==="both-halves-under"){
  if(!ht||!sh||!selection.halfLines)return null;
  const firstLine=selection.halfLines.firstHalf,secondLine=selection.halfLines.secondHalf;
  const p1=sum(ht,r=>id==="both-halves-over"?r.h+r.a>firstLine:r.h+r.a<=firstLine);
  const p2=sum(sh,r=>id==="both-halves-over"?r.h+r.a>secondLine:r.h+r.a<=secondLine);
  const p=p1*p2,v=binary(p);return v===null?null:{p:v,sample:model.sample};
 }
 if(id==="total-goals-range"){
  const p=sum(ft,r=>sel==="0-1"?r.h+r.a<=1:sel==="2-3"?r.h+r.a>=2&&r.h+r.a<=3:sel==="4-5"?r.h+r.a>=4&&r.h+r.a<=5:sel==="6-plus"?r.h+r.a>=6:false);
  return {p,sample:model.sample};
 }
 if(id==="home-full_time-clean-sheet"||id==="away-full_time-clean-sheet"||id==="home-full_time-to-score"||id==="away-full_time-to-score"||
    id==="home-first_half-to-score"||id==="away-first_half-to-score"||id==="home-first_half-clean-sheet"||id==="away-first_half-clean-sheet"||
    id==="home-second_half-to-score"||id==="away-second_half-to-score"||id==="home-second_half-clean-sheet"||id==="away-second_half-clean-sheet"){
  const homeSide=id.startsWith("home-"),isClean=id.includes("clean-sheet");
  const rows=id.includes("first_half")?ht:id.includes("second_half")?sh:ft;if(!rows)return null;
  const p=sum(rows,r=>isClean?(homeSide?r.a===0:r.h===0):(homeSide?r.h>0:r.a>0)),v=binary(p);
  return v===null?null:{p:v,sample:model.sample};
 }
 if(id==="match-score"||id==="first-half-score"){
  const rows=id==="match-score"?ft:ht;if(!rows)return null;
  if(selection.selectionId==="score"&&String(selection.selectionLabelTr??"").toLocaleLowerCase("tr-TR").includes("diğer")&&Array.isArray(selection.excludedScorelines)){
   const known=new Set(selection.excludedScorelines as string[]);
   return {p:sum(rows,r=>!known.has(r.h+":"+r.a)),sample:model.sample};
  }
  const score=selection.scoreline??selection.selectionLabelTr;
  const m=String(score).match(/(\d{1,2})\s*[:：-]\s*(\d{1,2})/);if(!m)return null;
  const h=Number(m[1]),a=Number(m[2]);
  return {p:sum(rows,r=>r.h===h&&r.a===a),sample:model.sample};
 }
 if(id==="first-half-match-score"){
  if(!ht||!sh)return null;
  const label=String(selection.scoreline??selection.selectionLabelTr??"").trim();
  if(/^4\+\s*\/\s*4\+$/i.test(label)){
   const p=sum(ht,r=>r.h+r.a>=4);return {p,sample:model.sample};
  }
  const plus=label.match(/^(\d+):(\d+)\s*\/\s*4\+$/);
  if(plus){
   const h1=Number(plus[1]),a1=Number(plus[2]);
   const p1=sum(ht,r=>r.h===h1&&r.a===a1);
   const remaining=Math.max(0,4-h1-a1);
   const p2=sum(sh,r=>r.h+r.a>=remaining);
   return {p:p1*p2,sample:model.sample};
  }
  const exact=label.match(/^(\d+):(\d+)\s*\/\s*(\d+):(\d+)$/);
  if(!exact)return null;
  const [h1,a1,hf,af]=exact.slice(1).map(Number);
  if(hf<h1||af<a1)return {p:0,sample:model.sample};
  const p1=sum(ht,r=>r.h===h1&&r.a===a1);
  const p2=sum(sh,r=>r.h===hf-h1&&r.a===af-a1);
  return {p:p1*p2,sample:model.sample};
 }
 if(id==="comeback-win"){
  if(!ht||!sh)return null;
  let comeback=0;
  for(const first of ht)for(const second of sh){
   const homeBehind=first.h<first.a&&first.h+second.h>first.a+second.a;
   const awayBehind=first.a<first.h&&first.a+second.a>first.h+second.h;
   if(homeBehind||awayBehind)comeback+=first.p*second.p;
  }
  const v=binary(comeback);return v===null?null:{p:v,sample:model.sample};
 }
 if(id==="woodwork-count-threshold"||id==="team-woodwork-count-threshold"){
  if(!ctx.home||!ctx.away)return null;
  const homeWood=statMean(ctx.home,"woodwork"),awayWood=statMean(ctx.away,"woodwork");
  if(!homeWood||!awayWood)return null;
  const threshold=n(selection.threshold)??1;
  let lambda=homeWood.mean+awayWood.mean,sample=Math.min(homeWood.sample,awayWood.sample);
  if(selection.teamName){
   const key=teamKey(selection.teamName);
   if(key===teamKey(ctx.homeName??"")){lambda=homeWood.mean;sample=homeWood.sample;}
   else if(key===teamKey(ctx.awayName??"")){lambda=awayWood.mean;sample=awayWood.sample;}
   else return null;
  }
  const p=sumWhere(poisson(lambda,20),k=>k>=threshold);
  return {p,sample};
 }

 if(id==="first-goal-team"){
  const total=model.homeLambda+model.awayLambda,any=1-Math.exp(-total);
  const pHome=any*model.homeLambda/total,pAway=any*model.awayLambda/total,pNone=1-any;
  const p=sel==="1"?pHome:sel==="2"?pAway:sel==="none"||sel==="0"||sel==="no-goal"?pNone:NaN;
  return Number.isFinite(p)?{p,sample:model.sample}:null;
 }
 if(id==="which-team-scores"){
  const pBoth=pBtts,pOnlyHome=pHomeScore*(1-pAwayScore),pOnlyAway=pAwayScore*(1-pHomeScore),pNone=(1-pHomeScore)*(1-pAwayScore);
  const label=String(selection.selectionLabelTr).toLocaleLowerCase("tr-TR");
  const p=label.includes("yalnız 1")?pOnlyHome:label.includes("yalnız 2")?pOnlyAway:label.includes("her ikisi")?pBoth:label.includes("hiçbiri")?pNone:NaN;
  return Number.isFinite(p)?{p,sample:model.sample}:null;
 }
 if(id==="any-team-goals-threshold"||id==="both-teams-goals-threshold"){
  const t=threshold??line;if(t===null)return null;
  const ph=sum(poisson(model.homeLambda),k=>k>=t),pa=sum(poisson(model.awayLambda),k=>k>=t);
  const p=id==="any-team-goals-threshold"?1-(1-ph)*(1-pa):ph*pa;
  return {p,sample:model.sample};
 }
 return null;
}
function statMetricForMarket(id:string):string|null{
 if(id==="red-card-occurs")return "red_cards";
 if(id.includes("card-points"))return "card_points";
 if(id.includes("corner"))return "corners";
 if(id.includes("card"))return "cards";
 if(id.includes("shot"))return id.includes("target")?"shots_on_target":"shots";
 if(id.includes("foul"))return "fouls";
 if(id.includes("offside"))return "offsides";
 if(id.includes("possession"))return "possession";
 if(id.includes("throw-in"))return "throw_ins";
 if(id.includes("goal-kick"))return "goal_kicks";
 if(id.includes("tackle"))return "tackles";
 if(id.includes("interception"))return "interceptions";
 if(id.includes("save"))return "saves";
 return null;
}
function statValuesForSide(ctx:any,side:"home"|"away",metric:string,period?:string):number[]{
 const team=side==="home"?ctx.home:ctx.away;
 const teamValues=team?statValues(team,metric,period):[];
 if(teamValues.length>=3)return teamValues;
 const rows=Array.isArray(ctx.baselineRows)?ctx.baselineRows as ArchiveMatch[]:[];
 return rows.map(m=>statValue(m,side==="home"?m.homeId:m.awayId,metric,period)).filter((v):v is number=>v!==null&&v>=0);
}
function statProbability(selection:any,ctx:any,metric:string):{p:number;sample:number}|null{
 const id=selection.marketId;
 if(id.includes("time-window")||id.endsWith("-time"))return null;
 const period=id.includes("first-half")?"first_half":id.includes("second-half")?"second_half":undefined;
 if(metric==="possession"){
  const threshold=n(selection.threshold)??n(selection.line);
  if(threshold===null||!selection.teamName)return null;
  const side=teamKey(selection.teamName)===teamKey(ctx.homeName??"")?"home":
    teamKey(selection.teamName)===teamKey(ctx.awayName??"")?"away":null;
  if(!side)return null;
  const values=statValuesForSide(ctx,side,"possession",period);
  if(values.length<3)return null;
  return {p:values.filter(v=>v>=threshold).length/values.length,sample:values.length};
 }
 const homeValues=statValuesForSide(ctx,"home",metric,period),awayValues=statValuesForSide(ctx,"away",metric,period);
 const minimumTeamSamples=ctx.home&&ctx.away?3:10;
 if(homeValues.length<minimumTeamSamples||awayValues.length<minimumTeamSamples)return null;
 const homeStat={mean:avg(homeValues)!,sample:homeValues.length},awayStat={mean:avg(awayValues)!,sample:awayValues.length};
 const teamName=selection.teamName?teamKey(selection.teamName):"";
 let sample=Math.min(homeStat.sample,awayStat.sample);
 let lambda=homeStat.mean+awayStat.mean;
 if(id.startsWith("home-team-")){lambda=homeStat.mean;sample=homeStat.sample;}
 if(id.startsWith("away-team-")){lambda=awayStat.mean;sample=awayStat.sample;}
 if(selection.teamName){
  if(teamName==="toplam"){lambda=homeStat.mean+awayStat.mean;sample=Math.min(homeStat.sample,awayStat.sample);}
  else if(teamName===teamKey(ctx.homeName??"")){lambda=homeStat.mean;sample=homeStat.sample;}
  else if(teamName===teamKey(ctx.awayName??"")){lambda=awayStat.mean;sample=awayStat.sample;}
  else return null;
 }
 const dist=poisson(lambda,40),line=n(selection.line),threshold=n(selection.threshold);
 if(id==="team-most-card-points"){
  const homeDist=poisson(homeStat.mean,40),awayDist=poisson(awayStat.mean,40);
  let home=0,draw=0,away=0;
  for(let h=0;h<homeDist.length;h++)for(let a=0;a<awayDist.length;a++){
   const p=homeDist[h]*awayDist[a];if(h>a)home+=p;else if(h===a)draw+=p;else away+=p;
  }
  const p=selection.selectionId==="1"?home:selection.selectionId==="X"?draw:selection.selectionId==="2"?away:NaN;
  return Number.isFinite(p)?{p,sample}:null;
 }
 if(id==="nesine-two-way-corner-handicap"||id==="nesine-first-half-two-way-corner-handicap"){
  if(line===null)return null;
  const homeDist=poisson(homeStat.mean,40),awayDist=poisson(awayStat.mean,40);
  let home=0,away=0;
  for(let h=0;h<homeDist.length;h++)for(let a=0;a<awayDist.length;a++){
   const p=homeDist[h]*awayDist[a];
   if(h+line>a)home+=p;else if(h+line<a)away+=p;
  }
  const p=selection.selectionId==="1"?home:selection.selectionId==="2"?away:NaN;
  return Number.isFinite(p)?{p,sample}:null;
 }
 if(selection.selectionId==="at-least"&&threshold!==null)return {p:sumWhere(dist,k=>k>=threshold),sample};
 if(line!==null&&(selection.selectionId==="over"||selection.selectionId==="under")){
  const over=sumWhere(dist,k=>k>line);return {p:selection.selectionId==="over"?over:1-over,sample};
 }
 if(id==="red-card-occurs"){
  const p=1-Math.exp(-lambda);return {p:selection.selectionId==="yes"?p:1-p,sample};
 }
 if(id==="total-corners-range"||id==="first-half-corners-range"){
  const p=sumWhere(dist,k=>selection.selectionId==="0-4"?k<=4:selection.selectionId==="5-6"?k>=5&&k<=6:selection.selectionId==="7-plus"?k>=7:false);
  return {p,sample};
 }
 if(id==="corner-odd-even"||id==="first-half-score-odd-even"||id==="total-goals-odd-even"){
  const pEven=(1+Math.exp(-2*lambda))/2;
  const p=selection.selectionId==="even"?pEven:selection.selectionId==="odd"?1-pEven:NaN;
  return Number.isFinite(p)?{p,sample}:null;
 }
 if(id==="most-corners-team"||id==="first-half-most-corners-team"){
  const homeDist=poisson(homeStat.mean,40),awayDist=poisson(awayStat.mean,40);
  let p1=0,px=0,p2=0;
  for(let h=0;h<homeDist.length;h++)for(let a=0;a<awayDist.length;a++){
   const p=homeDist[h]*awayDist[a];if(h>a)p1+=p;else if(h===a)px+=p;else p2+=p;
  }
  const p=selection.selectionId==="1"?p1:selection.selectionId==="X"?px:selection.selectionId==="2"?p2:NaN;
  return Number.isFinite(p)?{p,sample}:null;
 }
 if(id==="both-teams-corners-each-half-threshold"&&threshold!==null){
  const h1=statValuesForSide(ctx,"home","corners","first_half"),a1=statValuesForSide(ctx,"away","corners","first_half");
  const h2=statValuesForSide(ctx,"home","corners","second_half"),a2=statValuesForSide(ctx,"away","corners","second_half");
  if([h1,a1,h2,a2].some(values=>values.length<minimumTeamSamples))return null;
  const series=[h1,a1,h2,a2].map(values=>({mean:avg(values)!,sample:values.length}));
  const p=series.reduce((v,x)=>v*sumWhere(poisson(x.mean,30),k=>k>=threshold),1);
  return {p,sample:Math.min(...series.map(x=>x.sample))};
 }
 return null;
}
function botFor(market:any):string|null{
 const family=market?.family;if(family==="player_stats"||String(market?.id??"").startsWith("player-"))return null;
 if(["corners","cards","offsides","shots","throw_ins","fouls","passes","possession","team_stats"].includes(family)||String(market?.id??"").startsWith("corner-"))return "match-statistics";
 if(["team_goals","first_last_goal","match_events","live_match"].includes(family))return "team-performance";
 return "goals-and-result";
}
function forecastReason(selection:any,ctx:any,model:any){
 if(!ctx.home||!ctx.away)return "Takım geçmişi eşleştirilemedi";
 if(!model)return "Yeterli geçmiş maç yok";
 if(selection.period==="unknown"&&selection.marketId.includes("both-halves"))return "İki yarının ayrı çizgileri bültende bulunamadı";
 if(selection.period==="unknown")return "Marketin maç süresi doğrulanamadı";
 if(selection.marketId.includes("first-half")||selection.marketId.includes("second-half")||selection.marketId.includes("both-halves")||selection.marketId.includes("half")){
  if(!model.ht||!model.sh)return "İlk/ikinci yarı geçmiş verisi yetersiz";
 }
 return "Bu market için tahmin modeli henüz tamamlanmadı";
}
Deno.serve(async (req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return new Response(JSON.stringify({error:"POST required"}),{status:405,headers:cors});
 try{
  const body=await req.json();let snapshotId=String(body.snapshotId??"");const sourceEventId=String(body.sourceEventId??"");
  if(!snapshotId||!sourceEventId)return new Response(JSON.stringify({error:"snapshotId and sourceEventId required"}),{status:400,headers:cors});
  let {data:snapshot,error:snapshotError}=await db.from("nesine_bulletin_snapshots").select("id,status,captured_at").eq("id",snapshotId).eq("status","complete").maybeSingle();
  if(snapshotError)throw new Error("Could not validate the supplied bulletin snapshot: "+snapshotError.message);
  if(!snapshot){
   const {data:latestSnapshot,error:latestSnapshotError}=await db.from("nesine_bulletin_snapshots").select("id,status,captured_at").eq("status","complete").order("captured_at",{ascending:false}).limit(1).maybeSingle();
   if(latestSnapshotError||!latestSnapshot)return new Response(JSON.stringify({error:"No completed bulletin snapshot is available"}),{status:404,headers:cors});
   snapshot=latestSnapshot;snapshotId=String(latestSnapshot.id);
  }
  const {data:fixture,error:fixtureError}=await db.from("nesine_fixtures").select("snapshot_id,source_event_id,fixture_date,kickoff,home_team,away_team,league_name").eq("snapshot_id",snapshotId).eq("source_event_id",sourceEventId).maybeSingle();
  if(fixtureError||!fixture)return new Response(JSON.stringify({error:"Fixture not found in supplied snapshot"}),{status:404,headers:cors});
  const [{data:markets,error:marketError},{data:quotes,error:quoteError}]=await Promise.all([
   db.from("nesine_markets").select("market_index,market_name,market_display_name,line,raw_sov,raw_sov2,raw_sov3,period,category").eq("snapshot_id",snapshotId).eq("source_event_id",sourceEventId),
   db.from("nesine_selections").select("market_index,selection_index,source_selection_id,selection_name,decimal_odds,odds_availability").eq("snapshot_id",snapshotId).eq("source_event_id",sourceEventId).range(0,4999)
  ]);
  if(marketError||quoteError)throw new Error("Could not load the Nesine market selections");
  const openQuotes=(quotes??[]).filter((q:any)=>q.odds_availability==="open"&&n(q.decimal_odds)!==null&&n(q.decimal_odds)!>1);
  const quoteGroups=new Map<number,any[]>();
  for(const q of quotes??[]){const group=quoteGroups.get(q.market_index)??[];group.push(q);quoteGroups.set(q.market_index,group);}
  const impliedProbability=(quote:any):number|null=>{
   const group=quoteGroups.get(quote.market_index)??[];
   if(group.length<2||group.some((q:any)=>q.odds_availability!=="open"||n(q.decimal_odds)===null||n(q.decimal_odds)!<=1))return null;
   const market=marketsByIndex.get(quote.market_index);
   const marketName=String(market?.market_name??market?.market_display_name??"").toLocaleLowerCase("tr-TR");
   const isOverlappingDoubleChance=marketName.includes("çifte şans")||marketName.includes("double chance");
   const inverseOdds=1/n(quote.decimal_odds)!;
   if(isOverlappingDoubleChance)return inverseOdds;
   const inv=group.map((q:any)=>1/n(q.decimal_odds)!);const total=inv.reduce((a:number,b:number)=>a+b,0);
   return total>0?inverseOdds/total:null;
  };
  const {data:archiveRows,error:archiveError}=await db.rpc("tahminsel_match_history_v2",{p_snapshot_id:snapshotId,p_source_event_id:sourceEventId});
  if(archiveError)throw new Error("Historical team archive read failed: "+archiveError.message);
  const toArchive=(rows:any[]):ArchiveMatch[]=>(rows??[]).flatMap((row:any)=>{
   const id=String(row.source_event_id??"");
   const date=Date.parse(row.event_date??"");
   const hg=n(row.home_score),ag=n(row.away_score),homeId=String(row.home_team_id??""),awayId=String(row.away_team_id??"");
   if(!id||!Number.isFinite(date)||hg===null||ag===null||!homeId||!awayId||!row.home_team||!row.away_team)return [];
   return [{id,leagueId:String(row.league_id??""),date,homeName:String(row.home_team),awayName:String(row.away_team),homeId,awayId,homeGoals:hg,awayGoals:ag,homeHt:n(row.home_score_ht),awayHt:n(row.away_score_ht),stats:row.stats??null}];
  });
  const archive=toArchive(archiveRows??[]);
  const kickoffMs=Date.parse(fixture.fixture_date.split(".").reverse().join("-")+"T"+fixture.kickoff+":00+03:00");
  let directHistory:ArchiveMatch[]=[];
  if(Number.isFinite(kickoffMs)){
   const historyColumns="source_event_id,league_id,fetched_at,home_team,away_team,home_team_id,away_team_id,event_date,home_score,away_score,home_score_ht,away_score_ht,stats";
   const beforeKickoff=new Date(kickoffMs).toISOString();
   const [homeHistoryResult,awayHistoryResult]=await Promise.all([
    db.from("tahminsel_match_history_index").select(historyColumns)
     .eq("source_id","bsd").lt("event_date",beforeKickoff)
     .or(buildTeamHistoryNameFilter(fixture.home_team,""))
     .order("event_date",{ascending:false}).limit(200),
    db.from("tahminsel_match_history_index").select(historyColumns)
     .eq("source_id","bsd").lt("event_date",beforeKickoff)
     .or(buildTeamHistoryNameFilter(fixture.away_team,""))
     .order("event_date",{ascending:false}).limit(200)
   ]);
   if(homeHistoryResult.error)throw new Error("Home team history lookup failed: "+homeHistoryResult.error.message);
   if(awayHistoryResult.error)throw new Error("Away team history lookup failed: "+awayHistoryResult.error.message);
   directHistory=toArchive([...(homeHistoryResult.data??[]),...(awayHistoryResult.data??[])]);
  }
  const teamHistory=mergeTeamHistoryRows(archive,directHistory);
  const preliminaryContext=buildContext(fixture,teamHistory,[]);
  const leagueIds=[...new Set([preliminaryContext.homeLeagueId,preliminaryContext.awayLeagueId].filter((v:string|null):v is string=>Boolean(v)).map(Number).filter((v:number)=>Number.isFinite(v)))];
  let leagueArchive:ArchiveMatch[]=[];
  if(leagueIds.length&&Number.isFinite(kickoffMs)){
   const {data:leagueRows,error:leagueError}=await db.rpc("tahminsel_league_history_v2",{
    p_league_ids:leagueIds,p_before:new Date(kickoffMs).toISOString(),p_limit_per_league:500
   });
   if(leagueError)throw new Error("Historical league baseline read failed: "+leagueError.message);
   leagueArchive=toArchive(leagueRows??[]);
  }
  let globalArchive:ArchiveMatch[]=[];
  if(leagueArchive.length<50&&Number.isFinite(kickoffMs)){
   const {data:globalRows,error:globalError}=await db.rpc("tahminsel_global_history",{
    p_before:new Date(kickoffMs).toISOString(),p_limit:2000
   });
   if(globalError)throw new Error("Global historical baseline read failed: "+globalError.message);
   globalArchive=toArchive(globalRows??[]);
  }
  const ctx=buildContext(fixture,teamHistory,leagueArchive,globalArchive);
  const model=makeGoalModel(ctx);
  const scoreMass=model?.ft.reduce((total,row)=>total+row.p,0)??0;
  const scorePredictions=model&&scoreMass>0?{
   status:"estimated",
   expectedGoals:{home:model.homeLambda,away:model.awayLambda},
   items:[...model.ft].sort((a,b)=>b.p-a.p).slice(0,8).map(row=>({
    scoreline:row.h+":"+row.a,
    probability:row.p/scoreMass,
    sampleSize:model.sample
   }))
  }:{status:"insufficient_data",expectedGoals:null,items:[]};
  const grouped:Record<string,any[]>={"goals-and-result":[],"match-statistics":[],"team-performance":[]};
  const counts={open:openQuotes.length,mapped:0,unmapped:0,excludedPlayers:0};
  const unmappedSamples:any[]=[];
  const marketsByIndex=new Map((markets??[]).map((m:any)=>[m.market_index,m]));
  const scorelinesByMarketIndex=new Map<number,string[]>();
  for(const quote of openQuotes){
   const scoreMarket:any=marketsByIndex.get(quote.market_index);
   const name=String(scoreMarket?.market_name??"");
   if(name!=="Maç Skoru"&&name!=="1. Yarı Skoru")continue;
   const match=String(quote.selection_name??"").match(/(\d{1,2})\s*[:：-]\s*(\d{1,2})/);
   if(!match)continue;
   const values=scorelinesByMarketIndex.get(Number(quote.market_index))??[];
   values.push(Number(match[1])+":"+Number(match[2]));
   scorelinesByMarketIndex.set(Number(quote.market_index),values);
  }
  const dedupe=new Set<string>();
  for(const quote of openQuotes){
   const market:any=marketsByIndex.get(quote.market_index);if(!market)continue;
   if(String(market.category??"").toLocaleUpperCase("tr-TR")==="OYUNCU"){counts.excludedPlayers++;continue;}
   const rawName=String(market.market_name??"").trim();
   const displayName=String(market.market_display_name??"").trim();
   const lineValue=rawName==="İlk Korner"?null:n(market.line);const line=lineValue!==null&&lineValue!==0?lineValue:undefined;
   const sov1=n(market.raw_sov),sov2=n(market.raw_sov2);
   const halfLines=sov1!==null&&sov2!==null&&[0.5,1.5,2.5,3.5].includes(sov1)&&[0.5,1.5,2.5,3.5].includes(sov2)?{firstHalf:sov1,secondHalf:sov2}:undefined;
   const rawSelectionName=String(quote.selection_name??"");
   const issueInput={bookmaker:"nesine" as const,rawSelectionName,...(line!==undefined?{line}:{}),...(halfLines?{halfLines}:{})};
   const candidates=new Set<string>();
   if(rawName)candidates.add(rawName);
   if(displayName)candidates.add(displayName);
   const lineText=line===undefined?"":String(line).replace(".",",");
   if(rawName&&lineText)candidates.add(rawName.replace("{{handicap}}",lineText));
   if(displayName.startsWith("Handikaplı Maç Sonucu ("))candidates.add("Handikaplı Maç Sonucu");
   if(displayName.startsWith("Korner Handikap ("))candidates.add("Korner Handikap");
   if(displayName.startsWith("1. Yarı Korner Handikap ("))candidates.add("1. Yarı Korner Handikap");
   if(displayName.endsWith(" Korner Alt/Üst")){
    if(displayName.startsWith("1. Yarı "))candidates.add("1. Yarı Korner Alt/Üst");
    else candidates.add("Korner Alt/Üst");
   }
   if(displayName.startsWith("Maç Sonucu ve ")&&displayName.endsWith(" Alt/Üst"))candidates.add("Maç Sonucu ve Alt/Üst");
   let issued:any={status:"unknown",reason:"No exact or verified dynamic source-specific mapping exists"};
   for(const candidate of candidates){
    issued=issueMeaningSelectionFromProductionSource({...issueInput,rawMarketName:candidate});
    if(issued.status==="matched")break;
   }
   if(issued.status!=="matched"&&line!==undefined){
    for(const candidate of candidates){
     const withoutLine=issueMeaningSelectionFromProductionSource({bookmaker:"nesine",rawMarketName:candidate,rawSelectionName,...(halfLines?{halfLines}:{})});
     if(withoutLine.status==="matched"){issued=withoutLine;break;}
    }
   }
   if(issued.status!=="matched"){
    counts.unmapped++;
    if(unmappedSamples.length<80)unmappedSamples.push({
     marketName:rawName,displayName,selectionName:rawSelectionName,
     ...(line!==undefined?{line}:{}),category:market.category??null,period:market.period??null,
     reason:issued.reason??issued.status
    });
    continue;
   }
   const selection:any=issued.selection;
   if((selection.marketId==="match-score"||selection.marketId==="first-half-score")&&selection.selectionId==="other"){
    selection.excludedScorelines=scorelinesByMarketIndex.get(Number(quote.market_index))??[];
   }
   const meta:any=catalog.get(selection.marketId);
   const goalLineMarkets=new Set(["total-goals-over-under","first-half-goals-over-under","match-result-and-total-goals","first-half-result-and-total-goals","total-goals-over-under-and-btts","home-team-total-goals-over-under","away-team-total-goals-over-under","home-team-first-half-goals-over-under","away-team-first-half-goals-over-under"]);
   if(line!==undefined&&goalLineMarkets.has(selection.marketId)&&![0.5,1.5,2.5,3.5].includes(line)){counts.unmapped++;continue;}
   const botId=botFor(meta);
   if(!botId){counts.excludedPlayers++;continue;}
   const identity=[selection.marketId,selection.selectionId,selection.line??"",selection.threshold??"",selection.teamName??"",selection.participantName??"",selection.scoreline??""].join("::");
   if(dedupe.has(identity))continue;dedupe.add(identity);counts.mapped++;
   let result:{p:number;sample:number}|null=null;
   if(botId==="match-statistics"){
    const metric=statMetricForMarket(selection.marketId);if(metric)result=statProbability(selection,ctx,metric);
   }else result=probabilityFor(selection,ctx,model);
   const minimumSample=botId==="match-statistics"||selection.marketId.includes("woodwork")?3:5;
   const enough=result&&Number.isFinite(result.p)&&result.p>=0&&result.p<=1&&result.sample>=minimumSample;
   const sampleSize=enough?result!.sample:Math.min(ctx.home?.sample??0,ctx.away?.sample??0);
   const calibrated=calibrationStatus(selection,model,ctx);
   const confidence=calibrated==="experimental"?"low":sampleSize>=150?"high":sampleSize>=80?"medium":"low";
   const implied=impliedProbability(quote);
   const edge=enough&&implied!==null?result!.p-implied:null;
   const validationSample=enough?(result as any).validationSample??null:null;
   const minimumValueEdge=ctx.crossLeagueBaseline ? 0.05 : 0.03;
   const decision=!enough?"veri_yetersiz":calibrated!=="experimental"&&sampleSize>=8&&validationSample!==null&&validationSample>=200&&edge!==null
    ?edge>=minimumValueEdge?"oyna":edge<=-.04?"uzak_dur":"takip":"takip";
   const item:any={
    marketId:selection.marketId,selectionId:selection.selectionId,marketLabel:selection.marketLabelTr,
    selectionLabel:selection.selectionLabelTr, ...(selection.line!==undefined?{line:selection.line}:{}),
    ...(selection.threshold!==undefined?{threshold:selection.threshold}:{}),
    ...(selection.teamName?{teamName:selection.teamName}:{}),
    status:enough?"estimated":"insufficient_data",
    ...(enough?{probability:Math.max(0,Math.min(1,result!.p))}:{}),
    ...(implied!==null?{impliedProbability:implied}:{}),...(edge!==null?{edge}:{}),
    ...(validationSample!==null?{validationSample}:{}),
    confidence:enough?confidence:"low",sampleSize,
    decision,calibrationStatus:calibrated,modelStatus:calibrated==="experimental"?"experimental":"backtested",
    rationale:enough?(calibrated==="experimental"?"Geçmiş maç verisinden hesaplanan ön tahmin; kalibrasyon sürüyor.":ctx.crossLeagueBaseline?"İki takımın ayrı lig geçmişlerinden birleştirilen, geriye dönük testli temel olasılık; daha yüksek değer eşiği uygulandı.":"Geriye dönük test edilmiş olasılık; oran karşılaştırması yapıldı.") : forecastReason(selection,ctx,model)
   };
   grouped[botId].push(item);
  }
  const botNames:Record<string,string>={"goals-and-result":"Gol ve Maç Sonucu Botu","match-statistics":"Maç İstatistikleri Botu","team-performance":"Takım Performansı Botu"};
  const bots=Object.entries(grouped).map(([id,forecasts])=>({
   id,name:botNames[id],summary:forecasts.length+" anlamlandırılmış açık seçim değerlendirildi · "+forecasts.filter(x=>x.status==="estimated").length+" tahmin üretildi",
   status:forecasts.some(x=>x.status==="estimated")?"partial":"blocked",forecasts
  }));
  const recommendations=bots.flatMap(b=>b.forecasts.filter((f:any)=>f.status==="estimated"&&f.sampleSize>=8).map((f:any)=>({...f,botName:b.name,matchLabel:f.marketLabel})))
   .sort((a:any,b:any)=>(b.probability??0)-(a.probability??0)).slice(0,8);
  console.log("match analysis complete",{sourceEventId,teamHistory:teamHistory.length,baselineHistory:leagueArchive.length,open:counts.open,mapped:counts.mapped,unmapped:counts.unmapped,excludedPlayers:counts.excludedPlayers,recommendations:recommendations.length});
  return new Response(JSON.stringify({
   match:{sourceEventId,homeTeam:fixture.home_team,awayTeam:fixture.away_team,league:fixture.league_name},
   generatedAt:new Date().toISOString(),model:{id:"historical-team-form-poisson",version:"0.2.0",calibrationStatus:"mixed_backtested"},
   scorePredictions,
   coverage:{...counts,teamHistoryMatches:teamHistory.length,baselineMatches:ctx.baselineRows.length,homeHistory:ctx.home?.sample??0,awayHistory:ctx.away?.sample??0},
   unmappedSamples,bots,recommendations
  }),{status:200,headers:cors});
 }catch(error){
  console.error("tahminsel-match-analysis failed",error);
  return new Response(JSON.stringify({error:error instanceof Error?error.message:"Unexpected analysis error"}),{status:500,headers:cors});
 }
});
