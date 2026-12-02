"use strict";
const path=require("node:path");
const DATA=path.join(process.cwd(),"data");
const { readJson, writeJson } = require("./performance-storage.js");
const read=(name,fallback)=>readJson(DATA,name,fallback);
const write=(name,value)=>writeJson(DATA,name,value,{gzip:name==="bot-performance.json"});
const latest=read("latest.json",{matches:[],stats_history:{}});
const archive=read("match-archive.json",{matches:[]});
const oddsData=read("market-odds.json",{results:[]});
const playerInsights=read("player-insights.json",{matches:{},teams:{}});
const MODEL_VERSION="prediction-engine-v3.0.0";
const { repairNesineSnapshotMarketNames } = require("./market-name-repair.js");
const { hasRealOdds, matchKey: botPickMatchKey, uniqueRowsForMatch } = require("./bot-pick-output.js");
const { picksForMatchReview } = require("./match-review.js");
const { isCompletedMatchForSettlement } = require("./match-settlement.js");
const couponEngine = require("./coupon-engine.js");
const betRules = require("./bet-market-rules.js");
const predictionEngineV3 = require("./prediction-engine-v3.js");
const {getIstanbulDayWindow}=require("./istanbul-day-window.js");
const couponMappingDiagnostics = { matches: 0, modelPicks: {}, providerRows: {}, sameTypeRows: {}, matchedRows: {}, unmatchedExamples: [] };
const file=read("bot-performance.json",{version:2,modelVersion:MODEL_VERSION,generatedAt:null,snapshots:[]});
if(file.modelVersion!==MODEL_VERSION){
 file.legacySnapshots=[...(Array.isArray(file.legacySnapshots)?file.legacySnapshots:[]),...(Array.isArray(file.snapshots)?file.snapshots:[])];
 file.snapshots=[];
 file.modelVersion=MODEL_VERSION;
 file.version=3;
}
function norm(v){return String(v||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ı/g,"i").replace(/[^a-z0-9]/g,"");}
function riskLevelForProbability(value){const n=Number(value);if(!Number.isFinite(n))return null;const p=n>1?n/100:n;if(p<=0||p>=1)return null;const risk=1-p;return risk>=.8?"Çok yüksek":risk>=.65?"Yüksek":risk>=.4?"Orta":"Düşük";}
function oddsPicksFor(match){
 const output=[];
 const clean=norm;
 for(const result of oddsData.results||[]){
  const home=result.home||String(result.match||"").split(" - ")[0];
  const away=result.away||String(result.match||"").split(" - ")[1];
  if(clean(home)!==clean(match.home)||clean(away)!==clean(match.away))continue;
  // Kaynaklar farklı lig slug biçimleri kullanabilir. Ev/deplasman sırası ve
  // maç saati eşleştiğinde slug farkı gerçek bahis verisini kapsam dışı bırakmamalı.
  const resultKickoff=Date.parse(result.kickoff||"");
  const matchKickoff=Date.parse(match.date||"");
  if(Number.isFinite(resultKickoff)&&Number.isFinite(matchKickoff)&&Math.abs(resultKickoff-matchKickoff)>4*3600000)continue;
  for(const book of result.bookmakers||[]){
   for(const market of book.markets||[]){
    const groups=new Map();
    for(const item of market.outcomes||[]){
     const price=Number(item.price);
     if(!item.name||!Number.isFinite(price)||price<=1)continue;
     const point=item.point===null||item.point===undefined||item.point===""?null:Number(item.point);
     const description=String(item.description||"");
     const groupKey=[point===null?"none":point,clean(description)].join("|");
     if(!groups.has(groupKey))groups.set(groupKey,[]);
     groups.get(groupKey).push({...item,price,point,description});
    }
    for(const [groupKey,items] of groups){
     if(items.length<1)continue;
     const implied=items.map(x=>1/x.price);
     const total=implied.reduce((a,b)=>a+b,0);
     if(!(total>0))continue;
     const ranked=items.map((item,index)=>({item,probability:items.length>1?implied[index]/total:implied[index]}))
      .sort((a,b)=>b.probability-a.probability);
     const best=ranked[0];
     const sourceProvider=String(result.sourceProvider||"unknown");
     const sourceBookmaker=String(book.name||book.key||sourceProvider);
     const sourceMarketKey=String(market.key||market.name||"unknown");
     const point=best.item.point;
     const normalizedName=clean(best.item.name);
     let selection=best.item.name;
     if (/halftime_fulltime|iyms|1yari.*macsonucu/.test(clean(sourceMarketKey+" "+marketName))) selection = selection.replace(/(^|\\/)0(?=\\/|$)/g, "$1X");
     if(["yes","var","evet"].includes(normalizedName))selection="Var";
     else if(["no","yok","hayir"].includes(normalizedName))selection="Yok";
     else if(normalizedName.startsWith("over")||normalizedName.startsWith("ust"))selection=point===null?"Üst":"Üst "+point;
     else if(normalizedName.startsWith("under")||normalizedName.startsWith("alt"))selection=point===null?"Alt":"Alt "+point;
     else if(["draw","tie","beraberlik","x"].includes(normalizedName))selection="Beraberlik";
     else if(normalizedName===clean(match.home))selection="Ev Sahibi";
     else if(normalizedName===clean(match.away))selection="Deplasman";
     const marketName=String(market.name||market.key||"Bahis pazarı");
     const normalizedMarketName=clean(marketName);
     const isHomeFirstHalfGoals=/evsahibi1yari|home1sthalf|ilkyarigolvar1/.test(normalizedMarketName);
     const isAwayFirstHalfGoals=/deplasman1yari|away1sthalf|ilkyarigolvar2/.test(normalizedMarketName);
     const isBothHalvesBtts=/1yarive2yari(da)?karsilikligol|herikiyari(da)?(karsilikligol|kg)|bothhalvesbtts|bothteamstoscoreinbothhalves|bothhalvesbothteams/.test(normalizedMarketName);
     if(isHomeFirstHalfGoals||isAwayFirstHalfGoals){
      if(/^(ust|over)/.test(normalizedName))selection="Var";
      else if(/^(alt|under)/.test(normalizedName))selection="Yok";
     }
     if(isBothHalvesBtts){
      const paired={"evetevet":"Var/Var","yesyes":"Var/Var","varvar":"Var/Var","evethayir":"Var/Yok","yesno":"Var/Yok","varyok":"Var/Yok","hayirevet":"Yok/Var","noyes":"Yok/Var","yokevet":"Yok/Var","hayirhayir":"Yok/Yok","nono":"Yok/Yok","yokyok":"Yok/Yok"};
      if(paired[normalizedName])selection=paired[normalizedName];
     }
     
     const sourceIdentity=[sourceProvider,sourceBookmaker,sourceMarketKey,marketName,point??"",clean(best.item.description||"")].join("|");
     const recognizedRule = betRules.identifyMarket({ key: sourceMarketKey, name: marketName });
     if (!recognizedRule) continue;
     const normalizedSelection = betRules.normalizeSelection(selection, recognizedRule.type, match);
     if (!normalizedSelection) continue;
     const outputRow = {
      marketKey:"odds:"+(["both_halves_btts","first_half_home_goal","first_half_away_goal"].includes(recognizedRule.key)?recognizedRule.key:sourceMarketKey),
      settlementMarketKey:recognizedRule.key==="btts_h1"?"btts_first_half":recognizedRule.key==="btts_h2"?"btts_second_half":["first_half_result_btts","first_half_home_goal","first_half_away_goal","both_halves_btts"].includes(recognizedRule.key)?recognizedRule.key:sourceMarketKey,
      market:marketName,
      point,
      selection,
      originalSelection:String(best.item.name),
      description:best.item.description||null,
      probability:+(best.probability*100).toFixed(2),
      odds:best.item.price,
      probabilitySource:items.length>1?"Sağlayıcı oranlarından normalize edilmiş piyasa olasılığı":"Tek taraflı oran; normalize edilmemiş ham ima edilen olasılık",
      oneSidedMarket:items.length===1,
      sourceProvider,
      bookmaker:sourceBookmaker,
      sourceIdentity:sourceIdentity+"|"+norm(selection),
      updatedAt:market.updatedAt||result.updatedAt||null
     };
     output.push(outputRow);
     // İzinli kupon pazarlarında yalnızca favori sonucu değil, modelin seçebileceği tüm gerçek oranlı sonuçları sakla.
     for (const entry of ranked) {
      if (norm(entry.item.name) === norm(best.item.name)) continue;
      const candidateRaw = String(entry.item.name);
      const candidateName = clean(candidateRaw);
      let candidateSelection = candidateRaw;
      if (/halftime_fulltime|iyms|1yari.*macsonucu/.test(clean(sourceMarketKey+" "+marketName))) candidateSelection = candidateSelection.replace(/(^|\\/)0(?=\\/|$)/g, "$1X");
      if (["yes","true","gg"].includes(candidateName)) candidateSelection = "Var";
      else if (["no","false","ng"].includes(candidateName)) candidateSelection = "Yok";
      else if (["over","up"].includes(candidateName)) candidateSelection = "Üst " + point;
      else if (["under","down"].includes(candidateName)) candidateSelection = "Alt " + point;
      else if (["draw","tie"].includes(candidateName)) candidateSelection = "X";
      else if (["home","home win"].includes(candidateName)) candidateSelection = "1";
      else if (["away","away win"].includes(candidateName)) candidateSelection = "2";
      if(isHomeFirstHalfGoals||isAwayFirstHalfGoals){
       if(/^(ust|over)/.test(candidateName))candidateSelection="Var";
       else if(/^(alt|under)/.test(candidateName))candidateSelection="Yok";
      }
      if(isBothHalvesBtts){
       const paired={"evetevet":"Var/Var","yesyes":"Var/Var","varvar":"Var/Var","evethayir":"Var/Yok","yesno":"Var/Yok","varyok":"Var/Yok","hayirevet":"Yok/Var","noyes":"Yok/Var","yokevet":"Yok/Var","hayirhayir":"Yok/Yok","nono":"Yok/Yok","yokyok":"Yok/Yok"};
       if(paired[candidateName])candidateSelection=paired[candidateName];
      }
      
      const candidateType = couponEngine.classify({
       market:marketName, market_key:"odds:"+sourceMarketKey, point,
       pick:{selection:candidateSelection}
      });
      if (!betRules.normalizeSelection(candidateSelection, recognizedRule.type, match)) continue;
      output.push({
       ...outputRow,
       selection:candidateSelection,
       originalSelection:candidateSelection,
       odds:entry.item.price,
       probability:+(entry.probability*100).toFixed(2),
       sourceIdentity:sourceIdentity+"|"+norm(candidateSelection)
      });
     }
     const firstHalfCorrectScore = /correctscoreh1|ilkyaridogruskor|ilkyaridigerskor|firsthalfcorrectscore/.test(clean(sourceMarketKey+" "+marketName));
     const otherOutcome = firstHalfCorrectScore ? ranked.find(entry => ["diger","other"].includes(clean(entry.item.name))) : null;
     if (otherOutcome && betRules.normalizeSelection(String(otherOutcome.item.name), recognizedRule.type, match)) {
      output.push({
       ...outputRow,
       selection: String(otherOutcome.item.name),
       originalSelection: String(otherOutcome.item.name),
       odds: otherOutcome.item.price,
       probability: +(otherOutcome.probability*100).toFixed(2),
       scoreOutcomes: items.map(entry => String(entry.name)),
       sourceIdentity: sourceIdentity + "|other"
      });
     }
    }
   }
  }
 }
 return output;
}
function playerPicksFor(match, insights) {
 const reference = insights?.matches?.[String(match?.id)];
 if (!reference) return [];
 const definitions = [
  { key: "player_goal", market: "Oyuncu Gol Atar", list: "goalCandidates", field: "goalProbability", yes: "Gol Atar", no: "Gol Atmaz" },
  { key: "player_assist", market: "Oyuncu Asist Yapar", list: "assistCandidates", field: "assistProbability", yes: "Asist Yapar", no: "Asist Yapmaz" },
  { key: "player_card", market: "Oyuncu Kart Görür", list: "cardCandidates", field: "cardProbability", yes: "Kart Görür", no: "Kart Görmez" }
 ];
 const output = [];
 for (const side of ["home", "away"]) {
  const teamKey = reference[side + "Key"];
  const team = teamKey ? insights.teams?.[teamKey] : null;
  if (!team) continue;
  for (const definition of definitions) {
   for (const player of team[definition.list] || []) {
    const raw = player?.[definition.field];
    if (raw === null || raw === undefined || !Number.isFinite(Number(raw)) || !player.name) continue;
    const samples = Number(player.appearances ?? player.matchesWithEvent) || 0;
    if (samples < 1) continue;
    const probability = Math.max(0, Math.min(1, Number(raw) / 100));
    const yes = probability >= 0.5;
    output.push({
     marketKey: definition.key,
     market: definition.market,
     point: null,
     selection: yes ? definition.yes : definition.no,
     probability: Number((Math.max(probability, 1 - probability) * 100).toFixed(2)),
     description: player.name,
     probabilitySource: "Oyuncu geçmişi · ESPN",
     sourceProvider: "Tahminsel",
     bookmaker: null,
     sourceIdentity: "player:" + teamKey + ":" + norm(player.name)
    });
   }
  }
 }
 return output;
}
function playerBetOutcome(snapshot, match) {
 const key = snapshot.settlementMarketKey || snapshot.marketKey;
 if (!["player_goal", "player_assist", "player_card"].includes(key)) return null;
 const playerName = String(snapshot.description || snapshot.playerName || "");
 const rows = match.statistics?.playerStatistics || [];
 const player = rows.find(item => norm(item.player || item.name || "") === norm(playerName));
 if (!player) return null;
 let actual = null;
 if (key === "player_goal") {
  const raw = player.goals ?? player.totalGoals;
  if (raw === null || raw === undefined || raw === "") return null;
  actual = Number(raw) > 0;
 } else if (key === "player_assist") {
  const raw = player.assists ?? player.totalAssists;
  if (raw === null || raw === undefined || raw === "") return null;
  actual = Number(raw) > 0;
 } else {
  const yellow = player.yellowCards ?? player.yellow_cards;
  const red = player.redCards ?? player.red_cards;
  if ((yellow === null || yellow === undefined || yellow === "") &&
      (red === null || red === undefined || red === "")) return null;
  actual = Number(yellow || 0) + Number(red || 0) > 0;
 }
 const selection = norm(snapshot.selection);
 const yes = ["golatar", "asistyapar", "kartgorur", "evet", "var", "yes"].includes(selection);
 const no = ["golatmaz", "asistyapmaz", "kartgormez", "hayir", "yok", "no"].includes(selection);
 if (!yes && !no) return null;
 return yes === actual;
}
function picksFor(match, feature, rows, insights) {
 couponMappingDiagnostics.matches++;
 const providerRows = oddsPicksFor(match);
 const playerRows = playerPicksFor(match, insights);
 const sourceRows = [...providerRows, ...playerRows];
 const grouped = new Map();
 for (const row of sourceRows) {
  const groupKey = [
   row.marketKey || "", row.settlementMarketKey || "", row.market || "",
   row.point ?? "", row.sourceProvider || "", row.bookmaker || "", row.description || ""
  ].join("|");
  if (!grouped.has(groupKey)) grouped.set(groupKey, { sourceRows: [], market: {
   market_key: row.marketKey || row.settlementMarketKey || "",
   name: row.market || "Bahis pazarı",
   point: row.point ?? null,
   updatedAt: row.updatedAt || null,
   sourceProvider: row.sourceProvider || "Tahminsel",
   bookmaker: row.bookmaker || null,
   outcomes: []
  }});
  const group = grouped.get(groupKey);
  group.sourceRows.push(row);
  group.market.outcomes.push({
   name: row.selection,
   odds: row.odds ?? null,
   model_probability: row.probabilitySource === "Oyuncu geçmişi · ESPN" ? row.probability : null,
   description: row.description || null,
   updatedAt: row.updatedAt || null
  });
 }
 const groupList = [...grouped.values()];
 const analysis = predictionEngineV3.analyze(match, rows, groupList.map(item => item.market), Date.now());
 const sourceByMarket = new Map(groupList.map(item => [
  [item.market.market_key, item.market.name, item.market.point ?? "", item.market.sourceProvider, item.market.bookmaker || "", item.market.outcomes.map(x => norm(x.name)).join(",")].join("|"),
  item.sourceRows
 ]));
 const picks = [];
 for (const tab of analysis.tabs) {
  for (const market of tab.markets) {
   const groupKey = [
    market.marketKey || "", market.market, market.line ?? "",
    market.provider || "", market.bookmaker || "",
    market.outcomes.map(x => norm(x.selection)).join(",")
   ].join("|");
   const sourceGroup = sourceByMarket.get(groupKey) || groupList.find(item =>
    item.market.market_key === market.marketKey &&
    item.market.name === market.market &&
    (item.market.point ?? null) === (market.line ?? null) &&
    (item.market.sourceProvider || null) === (market.provider || null)
   )?.sourceRows || [];
   for (const outcome of market.outcomes) {
    if (outcome.probability === null) continue;
    const source = sourceGroup.find(row => norm(row.selection) === norm(outcome.selection)) ||
     sourceRows.find(row => row.marketKey === market.marketKey && row.market === market.market && norm(row.selection) === norm(outcome.selection));
    if (!source) continue;
    const rule = betRules.identifyMarket({
     key: String(source.settlementMarketKey || source.marketKey || "").replace(/^odds:/, ""),
     name: source.market
    });
    const normalized = rule ? betRules.normalizeSelection(source.selection, rule.type, match) : null;
    const settlementMarketKey = source.settlementMarketKey || (rule?.key || source.marketKey);
    const sourceIdentity = source.sourceIdentity ||
     [market.marketKey, market.market, market.line ?? "", norm(outcome.selection), source.sourceProvider || ""].join("|");
    const type = couponEngine.classify({
     market: source.market,
     market_key: settlementMarketKey,
     point: source.point,
     pick: { selection: source.selection }
    });
    if (type) {
     couponMappingDiagnostics.modelPicks[type] = (couponMappingDiagnostics.modelPicks[type] || 0) + 1;
     if (source.sourceProvider) couponMappingDiagnostics.providerRows[type] = (couponMappingDiagnostics.providerRows[type] || 0) + 1;
     couponMappingDiagnostics.matchedRows[type] = (couponMappingDiagnostics.matchedRows[type] || 0) + 1;
    }
    picks.push({
     marketKey: source.marketKey || market.marketKey,
     settlementMarketKey,
     market: source.market || market.market,
     point: source.point ?? market.line ?? null,
     selection: source.selection,
     originalSelection: source.originalSelection || source.selection,
     description: source.description || null,
     probability: outcome.probability,
     odds: outcome.odds ?? source.odds ?? null,
     edge: outcome.edge,
     expectedValue: outcome.expectedValue,
     samples: market.samples,
     riskLevel: riskLevelForProbability(outcome.probability),
     probabilitySource: "Tahminsel istatistik modeli",
     oneSidedMarket: source.oneSidedMarket === true,
     sourceProvider: source.sourceProvider || "Tahminsel",
     bookmaker: source.bookmaker || null,
     sourceIdentity,
     selectionNormalized: normalized || null
    });
   }
  }
 }
 return picks;
}

function numericStat(stat){
 const raw=stat?.value??stat?.displayValue??stat?.display_value;
 if(raw===null||raw===undefined||raw==="")return null;
 const value=Number(String(raw).replace(",",".").replace(/[^0-9.+-]/g,""));
 return Number.isFinite(value)?value:null;
}
function statValue(team,patterns){
 const stats=team?.statistics||[];
 for(const stat of stats){
  const name=norm(stat.name||stat.abbreviation||stat.displayName||"");
  if(patterns.some(pattern=>pattern.test(name))){
   const value=numericStat(stat);if(value!==null)return value;
  }
 }
 return null;
}
function settleStatMarket(snapshot,match,hg,ag,htH,htA){
 const label=norm([snapshot.market,snapshot.marketKey,snapshot.settlementMarketKey].join(" "));
 const selection=norm(snapshot.selection);
 const over=/^(over|ust)/.test(selection),under=/^(under|alt)/.test(selection);
 const hasLine=snapshot.point!==null&&snapshot.point!==undefined&&snapshot.point!=="";
 const line=hasLine?Number(snapshot.point):NaN;
 const teams=match.statistics?.teamStatistics||match.statistics?.teams||[];
 const home=teams.find(t=>norm(t.team||t.name||"")===norm(match.home));
 const away=teams.find(t=>norm(t.team||t.name||"")===norm(match.away));
 const isTotalLine=Number.isFinite(line)&&(over||under);
 const compare=(actual)=>over?actual>line:under?actual<line:null;
 if(/bothteamstoscore|karsilikligol|btts/.test(label)){
  const yes=hg>0&&ag>0;return ["var","yes","evet"].includes(selection)?yes:["yok","no","hayir"].includes(selection)?!yes:null;
 }
 if(/halftimefulltime|iyms/.test(label)){
  if(!Number.isFinite(htH)||!Number.isFinite(htA))return null;
  const side=(h,a)=>h>a?"1":h<a?"2":"X";
  const actual=side(htH,htA)+"/"+side(hg,ag);
  return betRules.normalizeSelection(snapshot.selection,"combo",match)===betRules.normalizeSelection(actual,"combo",match);
 }
 if(/matchwinner|matchresult|1x2|macsonucu/.test(label)){
  const expected=hg>ag?"1":hg<ag?"2":"x";
  const value=selection.replace(/[^a-z0-9]/g,"");
  if(["home","evsahibi","1"].includes(value))return expected==="1";
  if(["draw","tie","beraberlik","x"].includes(value))return expected==="x";
  if(["away","deplasman","2"].includes(value))return expected==="2";
 }
 if(/totalgoals|macgol|toplamgol|goals/.test(label)&&isTotalLine){
  if(/firsthalf|1sthalf|iyari/.test(label)){if(!Number.isFinite(htH)||!Number.isFinite(htA))return null;return compare(htH+htA);}
  if(/secondhalf|2ndhalf|2yari/.test(label)){if(!Number.isFinite(htH)||!Number.isFinite(htA))return null;return compare(hg+ag-htH-htA);}
  return compare(hg+ag);
 }
 const statDefinitions=[
  {test:/corner|korner/,patterns:[/cornerkick/,/corners/],name:"corners"},
  {test:/shotsontarget|shotsongoal|isabetlisut/,patterns:[/shotsontarget/,/shotsongoal/,/ontarget/],name:"shotsOnTarget"},
  {test:/shot|sut/,patterns:[/totalshots/,/^shots$/],name:"shots"},
  {test:/foul|faul/,patterns:[/fouls/],name:"fouls"},
  {test:/yellowcard|sarikart/,patterns:[/yellowcard/],name:"yellow"},
  {test:/redcard|kirmizikart/,patterns:[/redcard/],name:"red"},
  {test:/card|kart/,patterns:[/totalcards/,/^cards$/],name:"cards"},
  {test:/offside|ofsayt/,patterns:[/offsides/],name:"offsides"},
  {test:/throwin|tac/,patterns:[/throwins/],name:"throwIns"},
  {test:/goalkick|kalevurus/,patterns:[/goalkicks/],name:"goalKicks"},
  {test:/save|kurtaris/,patterns:[/saves/],name:"saves"}
 ];
 const definition=statDefinitions.find(item=>item.test.test(label));
 if(definition&&isTotalLine){
  const read=(team)=>{
   if(!team)return null;
   if(definition.name==="cards"){
    const direct=statValue(team,definition.patterns);if(direct!==null)return direct;
    const yellow=statValue(team,[/yellowcard/]),red=statValue(team,[/redcard/]);
    return yellow===null&&red===null?null:(yellow||0)+(red||0);
   }
   return statValue(team,definition.patterns);
  };
  const h=read(home),a=read(away);
  const desc=norm(snapshot.description||"");
  let actual=null;
  if(desc&&home&&desc===norm(match.home))actual=h;
  else if(desc&&away&&desc===norm(match.away))actual=a;
  else if(h!==null&&a!==null)actual=h+a;
  if(actual!==null)return compare(actual);
 }
 const playerRows=match.statistics?.playerStatistics||[];
 const playerName=String(snapshot.description||snapshot.selection||"");
 const player=playerRows.find(p=>norm(p.player||p.name||"")===norm(playerName));
 if(player&&isTotalLine&&definition){
  const actual=statValue(player,definition.patterns);
  if(actual!==null)return compare(actual);
 }
 return null;
}
function outcome(snapshot,match,historyRows=[]){
 const hg=Number(match.homeScore),ag=Number(match.awayScore);
 if(!isCompletedMatchForSettlement(match)||!Number.isFinite(hg)||!Number.isFinite(ag))return null;
 const history=(historyRows||[]).find(row=>norm(row.home)===norm(match.home)&&norm(row.away)===norm(match.away)&&Math.abs(Date.parse(row.date||"")-Date.parse(match.date||""))<36*3600000)||{};
  const rawHtH=match.halfTimeHomeScore??match.htHomeScore??history.ht_home,rawHtA=match.halfTimeAwayScore??match.htAwayScore??history.ht_away;
  const htH=rawHtH===null||rawHtH===undefined||rawHtH===""?NaN:Number(rawHtH),htA=rawHtA===null||rawHtA===undefined||rawHtA===""?NaN:Number(rawHtA);
 const key=snapshot.settlementMarketKey||snapshot.marketKey,sel=snapshot.selection,point=snapshot.point;
 if(["player_goal","player_assist","player_card"].includes(key))return playerBetOutcome(snapshot,match);
 if(key==="match_result"||key==="h2h_3_way")return sel===(hg>ag?"Ev Sahibi":hg<ag?"Deplasman":"Beraberlik");
 if(key==="double_chance"){
  const result=hg>ag?"1":hg<ag?"2":"X";
  const value=String(snapshot.originalSelection||sel).toLowerCase().replace(/[^a-z0-9]/g,"");
  const aliases={"1ve0":"1x","0ve1":"1x","1ve2":"12","2ve1":"12","0ve2":"x2","2ve0":"x2","1x":"1x","12":"12","x2":"x2"};
  const choice=aliases[value]||value;
  return choice==="1x"?(result==="1"||result==="X"):choice==="12"?(result==="1"||result==="2"):choice==="x2"?(result==="X"||result==="2"):null;
 }
 if(key==="correct_score")return sel===hg+":"+ag;
 if(key==="correct_score_h1"){if(!Number.isFinite(htH)||!Number.isFinite(htA))return null;const actual=htH+":"+htA;if(["diger","other"].includes(norm(sel))){const listed=new Set((snapshot.scoreOutcomes||[]).map(value=>{const match=String(value).match(/(\d+)\s*[-:–]\s*(\d+)/);return match?Number(match[1])+":"+Number(match[2]):null;}).filter(Boolean));return !listed.has(actual);}return sel===actual;}
 if(key==="halftime_fulltime"){if(!Number.isFinite(htH)||!Number.isFinite(htA))return null;const s=(h,a)=>h>a?"1":h<a?"2":"X";const actual=s(htH,htA)+"/"+s(hg,ag);return betRules.normalizeSelection(sel,"combo",match)===betRules.normalizeSelection(actual,"combo",match);}
 if(key==="first_half_result_btts"){if(!Number.isFinite(htH)||!Number.isFinite(htA))return null;const side=htH>htA?"1":htH<htA?"2":"x";const actual=side+"_"+(htH>0&&htA>0?"yes":"no");return betRules.normalizeSelection(sel,"firstHalfCombo",match)===actual;}
 if(key.startsWith("total_goals_")||key==="alternate_totals"||key==="totals"){
  if(point===null||point===undefined)return null;
  return sel.startsWith("Üst")?hg+ag>point:sel.startsWith("Alt")?hg+ag<point:null;
 }
 if(key==="first_half_total_goals"||key==="second_half_total_goals"){if(!Number.isFinite(htH)||!Number.isFinite(htA))return null;const goals=key==="first_half_total_goals"?htH+htA:hg+ag-htH-htA;return sel.startsWith("Üst")?goals>point:goals<point;}
 if(key==="first_half_result"||key==="second_half_result"){if(!Number.isFinite(htH)||!Number.isFinite(htA))return null;const h=key==="first_half_result"?htH:hg-htH,a=key==="first_half_result"?htA:ag-htA;return sel===(h>a?"Ev Sahibi":h<a?"Deplasman":"Beraberlik");}
 if(key==="btts")return sel==="Var"?(hg>0&&ag>0):!(hg>0&&ag>0);
 if(key==="btts_first_half")return Number.isFinite(htH)&&Number.isFinite(htA)?(sel==="Var"?(htH>0&&htA>0):!(htH>0&&htA>0)):null;
 if(key==="first_half_goal_home"||key==="first_half_home_goal")return Number.isFinite(htH)?(sel==="Var"?htH>0:htH===0):null;
 if(key==="first_half_goal_away"||key==="first_half_away_goal")return Number.isFinite(htA)?(sel==="Var"?htA>0:htA===0):null;
 if(key==="btts_second_half"){if(!Number.isFinite(htH)||!Number.isFinite(htA))return null;const yes=hg-htH>0&&ag-htA>0;return sel==="Var"?yes:!yes;}
 if(key==="both_halves_btts"){const actual=betRules.settleBothHalvesBtts(htH,htA,hg,ag);return actual===null?null:betRules.normalizeSelection(sel,"bothHalvesBtts",match)===actual;}
 if(key==="both_halves_over15"){if(!Number.isFinite(htH)||!Number.isFinite(htA))return null;const yes=htH+htA>=2&&hg+ag-htH-htA>=2;return sel==="Var"?yes:!yes;}
 return settleStatMarket(snapshot,match,hg,ag,htH,htA);
}
const candidateMap=new Map((latest.matches||[]).filter(m=>m&&m.id).map(m=>[String(m.id),{...m}]));
for(const result of oddsData.results||[]){
 const home=String(result.home||String(result.match||"").split(" - ")[0]||"").trim();
 const away=String(result.away||String(result.match||"").split(" - ")[1]||"").trim();
 const kickoff=String(result.kickoff||"");
 const kickoffMs=Date.parse(kickoff);
 if(!home||!away||!Number.isFinite(kickoffMs)||kickoffMs<Date.now()||kickoffMs>Date.now()+30*24*3600000)continue;
 const candidates=[...candidateMap.values()].filter(item=>
  norm(item.home)===norm(home)&&norm(item.away)===norm(away)&&
  Number.isFinite(Date.parse(item.date))&&Math.abs(Date.parse(item.date)-kickoffMs)<=4*3600000
 );
 const exact=candidates.filter(item=>String(item.leagueSlug||"")===String(result.league||""));
 const existing=exact.length===1?exact[0]:candidates.length===1?candidates[0]:null;
 const sourceLeague=String(result.league||"");
 const sourceProvider=String(result.sourceProvider||"unknown");
 if(existing){
  existing.oddsSourceLeagues=[...new Set([...(existing.oddsSourceLeagues||[]),sourceLeague].filter(Boolean))];
  if(!existing.leagueName&&result.leagueName)existing.leagueName=result.leagueName;
  if(!existing.country&&result.country)existing.country=result.country;
  continue;
 }
 const id=result.eventId
  ?"odds-"+sourceProvider.toLowerCase().replace(/[^a-z0-9]+/g,"-")+"-"+String(result.eventId)
  :"odds-"+sourceProvider.toLowerCase().replace(/[^a-z0-9]+/g,"-")+"-"+norm(home)+"-"+norm(away)+"-"+kickoff.slice(0,10);
 if(candidateMap.has(id))continue;
 candidateMap.set(id,{
  id,eventId:result.eventId||null,league:result.leagueName||"",leagueName:result.leagueName||"",
  country:result.country||null,leagueSlug:sourceLeague||"odds-"+sourceProvider.toLowerCase(),
  home,away,date:kickoff,status:"scheduled",completed:false,markets:[],
  oddsSourceLeagues:sourceLeague?[sourceLeague]:[],fixtureSource:"market-odds"
 });
}
const candidateMatches=[...candidateMap.values()];
const matches=[...(latest.matches||[]),...(archive.matches||[]),...candidateMatches];
const byId=new Map(matches.map(m=>[String(m.id),m]));
const matchesByTeams = new Map();
for (const item of matches) {
 const key = norm(item.home) + "|" + norm(item.away);
 if (!matchesByTeams.has(key)) matchesByTeams.set(key, []);
 matchesByTeams.get(key).push(item);
}
const archiveHistoryByLeague = new Map();
for (const item of archive.matches || []) {
 if (!item.completed || !item.leagueSlug || item.statistics?.statisticsStatus !== "available") continue;
 const row = {
  date:String(item.date||"").slice(0,10), home:item.home, away:item.away,
  ft_home:item.homeScore, ft_away:item.awayScore, ht_home:null, ht_away:null
 };
 if (!archiveHistoryByLeague.has(item.leagueSlug)) archiveHistoryByLeague.set(item.leagueSlug,[]);
 archiveHistoryByLeague.get(item.leagueSlug).push(row);
}
for (const rows of archiveHistoryByLeague.values()) rows.sort((a,b)=>String(a.date).localeCompare(String(b.date)));
let reopenedInvalidSettlements=0;
for(const snapshot of file.snapshots){
 if(snapshot.status!=="settled")continue;
 const match=byId.get(String(snapshot.matchId));
 if(!match||isCompletedMatchForSettlement(match))continue;
 snapshot.status="pending";snapshot.result=null;snapshot.settledAt=null;
 snapshot.finalScore=null;snapshot.halfTimeScore=null;reopenedInvalidSettlements++;
}

const repairedHistoricalNesineMarketNames=repairNesineSnapshotMarketNames(file.snapshots,oddsData.results||[]);
const snapshotsBeforeMarketValidation=file.snapshots.length;
file.snapshots=file.snapshots.filter(snapshot=>{
 if(snapshot.status==="settled")return true;
 const source=String(snapshot.probabilitySource||"");
 const isProviderOdds=source.startsWith("Sağlayıcı oranlarından")||source.startsWith("Tek taraflı oran");
 if(!isProviderOdds)return true;
 const key=String(snapshot.settlementMarketKey||snapshot.marketKey||"").replace(/^odds:/,"");
 const rule=betRules.identifyMarket({key,name:snapshot.market});
 return Boolean(rule&&betRules.normalizeSelection(snapshot.selection,rule.type,{home:snapshot.home,away:snapshot.away}));
});
const filteredUnrecognizedProviderPicks=snapshotsBeforeMarketValidation-file.snapshots.length;
const byKey=new Map(file.snapshots.map(s=>[s.id,s]));
const PICK_CUTOFF_MS=0; // Başlamamış tüm maçlarda, başlama saatine bakılmaksızın tercih üret.
let created=0,settled=0,skippedInsideCutoff=0;
for(const m of candidateMatches){
 if(m.completed||!m.id||!m.home||!m.away)continue;
 const kickoff=Date.parse(m.date);if(!Number.isFinite(kickoff)||kickoff<Date.now())continue;
 // Başlamamış tüm maçlar için, başlama saatine bakılmaksızın tercih üretilir.
 if(kickoff-Date.now()<=PICK_CUTOFF_MS){skippedInsideCutoff++;continue;}
 const baseRows=latest.stats_history?.[m.leagueSlug]||[];
 const archiveRows=(archiveHistoryByLeague.get(m.leagueSlug)||[]).filter(x=>String(x.date)<String(m.date||"").slice(0,10));
 const historyMap=new Map();
 for(const row of [...baseRows,...archiveRows]){const k=[String(row.date||"").slice(0,10),norm(row.home),norm(row.away)].join("|");historyMap.set(k,{...(historyMap.get(k)||{}),...row});}
 const historyRows=[...historyMap.values()].filter(row=>String(row.date||"")<String(m.date||"").slice(0,10)).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 for(const pick of picksFor(m,null,historyRows,playerInsights)){
  const id=[m.id,pick.marketKey,pick.point??"",pick.sourceIdentity||"model"].join("|");
  const existing=byKey.get(id);
  if(existing){
   if(!existing.riskLevel&&pick.probabilitySource==="Tahminsel istatistik modeli")existing.riskLevel=pick.riskLevel||riskLevelForProbability(existing.probability);
   // Model tahmini değişmeden kalır; sonradan doğrulanan bookmaker fiyatı yalnızca eksik odds alanını tamamlar.
   if(existing.status==="pending"&&existing.selection===pick.selection&&!(Number(existing.odds)>1)&&Number(pick.odds)>1&&pick.probabilitySource==="Tahminsel istatistik modeli"){
    existing.odds=pick.odds;
    existing.sourceProvider=pick.sourceProvider||existing.sourceProvider;
    existing.bookmaker=pick.bookmaker||existing.bookmaker;
    existing.probabilitySource=pick.probabilitySource;
   }
   continue;
  }
  const row={id,matchId:String(m.id),league:m.league||"",leagueSlug:m.leagueSlug||"",home:m.home,away:m.away,kickoff:m.date,marketKey:pick.marketKey,settlementMarketKey:pick.settlementMarketKey||pick.marketKey,market:pick.market,point:pick.point,selection:pick.selection,originalSelection:pick.originalSelection||null,description:pick.description||null,scoreOutcomes:pick.scoreOutcomes||null,probability:pick.probability,odds:pick.odds??null,riskLevel:pick.riskLevel||null,probabilitySource:pick.probabilitySource||"Tahminsel istatistik modeli",oneSidedMarket:pick.oneSidedMarket===true,sourceProvider:pick.sourceProvider||"Tahminsel",bookmaker:pick.bookmaker||null,sourceIdentity:pick.sourceIdentity||"model",status:"pending",createdAt:new Date().toISOString(),result:null};
  file.snapshots.push(row);byKey.set(id,row);created++;
 }
}
for(const s of file.snapshots){
 if(s.status!=="pending")continue;
 const teamMatches = matchesByTeams.get(norm(s.home) + "|" + norm(s.away)) || [];
 const kickoffMs = Date.parse(s.kickoff || "");
 const m=byId.get(String(s.matchId))||teamMatches.find(item=>
 Number.isFinite(Date.parse(item.date))&&Number.isFinite(kickoffMs)&&Math.abs(Date.parse(item.date)-kickoffMs)<36*3600000
);if(!m)continue;
 const won=outcome(s,m,latest.stats_history?.[m.leagueSlug]||[]);
 if(won===null)continue;
 s.status="settled";s.result=won?"correct":"wrong";s.settledAt=new Date().toISOString();s.finalScore=String(m.homeScore)+":"+String(m.awayScore);s.halfTimeScore=(m.halfTimeHomeScore??m.htHomeScore)!=null?String(m.halfTimeHomeScore??m.htHomeScore)+":"+(m.halfTimeAwayScore??m.htAwayScore):null;settled++;
}
file.generatedAt=new Date().toISOString();
const sourceSummary={};
for(const row of file.snapshots){const key=row.sourceProvider||"Tahminsel";sourceSummary[key]=(sourceSummary[key]||0)+1;}
const allUpcoming=candidateMatches.filter(m=>!m.completed&&m.id&&m.home&&m.away&&Number.isFinite(Date.parse(m.date))&&Date.parse(m.date)>=Date.now()&&Date.parse(m.date)<=Date.now()+30*24*3600000);
const upcoming=allUpcoming.filter(m=>Date.parse(m.date)-Date.now()>PICK_CUTOFF_MS);
const availableGroups=new Set();
const oneSidedGroups=new Set();
const matchesWithOddsSet=new Set();
for(const match of upcoming){
 for(const result of oddsData.results||[]){
  const home=result.home||String(result.match||"").split(" - ")[0];
  const away=result.away||String(result.match||"").split(" - ")[1];
  if(norm(home)!==norm(match.home)||norm(away)!==norm(match.away))continue;
  // Kaynaklar farklı lig slug biçimleri kullanabilir. Ev/deplasman sırası ve
  // maç saati eşleştiğinde slug farkı gerçek bahis verisini kapsam dışı bırakmamalı.
  const rk=Date.parse(result.kickoff||""),mk=Date.parse(match.date||"");
  if(Number.isFinite(rk)&&Number.isFinite(mk)&&Math.abs(rk-mk)>4*3600000)continue;
  for(const book of result.bookmakers||[])for(const market of book.markets||[]){
   const grouped=new Map();
   for(const item of market.outcomes||[]){
    const price=Number(item.price);
    if(!item.name||!Number.isFinite(price)||price<=1)continue;
    const point=item.point==null||item.point===""?null:Number(item.point);
    const description=norm(item.description||"");
    const groupKey=[point===null?"":point,description].join("|");
    if(!grouped.has(groupKey))grouped.set(groupKey,{point,description,items:[]});
    grouped.get(groupKey).items.push(item);
   }
   for(const group of grouped.values()){
    const provider=String(result.sourceProvider||"unknown");
    const bookmaker=String(book.name||book.key||provider);
    const marketKey=String(market.key||market.name||"unknown");
    const marketName=String(market.name||market.key||"Bahis pazarı");
    const identity=[provider,bookmaker,marketKey,marketName,group.point??"",group.description].join("|");
    const fullKey=[match.id,identity].join("|");
    availableGroups.add(fullKey);
    matchesWithOddsSet.add(String(match.id));
    if(group.items.length===1)oneSidedGroups.add(fullKey);
   }
  }
 }
}
const upcomingMatchIds = new Set(upcoming.map(m => String(m.id)));
const snapshotsThisScope=file.snapshots.filter(s=>upcomingMatchIds.has(String(s.matchId)));
const matchesWithAnyPick = new Set(snapshotsThisScope.map(s => String(s.matchId)));
const snapshotKeys=new Set(snapshotsThisScope.filter(s=>s.sourceProvider!=="Tahminsel").map(s=>[s.matchId,s.sourceIdentity].join("|")));
const trackedGroups=new Set([...availableGroups].filter(key=>snapshotKeys.has(key)));
const trackedMatchesWithOdds=new Set([...trackedGroups].map(key=>key.split("|")[0]));
file.summary={total:file.snapshots.length,pending:file.snapshots.filter(x=>x.status==="pending").length,settled:file.snapshots.filter(x=>x.status==="settled").length,correct:file.snapshots.filter(x=>x.result==="correct").length,wrong:file.snapshots.filter(x=>x.result==="wrong").length,createdThisRun:created,settledThisRun:settled,uniqueMatches:new Set(file.snapshots.map(x=>x.matchId)).size,sourceSummary,oddsMarketsTracked:file.snapshots.filter(x=>x.sourceProvider&&x.sourceProvider!=="Tahminsel").length,oneSidedOddsPicks:file.snapshots.filter(x=>x.oneSidedMarket===true).length,coverage:{upcomingMatches:upcoming.length,matchesInside12HourCutoff:allUpcoming.length-upcoming.length,skippedInsideCutoff,matchesWithOdds:matchesWithOddsSet.size,matchesWithTrackedOdds:trackedMatchesWithOdds.size,availableOddsGroups:availableGroups.size,trackedOddsGroups:trackedGroups.size,untrackedOddsGroups:Math.max(0,availableGroups.size-trackedGroups.size),oneSidedOddsGroups:oneSidedGroups.size,matchesWithAnyPick:matchesWithAnyPick.size,matchesWithoutAnyPick:upcoming.filter(m=>!matchesWithAnyPick.has(String(m.id))).length}};
const riskGroups=new Map(["Çok yüksek","Yüksek","Orta","Düşük"].map(level=>[level,{riskLevel:level,total:0,correct:0,wrong:0,pending:0}]));
for(const row of file.snapshots){
 if(row.probabilitySource!=="Tahminsel istatistik modeli"||!row.riskLevel||!riskGroups.has(row.riskLevel))continue;
 const group=riskGroups.get(row.riskLevel);group.total++;
 if(row.status==="settled"&&row.result==="correct")group.correct++;
 else if(row.status==="settled"&&row.result==="wrong")group.wrong++;
 else group.pending++;
}
file.summary.riskPerformance=[...riskGroups.values()].map(group=>({
 ...group,settled:group.correct+group.wrong,
 accuracy:group.correct+group.wrong?Number((group.correct*100/(group.correct+group.wrong)).toFixed(2)):null
}));
const performanceGroups=new Map();
for(const row of file.snapshots){
 const key=[row.marketKey,row.point??"",row.selection||"",row.sourceProvider||"Tahminsel",row.bookmaker||"",norm(row.description||"")].join("|");
 if(!performanceGroups.has(key))performanceGroups.set(key,{marketKey:row.marketKey,market:row.market,point:row.point??null,description:row.description||null,selection:row.selection||"",sourceProvider:row.sourceProvider||"Tahminsel",bookmaker:row.bookmaker||null,total:0,correct:0,wrong:0,pending:0});
 const group=performanceGroups.get(key);
 group.total++;
 if(row.status==="settled"&&row.result==="correct")group.correct++;
 else if(row.status==="settled"&&row.result==="wrong")group.wrong++;
 else group.pending++;
}
function performanceCategory(row){
 const value=norm([row.marketKey,row.settlementMarketKey,row.market,row.description,row.selection].join(" "));
 if(/player|oyuncu|anytimegoalscorer|firstgoalscorer|lastgoalscorer|playergoals|playerassists|playercards|playershots|oyuncugol|oyuncuasist|oyuncukart|assist|scorer/.test(value))return "Oyuncu Bahisleri";
 if(/macozelbahisleri|kombineistatistikbahisleri/.test(value))return "Özel Bahisler";
 if(/corner|korner/.test(value))return "Korner";
 if(/yellowcard|redcard|totalcards|cards|kart|booking|bookings|card/.test(value))return "Kart";
 if(/shotsontarget|shotsongoal|totalshots|shots|sut|sot/.test(value))return "Şut";
 if(/foul|faul/.test(value))return "Faul";
 if(/offside|ofsayt/.test(value))return "Ofsayt";
 if(/throwin|tac/.test(value))return "Taç";
 if(/goalkick|save|kurtaris/.test(value))return "Kaleci / Kale Vuruşu";
 if(/goal|gol|btts|correctscore|iyms|half|result|h2h|doublechance|totals|macsonucu|ilkyarisonucu|ikinciyarisonucu|1ysonucu|2ysonucu|1y[12x]|2y[12x]|ilkyarimacsonucu|macsonudogruskor|ilkyaridogruskor|karsilikligol|ciftesans|ciftsans|cskg|tekcift|hndms|handicap|handikap|asianhandicap|1yarisonucu|2yarisonucu|1yariskoru|1yaritekcift|macskoru|ms25|hangitakimkacfarklakazanir|hangitakimturatlar|1ypuan|(^iy$)|bilyoneriy|bilyoneriymarket|bilyoneriy|bilyoneri|1ypuan|turatlar|ust|alt|beraberlik|evsahibi|deplasman/.test(value))return "Gol ve Maç Sonucu";
 return "Türü Belirlenemeyen";
}
const categoryGroups=new Map(["Gol ve Maç Sonucu","Korner","Kart","Oyuncu Bahisleri","Şut","Faul","Ofsayt","Taç","Kaleci / Kale Vuruşu","Özel Bahisler","Türü Belirlenemeyen"].map(category=>[category,{category,total:0,correct:0,wrong:0,pending:0}]));
for(const row of file.snapshots){
 const category=performanceCategory(row);
 if(!categoryGroups.has(category))categoryGroups.set(category,{category,total:0,correct:0,wrong:0,pending:0});
 const group=categoryGroups.get(category);
 group.total++;
 if(row.status==="settled"&&row.result==="correct")group.correct++;
 else if(row.status==="settled"&&row.result==="wrong")group.wrong++;
 else group.pending++;
}
const categoryStats=[...categoryGroups.values()].map(group=>({
 ...group,settled:group.correct+group.wrong,
 accuracy:group.correct+group.wrong?Number((group.correct*100/(group.correct+group.wrong)).toFixed(2)):null
})).sort((a,b)=>b.total-a.total);
const marketStats=[...performanceGroups.values()].map(group=>({
 ...group,
 accuracy:group.correct+group.wrong?Number((group.correct*100/(group.correct+group.wrong)).toFixed(2)):null
})).sort((a,b)=>b.total-a.total||String(a.market).localeCompare(String(b.market),"tr"));
const upcomingPicksByMatch=new Map();
const {date:todayDate,start:todayStart,end:tomorrowStart}=getIstanbulDayWindow();
for(const row of file.snapshots){
 const kickoffMs=Date.parse(row.kickoff||"");
 if(row.status!=="pending"||!row.matchId||!Number.isFinite(kickoffMs)||kickoffMs<todayStart||kickoffMs>=tomorrowStart||!hasRealOdds(row))continue;
 const rule=betRules.identifyMarket({key:String(row.settlementMarketKey||row.marketKey||"").replace(/^odds:/,""),name:row.market});
 if(!rule||!betRules.normalizeSelection(row.selection,rule.type,{home:row.home,away:row.away}))continue;
 const key=botPickMatchKey(row);
 if(!upcomingPicksByMatch.has(key))upcomingPicksByMatch.set(key,[]);
 upcomingPicksByMatch.get(key).push(row);
}
const botPicks=[...upcomingPicksByMatch.entries()].flatMap(([matchKey,rows])=>uniqueRowsForMatch(rows)
 .slice(0,3)
 .map(row=>({
  matchId:row.matchId||matchKey,home:row.home,away:row.away,kickoff:row.kickoff,league:row.league||"",
  marketKey:row.marketKey,settlementMarketKey:row.settlementMarketKey||row.marketKey,
  market:row.market,point:row.point??null,selection:row.selection,probability:row.probability,
  odds:row.odds??null,sourceProvider:row.sourceProvider||"Tahminsel",
  probabilitySource:row.probabilitySource||null,status:row.status
 })));
const recent=[...file.snapshots].sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||""))).slice(0,80).map(row=>({
 matchId:row.matchId,home:row.home,away:row.away,marketKey:row.marketKey,market:row.market,
 point:row.point??null,description:row.description||null,selection:row.selection,
 probability:row.probability,odds:row.odds??null,riskLevel:row.riskLevel||null,probabilitySource:row.probabilitySource||null,
 sourceProvider:row.sourceProvider||"Tahminsel",bookmaker:row.bookmaker||null,
 status:row.status,result:row.result||null,finalScore:row.finalScore||null,createdAt:row.createdAt
}));
const reviewCutoff=Date.now()-24*60*60*1000;
const reviewSnapshotsById = new Map();
const reviewSnapshotsByTeams = new Map();
for (const row of file.snapshots) {
 const id = String(row.matchId || "");
 if (id) {
  if (!reviewSnapshotsById.has(id)) reviewSnapshotsById.set(id, []);
  reviewSnapshotsById.get(id).push(row);
 }
 const teamKey = norm(row.home) + "|" + norm(row.away);
 if (!reviewSnapshotsByTeams.has(teamKey)) reviewSnapshotsByTeams.set(teamKey, []);
 reviewSnapshotsByTeams.get(teamKey).push(row);
}
const matchReviews=[...new Map(matches.filter(m=>m&&m.id&&(m.completed===true||m.status==="post"||m.status==="Final")&&Number.isFinite(Number(m.homeScore))&&Number.isFinite(Number(m.awayScore))).map(m=>[String(m.id),m])).values()]
 .map(match=>{
  const completedAt=Date.parse(match.completedAt||match.archivedAt||"")||((Date.parse(match.date||"")||0)+4*60*60*1000);
  if(!completedAt||completedAt>Date.now()||completedAt<reviewCutoff)return null;
  const candidates = [...new Set([
   ...(reviewSnapshotsById.get(String(match.id)) || []),
   ...(reviewSnapshotsByTeams.get(norm(match.home) + "|" + norm(match.away)) || [])
  ])];
  const picks=picksForMatchReview(match,candidates).map(row=>({
   marketKey:row.marketKey,market:row.market,point:row.point??null,description:row.description||null,
   selection:row.selection,sourceProvider:row.sourceProvider||"Tahminsel",bookmaker:row.bookmaker||null,
   odds:row.odds??null,probability:row.probability,status:row.status,result:row.result||null,
   finalScore:row.finalScore||null
  }));
  return {matchId:String(match.id),home:match.home,away:match.away,league:match.leagueName||match.league||"",completedAt:new Date(completedAt).toISOString(),finalScore:String(match.homeScore)+":"+String(match.awayScore),picks};
 }).filter(Boolean).sort((a,b)=>String(b.completedAt).localeCompare(String(a.completedAt)));
console.log("MAÇ SONU EŞLEŞTİRME TEŞHİSİ", JSON.stringify({
 reviews: matchReviews.slice(0, 8).map(item => ({ id: item.matchId, home: item.home, away: item.away, picks: item.picks.length })),
 settledSnapshots: file.snapshots.filter(row => row.status === "settled").slice(0, 12).map(row => ({ id: row.matchId, home: row.home, away: row.away, kickoff: row.kickoff, market: row.market }))
}));
console.log("TAHMİNSEL MODEL-ORAN EŞLEŞTİRME TEŞHİSİ", JSON.stringify(couponMappingDiagnostics));
write("bot-performance-summary.json",{version:3,generatedAt:file.generatedAt,summary:file.summary,categoryStats,marketStats,recent,matchReviews});
write("bot-picks.json",{version:1,generatedAt:new Date().toISOString(),date:todayDate,timezone:"Europe/Istanbul",matchCount:upcomingPicksByMatch.size,picks:botPicks});
write("bot-performance.json",file);
console.log("ANLAMI DOĞRULANMAYAN SAĞLAYICI TAHMİNLERİ FİLTRELENDİ:",filteredUnrecognizedProviderPicks);
console.log("YAKLAŞAN MAÇ BOT TAHMİNLERİ:",JSON.stringify({matches:upcomingPicksByMatch.size,picks:botPicks.length}));
console.log("BOT BAŞARI TAKİP GÜNCELLEMESİ");
console.log(JSON.stringify(file.summary,null,2));

console.log("Yanlış zamanda sonuçlandırıldığı için yeniden açılan tercihler:",reopenedInvalidSettlements);
console.log("Eski Nesine performans kayıtlarında pazar adı düzeltildi:",repairedHistoricalNesineMarketNames);
