"use strict";
const path=require("node:path");
const DATA=path.join(process.cwd(),"data");
const { readJson, writeJson } = require("./performance-storage.js");
const read=(name,fallback)=>readJson(DATA,name,fallback);
const write=(name,value)=>writeJson(DATA,name,value,{gzip:name==="bot-performance.json"});
const latest=read("latest.json",{matches:[],stats_history:{}});
const features=read("match-features.json",{features:{}});
const archive=read("match-archive.json",{matches:[]});
const oddsData=read("market-odds.json",{results:[]});
const v2CommentaryData=read("prediction-engine-commentary.json",{matches:[]});
const v2CommentaryByMatch=new Map((v2CommentaryData.matches||[]).map(row=>[String(row.matchId),row]));
const playerInsights=read("player-insights.json",{matches:{},teams:{}});
const MODEL_VERSION="all-markets-v3";
const { repairNesineSnapshotMarketNames } = require("./market-name-repair.js");
const { hasRealOdds, matchKey: botPickMatchKey, uniqueRowsForMatch } = require("./bot-pick-output.js");
const { picksForMatchReview } = require("./match-review.js");
const { isCompletedMatchForSettlement } = require("./match-settlement.js");
const couponEngine = require("./coupon-engine.js");
const betRules = require("./bet-market-rules.js");
const {getIstanbulDayWindow}=require("./istanbul-day-window.js");
const couponMappingDiagnostics = { matches: 0, modelPicks: {}, providerRows: {}, sameTypeRows: {}, matchedRows: {}, unmatchedExamples: [] };
const file=read("bot-performance.json",{version:2,modelVersion:MODEL_VERSION,generatedAt:null,snapshots:[]});
if(file.modelVersion!==MODEL_VERSION){file.snapshots=[];file.modelVersion=MODEL_VERSION;file.version=2;}
const poisson=(lambda,k)=>{let p=Math.exp(-lambda);for(let i=1;i<=k;i++)p*=lambda/i;return p;};
const clamp=(v,max)=>Math.max(.01,Math.min(max,v));
function norm(v){return String(v||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ı/g,"i").replace(/[^a-z0-9]/g,"");}
function riskLevelForProbability(value){const n=Number(value);if(!Number.isFinite(n))return null;const p=n>1?n/100:n;if(p<=0||p>=1)return null;const risk=1-p;return risk>=.8?"Çok yüksek":risk>=.65?"Yüksek":risk>=.4?"Orta":"Düşük";}
function avg(values){const v=values.filter(Number.isFinite);return v.length?v.reduce((s,x)=>s+x,0)/v.length:null;}
function weighted(values){const v=values.filter(Number.isFinite);if(!v.length)return null;let s=0,w=0;v.forEach((x,i)=>{const k=1+i/Math.max(1,v.length-1)*.75;s+=x*k;w+=k;});return s/w;}
function estimate(match,rows,hf,af){
 const team=(name,venue,forField,againstField)=>{const games=rows.filter(r=>venue==="home"?norm(r.home)===norm(name):norm(r.away)===norm(name));const own=games.map(r=>r[forField]).filter(Number.isFinite),against=games.map(r=>r[againstField]).filter(Number.isFinite);return {for:weighted(own),against:weighted(against),n:Math.min(own.length,against.length)};};
 const h=team(match.home,"home",hf,af),a=team(match.away,"away",af,hf);
 if(h.n<1||a.n<1||h.for===null||h.against===null||a.for===null||a.against===null)return null;
 const lh=avg(rows.map(r=>r[hf])),la=avg(rows.map(r=>r[af]));if(lh===null||la===null)return null;
 const shrink=(v,n,b)=>(v*n+b*5)/(n+5);
 const hfor=shrink(h.for,h.n,lh),hagainst=shrink(h.against,h.n,la),afor=shrink(a.for,a.n,la),aagainst=shrink(a.against,a.n,lh);
 return {home:(hfor+aagainst)/2,away:(afor+hagainst)/2,nHome:h.n,nAway:a.n};
}
function distribution(match,feature,sourceRows){
 const rows=(sourceRows||[]).map(r=>{const n=v=>v===null||v===undefined||v===""?null:Number(String(v).replace(",","."));return {...r,ft_home:n(r.ft_home),ft_away:n(r.ft_away),ht_home:n(r.ht_home),ht_away:n(r.ht_away),sh_home:n(r.ft_home)===null||n(r.ht_home)===null?null:n(r.ft_home)-n(r.ht_home),sh_away:n(r.ft_away)===null||n(r.ht_away)===null?null:n(r.ft_away)-n(r.ht_away)};});
 const first=estimate(match,rows,"ht_home","ht_away"),second=estimate(match,rows,"sh_home","sh_away"),full=estimate(match,rows,"ft_home","ft_away");
 const h=feature?.home?.venueLast10,a=feature?.away?.venueLast10,ha=h?.averages||{},aa=a?.averages||{};
 let vals=null,n=0;
 if(first&&second){vals={hf:first.home,af:first.away,hs:second.home,as:second.away};n=Math.min(first.nHome,first.nAway,second.nHome,second.nAway);}
 if(!vals){const candidate={hf:avg([ha.htFor,aa.htAgainst]),af:avg([aa.htFor,ha.htAgainst]),hs:avg([ha.secondFor,aa.secondAgainst]),as:avg([aa.secondFor,ha.secondAgainst])};const count=Math.min(Number(h?.matches)||0,Number(a?.matches)||0);if(count>0&&Object.values(candidate).every(Number.isFinite)){vals=candidate;n=count;}}
 if(!vals&&full){const firstAvg=avg(rows.map(r=>r.ht_home!==null&&r.ht_away!==null?r.ht_home+r.ht_away:null));const fullAvg=avg(rows.map(r=>r.ft_home!==null&&r.ft_away!==null?r.ft_home+r.ft_away:null));const share=firstAvg!==null&&fullAvg>0?Math.max(.3,Math.min(.65,firstAvg/fullAvg)):.45;vals={hf:full.home*share,af:full.away*share,hs:full.home*(1-share),as:full.away*(1-share)};n=Math.min(full.nHome,full.nAway);}
 if(!vals||n<1||!Object.values(vals).every(Number.isFinite))return null;
 const rates={hf:clamp(vals.hf,3.5),af:clamp(vals.af,3.5),hs:clamp(vals.hs,4.5),as:clamp(vals.as,4.5)};
 const cells=[];let total=0;
 for(let hh=0;hh<=8;hh++)for(let ha=0;ha<=8;ha++){
  const first=poisson(rates.hf,hh)*poisson(rates.af,ha);
  for(let sh=0;sh<=8;sh++)for(let sa=0;sa<=8;sa++){
   const p=first*poisson(rates.hs,sh)*poisson(rates.as,sa);
   if(p>0){cells.push({hh,ha,sh,sa,p});total+=p;}
  }
 }
 if(!total)return null;
 for(const c of cells)c.p/=total;
 return {cells,n};
}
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
      sourceIdentity:sourceIdentity+"|"+norm(selection)
     };
     output.push(outputRow);
     // İzinli kupon pazarlarında yalnızca favori sonucu değil, modelin seçebileceği tüm gerçek oranlı sonuçları sakla.
     for (const entry of ranked) {
      if (norm(entry.item.name) === norm(best.item.name)) continue;
      const candidateRaw = String(entry.item.name);
      const candidateName = clean(candidateRaw);
      let candidateSelection = candidateRaw;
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
      if (!candidateType || candidateType === "first_half_other") continue;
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
function picksFor(match,feature,rows,insights){
 const playerPicks=playerPicksFor(match,insights);
 const dist=distribution(match,feature,rows);if(!dist||dist.n<1)return [...oddsPicksFor(match),...playerPicks];
 const cells=dist.cells, markets=[];
 const add=(key,name,outs,point=null)=>{const sorted=outs.filter(x=>Number.isFinite(x.p)).sort((a,b)=>b.p-a.p);if(sorted.length)markets.push({marketKey:key,market:name,point,selection:sorted[0].name,probability:+(sorted[0].p*100).toFixed(2)});};
 const sum=(pred)=>cells.reduce((s,c)=>s+(pred(c)?c.p:0),0);
 const binary=(key,name,p,yesLabel="Var",noLabel="Yok")=>add(key,name,[{name:yesLabel,p},{name:noLabel,p:1-p}]);
 for(const line of [0.5,1.5,2.5,3.5,4.5,5.5]){const p=sum(c=>c.hh+c.ha+c.sh+c.sa>line);add("total_goals_"+line,"Toplam Gol",[{name:"Üst "+line,p},{name:"Alt "+line,p:1-p}],line);}
 binary("btts","Karşılıklı Gol",sum(c=>c.hh+c.sh>0&&c.ha+c.sa>0));
 binary("btts_first_half","İlk Yarı Karşılıklı Gol",sum(c=>c.hh>0&&c.ha>0));
 binary("first_half_home_goal","İlk Yarı Gol Var 1",sum(c=>c.hh>0));
 binary("first_half_away_goal","İlk Yarı Gol Var 2",sum(c=>c.ha>0));
 binary("btts_second_half","İkinci Yarı Karşılıklı Gol",sum(c=>c.sh>0&&c.sa>0));
 add("both_halves_btts","Her İki Yarı KG",betRules.bothHalvesBttsOutcomes(cells));
 binary("both_halves_over15","Her İki Yarı 1.5 Üst",sum(c=>c.hh+c.ha>=2&&c.sh+c.sa>=2));
 for(const [key,name,fn] of [
  ["first_half_total_goals","İlk Yarı Toplam Gol",c=>c.hh+c.ha],
  ["second_half_total_goals","İkinci Yarı Toplam Gol",c=>c.sh+c.sa]
 ]){
  for(const line of [0.5,1.5,2.5]){const p=sum(c=>fn(c)>line);add(key,name,[{name:"Üst "+line,p},{name:"Alt "+line,p:1-p}],line);}
 }
 const halfResult=(half)=>{const p={home:0,draw:0,away:0};for(const c of cells){const h=half===1?c.hh:c.sh,a=half===1?c.ha:c.sa;p[h>a?"home":h<a?"away":"draw"]+=c.p;}return p;};
 for(const [half,key,name] of [[1,"first_half_result","İlk Yarı Sonucu"],[2,"second_half_result","İkinci Yarı Sonucu"]]){const p=halfResult(half);add(key,name,[{name:"Ev Sahibi",p:p.home},{name:"Beraberlik",p:p.draw},{name:"Deplasman",p:p.away}]);}
 const firstHalfCombo={"1_yes":0,"1_no":0,"x_yes":0,"x_no":0,"2_yes":0,"2_no":0};
 for(const c of cells){
  const result=c.hh>c.ha?"1":c.hh<c.ha?"2":"x";
  const both=c.hh>0&&c.ha>0;
  firstHalfCombo[result+"_"+(both?"yes":"no")]+=c.p;
 }
 add("first_half_result_btts","İlk Yarı Sonucu ve Karşılıklı Gol",
  Object.entries(firstHalfCombo).map(([key,p])=>({name:key.replace("_yes"," ve Var").replace("_no"," ve Yok").replace(/^x ve/,"X ve"),p})));
 const htf={"1/1":0,"1/X":0,"1/2":0,"X/1":0,"X/X":0,"X/2":0,"2/1":0,"2/X":0,"2/2":0};
 const side=(h,a)=>h>a?"1":h<a?"2":"X";
 for(const c of cells)htf[side(c.hh,c.ha)+"/"+side(c.hh+c.sh,c.ha+c.sa)]+=c.p;
 add("halftime_fulltime","İY/MS",Object.entries(htf).map(([name,p])=>({name,p})));
 for(const [half,label] of [[1,"İlk Yarı"],[0,"Maç Sonu"]]){
  const scores=new Map();
  for(const c of cells){const h=half?c.hh:c.hh+c.sh,a=half?c.ha:c.ha+c.sa,k=h+":"+a;scores.set(k,(scores.get(k)||0)+c.p);}
  add(half?"correct_score_h1":"correct_score",label+" Doğru Skor",[...scores].map(([name,p])=>({name,p})));
 }
 const result={home:0,draw:0,away:0};
 for(const c of cells){const h=c.hh+c.sh,a=c.ha+c.sa;result[h>a?"home":h<a?"away":"draw"]+=c.p;}
 add("match_result","Maç Sonucu",[{name:"Ev Sahibi",p:result.home},{name:"Beraberlik",p:result.draw},{name:"Deplasman",p:result.away}]);
 const providerRows = oddsPicksFor(match);
 couponMappingDiagnostics.matches++;
 for (const row of providerRows) {
  const type = couponEngine.classify({ market:row.market, market_key:row.marketKey, point:row.point, pick:{selection:row.selection} });
  if (type) couponMappingDiagnostics.providerRows[type] = (couponMappingDiagnostics.providerRows[type] || 0) + 1;
 }
 const providerRank = value => {
  const name = norm(value);
  const index = couponEngine.PROVIDER_ORDER.findIndex(provider => name.includes(provider));
  return index < 0 ? 999 : index;
 };
 const modelRowsWithOdds = markets.map(modelPick => {
  const modelType = couponEngine.classify({
   market: modelPick.market, market_key: modelPick.marketKey, point: modelPick.point,
   pick: { selection: modelPick.selection }
  });
  if (!modelType) return modelPick;
  const matching = providerRows.filter(row => {
   const rowType = couponEngine.classify({
    market: row.market, market_key: row.marketKey, point: row.point,
    pick: { selection: row.selection }
   });
   const samePoint = modelType === "first_half_goal_1_2"
    ? Number(row.point) === 0.5
    : modelType === "iyms"
     ? row.point == null || Number(row.point) === 0
     : modelPick.point == null ? row.point == null : Number(row.point) === Number(modelPick.point);
   const sideOf = (marketKey, marketName) => {
    const value = norm(String(marketKey||"")+" "+String(marketName||""));
    if(/firsthalfhomegoal|firsthalfgoalhome|evsahibigolvar1|ilkyarigolvar1|home1sthalf/.test(value))return "home";
    if(/firsthalfawaygoal|firsthalfgoalaway|deplasman|ilkyarigolvar2|away1sthalf/.test(value))return "away";
    return null;
   };
   const modelSide=sideOf(modelPick.marketKey,modelPick.market);
   const sideMatches = modelType !== "first_half_goal_1_2" || Boolean(modelSide && sideOf(row.marketKey,row.market) === modelSide);
   return !row.oneSidedMarket && rowType === modelType && norm(row.selection) === norm(modelPick.selection) && samePoint && sideMatches;
  }).sort((a,b)=>providerRank(a.sourceProvider)-providerRank(b.sourceProvider));
  if (modelType) {
   couponMappingDiagnostics.modelPicks[modelType] = (couponMappingDiagnostics.modelPicks[modelType] || 0) + 1;
   const sameTypeCount = providerRows.filter(row => couponEngine.classify({
    market:row.market, market_key:row.marketKey, point:row.point, pick:{selection:row.selection}
   }) === modelType).length;
   couponMappingDiagnostics.sameTypeRows[modelType] = (couponMappingDiagnostics.sameTypeRows[modelType] || 0) + sameTypeCount;
   couponMappingDiagnostics.matchedRows[modelType] = (couponMappingDiagnostics.matchedRows[modelType] || 0) + matching.length;
   if (!matching.length && couponMappingDiagnostics.unmatchedExamples.length < 18) {
    couponMappingDiagnostics.unmatchedExamples.push({
     matchId:String(match.id), home:match.home, away:match.away,
     type:modelType, marketKey:modelPick.marketKey, market:modelPick.market,
     selection:modelPick.selection, point:modelPick.point ?? null,
     providerRows:providerRows.length,
     sameTypeExamples:providerRows.filter(row => couponEngine.classify({
      market:row.market, market_key:row.marketKey, point:row.point, pick:{selection:row.selection}
     }) === modelType).slice(0,3).map(row=>({market:row.market,selection:row.selection,point:row.point,provider:row.sourceProvider,oneSided:row.oneSidedMarket}))
    });
   }
  }
  const source = matching[0];
  return source ? {
   ...modelPick,
   odds: source.odds,
   sourceProvider: source.sourceProvider,
   bookmaker: source.bookmaker,
   providerProbability: source.probability,
   probabilitySource: "Tahminsel istatistik modeli",
   riskLevel: riskLevelForProbability(modelPick.probability),
   sourceIdentity: "model"
  } : { ...modelPick, probabilitySource: "Tahminsel istatistik modeli", riskLevel: riskLevelForProbability(modelPick.probability) };
 });
 const firstHalfOtherRows = providerRows.filter(row =>
  /correctscoreh1|ilkyaridogruskor|ilkyaridigerskor|firsthalfcorrectscore/.test(norm([row.marketKey,row.settlementMarketKey,row.market].join(" "))) &&
  ["diger","other"].includes(norm(row.selection)) &&
  Array.isArray(row.scoreOutcomes) && row.scoreOutcomes.length > 0
 ).map(row => {
  const listed = new Set((row.scoreOutcomes || []).map(value => {
   const match = String(value).match(/(\d+)\s*[-:–]\s*(\d+)/);
   return match ? Number(match[1]) + ":" + Number(match[2]) : null;
  }).filter(Boolean));
  const otherProbability = sum(cell => !listed.has(Number(cell.hh) + ":" + Number(cell.ha)));
  return {
   marketKey:"correct_score_h1",
   settlementMarketKey:"correct_score_h1",
   market:"İlk Yarı Doğru Skor",
   point:null,
   selection:"Diğer",
   probability:+(otherProbability*100).toFixed(2),
   riskLevel:riskLevelForProbability(otherProbability),
   odds:row.odds,
   sourceProvider:row.sourceProvider,
   bookmaker:row.bookmaker,
   scoreOutcomes:row.scoreOutcomes || [],
   probabilitySource:"Tahminsel istatistik modeli",
   sourceIdentity:"model|other"
  };
 });
 return [...modelRowsWithOdds,...firstHalfOtherRows,...providerRows,...playerPicks];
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
 const line=Number(snapshot.point);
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
  {test:/shot|sut/,patterns:[/totalshots/,/^shots$/, /shots/],name:"shots"},
  {test:/foul|faul/,patterns:[/fouls/],name:"fouls"},
  {test:/yellowcard|sarikart/,patterns:[/yellowcard/],name:"yellow"},
  {test:/redcard|kirmizikart/,patterns:[/redcard/],name:"red"},
  {test:/card|kart/,patterns:[/totalcards/,/^cards$/,/yellowcard/],name:"cards"},
  {test:/offside|ofsayt/,patterns:[/offsides/],name:"offsides"},
  {test:/throwin|tac/,patterns:[/throwins/],name:"throwIns"},
  {test:/goalkick/,patterns:[/goalkicks/],name:"goalKicks"},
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
function v2PicksFor(match){
 const commentary=v2CommentaryByMatch.get(String(match.id));
 if(!commentary||!Array.isArray(commentary.commentary))return [];
 const settlementKeys={
  btts_h1:"btts_first_half",
  btts_h2:"btts_second_half",
  home_scores_h1:"first_half_home_goal",
  away_scores_h1:"first_half_away_goal",
  home_scores_h2:"second_half_home_goal",
  away_scores_h2:"second_half_away_goal"
 };
 return commentary.commentary.filter(item=>{
  if(!item.selectionAvailable||!item.valueCandidate)return false;
  if(!(Number(item.bookmakerOdds)>1)||!item.bookmaker)return false;
  if(!["nesine","iddaa","bilyoner","oley","misli"].some(provider=>norm(item.bookmaker).includes(provider)))return false;
  return true;
 }).map(item=>{
  const key=String(item.marketKey||"");
  const selection=key==="both_halves_btts"?"Var/Var":
   ["btts_h1","btts_h2","home_scores_h1","away_scores_h1","home_scores_h2","away_scores_h2"].includes(key)?"Var":
   "Üst "+String(item.point);
  const settlementMarketKey=settlementKeys[key] ||
   (key.startsWith("total_goals_h1_")?"first_half_total_goals":
    key.startsWith("total_goals_h2_")?"second_half_total_goals":key);
  return {
   marketKey:key,settlementMarketKey,market:item.market,point:item.point??null,
   selection,probability:Number(item.modelProbability),odds:Number(item.bookmakerOdds),
   sourceProvider:item.bookmaker,bookmaker:item.bookmaker,
   probabilitySource:"Tahminsel istatistik modeli",
   riskLevel:riskLevelForProbability(item.modelProbability),
   sourceIdentity:"v2-"+key
  };
 });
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
 if(key==="second_half_home_goal")return Number.isFinite(htH)?(sel==="Var"?hg-htH>0:hg-htH===0):null;
 if(key==="second_half_away_goal")return Number.isFinite(htA)?(sel==="Var"?ag-htA>0:ag-htA===0):null;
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
 const feature=features.features?.[String(m.id)]||null;
 const baseRows=latest.stats_history?.[m.leagueSlug]||[];
 const archiveRows=(archiveHistoryByLeague.get(m.leagueSlug)||[]).filter(x=>String(x.date)<String(m.date||"").slice(0,10));
 const historyMap=new Map();
 for(const row of [...baseRows,...archiveRows]){const k=[String(row.date||"").slice(0,10),norm(row.home),norm(row.away)].join("|");historyMap.set(k,{...(historyMap.get(k)||{}),...row});}
 const historyRows=[...historyMap.values()].filter(row=>String(row.date||"")<String(m.date||"").slice(0,10)).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 for(const pick of [...picksFor(m,feature,historyRows,playerInsights),...v2PicksFor(m)]){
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
