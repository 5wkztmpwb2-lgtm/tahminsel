"use strict";
const fs=require("node:fs");
const path=require("node:path");
const DATA=path.join(process.cwd(),"data");
const SOURCE=path.join(DATA,"latest.json");
const PUBLIC=path.join(DATA,"latest-lite.json");
const ODDS=path.join(DATA,"market-odds.json");
const NESINE=path.join(DATA,"nesine-open-fixtures.json");
const HISTORY=path.join(DATA,"stats-history");
function hasRealNesinePrice(result){
  const provider=String(result.sourceProvider||"").toLowerCase();
  const books=Array.isArray(result.bookmakers)?result.bookmakers:[];
  return (provider==="nesine"||books.some(book=>String(book.name||book.key||"").toLowerCase()==="nesine")) &&
    books.some(book=>(book.markets||[]).some(market=>(market.outcomes||[]).some(outcome=>{
      const price=Number(outcome.price);return Number.isFinite(price)&&price>1;
    })));
}
function buildNesineOpenFixtures(odds,now=Date.now(),knownMatches=[]){
  const end=now+30*24*60*60*1000,unique=new Map();
  for(const row of (Array.isArray(odds&&odds.results)?odds.results:[])){
    if(!hasRealNesinePrice(row))continue;
    const kickoff=Date.parse(row.kickoff||"");
    const home=String(row.home||String(row.match||"").split(" - ")[0]||"").trim();
    const away=String(row.away||String(row.match||"").split(" - ")[1]||"").trim();
    if(!home||!away||!Number.isFinite(kickoff)||kickoff<now||kickoff>end)continue;
    const kickoffIso=new Date(kickoff).toISOString();
    const known=(Array.isArray(knownMatches)?knownMatches:[]).find(match=>
      String(match.home||"").toLocaleLowerCase("tr")===home.toLocaleLowerCase("tr")&&
      String(match.away||"").toLocaleLowerCase("tr")===away.toLocaleLowerCase("tr")&&
      Number.isFinite(Date.parse(match.date||""))&&Math.abs(Date.parse(match.date)-kickoff)<=4*60*60*1000);
    const fixture={eventId:row.eventId||null,league:String(row.league||""),leagueSlug:String(known&&known.leagueSlug||row.league||""),
      leagueName:String(known&&(known.leagueName||known.league)||row.leagueName||row.competition||""),
      competition:String(row.competition||""),country:String(known&&(known.country||known.countryName)||row.country||""),
      home,away,kickoff:kickoffIso};
    const key=[fixture.league,home.toLowerCase(),away.toLowerCase(),fixture.kickoff.slice(0,16)].join("|");
    if(!unique.has(key))unique.set(key,fixture);
  }
  return [...unique.values()].sort((a,b)=>Date.parse(a.kickoff)-Date.parse(b.kickoff));
}
function main(){
  const latest=JSON.parse(fs.readFileSync(SOURCE,"utf8"));
  const matches=Array.isArray(latest.matches)?latest.matches:[];
  const history=latest.stats_history&&typeof latest.stats_history==="object"?latest.stats_history:{};
  fs.mkdirSync(HISTORY,{recursive:true});
  const index={};
  for(const [slug,rowsValue] of Object.entries(history)){
    const rows=Array.isArray(rowsValue)?rowsValue:[];
    const safeSlug=String(slug).replace(/[^a-zA-Z0-9._-]/g,"_");
    fs.writeFileSync(path.join(HISTORY,safeSlug+".json"),JSON.stringify({leagueSlug:slug,updatedAt:latest.updated_at||new Date().toISOString(),rows})+"\n","utf8");
    index[slug]=rows.length;
  }
  const publicData={version:1,updated_at:latest.updated_at||new Date().toISOString(),matches_count:matches.length,matches,stats_history_index:index};
  fs.writeFileSync(PUBLIC,JSON.stringify(publicData)+"\n","utf8");
  const odds=fs.existsSync(ODDS)?JSON.parse(fs.readFileSync(ODDS,"utf8")):{};
  const fixtures=buildNesineOpenFixtures(odds,Date.now(),matches);
  fs.writeFileSync(NESINE,JSON.stringify({version:1,updated_at:new Date().toISOString(),fixtures_count:fixtures.length,fixtures})+"\n","utf8");
  console.log("TAHMİNSEL İSTEMCİ VERİ PAKETİ",JSON.stringify({matches:matches.length,leagues:Object.keys(index).length,nesineOpenFixtures:fixtures.length,latestBytes:fs.statSync(PUBLIC).size,nesineFixtureBytes:fs.statSync(NESINE).size},null,2));
}
if(require.main===module)main();
module.exports={main,hasRealNesinePrice,buildNesineOpenFixtures};
