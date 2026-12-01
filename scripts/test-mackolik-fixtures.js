"use strict";
const assert=require("node:assert/strict");
const {
  parseMatchRow,parseLivedata,resolveLeague,sameFixture,dedupeMatches,applyFixtures,dateRange,fetchDate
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

assert.equal(sameFixture(baseMatch,{...baseMatch,home:"Fenerbahçe",away:"Galatasaray"}),false,
  "Home/away order must never be reversed.");
const unmapped=applyFixtures({
 latest:{matches:[],history:[],stats_history:{}},
 archive:{matches:[]},publicArchive:{matches:[]},
 rawMatches:[{...parsed,country:"Mars",mackolikLeague:"Unknown League"}],leagues
});
assert.equal(unmapped.mapped,0);
assert.equal(unmapped.unmapped.length,1);
assert.equal(unmapped.added,0);

const duplicateA={id:"mackolik-4481135",leagueSlug:"eng.1",home:"Team A",away:"Team B",date:"2026-12-01T18:00:00.000Z",sourceProvider:"ESPN",sourceProviders:["ESPN"],markets:[{key:"h2h",name:"Maç Sonucu",outcomes:[{name:"1"}]}]};
const duplicateB={id:"mackolik-4481135",leagueSlug:"eng.1",home:"Team A",away:"Team B",date:"2026-12-01T18:00:00.000Z",sourceProvider:"Maçkolik",sourceProviders:["Maçkolik"],homeScore:2,markets:[{key:"btts",name:"Karşılıklı Gol",outcomes:[{name:"Var"}]}]};
const deduped=dedupeMatches([duplicateA,duplicateB]);
assert.equal(deduped.length,1,"Aynı maç kimliği yalnızca bir kez tutulmalı.");
assert.equal(deduped[0].homeScore,2,"Daha yeni skor alanı korunmalı.");
assert.deepEqual(deduped[0].sourceProviders,["ESPN","Maçkolik"],"Sağlayıcı kaynakları birleştirilmeli.");
assert.equal(deduped[0].markets.length,2,"Farklı pazarlar kaybolmadan birleştirilmeli.");
const repaired=applyFixtures({latest:{matches:[duplicateA,duplicateB],history:[],stats_history:{}},archive:{matches:[]},publicArchive:{matches:[]},rawMatches:[],leagues});
assert.equal(repaired.latest.matches.length,1,"applyFixtures mevcut yinelenen kimlikleri de onarmalı.");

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
