"use strict";
const fs=require("node:fs");
const path=require("node:path");
const FEED_URL="https://vd.mackolik.com/livedata";
const ROOT=path.join(process.cwd(),"data");
const MIN_INTERVAL_MS=900;
const TIMEOUT_MS=20000;
const DAYS_BACK=7;
const DAYS_AHEAD=14;
const FILES={
 latest:path.join(ROOT,"latest.json"),
 archive:path.join(ROOT,"match-archive.json"),
 publicArchive:path.join(ROOT,"match-archive-lite.json"),
 leagues:path.join(ROOT,"leagues.json"),
 feed:path.join(ROOT,"mackolik-feed.json"),
 health:path.join(ROOT,"mackolik-health.json")
};
function readJson(file,fallback){try{return JSON.parse(fs.readFileSync(file,"utf8"));}catch{return fallback;}}
function writeJson(file,value){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(value,null,2)+"\n","utf8");}
function normalize(value){const normalized=String(value||"").toLocaleLowerCase("tr-TR").replace(/[ø]/g,"o").replace(/[æ]/g,"ae").replace(/[å]/g,"aa").replace(/[ä]/g,"a").replace(/[ö]/g,"o").replace(/[ð]/g,"d").replace(/[þ]/g,"th").replace(/ı/g,"i").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");return ({vaalerenga:"valerenga"})[normalized]||normalized;}
function datePartsTR(value){const m=String(value||"").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);return m?{day:Number(m[1]),month:Number(m[2]),year:Number(m[3])}:null;}
function kickoffISO(dateValue,timeValue){
 const p=datePartsTR(dateValue),t=String(timeValue||"").match(/^(\d{1,2}):(\d{2})$/);
 if(!p||!t)return null;
 const local=String(p.year).padStart(4,"0")+"-"+String(p.month).padStart(2,"0")+"-"+String(p.day).padStart(2,"0")+"T"+String(Number(t[1])).padStart(2,"0")+":"+t[2]+":00+03:00";
 const d=new Date(local);return Number.isFinite(d.getTime())?d.toISOString():null;
}
function numberOrNull(value){if(value===null||value===undefined||value==="")return null;const n=Number(value);return Number.isFinite(n)?n:null;}
function parseScore(value){const m=String(value||"").trim().match(/^(\d+)\s*-\s*(\d+)$/);return m?[Number(m[1]),Number(m[2])]:[null,null];}
function matchStatus(codeValue,textValue){
 const code=Number(codeValue),text=String(textValue||"").trim().toUpperCase();
 if(text==="MS"||code===4||code===13)return "finished";
 if(code===0||code===12||text==="BASLAMADI")return "upcoming";
 if([1,3,5,14,15,16,17,18,19,20].includes(code)||text==="IY"||text==="UZ"||text.endsWith("'"))return "live";
 return "unknown";
}
function parseMatchRow(row){
 if(!Array.isArray(row)||row.length<37||String(row[37]||"1")==="2")return null;
 const group=Array.isArray(row[36])?row[36]:[];
 const detail=row[15]&&typeof row[15]==="object"?row[15]:{};
 const date=String(row[35]||""),time=String(row[16]||""),kickoff=kickoffISO(date,time);
 if(!kickoff)return null;
 const status=matchStatus(row[5],row[6]);
 let scores=parseScore(row[7]),homeScore=scores[0],awayScore=scores[1];
 if((status==="live"||status==="finished")&&homeScore===null&&awayScore===null){homeScore=0;awayScore=0;}
 const halfTimeHomeScore=numberOrNull(detail.h1),halfTimeAwayScore=numberOrNull(detail.h2);
 const completed=status==="finished"&&homeScore!==null&&awayScore!==null;
 const winner=!completed?null:homeScore>awayScore?"home":awayScore>homeScore?"away":"draw";
 const id=String(row[0]??""),home=String(row[2]||"").trim(),away=String(row[4]||"").trim();
 if(!id||!home||!away)return null;
 return {
  mackolikId:id,mackolikUrl:"https://arsiv.mackolik.com/Futbol-Mac/"+encodeURIComponent(id),
  home,away,country:String(group[1]||"").trim(),mackolikLeague:String(group[3]||"").trim(),
  season:String(group[5]||"").trim(),date:kickoff,
  status:status==="finished"?"FT":status==="live"?"LIVE":"NS",
  completed,homeScore,awayScore,winner,halfTimeHomeScore,halfTimeAwayScore
 };
}
function parseLivedata(payload){const data=typeof payload==="string"?JSON.parse(payload):payload;const rows=Array.isArray(data&&data.m)?data.m:[];return rows.map(parseMatchRow).filter(Boolean);}
const COUNTRY_ALIASES={
 "turkiye":["turkiye","turkey"],
 "ingiltere":["ingiltere","england","unitedkingdom","greatbritain"],
 "ispanya":["ispanya","spain"],
 "almanya":["almanya","germany"],
 "italya":["italya","italy"],
 "fransa":["fransa","france"],
 "hollanda":["hollanda","netherlands"],
 "portekiz":["portekiz","portugal"],
 "abd":["abd","usa","unitedstates","amerika"],
 "cin":["cin","china"],
 "belcika":["belcika","belgium"],
 "isvec":["isvec","sweden"],
 "norvec":["norvec","norway"],
 "danimarka":["danimarka","denmark"],
 "iskocya":["iskocya","scotland"],
 "avrupa":["avrupa","europe","uefa","uluslararasi","international","uefachampionsleague","uefaeuropaleague","uefaeuropaconferenceleague"]
};
function normalizeCountry(value){
 const key=normalize(value);
 for(const [canonical,aliases] of Object.entries(COUNTRY_ALIASES))if(aliases.includes(key))return canonical;
 return key;
}
const LEAGUE_ALIASES={
 "tur.1":["superlig","trendyolsuperlig","turkishsuperlig"],
 "tur.2":["1lig","tff1lig","turkiye1lig","turkey1lig","firstleague"],
 "eng.1":["premierlig","premierleague","ingilterepremierlig"],
 "eng.2":["championship","eflchampionship"],
 "eng.3":["leagueone","eflleagueone"],
 "eng.4":["leaguetwo","eflleaguetwo"],
 "esp.1":["laliga","primera","primeraivision"],
 "esp.2":["laliga2","segundadivision"],
 "ger.1":["bundesliga"],
 "ger.2":["2bundesliga","zweitebundesliga"],
 "ita.1":["seriea"],"ita.2":["serieb"],
 "fra.1":["ligue1"],"fra.2":["ligue2"],
 "ned.1":["eredivisie"],"ned.2":["eerstedivisie"],
 "por.1":["primeiraliga","ligaportugal"],"por.2":["ligaportugal2"],
 "bel.1":["proleague","jupilerproleague"],
 "nor.1":["eliteserien"],"den.1":["superliga","danishsuperliga"],
 "sco.1":["premiership","scottishpremiership"],"sco.2":["championship"],
 "usa.1":["mls"],"chn.1":["chinasuperleague"],"eng.trophy":["efltrophy"]
};
function resolveLeague(match,leagues){
 const rawCountry=normalize(match.country),country=normalizeCountry(match.country),name=normalize(match.mackolikLeague);
 const competitionAliases={
  "uefachampionsleague":"uefa.champions",
  "uefasampiyonlarligi":"uefa.champions",
  "uefachampionsleaguephase":"uefa.champions",
  "championsleague":"uefa.champions",
  "sampiyonlarligi":"uefa.champions",
  "uefaeuropaleague":"uefa.europa",
  "uefaavrupaligi":"uefa.europa",
  "uefaeuropaleaguephase":"uefa.europa",
  "europaleague":"uefa.europa",
  "avrupaligi":"uefa.europa",
  "uefaeuropaconferenceleague":"uefa.europa.conf",
  "uefakonferansligi":"uefa.europa.conf",
  "uefaeuropaconferenceleaguephase":"uefa.europa.conf",
  "europaconferenceleague":"uefa.europa.conf",
  "konferansligi":"uefa.europa.conf",
  "uefagenclikligi":"uefa.youth",
  "afcsampiyonlarligielite":"afc.champions.elite",
  "afcsampiyonlarligi2":"afc.champions2",
  "dunyakupasiu17":"fifa.u17"
 };
 const competitionSlug=competitionAliases[rawCountry]||
  (country==="avrupa"?competitionAliases[name]:undefined);
 if(competitionSlug){
  const competition=(leagues||[]).find(item=>item.slug===competitionSlug);
  if(competition)return competition;
 }
 if(!name)return null;
 const exact=(leagues||[]).find(item=>normalizeCountry(item.country)===country&&(normalize(item.name)===name||normalize(item.league)===name));
 if(exact)return exact;
 return (leagues||[]).find(item=>normalizeCountry(item.country)===country&&(LEAGUE_ALIASES[item.slug]||[]).some(alias=>name===alias||(alias.length>=7&&name.includes(alias))))||null;
}
function providerScopedRecordId(item){
 const id=item&&item.id!==null&&item.id!==undefined?String(item.id):"";
 if(!id)return "";
 if(id.startsWith("mackolik-"))return "mackolik:"+id.slice("mackolik-".length);
 const provider=item.sourceProvider||item.fixtureSource||
  (Array.isArray(item.sourceProviders)&&item.sourceProviders.length===1?item.sourceProviders[0]:null);
 if(!provider)return "";
 return normalize(provider)+":"+id;
}
function deduplicateMatchesById(rows){
 const result=[],positions=new Map();
 for(const item of Array.isArray(rows)?rows:[]){
  const mackolikId=item&&item.mackolikId!==null&&item.mackolikId!==undefined?"mackolik:"+String(item.mackolikId):"";
  const id=mackolikId||providerScopedRecordId(item);
  if(!id){result.push(item);continue;}
  if(!positions.has(id)){positions.set(id,result.length);result.push(item);continue;}
  const index=positions.get(id),previous=result[index];
  const previousMarkets=Array.isArray(previous.markets)?previous.markets:[];
  const nextMarkets=Array.isArray(item.markets)?item.markets:[];
  result[index]={
   ...previous,...item,
   sourceProviders:[...new Set([...(previous.sourceProviders||[]),previous.sourceProvider,...(item.sourceProviders||[]),item.sourceProvider].filter(Boolean))],
   markets:nextMarkets.length>=previousMarkets.length?nextMarkets:previousMarkets,
   statistics:item.statistics&&item.statistics.available===true?item.statistics:(previous.statistics||item.statistics||null),
   halfTimeScore:item.halfTimeScore||previous.halfTimeScore||null
  };
 }
 return result;
}
const LEAGUE_COUNTRIES={
 tur:"turkiye",eng:"ingiltere",esp:"ispanya",ger:"almanya",ita:"italya",fra:"fransa",
 ned:"hollanda",por:"portekiz",bel:"belcika",nor:"norvec",den:"danimarka",
 sco:"iskocya",usa:"abd",chn:"cin",fin:"finlandiya",isl:"izlanda"
};
const COMPETITION_ALIASES={
 "uefa.champions":["uefachampionsleague","uefasampiyonlarligi","sampiyonlarligi","championsleague"],
 "uefa.europa":["uefaeuropaleague","uefaavrupaligi","europaleague","avrupaligi"],
 "uefa.europa.conf":["uefaeuropaconferenceleague","uefakonferansligi","europaconferenceleague","konferansligi"]
};
// Provider league IDs are canonicalized before cross-source matching; ordered teams, kickoff tolerance and known season must all agree.
function canonicalLeagueSlug(match){
 const direct=String(match&&match.leagueSlug||"").trim();
 if(Object.prototype.hasOwnProperty.call(LEAGUE_ALIASES,direct)||Object.prototype.hasOwnProperty.call(COMPETITION_ALIASES,direct))return direct;
 const country=normalizeCountry(match&&match.country);
 const names=[match&&match.leagueName,match&&match.competition,match&&match.league,direct].map(normalize).filter(Boolean);
 const candidates=[];
 for(const [slug,aliases] of Object.entries(LEAGUE_ALIASES)){
  const prefix=slug.split(".")[0];
  if(LEAGUE_COUNTRIES[prefix]!==country)continue;
  if(names.some(name=>aliases.some(alias=>name===alias||name.includes(alias))))candidates.push(slug);
 }
 if(country==="avrupa"){
  for(const [slug,aliases] of Object.entries(COMPETITION_ALIASES)){
   if(names.some(name=>aliases.some(alias=>name===alias||name.includes(alias))))candidates.push(slug);
  }
 }
 const unique=[...new Set(candidates)];
 return unique.length===1?unique[0]:null;
}
function sameFixture(a,b){
 if(!a||!b)return false;
 const aLeague=canonicalLeagueSlug(a),bLeague=canonicalLeagueSlug(b);
 if(!aLeague||aLeague!==bLeague)return false;
 if(normalize(a.home)!==normalize(b.home)||normalize(a.away)!==normalize(b.away))return false;
 const aKickoff=Date.parse(a.date||a.kickoff||""),bKickoff=Date.parse(b.date||b.kickoff||"");
 if(!Number.isFinite(aKickoff)||!Number.isFinite(bKickoff))return false;
 if(!a.season||!b.season||!normalize(a.season)||!normalize(b.season))return false;
 if(normalize(a.season)!==normalize(b.season))return false;
 return Math.abs(aKickoff-bKickoff)<=5*60*1000;
}
function archiveStatsWeight(stats){
 if(!stats||typeof stats!=="object")return 0;
 const teams=Array.isArray(stats.teamStatistics)?stats.teamStatistics:[];
 const teamRows=teams.reduce((sum,team)=>sum+(Array.isArray(team.statistics)?team.statistics.length:0),0);
 return (stats.available===true?100000:0)+teamRows*100+
  (Array.isArray(stats.playerStatistics)?stats.playerStatistics.length:0)*10+
  (Array.isArray(stats.playerEvents)?stats.playerEvents.length:0);
}
function deduplicateArchiveRecords(rows){
 const result=[],byId=new Map(),byMackolikId=new Map();
 for(const item of Array.isArray(rows)?rows:[]){
  const id=providerScopedRecordId(item);
  const mackolikId=item&&item.mackolikId!==null&&item.mackolikId!==undefined?"mackolik:"+String(item.mackolikId):"";
  const index=mackolikId&&byMackolikId.has(mackolikId)?byMackolikId.get(mackolikId):id&&byId.has(id)?byId.get(id):undefined;
  if(index===undefined){
   const nextIndex=result.length;result.push(item);
   if(id)byId.set(id,nextIndex);
   if(mackolikId)byMackolikId.set(mackolikId,nextIndex);
   continue;
  }
  const previous=result[index];
  const preferredStats=archiveStatsWeight(item.statistics)>archiveStatsWeight(previous.statistics)?item.statistics:previous.statistics;
  result[index]={
   ...previous,...item,
   sourceProviders:[...new Set([...(previous.sourceProviders||[]),previous.sourceProvider,...(item.sourceProviders||[]),item.sourceProvider].filter(Boolean))],
   statistics:preferredStats||item.statistics||previous.statistics||null
  };
  if(id)byId.set(id,index);
  if(mackolikId)byMackolikId.set(mackolikId,index);
 }
 return result;
}
function mergeFixture(existing,source,league){
 const next={...existing,league:league.country+" · "+league.name,country:league.country,leagueName:league.name,leagueSlug:league.slug,date:source.date,status:source.status,completed:source.completed,homeScore:source.homeScore,awayScore:source.awayScore,winner:source.winner,mackolikId:source.mackolikId,mackolikUrl:source.mackolikUrl,fixtureSource:"Maçkolik",sourceProvider:"Maçkolik",sourceProviders:[...new Set([...(existing.sourceProviders||[]),existing.sourceProvider,"Maçkolik"].filter(Boolean))]};
 if(source.halfTimeHomeScore!==null&&source.halfTimeAwayScore!==null)next.halfTimeScore={home:source.halfTimeHomeScore,away:source.halfTimeAwayScore,source:"Maçkolik"};
 return next;
}
function applyFixtures(args){
 const latest=args.latest,archive=args.archive,publicArchive=args.publicArchive,rawMatches=args.rawMatches,leagues=args.leagues;
 const matches=deduplicateMatchesById(Array.isArray(latest.matches)?latest.matches:[]),archived=Array.isArray(archive.matches)?archive.matches:[],publicRows=Array.isArray(publicArchive.matches)?publicArchive.matches:[];
 let mapped=0,merged=0,added=0,archivedAdded=0;const unmapped=[],identityConflicts=[],completedHistory=[];
 for(const source of rawMatches){
  const league=resolveLeague(source,leagues);
  if(!league){if(unmapped.length<40)unmapped.push({country:source.country,league:source.mackolikLeague});continue;}
  mapped++;
  const normalized={...source,league:league.country+" · "+league.name,leagueName:league.name,leagueSlug:league.slug};
  const canonicalId="mackolik-"+String(source.mackolikId);
  const latestIdIndex=matches.findIndex(item=>String(item.mackolikId||"")===String(source.mackolikId)||String(item.id||"")===canonicalId);
  const latestFixtureIndex=matches.findIndex(item=>sameFixture(item,normalized));
  const archiveIdIndex=source.completed?archived.findIndex(item=>String(item.mackolikId||"")===String(source.mackolikId)||String(item.id||"")===canonicalId):-1;
  const archiveFixtureIndex=source.completed?archived.findIndex(item=>sameFixture(item,normalized)):-1;
  const publicIdIndex=source.completed?publicRows.findIndex(item=>String(item.mackolikId||"")===String(source.mackolikId)||String(item.id||"")===canonicalId):-1;
  const publicFixtureIndex=source.completed?publicRows.findIndex(item=>sameFixture(item,normalized)):-1;
  if((latestIdIndex>=0&&!sameFixture(matches[latestIdIndex],normalized))||
     (archiveIdIndex>=0&&!sameFixture(archived[archiveIdIndex],normalized))||
     (publicIdIndex>=0&&!sameFixture(publicRows[publicIdIndex],normalized))){
   identityConflicts.push({provider:"Maçkolik",providerMatchId:String(source.mackolikId),leagueSlug:league.slug,home:source.home,away:source.away,reason:"provider_id_fixture_conflict"});
   continue;
  }
  const index=latestIdIndex>=0?latestIdIndex:latestFixtureIndex;
  if(index>=0){matches[index]=mergeFixture(matches[index],normalized,league);merged++;}
  else{matches.push({id:"mackolik-"+source.mackolikId,eventId:null,sourceProvider:"Maçkolik",sourceProviders:["Maçkolik"],fixtureSource:"Maçkolik",...normalized,markets:[]});added++;}
  if(source.completed){
   const archiveIndex=archiveIdIndex>=0?archiveIdIndex:archiveFixtureIndex;
   const halfTimeScore=source.halfTimeHomeScore===null||source.halfTimeAwayScore===null?null:{home:source.halfTimeHomeScore,away:source.halfTimeAwayScore,source:"Maçkolik"};
   const archiveRecord={id:"mackolik-"+source.mackolikId,eventId:null,mackolikId:source.mackolikId,mackolikUrl:source.mackolikUrl,sourceProvider:"Maçkolik",sourceProviders:["Maçkolik"],fixtureSource:"Maçkolik",league:normalized.league,country:league.country,leagueName:league.name,leagueSlug:league.slug,home:source.home,away:source.away,date:source.date,status:"FT",completed:true,homeScore:source.homeScore,awayScore:source.awayScore,winner:source.winner,halfTimeScore,statistics:{available:false,statisticsStatus:"missing",source:null,teamStatistics:[],playerStatistics:[],playerEvents:[]}};
   if(archiveIndex>=0){
    const previous=archived[archiveIndex];
    archived[archiveIndex]={...previous,...archiveRecord,
     sourceProviders:[...new Set([...(previous.sourceProviders||[]),previous.sourceProvider,...(archiveRecord.sourceProviders||[]),archiveRecord.sourceProvider].filter(Boolean))],
     statistics:previous.statistics||archiveRecord.statistics
    };
   }
   else{archived.push(archiveRecord);archivedAdded++;}
   const publicIndex=publicIdIndex>=0?publicIdIndex:publicFixtureIndex;
   const publicRecord={id:archiveRecord.id,eventId:null,mackolikId:source.mackolikId,league:normalized.league,country:league.country,leagueName:league.name,leagueSlug:league.slug,home:source.home,away:source.away,date:source.date,completed:true,homeScore:source.homeScore,awayScore:source.awayScore,halfTimeScore,sourceProvider:"Maçkolik"};
   if(publicIndex>=0)publicRows[publicIndex]={...publicRows[publicIndex],...publicRecord};else publicRows.push(publicRecord);
   completedHistory.push({leagueSlug:league.slug,date:source.date,home:source.home,away:source.away,ft_home:source.homeScore,ft_away:source.awayScore,ht_home:source.halfTimeHomeScore,ht_away:source.halfTimeAwayScore,source:"Maçkolik"});
  }
 }
 latest.matches=deduplicateMatchesById(matches);latest.matches_count=latest.matches.length;
 for(const item of completedHistory){
  latest.stats_history=latest.stats_history||{};
  const rows=latest.stats_history[item.leagueSlug]||(latest.stats_history[item.leagueSlug]=[]);
  const key=[String(item.date).slice(0,10),normalize(item.home),normalize(item.away)].join("|");
  if(!rows.some(row=>[String(row.date||"").slice(0,10),normalize(row.home),normalize(row.away)].join("|")===key))rows.push(item);
 }
 latest.history=Array.isArray(latest.history)?latest.history:[];
 for(const item of completedHistory){
  const record=matches.find(match=>match.leagueSlug===item.leagueSlug&&normalize(match.home)===normalize(item.home)&&normalize(match.away)===normalize(item.away)&&String(match.date||"").slice(0,10)===String(item.date||"").slice(0,10));
  if(record&&!latest.history.some(history=>sameFixture(history,record)))latest.history.push(record);
 }
 const safeArchive=deduplicateArchiveRecords(archived),safePublicRows=deduplicateArchiveRecords(publicRows);
 archive.matches=safeArchive;archive.total_matches=safeArchive.length;archive.matches_with_statistics=safeArchive.filter(item=>item.statistics&&item.statistics.available===true).length;
 publicArchive.matches=safePublicRows;publicArchive.total_matches=safePublicRows.length;
 return {latest,archive,publicArchive,mapped,merged,added,archivedAdded,unmapped,identityConflicts};
}
function dateTR(date){return String(date.getUTCDate()).padStart(2,"0")+"/"+String(date.getUTCMonth()+1).padStart(2,"0")+"/"+date.getUTCFullYear();}
function dateRange(now=new Date()){
 const parts=new Intl.DateTimeFormat("en-US",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 const y=Number(parts.find(p=>p.type==="year").value),m=Number(parts.find(p=>p.type==="month").value),d=Number(parts.find(p=>p.type==="day").value);
 const base=new Date(Date.UTC(y,m-1,d)),out=[];
 for(let offset=-DAYS_BACK;offset<=DAYS_AHEAD;offset++)out.push(dateTR(new Date(base.getTime()+offset*86400000)));
 return out;
}
async function fetchDate(dateValue,fetchImpl=fetch){
 const response=await fetchImpl(FEED_URL+"?date="+encodeURIComponent(dateValue),{headers:{"Accept":"application/json","Accept-Language":"tr-TR,tr;q=0.9,en;q=0.8","Referer":"https://arsiv.mackolik.com/Canli-Sonuclar","User-Agent":"Tahminsel/1.0 (read-only fixture sync)"},signal:AbortSignal.timeout(TIMEOUT_MS)});
 if(!response.ok){const error=new Error("Maçkolik HTTP "+response.status);error.httpStatus=response.status;throw error;}
 return parseLivedata(await response.json());
}
async function main(){
 const started=new Date(),health={version:1,checkedAt:started.toISOString(),provider:"Maçkolik",preferredRole:"primary_fixtures_and_recent_history",status:"checking",httpStatus:null,matchesFetched:0,matchesMapped:0,matchesMerged:0,matchesAdded:0,archiveAdded:0,fallbackActive:true,fallbackSources:["ESPN","BSD"],error:null};
 const leagues=readJson(FILES.leagues,{leagues:[]}).leagues||[];
 const latest=readJson(FILES.latest,{matches:[],history:[],stats_history:{}});
 const archive=readJson(FILES.archive,{matches:[]}),publicArchive=readJson(FILES.publicArchive,{matches:[]});
 const rawMatches=[];let lastRequestAt=0,httpStatus=null;
 try{
  const requestedDates=dateRange(started);
  for(const dateValue of requestedDates){
   const wait=MIN_INTERVAL_MS-(Date.now()-lastRequestAt);
   if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait));
   try{rawMatches.push(...await fetchDate(dateValue));httpStatus=200;}
   catch(error){httpStatus=error.httpStatus||null;throw error;}
   finally{lastRequestAt=Date.now();}
  }
  const uniqueMatches=[...new Map(rawMatches.map(match=>[match.mackolikId,match])).values()];
  const result=applyFixtures({latest,archive,publicArchive,rawMatches:uniqueMatches,leagues});
  Object.assign(health,{status:result.mapped?"healthy":"reachable_no_mapped_matches",httpStatus,datesRequested:requestedDates.length,matchesFetched:uniqueMatches.length,matchesMapped:result.mapped,matchesMerged:result.merged,matchesAdded:result.added,archiveAdded:result.archivedAdded,unmappedLeagues:result.unmapped,identityConflicts:result.identityConflicts,identityConflictCount:result.identityConflicts.length,fallbackActive:result.added===0&&result.merged===0});
  writeJson(FILES.latest,result.latest);writeJson(FILES.archive,result.archive);writeJson(FILES.publicArchive,result.publicArchive);
  writeJson(FILES.feed,{version:1,updatedAt:new Date().toISOString(),datesRequested:requestedDates,matchesFetched:uniqueMatches.length,matchesMapped:result.mapped,matchesMerged:result.merged,matchesAdded:result.added,matchesCompleted:uniqueMatches.filter(match=>match.completed).length,archiveAdded:result.archivedAdded,archiveTotal:result.archive.total_matches,unmappedLeagues:result.unmapped});
 }catch(error){
  health.status=error.httpStatus===403||error.httpStatus===429?"blocked":"error";
  health.httpStatus=error.httpStatus||null;health.error=String(error.message||error).slice(0,300);health.fallbackActive=true;
  writeJson(FILES.feed,{version:1,updatedAt:new Date().toISOString(),matchesFetched:rawMatches.length,error:health.error});
  console.warn("Maçkolik erişilemedi; ESPN/BSD fallback devam ediyor:",health.error);
 }
 health.checkedAt=new Date().toISOString();writeJson(FILES.health,health);
 console.log("Maçkolik kaynak durumu:",JSON.stringify(health,null,2));return health;
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={normalize,kickoffISO,parseMatchRow,parseLivedata,resolveLeague,canonicalLeagueSlug,providerScopedRecordId,sameFixture,deduplicateMatchesById,dedupeMatches:deduplicateMatchesById,deduplicateArchiveRecords,applyFixtures,dateRange,fetchDate,main};
