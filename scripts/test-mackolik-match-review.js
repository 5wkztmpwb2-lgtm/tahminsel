"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync(require.resolve("./mackolik-match-review.js"),"utf8");
const base={id:"nesine-1",leagueSlug:"tur.1",home:"Beşiktaş",away:"Galatasaray",date:"2026-12-10T18:00:00Z"};
const fixture={leagueSlug:"tur.1",home:"Besiktas",away:"Galatasaray",date:base.date,mackolikId:"987654"};
const stats={available:true,teamStatistics:[{team:"Beşiktaş",statistics:[{name:"Korner",displayValue:"5"}]},{team:"Galatasaray",statistics:[{name:"Korner",displayValue:"3"}]}]};
async function run(rows,detail){
 const calls=[];
 const context={window:{},Date,encodeURIComponent,fetch:async url=>{
  calls.push(String(url));
  if(String(url).startsWith("data/latest-lite.json"))return {ok:true,json:async()=>({matches:rows})};
  return {ok:true,json:async()=>detail};
 }};
 vm.runInNewContext(source,context);
 const result=await context.window.TahminselMackolikReview.review(base);
 return {result,calls,api:context.window.TahminselMackolikReview};
}
(async()=>{
 assert.equal(normalize("Beşiktaş"),normalize("Besiktas"));
 function normalize(value){return String(value||"").toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/ı/g,"i").replace(/[^a-z0-9]/g,"");}
 const ok=await run([fixture],{...fixture,statistics:stats});
 assert.equal(ok.result.status,"matched_with_statistics");
 assert.equal(ok.result.mackolikId,"987654");
 assert.equal(ok.result.statistics.teamStatistics[0].statistics[0].displayValue,"5");
 assert.match(ok.api.renderAnalysis(base),/DOĞRULANMIŞ MAÇ İSTATİSTİKLERİ/);
 assert.equal(ok.calls.length,2);
 const ambiguous=await run([fixture,{...fixture,mackolikId:"987655"}],{...fixture,statistics:stats});
 assert.equal(ambiguous.result.status,"ambiguous");
 assert.equal(ambiguous.calls.length,1,"ambiguous fixture must not request detail");
 const missing=await run([],{});
 assert.equal(missing.result.status,"not_found");
 assert.equal(missing.calls.length,1);
 const conflict=await run([fixture],{...fixture,mackolikId:"111111",statistics:stats});
 assert.equal(conflict.result.status,"identity_conflict");
 assert.equal(conflict.result.statistics,undefined);
 console.log("OK: selected-match Maçkolik ID, ambiguity, identity conflict and analysis evidence tests passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});
