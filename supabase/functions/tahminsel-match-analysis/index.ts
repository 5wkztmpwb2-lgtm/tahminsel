import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { issueMeaningSelectionFromProductionSource } from "./domain/engines/meaning-verified-selection.ts";
import { INITIAL_MARKET_CATALOG } from "./domain/bets/catalog.ts";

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
  id:string; matches:ArchiveMatch[]; sample:number;
  gf:number; ga:number; htFor:number|null; htAgainst:number|null;
  shFor:number|null; shAgainst:number|null;
};
const aliases:Record<string,string> = {
  "bdortmund":"borussiadortmund",
  "atlmadrid":"atleticomadrid",
  "como1907":"como",
  "liverpool":"liverpoolfc",
  "stuttgart":"vfbstuttgart"
};
function norm(s:string){return s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("en").replace(/[^a-z0-9]+/g,"");}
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
 const rows=(venue.length>=4?venue:all).slice(0,12);
 if(rows.length<5)return null;
 const isHome=(m:ArchiveMatch)=>m.homeId===teamId;
 const gf=rows.map(m=>isHome(m)?m.homeGoals:m.awayGoals);
 const ga=rows.map(m=>isHome(m)?m.awayGoals:m.homeGoals);
 const htRows=rows.filter(m=>m.homeHt!==null&&m.awayHt!==null);
 const htFor=htRows.map(m=>isHome(m)?m.homeHt!:m.awayHt!);
 const htAgainst=htRows.map(m=>isHome(m)?m.awayHt!:m.homeHt!);
 const shFor=htRows.map(m=>isHome(m)?m.homeGoals-m.homeHt!:m.awayGoals-m.awayHt!);
 const shAgainst=htRows.map(m=>isHome(m)?m.awayGoals-m.awayHt!:m.homeGoals-m.homeHt!);
 return {id:teamId,matches:rows,sample:rows.length,gf:avg(gf)!,ga:avg(ga)!,htFor:htRows.length>=5?avg(htFor):null,htAgainst:htRows.length>=5?avg(htAgainst):null,shFor:htRows.length>=5?avg(shFor):null,shAgainst:htRows.length>=5?avg(shAgainst):null};
}
function statValue(m:ArchiveMatch,teamId:string,metric:string):number|null{
 const side=m.homeId===teamId?"home":m.awayId===teamId?"away":null;if(!side)return null;
 const s=m.stats?.[side];if(!s||typeof s!=="object")return null;
 if(metric==="cards"){
  const y=n(s.yellow_cards),r=n(s.red_cards);return y===null||r===null?null:y+r;
 }
 if(metric==="red_cards")return n(s.red_cards);
 const keys:Record<string,string>={corners:"corner_kicks",shots:"total_shots",shots_on_target:"shots_on_target",fouls:"fouls",offsides:"offsides",possession:"ball_possession"};
 return n(s[keys[metric]??metric]);
}
function statValues(profile:Profile,metric:string):number[]{
 return profile.matches.map(m=>statValue(m,profile.id,metric)).filter((v):v is number=>v!==null&&v>=0);
}
function statMean(profile:Profile,metric:string):{mean:number;sample:number}|null{
 const vals=statValues(profile,metric);
 if(vals.length<5)return null;return {mean:avg(vals)!,sample:vals.length};
}
function buildContext(fixture:any,history:ArchiveMatch[]){
 const kickoff=Date.parse(fixture.fixture_date.split(".").reverse().join("-")+"T"+fixture.kickoff+":00+03:00");
 const ids=new Map<string,Set<string>>();
 for(const m of history){for(const [name,id] of [[m.homeName,m.homeId],[m.awayName,m.awayId]] as const){const key=teamKey(name);const set=ids.get(key)??new Set<string>();set.add(id);ids.set(key,set);}}
 const getId=(name:string)=>{const found=ids.get(teamKey(name));return found&&found.size===1?[...found][0]:null;};
 const homeId=getId(fixture.home_team),awayId=getId(fixture.away_team);
 if(!homeId||!awayId)return {kickoff,homeId,awayId,home:null,away:null,history,homeName:fixture.home_team,awayName:fixture.away_team};
 const home=profile(homeId,"home",history,kickoff),away=profile(awayId,"away",history,kickoff);
 return {kickoff,homeId,awayId,home,away,history,homeName:fixture.home_team,awayName:fixture.away_team};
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
function probabilityFor(selection:any,ctx:any,model:any):{p:number;sample:number}|null{
 if(!model)return null;
 const id=selection.marketId,sel=String(selection.selectionId).toLowerCase(),line=n(selection.line),threshold=n(selection.threshold);
 if(selection.period==="unknown")return null;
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
 if(id==="match-result"||id==="first-half-result"){
  const rows=id==="match-result"?ft:ht;if(!rows)return null;
  const p=halfResult(rows,sel.toUpperCase());return {p,sample:model.sample};
 }
 if(id==="double-chance"){
  const p=sel==="1x"?halfResult(ft,"1")+halfResult(ft,"X"):sel==="x2"?halfResult(ft,"X")+halfResult(ft,"2"):sel==="12"?halfResult(ft,"1")+halfResult(ft,"2"):NaN;
  return Number.isFinite(p)?{p,sample:model.sample}:null;
 }
 if(id==="half-time-full-time"){
  if(!ht||!sh)return null;
  const m=String(selection.selectionLabelTr).match(/(1|X|2)\s*[/–-]\s*(1|X|2)/i);
  if(!m)return null;
  const p=(ht as any[]).reduce((total,h)=>total+((sh as any[]).reduce((v,s)=>v+(resultOf(h.h+s.h,h.a+s.a)===m[2].toUpperCase()?h.p*s.p:0),0)*(resultOf(h.h,h.a)===m[1].toUpperCase()?1:0)),0);
  return {p,sample:model.sample};
 }
 if(id==="both-teams-to-score"||id==="first-half-btts"||id==="second-half-btts"){
  const rows=id==="both-teams-to-score"?ft:id==="first-half-btts"?ht:sh;if(!rows)return null;
  const p=sum(rows,r=>r.h>0&&r.a>0),v=binary(p);return v===null?null:{p:v,sample:model.sample};
 }
 if(id==="first-second-half-btts-combination"){
  if(!ht||!sh)return null;
  const p1=sum(ht,r=>r.h>0&&r.a>0),p2=sum(sh,r=>r.h>0&&r.a>0);
  const ps:Record<string,number>={"yes-yes":p1*p2,"yes-no":p1*(1-p2),"no-yes":(1-p1)*p2,"no-no":(1-p1)*(1-p2)};
  return ps[sel]===undefined?null:{p:ps[sel],sample:model.sample};
 }
 if(id==="total-goals-over-under"||id==="first-half-goals-over-under"){
  const rows=id==="total-goals-over-under"?ft:ht;if(!rows||line===null)return null;
  const p=sum(rows,r=>r.h+r.a>line);return {p:sel==="over"?p:sel==="under"?1-p:NaN,sample:model.sample};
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
 if(id==="total-goals-range"){
  const p=sum(ft,r=>sel==="0-1"?r.h+r.a<=1:sel==="2-3"?r.h+r.a>=2&&r.h+r.a<=3:sel==="4-5"?r.h+r.a>=4&&r.h+r.a<=5:sel==="6-plus"?r.h+r.a>=6:false);
  return {p,sample:model.sample};
 }
 if(id==="home-full_time-clean-sheet"||id==="away-full_time-clean-sheet"){
  const homeClean=id.startsWith("home-");const p=sum(ft,r=>homeClean?r.a===0:r.h===0),v=binary(p);
  return v===null?null:{p:v,sample:model.sample};
 }
 if(id==="match-score"||id==="first-half-score"){
  const score=selection.scoreline??selection.selectionLabelTr;
  const m=String(score).match(/(\d{1,2})\s*[:：-]\s*(\d{1,2})/);if(!m)return null;
  const h=Number(m[1]),a=Number(m[2]),rows=id==="match-score"?ft:ht;if(!rows)return null;
  return {p:sum(rows,r=>r.h===h&&r.a===a),sample:model.sample};
 }
 if(id==="first-half-match-score"){
  if(!ht||!sh)return null;const m=sel.match(/^ht-(\d+)-(\d+)-ft-(\d+)-(\d+)$/);if(!m)return null;
  const [h1,a1,hf,af]=m.slice(1).map(Number);if(hf<h1||af<a1)return {p:0,sample:model.sample};
  const p1=sum(ht,r=>r.h===h1&&r.a===a1);
  const p2=sum(sh,r=>r.h===hf-h1&&r.a===af-a1);
  return {p:p1*p2,sample:model.sample};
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
 if(id.includes("corner"))return "corners";
 if(id.includes("card")&&id!=="total-card-points-over-under"&&id!=="first-half-card-points-over-under")return "cards";
 if(id.includes("shot"))return id.includes("target")?"shots_on_target":"shots";
 if(id.includes("foul"))return "fouls";
 if(id.includes("offside"))return "offsides";
 if(id.includes("possession"))return "possession";
 return null;
}
function statProbability(selection:any,ctx:any,metric:string):{p:number;sample:number}|null{
 if(!ctx.home||!ctx.away)return null;
 if(selection.marketId.includes("first-half"))return null;
 if(metric==="possession"){
  const threshold=n(selection.threshold)??n(selection.line);
  if(threshold===null||!selection.teamName)return null;
  const team=teamKey(selection.teamName)===teamKey(ctx.homeName??"")?ctx.home:
    teamKey(selection.teamName)===teamKey(ctx.awayName??"")?ctx.away:null;
  if(!team)return null;
  const values=statValues(team,"possession");
  if(values.length<5)return null;
  return {p:values.filter(v=>v>=threshold).length/values.length,sample:values.length};
 }
 const homeStat=statMean(ctx.home,metric),awayStat=statMean(ctx.away,metric);
 if(!homeStat||!awayStat)return null;
 const id=selection.marketId,teamName=selection.teamName?teamKey(selection.teamName):"";
 let lambda=homeStat.mean+awayStat.mean;
 if(id.startsWith("home-team-"))lambda=homeStat.mean;
 if(id.startsWith("away-team-"))lambda=awayStat.mean;
 if(selection.teamName){
  if(teamName===teamKey(ctx.homeName??""))lambda=homeStat.mean;
  else if(teamName===teamKey(ctx.awayName??""))lambda=awayStat.mean;
  else return null;
 }
 const dist=poisson(lambda,40),line=n(selection.line),threshold=n(selection.threshold);
 if(selection.selectionId==="at-least"&&threshold!==null)return {p:sumWhere(dist,k=>k>=threshold),sample:Math.min(homeStat.sample,awayStat.sample)};
 if(line!==null&&(selection.selectionId==="over"||selection.selectionId==="under")){
  const over=sumWhere(dist,k=>k>line);return {p:selection.selectionId==="over"?over:1-over,sample:Math.min(homeStat.sample,awayStat.sample)};
 }
 if(selection.marketId==="red-card-occurs"){
  const p=1-Math.exp(-lambda);return {p:selection.selectionId==="yes"?p:1-p,sample:Math.min(homeStat.sample,awayStat.sample)};
 }
 return null;
}
function botFor(market:any):string|null{
 const family=market?.family;if(family==="player_stats"||String(market?.id??"").startsWith("player-"))return null;
 if(["corners","cards","offsides","shots","throw_ins","fouls","passes","possession"].includes(family))return "match-statistics";
 if(["team_goals","first_last_goal","match_events","team_stats","live_match"].includes(family))return "team-performance";
 return "goals-and-result";
}
function forecastReason(selection:any,ctx:any,model:any){
 if(!ctx.home||!ctx.away)return "Takım geçmişi eşleştirilemedi";
 if(!model)return "Yeterli geçmiş maç yok";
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
  const body=await req.json();const snapshotId=String(body.snapshotId??"");const sourceEventId=String(body.sourceEventId??"");
  if(!snapshotId||!sourceEventId)return new Response(JSON.stringify({error:"snapshotId and sourceEventId required"}),{status:400,headers:cors});
  const {data:snapshot,error:snapshotError}=await db.from("nesine_bulletin_snapshots").select("id,status,captured_at").eq("id",snapshotId).eq("status","complete").maybeSingle();
  if(snapshotError||!snapshot)return new Response(JSON.stringify({error:"Valid completed bulletin snapshot not found"}),{status:404,headers:cors});
  const {data:fixture,error:fixtureError}=await db.from("nesine_fixtures").select("snapshot_id,source_event_id,fixture_date,kickoff,home_team,away_team,league_name").eq("snapshot_id",snapshotId).eq("source_event_id",sourceEventId).maybeSingle();
  if(fixtureError||!fixture)return new Response(JSON.stringify({error:"Fixture not found in supplied snapshot"}),{status:404,headers:cors});
  const [{data:markets,error:marketError},{data:quotes,error:quoteError}]=await Promise.all([
   db.from("nesine_markets").select("market_index,market_name,market_display_name,line,raw_sov,raw_sov2,raw_sov3,period,category").eq("snapshot_id",snapshotId).eq("source_event_id",sourceEventId),
   db.from("nesine_selections").select("market_index,selection_index,source_selection_id,selection_name,decimal_odds,odds_availability").eq("snapshot_id",snapshotId).eq("source_event_id",sourceEventId).eq("odds_availability","open")
  ]);
  if(marketError||quoteError)throw new Error("Could not load the open Nesine market selections");
  const archive:ArchiveMatch[]=[];const seen=new Map<string,ArchiveMatch>();
  for(let offset=0;offset<10000;offset+=1000){
   const {data,error}=await db.from("bsd_archive_events").select("source_event_id,league_id,fetched_at,home_team:sections->event->>home_team,away_team:sections->event->>away_team,home_team_id:sections->event->>home_team_id,away_team_id:sections->event->>away_team_id,event_date:sections->event->>event_date,home_score:sections->event->>home_score,away_score:sections->event->>away_score,home_score_ht:sections->event->>home_score_ht,away_score_ht:sections->event->>away_score_ht,stats:sections->stats->stats").eq("match_status","finished").order("fetched_at",{ascending:false}).range(offset,offset+999);
   if(error)throw new Error("Historical archive read failed: "+error.message);
   for(const row of data??[]){
    const id=String(row.source_event_id??"");const date=Date.parse(row.event_date??"");
    const hg=n(row.home_score),ag=n(row.away_score),homeId=String(row.home_team_id??""),awayId=String(row.away_team_id??"");
    if(!id||!Number.isFinite(date)||hg===null||ag===null||!homeId||!awayId||!row.home_team||!row.away_team)continue;
    const item:ArchiveMatch={id,leagueId:String(row.league_id??""),date,homeName:String(row.home_team),awayName:String(row.away_team),homeId,awayId,homeGoals:hg,awayGoals:ag,homeHt:n(row.home_score_ht),awayHt:n(row.away_score_ht),stats:row.stats??null};
    if(!seen.has(id))seen.set(id,item);
   }
   if((data??[]).length<1000)break;
  }
  archive.push(...seen.values());
  const ctx=buildContext(fixture,archive);
  const model=makeGoalModel(ctx);
  const grouped:Record<string,any[]>={"goals-and-result":[],"match-statistics":[],"team-performance":[]};
  const counts={open:quotes?.length??0,mapped:0,unmapped:0,excludedPlayers:0};
  const marketsByIndex=new Map((markets??[]).map((m:any)=>[m.market_index,m]));
  const dedupe=new Set<string>();
  for(const quote of quotes??[]){
   const market:any=marketsByIndex.get(quote.market_index);if(!market)continue;
   const rawName=String(market.market_name??"").trim();
   const displayName=String(market.market_display_name??"").trim();
   const lineValue=n(market.line);const line=lineValue!==null&&lineValue!==0?lineValue:undefined;
   const sov1=n(market.raw_sov),sov2=n(market.raw_sov2);
   const halfLines=sov1!==null&&sov2!==null&&[0.5,1.5,2.5,3.5].includes(sov1)&&[0.5,1.5,2.5,3.5].includes(sov2)?{firstHalf:sov1,secondHalf:sov2}:undefined;
   const rawSelectionName=String(quote.selection_name??"");
   const issueInput={bookmaker:"nesine" as const,rawSelectionName,...(line!==undefined?{line}:{}),...(halfLines?{halfLines}:{})};
   let issued=issueMeaningSelectionFromProductionSource({...issueInput,rawMarketName:rawName||displayName});
   if(issued.status!=="matched"&&displayName&&displayName!==rawName){
    issued=issueMeaningSelectionFromProductionSource({...issueInput,rawMarketName:displayName});
   }
   if(issued.status!=="matched"){counts.unmapped++;continue;}
   const selection:any=issued.selection;const meta:any=catalog.get(selection.marketId);const botId=botFor(meta);
   if(!botId){counts.excludedPlayers++;continue;}
   const identity=[selection.marketId,selection.selectionId,selection.line??"",selection.threshold??"",selection.teamName??"",selection.participantName??"",selection.scoreline??""].join("::");
   if(dedupe.has(identity))continue;dedupe.add(identity);counts.mapped++;
   let result:{p:number;sample:number}|null=null;
   if(botId==="match-statistics"){
    const metric=statMetricForMarket(selection.marketId);if(metric)result=statProbability(selection,ctx,metric);
   }else result=probabilityFor(selection,ctx,model);
   const enough=result&&Number.isFinite(result.p)&&result.p>=0&&result.p<=1&&result.sample>=5;
   const sampleSize=enough?result!.sample:Math.min(ctx.home?.sample??0,ctx.away?.sample??0);
   const confidence=sampleSize>=10?"medium":"low";
   const item:any={
    marketId:selection.marketId,selectionId:selection.selectionId,marketLabel:selection.marketLabelTr,
    selectionLabel:selection.selectionLabelTr, ...(selection.line!==undefined?{line:selection.line}:{}),
    ...(selection.threshold!==undefined?{threshold:selection.threshold}:{}),
    ...(selection.teamName?{teamName:selection.teamName}:{}),
    status:enough?"estimated":"insufficient_data",
    ...(enough?{probability:Math.max(0,Math.min(1,result!.p))}:{}),
    confidence:enough?confidence:"low",sampleSize:enough?sampleSize:sampleSize,
    decision:"takip",modelStatus:"experimental",
    rationale:enough?"Geçmiş maç dağılımından hesaplandı; model kalibrasyonu sürüyor.":forecastReason(selection,ctx,model)
   };
   grouped[botId].push(item);
  }
  const botNames:Record<string,string>={"goals-and-result":"Gol ve Maç Sonucu Botu","match-statistics":"Maç İstatistikleri Botu","team-performance":"Takım Performansı Botu"};
  const bots=Object.entries(grouped).map(([id,forecasts])=>({
   id,name:botNames[id],summary:forecasts.length+" anlamlandırılmış açık seçim değerlendirildi · "+forecasts.filter(x=>x.status==="estimated").length+" tahmin üretildi",
   status:forecasts.some(x=>x.status==="estimated")?"partial":"blocked",forecasts
  }));
  const recommendations=bots.flatMap(b=>b.forecasts.filter((f:any)=>f.status==="estimated"&&f.probability>=0.65&&f.sampleSize>=8).map((f:any)=>({...f,matchLabel:f.marketLabel})))
   .sort((a:any,b:any)=>b.probability-a.probability).slice(0,8);
  return new Response(JSON.stringify({
   match:{sourceEventId,homeTeam:fixture.home_team,awayTeam:fixture.away_team,league:fixture.league_name},
   generatedAt:new Date().toISOString(),model:{id:"historical-team-form-poisson",version:"0.1.0",calibrationStatus:"experimental"},
   coverage:{...counts,archiveMatches:archive.length,homeHistory:ctx.home?.sample??0,awayHistory:ctx.away?.sample??0},
   bots,recommendations
  }),{status:200,headers:cors});
 }catch(error){
  return new Response(JSON.stringify({error:error instanceof Error?error.message:"Unexpected analysis error"}),{status:500,headers:cors});
 }
});
