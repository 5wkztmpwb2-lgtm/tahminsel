"use strict";
const fs=require("node:fs");
const path=require("node:path");
const DATA=path.join(process.cwd(),"data");
const SOURCE=path.join(DATA,"latest.json");
const PUBLIC=path.join(DATA,"latest-lite.json");
const HISTORY=path.join(DATA,"stats-history");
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
  const publicData={
    version:1,
    updated_at:latest.updated_at||new Date().toISOString(),
    matches_count:matches.length,
    matches,
    stats_history_index:index
  };
  fs.writeFileSync(PUBLIC,JSON.stringify(publicData)+"\n","utf8");
  console.log("TAHMİNSEL İSTEMCİ VERİ PAKETİ",JSON.stringify({
    matches:matches.length,
    leagues:Object.keys(index).length,
    historyRows:Object.values(index).reduce((sum,count)=>sum+count,0),
    latestBytes:fs.statSync(PUBLIC).size,
    historyBytes:fs.readdirSync(HISTORY).reduce((sum,file)=>sum+fs.statSync(path.join(HISTORY,file)).size,0)
  },null,2));
}
if(require.main===module)main();
module.exports={main};