"use strict";
const fs=require("node:fs");
const path=require("node:path");
const feed=require("./mackolik-fixtures.js");
const DATA=path.join(process.cwd(),"data");
const files={
  latest:path.join(DATA,"latest.json"),
  archive:path.join(DATA,"match-archive.json"),
  publicArchive:path.join(DATA,"match-archive-lite.json"),
  leagues:path.join(DATA,"leagues.json"),
  health:path.join(DATA,"mackolik-health.json"),
  live:path.join(DATA,"mackolik-live.json")
};
function read(file,fallback){try{return JSON.parse(fs.readFileSync(file,"utf8"));}catch{return fallback;}}
function write(file,value){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(value,null,2)+"\n","utf8");}
function todayTR(now=new Date()){
  const parts=new Intl.DateTimeFormat("en-US",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  const get=type=>parts.find(part=>part.type===type).value;
  return get("day")+"/"+get("month")+"/"+get("year");
}
async function main(){
  const started=new Date();
  const date=todayTR(started);
  const latest=read(files.latest,{matches:[],history:[],stats_history:{}});
  const archive=read(files.archive,{matches:[]});
  const publicArchive=read(files.publicArchive,{matches:[]});
  const leagues=read(files.leagues,{leagues:[]}).leagues||[];
  try{
    const rows=await feed.fetchDate(date);
    const result=feed.applyFixtures({latest,archive,publicArchive,rawMatches:rows,leagues});
    write(files.latest,result.latest);
    write(files.archive,result.archive);
    write(files.publicArchive,result.publicArchive);
    const liveRows=rows.filter(row=>row.status==="LIVE");
    const report={version:1,provider:"Maçkolik",checkedAt:new Date().toISOString(),requestedDate:date,status:"success",fetched:rows.length,mapped:result.mapped,merged:result.merged,added:result.added,live:liveRows.length,liveMatchIds:liveRows.map(row=>row.mackolikId)};
    write(files.live,report);
    write(files.health,{...report,preferredRole:"primary_live_scores_and_match_status",fallbackActive:result.mapped===0,error:null});
    console.log("TAHMİNSEL MAÇKOLİK CANLI SENKRON",JSON.stringify(report,null,2));
  }catch(error){
    const report={version:1,provider:"Maçkolik",checkedAt:new Date().toISOString(),requestedDate:date,status:"error",error:String(error.message||error).slice(0,300)};
    write(files.live,report);
    write(files.health,{...report,preferredRole:"primary_live_scores_and_match_status",fallbackActive:true});
    console.error("Maçkolik canlı akışı yenilenemedi:",report.error);
    // Maçkolik erişim engeli canlı akışı durdurur ancak diğer veri kaynaklarının otomasyonunu bozmaz.
  }
}
if(require.main===module)main();
module.exports={todayTR,main};