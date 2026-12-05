"use strict";
const fs=require("node:fs");
const path=require("node:path");
const feed=require("./mackolik-fixtures.js");
const DATA=path.join(process.cwd(),"data");
const files={latest:path.join(DATA,"latest.json"),leagues:path.join(DATA,"leagues.json"),live:path.join(DATA,"mackolik-live.json")};
function read(file,fallback){try{return JSON.parse(fs.readFileSync(file,"utf8"));}catch{return fallback;}}
function write(file,value){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(value,null,2)+"\n","utf8");}
function todayTR(now=new Date()){const p=new Intl.DateTimeFormat("en-US",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);const g=t=>p.find(x=>x.type===t).value;return g("day")+"/"+g("month")+"/"+g("year");}
async function main(){
 const date=todayTR(),latest=read(files.latest,{matches:[]}),leagues=read(files.leagues,{leagues:[]}).leagues||[];
 try{
  const rows=await feed.fetchDate(date),matches=Array.isArray(latest.matches)?latest.matches:[],overlay=[];
  let unmatched=0;
  for(const row of rows){
   const canonical=matches.find(item=>String(item.mackolikId||"")===String(row.mackolikId));
   if(!canonical){unmatched++;continue;}
   overlay.push({
    matchId:String(canonical.id),
    mackolikId:String(row.mackolikId),
    status:row.status,
    homeScore:row.homeScore,
    awayScore:row.awayScore,
    halfTimeHomeScore:row.halfTimeHomeScore,
    halfTimeAwayScore:row.halfTimeAwayScore,
    checkedAt:new Date().toISOString()
   });
  }
  const live=overlay.filter(x=>x.status==="LIVE").length;
  const report={version:3,provider:"Maçkolik",role:"live_score_overlay_only",fixtureSource:"Maçkolik",checkedAt:new Date().toISOString(),requestedDate:date,status:"success",fetched:rows.length,mapped:overlay.length,unmatched,live,matches:overlay};
  write(files.live,report);
  console.log("MAÇKOLİK CANLI EK KATMANI",JSON.stringify({status:report.status,fetched:report.fetched,mapped:report.mapped,unmatched,live},null,2));
 }catch(error){
  const report={version:3,provider:"Maçkolik",role:"live_score_overlay_only",fixtureSource:"Maçkolik",checkedAt:new Date().toISOString(),requestedDate:date,status:"error",error:String(error.message||error).slice(0,300),matches:[]};
  write(files.live,report);console.error("Maçkolik canlı ek katmanı yenilenemedi:",report.error);process.exitCode=1;
 }
}
if(require.main===module)main();
module.exports={todayTR,main};
