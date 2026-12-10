"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const source=fs.readFileSync(require.resolve("./mackolik-match-review.js"),"utf8");
const base={id:"nesine-1",eventId:"3366001",leagueSlug:"nesine-turkiye-superlig",leagueName:"Süper Lig",country:"Türkiye",home:"Beşiktaş",away:"Galatasaray",date:"2026-12-10T18:00:00Z"};
const fixture={id:"mackolik-987654",leagueSlug:"tur.1",leagueName:"Süper Lig",country:"Türkiye",home:"Besiktas",away:"Galatasaray",date:base.date,path:"data/match-pool/tur.1/mackolik-987654.json"};
const stats={available:true,source:"ESPN public soccer summary API",teamStatistics:[{team:"Beşiktaş",statistics:[{name:"Korner",displayValue:"5"}]},{team:"Galatasaray",statistics:[{name:"Korner",displayValue:"3"}]}]};
async function run(rows,detail,match=base,liveRows=[],manualRows=[]){
 const calls=[];
 const context={window:{},Date,encodeURIComponent,fetch:async url=>{
  calls.push(String(url));
  if(String(url).startsWith("data/match-pool/index.json"))return {ok:true,json:async()=>({matches:rows})};
  if(String(url).startsWith("data/latest-lite.json"))return {ok:true,json:async()=>({matches:liveRows})};
  if(String(url).startsWith("data/mackolik-manual-crosswalk.json"))return {ok:true,json:async()=>({matches:manualRows})};
  if(typeof detail==="function")return {ok:true,json:async()=>detail(String(url))};
  return {ok:true,json:async()=>detail};
 }};
 vm.runInNewContext(source,context);
 const result=await context.window.TahminselMackolikReview.review(match);
 return {result,calls,api:context.window.TahminselMackolikReview};
}
const vm=require("node:vm");
(async()=>{
 const ok=await run([fixture],{...fixture,id:"mackolik-987654",mackolikId:"987654",statistics:stats});
 assert.equal(ok.result.status,"matched_with_statistics");
 assert.equal(ok.result.mackolikId,"987654");
 assert.equal(ok.result.statistics.teamStatistics[0].statistics[0].displayValue,"5");
 assert.equal(ok.result.statisticsSource,"ESPN public soccer summary API");
 assert.match(ok.api.renderAnalysis(base),/DOĞRULANMIŞ MAÇ İSTATİSTİKLERİ/);
 assert.equal(ok.calls.length,4);
 assert.match(ok.calls[0],/^data\/match-pool\/index\.json/);
 assert.match(ok.calls[1],/^data\/latest-lite\.json/);
 assert.ok(ok.calls[2].startsWith("data/mackolik-manual-crosswalk.json"));
 assert.ok(ok.calls[3].startsWith("data/match-pool/tur.1/mackolik-987654.json"));

 const ambiguous=await run([fixture,{...fixture,id:"mackolik-987655"}],{...fixture,mackolikId:"987654",statistics:stats});
 assert.equal(ambiguous.result.status,"ambiguous");
 assert.equal(ambiguous.calls.length,3,"ambiguous fixture must not request detail");

 const missing=await run([],{}); 
 assert.equal(missing.result.status,"not_found");
 assert.equal(missing.calls.length,3);

 const wrongLeague=await run([{...fixture,leagueSlug:"eng.1"}],{...fixture,mackolikId:"987654",statistics:stats});
 assert.equal(wrongLeague.result.status,"not_found","same teams/time in a different league must not match");

 const wrongKickoff=await run([{...fixture,date:"2026-12-10T18:06:00Z"}],{...fixture,mackolikId:"987654",statistics:stats});
 assert.equal(wrongKickoff.result.status,"not_found","kickoff outside five minutes must not match");

 const reversed=await run([{...fixture,home:"Galatasaray",away:"Besiktas"}],{...fixture,mackolikId:"987654",statistics:stats});
 assert.equal(reversed.result.status,"not_found","reversed home/away must not match");

 const conflict=await run([fixture],{...fixture,id:"mackolik-111111",mackolikId:"111111",statistics:stats});
 assert.equal(conflict.result.status,"identity_conflict");
 assert.equal(conflict.result.statistics,undefined);

 const noStats=await run([fixture],{...fixture,id:"mackolik-987654",mackolikId:"987654",statistics:{available:false}});
 assert.equal(noStats.result.status,"matched_without_statistics");

 // Current/live Maçkolik fixtures are searched as well as the historical detail index, with duplicate IDs collapsed across sources.
 const liveFixture={...fixture,id:"mackolik-987654",mackolikId:"987654",path:undefined};
 const liveOnly=await run([],{},{...base},[liveFixture]);
 assert.equal(liveOnly.result.status,"matched_without_statistics");
 assert.equal(liveOnly.result.mackolikId,"987654");
 assert.equal(liveOnly.calls.length,3,"live fixture identity is verified without requesting a nonexistent archive detail file");
 const liveWithStats=await run([],{},{...base},[{...liveFixture,statistics:stats}]);
 assert.equal(liveWithStats.result.status,"matched_with_statistics");
 assert.equal(liveWithStats.result.statistics.teamStatistics[1].statistics[0].displayValue,"3");
 const sameIdBothSources=await run([fixture],{...fixture,id:"mackolik-987654",mackolikId:"987654",statistics:stats},base,[liveFixture]);
 assert.equal(sameIdBothSources.result.status,"matched_with_statistics","same Maçkolik ID in live and archive sources must be treated as one fixture");
 assert.equal(sameIdBothSources.result.mackolikId,"987654");

 // Manually curated current fixture: only an individually checked public Maçkolik page is accepted.
 const manualNesine={id:"sofascore-3366060",eventId:"sofascore-3366060",providerEventIds:{nesine:"3366060"},oddsProviders:["Nesine","SofaScore"],leagueSlug:"nesine-unresolved-uefakonferansligi",leagueName:"UEFA Konferans Ligi",country:"Uluslararası",home:"Brighton",away:"Monaco",date:"2026-12-10T20:00:00.000Z"};
 const manualCandidate={nesineEventId:"3366060",manualVerified:true,idType:"url_slug",mackolikId:"d74i82bnu0og1ln4xe5kt2olw",home:"Brighton",away:"Monaco",country:"Uluslararası",leagueName:"UEFA Konferans Ligi",leagueSlug:"uefa.europa.conf",date:"2026-12-10T20:00:00.000Z",mackolikUrl:"https://www.mackolik.com/mac/brighton-hove-albion-vs-monaco/d74i82bnu0og1ln4xe5kt2olw"};
 const manual=await run([],{},manualNesine,[],[manualCandidate]);
 assert.equal(manual.result.status,"matched_without_statistics");
 assert.equal(manual.result.mackolikId,"d74i82bnu0og1ln4xe5kt2olw");
 assert.equal(manual.result.manualVerified,true);
 assert.equal(manual.result.mackolikIdType,"url_slug");
 assert.match(manual.result.mackolikUrl,/d74i82bnu0og1ln4xe5kt2olw/);
 assert.match(manual.api.render(manualNesine),/MANUEL SAYFA ID DOĞRULANDI/);
 assert.equal(manual.calls.length,3,"manual crosswalk review must not request external provider data or a nonexistent detail file");
 const unscoped=await run([],{}, {...manualNesine,providerEventIds:{sofascore:"3366060"},oddsProviders:["SofaScore"],sourceProvider:"SofaScore",fixtureSource:"SofaScore"},[],[manualCandidate]);
 assert.equal(unscoped.result.status,"not_found","an identical raw event ID from a different provider must not activate the Nesine crosswalk");
 const unverified=await run([],{},manualNesine,[],[{...manualCandidate,manualVerified:false}]);
 assert.equal(unverified.result.status,"not_found","unverified manual rows must never attach a Maçkolik ID");

 // Every manually curated record must resolve to a real Nesine fixture row before it can be tested.
 // This prevents a crosswalk row from validating itself with copied team/date/league values.
 const curated=JSON.parse(fs.readFileSync("data/mackolik-manual-crosswalk.json","utf8"));
 const nesineFixtureData=JSON.parse(fs.readFileSync("data/nesine-open-fixtures.json","utf8"));
 for(const row of curated.matches){
  const source=nesineFixtureData.fixtures.find(item=>String(item.eventId)===String(row.nesineEventId));
  assert.ok(source,"Nesine event "+row.nesineEventId+" must exist in the actual open-fixtures file");
  const selected={id:"nesine-"+source.eventId,eventId:String(source.eventId),providerEventIds:{nesine:String(source.eventId)},oddsProviders:["Nesine"],leagueSlug:source.leagueSlug,leagueName:source.leagueName,country:source.country||row.country,home:source.home,away:source.away,date:source.kickoff};
  const reviewed=await run([],{},selected,[],[row]);
  assert.equal(reviewed.result.status,"matched_without_statistics",source.home+" - "+source.away+" should match its manually curated Maçkolik ID");
  assert.equal(reviewed.result.mackolikId,row.mackolikId);
  assert.equal(reviewed.result.manualVerified,true);
 }
 // Historical real Nesine/Maçkolik crosswalk: Vålerenga - Rosenborg,
 // Nesine competition label "Norveç Eliteserien" vs Maçkolik canonical slug nor.1.
 const norwegianNesine={id:"nesine-3355974",eventId:"3355974",leagueSlug:"nesine-norvec-norveceliteserien",leagueName:"Norveç Eliteserien",country:"Norveç",home:"Valerenga",away:"Rosenborg",kickoff:"2026-12-05T17:00:00.000Z"};
 const norwegianMackolik={id:"mackolik-4428380",mackolikId:"4428380",leagueSlug:"nor.1",leagueName:"Eliteserien",country:"Norveç",home:"Vålerenga",away:"Rosenborg",date:"2026-12-05T17:00:00.000Z"};
 assert.equal(ok.api.sameFixture(norwegianNesine,norwegianMackolik),true,"real Norwegian Nesine/Maçkolik fixture must match despite provider league aliases and diacritics");
 const danishNesine={country:"Danimarka",leagueName:"Superliga",leagueSlug:"nesine-danimarka-superliga",home:"Sonderjyske",away:"AGF Aarhus",date:"2026-12-10T18:00:00Z"};
 const danishMackolik={country:"Danimarka",leagueName:"Superliga",leagueSlug:"den.1",home:"Sønderjyske",away:"AGF Aarhus",date:"2026-12-10T18:00:00Z"};
 assert.equal(ok.api.sameFixture(danishNesine,danishMackolik),true,"Nordic diacritics must normalize without changing home/away identity");
 assert.equal(ok.api.normalize("Ålesund"),ok.api.normalize("Aalesund"),"Å must match the provider's Aa spelling");
 assert.equal(ok.api.normalize("Vålerenga"),ok.api.normalize("Valerenga"),"known Vålerenga/Valerenga provider spelling must match");

 const norwegianIndex=JSON.parse(fs.readFileSync("data/match-pool/index.json","utf8"));
 const norwegianFixture=norwegianIndex.matches.find(row=>row.id==="mackolik-4428380");
 assert.ok(norwegianFixture,"real Maçkolik ID 4428380 must exist in the match pool");
 const norwegianDetail=JSON.parse(fs.readFileSync(norwegianFixture.path,"utf8"));
 const norwegianReal=await run(norwegianIndex.matches,url=>url.startsWith(norwegianFixture.path)?norwegianDetail:{},norwegianNesine);
 assert.equal(norwegianReal.result.status,"matched_with_statistics");
 assert.equal(norwegianReal.result.mackolikId,"4428380");
 assert.equal(norwegianReal.result.fixture.home,"Valerenga");
 assert.equal(norwegianReal.result.fixture.away,"Rosenborg");
 assert.ok(norwegianReal.result.statistics.teamStatistics.length>=2);
 assert.equal(norwegianReal.result.statisticsSource,"ESPN public soccer summary API");

 // Repository-backed fixture: verify a real stored Maçkolik match ID and its detail file.
 const index=JSON.parse(fs.readFileSync("data/match-pool/index.json","utf8"));
 const realFixture=index.matches.find(row=>row.id==="mackolik-4549537");
 assert.ok(realFixture,"known Maçkolik fixture must exist in the checked-in match pool");
 const realDetail=JSON.parse(fs.readFileSync(realFixture.path,"utf8"));
 const realNesineSelection={
  id:"nesine-historical-fixture-check",eventId:"historical-check",
  leagueSlug:"nesine-uefa-sampiyonlar-ligi",leagueName:"UEFA Şampiyonlar Ligi",country:"UEFA",
  home:realFixture.home,away:realFixture.away,date:realFixture.date
 };
 const real=await run(index.matches,url=>url.startsWith(realFixture.path)?realDetail:{},realNesineSelection);
 assert.equal(real.result.status,"matched_with_statistics");
 assert.equal(real.result.mackolikId,"4549537");
 assert.equal(real.result.fixture.home,"Barcelona");
 assert.equal(real.result.fixture.away,"Manchester City");
 assert.ok(real.result.statistics.teamStatistics.length>=2);
 assert.equal(real.result.statisticsSource,"ESPN public soccer summary API");
 assert.equal(real.calls.length,4,"historical review must inspect archive, live fixtures, manual crosswalk and exact detail file");
 assert.ok(real.calls[0].startsWith("data/match-pool/index.json"));
 assert.ok(real.calls[1].startsWith("data/latest-lite.json"));
 assert.ok(real.calls[2].startsWith("data/mackolik-manual-crosswalk.json"));
 assert.ok(real.calls[3].startsWith(realFixture.path));

 console.log("OK: Nesine lig aliası, Maçkolik ID, ±5 dk, ev/deplasman, belirsizlik, çakışma, eksik istatistik ve gerçek arşiv maçının detay aktarımı doğrulandı.");
})().catch(error=>{console.error(error);process.exitCode=1;});
