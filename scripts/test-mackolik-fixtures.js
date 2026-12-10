"use strict";
const assert=require("node:assert/strict");
const {
  parseMatchRow,parseLivedata,resolveLeague,sameFixture,deduplicateMatchesById,applyFixtures,dateRange,fetchDate
}=require("./mackolik-fixtures");

function row(overrides={}){
 const value=Array(38).fill(null);
 value[0]="90001";
 value[2]="Galatasaray";
 value[4]="Fenerbahçe";
 value[5]=4;
 value[6]="MS";
 value[7]="2-1";
 value[15]={h1:1,h2:0};
 value[16]="20:00";
 value[35]="01/12/2026";
 value[36]=[1,"Türkiye",10,"Süper Lig",1,"2026/2027"];
 value[37]="1";
 for(const [key,item] of Object.entries(overrides))value[Number(key)]=item;
 return value;
}
const leagues=[{slug:"tur.1",country:"Türkiye",name:"Süper Lig"}];
const parsed=parseMatchRow(row());
assert.equal(parsed.mackolikId,"90001");
assert.equal(parsed.home,"Galatasaray");
assert.equal(parsed.away,"Fenerbahçe");
assert.equal(parsed.date,"2026-12-01T17:00:00.000Z");
assert.equal(parsed.season,"2026/2027","Maçkolik sezon kimliği eşleştirme için korunmalı.");
assert.equal(parsed.completed,true);
assert.equal(parsed.homeScore,2);
assert.equal(parsed.awayScore,1);
assert.equal(parsed.winner,"home");
assert.equal(parsed.halfTimeHomeScore,1);
assert.equal(parsed.halfTimeAwayScore,0);
assert.equal(resolveLeague(parsed,leagues).slug,"tur.1");
assert.equal(resolveLeague({...parsed,country:"England",mackolikLeague:"Premier Lig"},[{slug:"eng.1",country:"İngiltere",name:"Premier League"}]).slug,"eng.1");

const uefaChampions=resolveLeague({country:"UEFA Şampiyonlar Ligi",mackolikLeague:"Lig Aşaması"},[
 {slug:"uefa.champions",country:"Avrupa",name:"Şampiyonlar Ligi"}
]);
assert.equal(uefaChampions.slug,"uefa.champions","UEFA Şampiyonlar Ligi lig aşaması Avrupa kupası olarak eşleşmeli.");
const uefaEuropa=resolveLeague({country:"UEFA Avrupa Ligi",mackolikLeague:"Lig Aşaması"},[
 {slug:"uefa.europa",country:"Avrupa",name:"Avrupa Ligi"}
]);
assert.equal(uefaEuropa.slug,"uefa.europa","UEFA Avrupa Ligi lig aşaması eşleşmeli.");
assert.equal(resolveLeague({country:"UEFA",mackolikLeague:"Champions League"},[
 {slug:"uefa.champions",country:"Avrupa",name:"Şampiyonlar Ligi"}
]).slug,"uefa.champions","UEFA ülke etiketi ve Champions League organizasyon adı birlikte çözülmeli.");
assert.equal(resolveLeague({country:"Avrupa",mackolikLeague:"Europa League"},[
 {slug:"uefa.europa",country:"Avrupa",name:"Avrupa Ligi"}
]).slug,"uefa.europa","Avrupa ülke etiketi ve Europa League organizasyon adı birlikte çözülmeli.");
assert.equal(resolveLeague({country:"UEFA",mackolikLeague:"Europa Conference League"},[
 {slug:"uefa.europa.conf",country:"Avrupa",name:"Konferans Ligi"}
]).slug,"uefa.europa.conf","UEFA Konferans Ligi ayrı yarışma olarak çözülmeli.");
const catalog=[
 {slug:"uefa.youth",country:"Avrupa",name:"UEFA Gençlik Ligi"},
 {slug:"afc.champions.elite",country:"Asya",name:"AFC Şampiyonlar Ligi Elite"},
 {slug:"afc.champions2",country:"Asya",name:"AFC Şampiyonlar Ligi 2"},
 {slug:"fifa.u17",country:"Uluslararası",name:"Dünya Kupası U17"},
 {slug:"ukr.1",country:"Ukrayna",name:"Premier Lig"},
 {slug:"srb.1",country:"Sırbistan",name:"Süper Lig"},
 {slug:"eng.trophy",country:"İngiltere",name:"EFL Trophy"}
];
assert.equal(resolveLeague({country:"UEFA Gençlik Ligi",mackolikLeague:"3.Tur"},catalog).slug,"uefa.youth");
assert.equal(resolveLeague({country:"UEFA Gençlik Ligi",mackolikLeague:"Lig Aşaması"},catalog).slug,"uefa.youth");
assert.equal(resolveLeague({country:"AFC Şampiyonlar Ligi Elite",mackolikLeague:"Doğu Grubu"},catalog).slug,"afc.champions.elite");
assert.equal(resolveLeague({country:"AFC Şampiyonlar Ligi 2",mackolikLeague:"Grup A"},catalog).slug,"afc.champions2");
assert.equal(resolveLeague({country:"Dünya Kupası U17",mackolikLeague:"Grup B"},catalog).slug,"fifa.u17");
assert.equal(resolveLeague({country:"Ukrayna",mackolikLeague:"Premier Lig"},catalog).slug,"ukr.1");
assert.equal(resolveLeague({country:"Sırbistan",mackolikLeague:"Süper Lig"},catalog).slug,"srb.1");
assert.equal(resolveLeague({country:"İngiltere",mackolikLeague:"EFL Trophy Kuzey Grup G"},catalog).slug,"eng.trophy");


assert.equal(parseLivedata({m:[row(),["short"]]}).length,1);

const upcoming=parseMatchRow(row({5:0,6:"Başlamadı",7:""}));
assert.equal(upcoming.status,"NS");
assert.equal(upcoming.completed,false);
assert.equal(upcoming.homeScore,null);
assert.equal(parseMatchRow(row({37:"2"})),null);

const baseMatch={
 id:"espn-123",leagueSlug:"tur.1",league:"Türkiye · Süper Lig",country:"Türkiye",
 leagueName:"Süper Lig",home:"Galatasaray",away:"Fenerbahçe",season:"2026/2027",
 date:"2026-12-01T17:00:00.000Z",completed:false,status:"Scheduled",
 homeScore:null,awayScore:null,sourceProvider:"ESPN",sourceProviders:["ESPN"]
};
const latest={matches:[baseMatch],history:[{id:"old-history",leagueSlug:"tur.1",home:"A",away:"B",date:"2026-11-01T17:00:00.000Z"}],stats_history:{}};
const archive={matches:[],total_matches:0,matches_with_statistics:0};
const publicArchive={matches:[],total_matches:0};
const result=applyFixtures({latest,archive,publicArchive,rawMatches:[parsed],leagues});
assert.equal(result.mapped,1);
assert.equal(result.merged,1);
assert.equal(result.added,0);
assert.equal(result.archivedAdded,1);
assert.equal(result.latest.matches[0].id,"espn-123","Canonical match ID must remain stable.");
assert.equal(result.latest.matches[0].fixtureSource,"Maçkolik");
assert.equal(result.latest.matches[0].sourceProvider,"Maçkolik");
assert.equal(result.latest.matches[0].halfTimeScore.home,1);
assert.equal(result.latest.history.length,2,"Existing completed history must be preserved.");
assert.equal(result.latest.stats_history["tur.1"].length,1);
assert.equal(result.archive.matches[0].statistics.statisticsStatus,"missing");
assert.equal(result.publicArchive.matches.length,1);

const duplicateArchiveMerge=applyFixtures({
 latest:{matches:[],history:[],stats_history:{}},
 archive:{matches:[
  {id:"mackolik-90001",mackolikId:"90001",sourceProvider:"ESPN",sourceProviders:["ESPN"],statistics:{available:true,teamStatistics:[{statistics:[{name:"Shots",value:10}]}]}},
  {id:"mackolik-90001",sourceProvider:"Maçkolik",sourceProviders:["Maçkolik"],statistics:{available:false,teamStatistics:[]}}
 ]},
 publicArchive:{matches:[
  {id:"mackolik-90001",home:"Galatasaray",away:"Fenerbahçe",date:"2026-12-01T17:00:00.000Z"},
  {id:"mackolik-90001",mackolikId:"90001",home:"Galatasaray",away:"Fenerbahçe",date:"2026-12-01T17:00:00.000Z"}
 ]},
 rawMatches:[parsed],leagues
});
assert.equal(duplicateArchiveMerge.archive.matches.length,1,"Tam arşivde aynı Maçkolik kimliği tek kayıt olmalı.");
assert.equal(duplicateArchiveMerge.publicArchive.matches.length,1,"Hafif arşivde yinelenen Maçkolik kimlikleri temizlenmeli.");
assert.equal(duplicateArchiveMerge.archive.matches[0].statistics.available,true,"Yinelenen kayıt temizlenirken daha zengin istatistikler korunmalı.");
assert.deepEqual(duplicateArchiveMerge.archive.matches[0].sourceProviders,["ESPN","Maçkolik"],"Birleşik arşiv kaynak geçmişi korunmalı.");

assert.equal(sameFixture(baseMatch,{...baseMatch,home:"Fenerbahçe",away:"Galatasaray"}),false,
  "Home/away order must never be reversed.");
const nesineLeagueAlias={...baseMatch,id:"nesine-3366001",leagueSlug:"nesine-turkiye-superlig",leagueName:"Türkiye Süper Lig",season:"2026/2027",sourceProvider:"Nesine"};
const mackolikCanonical={...parsed,leagueSlug:"tur.1",leagueName:"Süper Lig",country:"Türkiye"};
assert.equal(sameFixture(nesineLeagueAlias,mackolikCanonical),true,
  "Nesine prefixed league aliases and Maçkolik canonical league IDs must resolve to the same competition.");
assert.equal(sameFixture({...nesineLeagueAlias,season:undefined},mackolikCanonical),false,
  "A missing season label must remain quarantined rather than weakening fixture identity safeguards.");
assert.equal(sameFixture({...nesineLeagueAlias,country:"Almanya"},mackolikCanonical),false,
  "A league alias under a conflicting country must never match.");
const aliasMerge=applyFixtures({
 latest:{matches:[nesineLeagueAlias],history:[],stats_history:{}},
 archive:{matches:[]},publicArchive:{matches:[]},rawMatches:[parsed],leagues
});
assert.equal(aliasMerge.merged,1,"Nesine fixture must merge with its Maçkolik ID when canonical league, teams and kickoff match.");
assert.equal(aliasMerge.added,0,"A cross-provider match must not be duplicated as a second fixture.");
assert.equal(aliasMerge.latest.matches[0].id,"nesine-3366001","The existing Nesine event ID must remain canonical.");
const duplicateIdRows=deduplicateMatchesById([
 {...baseMatch,id:"mackolik-90001",mackolikId:"90001",sourceProviders:["ESPN"],markets:[{key:"btts"}]},
 {...baseMatch,id:"mackolik-90001",mackolikId:"90001",status:"FT",completed:true,sourceProviders:["Maçkolik"],markets:[{key:"btts"},{key:"h2h_3_way"}],statistics:{available:true,teamStatistics:[]}}
]);
assert.equal(duplicateIdRows.length,1,"Aynı kanonik maç kimliği yalnızca bir kez tutulmalı.");
assert.equal(duplicateIdRows[0].status,"FT","Yinelenen kayıtlarda güncel maç durumu korunmalı.");
assert.deepEqual(duplicateIdRows[0].sourceProviders,["ESPN","Maçkolik"],"Birleşen sağlayıcı kaynakları korunmalı.");
assert.equal(duplicateIdRows[0].markets.length,2,"Daha kapsamlı pazar listesi korunmalı.");
assert.equal(duplicateIdRows[0].statistics.available,true,"Mevcut istatistikler korunmalı.");
const duplicateSourceRows=deduplicateMatchesById([
 {...baseMatch,id:"espn-event-1",mackolikId:"90001",sourceProvider:"ESPN"},
 {...baseMatch,id:"mackolik-90001",mackolikId:"90001",sourceProvider:"Maçkolik",completed:true,status:"FT"}
]);
assert.equal(duplicateSourceRows.length,1,
 "Farklı sağlayıcı kimlikleri aynı Maçkolik maç kimliğine bağlanıyorsa tek kayıt kalmalı.");
assert.equal(duplicateSourceRows[0].id,"mackolik-90001",
 "Maçkolik eşleşmesi sonrası kanonik kaynak kimliği korunmalı.");

const duplicateLatest=applyFixtures({
 latest:{matches:[
  {...baseMatch,id:"mackolik-90001",mackolikId:"90001"},
  {...baseMatch,id:"mackolik-90001",mackolikId:"90001",sourceProviders:["Maçkolik"]}
 ],history:[],stats_history:{}},
 archive:{matches:[]},publicArchive:{matches:[]},rawMatches:[parsed],leagues
});
assert.equal(duplicateLatest.latest.matches.filter(item=>item.id==="mackolik-90001").length,1,
 "Maçkolik senkronu mevcut yinelenen maç kimliklerini temizlemeli.");

const unmapped=applyFixtures({
 latest:{matches:[],history:[],stats_history:{}},
 archive:{matches:[]},publicArchive:{matches:[]},
 rawMatches:[{...parsed,country:"Mars",mackolikLeague:"Unknown League"}],leagues
});
assert.equal(unmapped.mapped,0);
assert.equal(unmapped.unmapped.length,1);
assert.equal(unmapped.added,0);

const dates=dateRange(new Date("2026-12-01T00:30:00.000Z"));
assert.equal(dates.length,22);
assert.ok(dates.includes("01/12/2026"),"Date range must use Istanbul local date.");

(async()=>{
 await assert.rejects(
  () => fetchDate("01/12/2026",async()=>({ok:false,status:403})),
  error=>error.httpStatus===403
 );
 console.log("Maçkolik fixture adapter tests: PASS");
})().catch(error=>{console.error(error);process.exitCode=1;});
