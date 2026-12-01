"use strict";
const fs=require("node:fs");
const path=require("node:path");
const {dedupeMatches}=require("./mackolik-fixtures.js");
const DATA=path.join(process.cwd(),"data");
function repair(file,key,summary,dataDir=DATA){
 const target=path.join(dataDir,file);
 if(!fs.existsSync(target))return;
 const data=JSON.parse(fs.readFileSync(target,"utf8"));
 const rows=Array.isArray(data[key])?data[key]:[];
 const unique=dedupeMatches(rows);
 const removed=rows.length-unique.length;
 if(!removed)return;
 data[key]=unique;
 if(file==="latest.json"||file==="latest-lite.json")data.matches_count=unique.length;
 if(file==="match-archive.json"||file==="match-archive-lite.json"){
  data.total_matches=unique.length;
  if(file==="match-archive.json")data.matches_with_statistics=unique.filter(row=>row.statistics&&row.statistics.available===true).length;
 }
 fs.writeFileSync(target,JSON.stringify(data,null,file==="latest.json"?2:0)+"\n","utf8");
 summary[file]={before:rows.length,after:unique.length,removed};
}
function main(directory=DATA){
 const dataDir=path.resolve(directory);
 const summary={};
 repair("latest.json","matches",summary,dataDir);
 repair("latest.json","history",summary,dataDir);
 repair("match-archive.json","matches",summary,dataDir);
 repair("match-archive-lite.json","matches",summary,dataDir);
 console.log("TAHMİNSEL YİNELENEN MAÇ ONARIMI",JSON.stringify({changedFiles:Object.keys(summary).length,files:summary},null,2));
 return summary;
}
if(require.main===module)main();
module.exports={main,repair};
