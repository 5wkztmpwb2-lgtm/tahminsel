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
assert.equal(parsed.completed,true);
assert.equal(parsed.homeScore,2);
assert.equal(parsed.awayScore,1);
assert.equal(parsed.winner,"home");
assert.equal(parsed.halfTimeHomeScore,1);
assert.equal(parsed.halfTimeAwayScore,0);
assert.equal(resolveLeague(parsed,leagues).slug,"tur.1");
assert.equal(resolveLeague({...parsed,country:"England",mackolikLeague:"Premier Lig"},[{slug:"eng.1",country:"İngiltere",name:"Premier League"}]).slug,"eng.1");
const aliasLeagues=[
 {slug:"por.1",country:"Portekiz",name:"Primeira Liga"},
 {slug:"esp.2",country:"İspanya",name:"La Liga 2"},
 {slug:"gre.1",country:"Yunanistan",name:"Super League"},
 {slug:"sui.1",country:"İsviçre",name:"Super League"},
 {slug:"rus.1",country:"Rusya",name:"Premier League"},
 {slug:"swe.1",country:"İsveç",name:"Allsvenskan"},
 {slug:"nor.2",country:"Norveç",name:"1. Division"}
];
for(const [country,league,slug] of [
 ["Portekiz","Premier Lig","por.1"],
 ["İspanya","2.Lig","esp.2"],
 ["Yunanistan","Süper Lig","gre.1"],
 ["İsviçre","Süper Lig","sui.1"],
 ["Rusya","Premier Lig","rus.1"],
 ["İsveç","Allsvenskan Play-Off 1/2 1.Tur","swe.1"],
 ["Norveç","1.Lig Play Off 2/3","nor.2"]
]){
 const found=resolveLeague({...parsed,country,mackolikLeague:league},aliasLeagues);
 assert.equal(found?.slug,slug,`Maçkolik lig takma adı eşleşmeli: ${country} / ${league}`);
}

const uefaChampions=resolveLeague({country:"UEFA Şampiyonlar Ligi",mackolikLeague:"Lig Aşaması"},[
 {slug:"uefa.champions",country:"Avrupa",name:"Şampiyonlar Ligi"}
]);
assert.equal(uefaChampions.slug,"uefa.champions","UEFA Şampiyonlar Ligi lig aşaması Avrupa kupası olarak eşleşmeli.");
const uefaEuropa=resolveLeague({country:"UEFA Avrupa Ligi",mackolikLeague:"Lig Aşaması"},[
 {slug:"uefa.europa",country:"Avrupa",name:"Avrupa Ligi"}
]);
assert.equal(uefaEuropa.slug,"uefa.europa","UEFA Avrupa Ligi lig aşaması eşleşmeli.");


assert.equal(parseLivedata({m:[row(),["short"]]}).length,1);

const upcoming=parseMatchRow(row({5:0,6:"Başlamadı",7:""}));
assert.equal(upcoming.status,"NS");
assert.equal(upcoming.completed,false);
assert.equal(upcoming.homeScore,null);
assert.equal(parseMatchRow(row({37:"2"})),null);

const baseMatch={
 id:"espn-123",leagueSlug:"tur.1",league:"Türkiye · Süper Lig",country:"Türkiye",
 leagueName:"Süper Lig",home:"Galatasaray",away:"Fenerbahçe",
 date:"2026-12-01T17:00:00.000Z",completed:false,status:"Scheduled",
 homeScore:null,awayScore:null,sourceProvider:"ESPN",sourceProviders:["ESPN"]
};
const latest={matches:[baseMatch,{...baseMatch,id:"unrelated-espn",home:"Ajax",away:"PSV"}],history:[{id:"old-history",leagueSlug:"tur.1",home:"A",away:"B",date:"2026-11-01T17:00:00.000Z"}],stats_history:{}};
const archive={matches:[],total_matches:0,matches_with_statistics:0};
const publicArchive={matches:[],total_matches:0};
const result=applyFixtures({latest,archive,publicArchive,rawMatches:[parsed],leagues});
assert.equal(result.mapped,1);
assert.equal(result.merged,1);
assert.equal(result.added,0);
assert.equal(result.archivedAdded,1);
assert.equal(result.latest.matches.length,1,"Yaklaşan maç havuzunda yalnızca Maçkolik fikstürleri kalmalı.");
assert.equal(result.latest.matches[0].id,"espn-123","Eşleşen Maçkolik maçında mevcut kanonik kimlik korunmalı.");
assert.equal(result.latest.matches[0].fixtureSource,"Maçkolik");
assert.equal(result.latest.matches[0].sourceProvider,"Maçkolik");
assert.equal(result.latest.matches[0].halfTimeScore.home,1);
assert.equal(result.latest.history.length,1,"Maçkolik geçmişi BSD/ana geçmiş alanına yazılmamalı.");
assert.equal(result.latest.stats_history["tur.1"],undefined,"Maçkolik geçmişi BSD istatistik havuzuna yazılmamalı.");
assert.equal(result.archive.matches[0].sourceProvider,"Maçkolik","Maçkolik geçmişi kendi arşivinde kalmalı.");
assert.equal(result.archive.matches[0].statistics.statisticsStatus,"missing");
assert.equal(result.publicArchive.matches.length,1);

const isolated = applyFixtures({
 latest:{
  matches:[],
  history:[
   {id:"m-history",sourceProvider:"Maçkolik"},
   {id:"bsd-history",sourceProvider:"BSD"}
  ],
  stats_history:{
   "tur.1":[{source:"Maçkolik",home:"A",away:"B"},{source:"BSD",home:"C",away:"D"}]
  }
 },
 archive:{matches:[]},publicArchive:{matches:[]},rawMatches:[],leagues
});
assert.equal(isolated.latest.history.length,1,"Yalnızca açıkça Maçkolik olarak işaretlenen geçmiş satırı ayrılmalı.");
assert.equal(isolated.latest.history[0].sourceProvider,"BSD","BSD geçmiş satırları korunmalı.");
assert.equal(isolated.latest.stats_history["tur.1"].length,1,"Maçkolik istatistik geçmişi ana havuzdan ayrılmalı.");
assert.equal(isolated.latest.stats_history["tur.1"][0].source,"BSD","BSD istatistik geçmişi korunmalı.");

assert.equal(sameFixture(baseMatch,{...baseMatch,home:"Fenerbahçe",away:"Galatasaray"}),false,
  "Home/away order must never be reversed.");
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
