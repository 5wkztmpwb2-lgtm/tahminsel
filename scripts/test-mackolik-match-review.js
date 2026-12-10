"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync(require.resolve("./mackolik-match-review.js"),"utf8");
const base={id:"nesine-1",leagueSlug:"tur.1",home:"Beşiktaş",away:"Galatasaray",date:"2026-12-10T18:00:00Z"};
const fixture={leagueSlug:"tur.1",home:"Besiktas",away:"Galatasaray",date:base.date,mackolikId:"987654"};
const stats={available:true,teamStatistics:[{team:"Beşiktaş",statistics:[{name:"Korner",displayValue:"5"}]},{team:"Galatasaray",statistics:[{name:"Korner",displayValue:"3"}]}]};
async function run(rows,detail,selected=base){
 const calls=[];
 const context={window:{},Date,encodeURIComponent,fetch:async url=>{
  calls.push(String(url));
  if(String(url).startsWith("data/latest-lite.json"))return {ok:true,json:async()=>({matches:rows})};
  return {ok:true,json:async()=>detail};
 }};
 vm.runInNewContext(source,context);
 const result=await context.window.TahminselMackolikReview.review(selected);
 return {result,calls,api:context.window.TahminselMackolikReview};
}
(async()=>{
 const normalizerContext={window:{},Date};
 vm.runInNewContext(source,normalizerContext);
 const api=normalizerContext.window.TahminselMackolikReview;
 assert.equal(api.normalize("Beşiktaş"),api.normalize("Besiktas"));
 assert.equal(api.sameFixture(base,fixture),true);
 assert.equal(api.sameFixture(base,{...fixture,away:"Beşiktaş",home:"Galatasaray"}),false);
 assert.equal(api.sameFixture(base,{...fixture,leagueSlug:"uefa.europa"}),false);
 assert.equal(api.sameFixture(base,{...fixture,date:"2026-12-10T18:06:00Z"}),false);
 assert.equal(api.sameFixture(base,{...fixture,date:"not-a-date"}),false);

 // Gerçek Nesine bültenindeki 10.12.2026 UEFA Avrupa Ligi fikstürü:
 // NK Celje - Olympiakos, 17:45 UTC. Maçkolik lig kodu uefa.europa,
 // Nesine tarafındaki lig kodu ise nesine-uefa-uefaavrupaligi.
 const realNesineFixture={id:"nesine-3365827",eventId:"3365827",leagueSlug:"nesine-uefa-uefaavrupaligi",leagueName:"UEFA Avrupa Ligi",country:"UEFA",home:"NK Celje",away:"Olympiakos",kickoff:"2026-12-10T17:45:00.000Z"};
 const realMackolikFixture={leagueSlug:"uefa.europa",leagueName:"UEFA Avrupa Ligi",country:"Avrupa",home:"NK Celje",away:"Olympiakos",date:"2026-12-10T17:45:00.000Z",mackolikId:"mackolik-fixture-test-uel"};
 assert.equal(api.competitionIdentity(realNesineFixture),"uefa.europa");
 assert.equal(api.competitionIdentity(realMackolikFixture),"uefa.europa");
 assert.equal(api.sameFixture(realNesineFixture,realMackolikFixture),true,"Nesine and Maçkolik league aliases must resolve to one canonical competition");

 const ok=await run([fixture],{...fixture,statistics:stats});
 assert.equal(ok.result.status,"matched_with_statistics");
 assert.equal(ok.result.mackolikId,"987654");
 assert.equal(ok.result.statistics.teamStatistics[0].statistics[0].displayValue,"5");
 assert.match(ok.api.renderAnalysis(base),/DOĞRULANMIŞ MAÇ İSTATİSTİKLERİ/);
 assert.equal(ok.calls.length,2);
 const real=await run([realMackolikFixture],{...realMackolikFixture,statistics:stats},realNesineFixture);
 assert.equal(real.result.status,"matched_with_statistics");
 assert.equal(real.result.mackolikId,"mackolik-fixture-test-uel");
 const ambiguous=await run([fixture,{...fixture,mackolikId:"987655"}],{...fixture,statistics:stats});
 assert.equal(ambiguous.result.status,"ambiguous");
 assert.equal(ambiguous.calls.length,1,"ambiguous fixture must not request detail");
 const missing=await run([],{});
 assert.equal(missing.result.status,"not_found");
 assert.equal(missing.calls.length,1);
 const conflict=await run([fixture],{...fixture,mackolikId:"111111",statistics:stats});
 assert.equal(conflict.result.status,"identity_conflict");
 assert.equal(conflict.result.statistics,undefined);
 console.log("OK: strict identity, real Nesine UEFA fixture league normalization, ambiguity, ID conflict and statistics transfer tests passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});
