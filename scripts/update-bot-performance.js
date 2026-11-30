"use strict";
const fs=require("node:fs");
const path=require("node:path");
const DATA=path.join(process.cwd(),"data");
const read=(name,fallback)=>fs.existsSync(path.join(DATA,name))?JSON.parse(fs.readFileSync(path.join(DATA,name),"utf8")):fallback;
const write=(name,value)=>fs.writeFileSync(path.join(DATA,name),JSON.stringify(value,null,2)+"\n");
const latest=read("latest.json",{matches:[],stats_history:{}});
const features=read("match-features.json",{features:{}});
const archive=read("match-archive.json",{matches:[]});
const file=read("bot-performance.json",{version:1,generatedAt:null,snapshots:[]});
const poisson=(lambda,k)=>{let p=Math.exp(-lambda);for(let i=1;i<=k;i++)p*=lambda/i;return p;};
const clamp=(v,max)=>Math.max(.01,Math.min(max,v));
function distribution(match,feature){
 const h=feature?.home?.venueLast10,a=feature?.away?.venueLast10,ha=h?.averages||{},aa=a?.averages||{};
 const n=Math.min(Number(h?.matches)||0,Number(a?.matches)||0);
 if(n<1)return null;
 const vals={
  hf:(ha.htFor+aa.htAgainst)/2, af:(aa.htFor+ha.htAgainst)/2,
  hs:(ha.secondFor+aa.secondAgainst)/2, as:(aa.secondFor+ha.secondAgainst)/2
 };
 if(!Object.values(vals).every(Number.isFinite))return null;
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
function picksFor(match,feature){
 const dist=distribution(match,feature);if(!dist||dist.n<5)return [];
 const cells=dist.cells, markets=[];
 const add=(key,name,outs,point=null)=>{const sorted=outs.filter(x=>Number.isFinite(x.p)).sort((a,b)=>b.p-a.p);if(sorted.length)markets.push({marketKey:key,market:name,point,selection:sorted[0].name,probability:+(sorted[0].p*100).toFixed(2)});};
 const sum=(pred)=>cells.reduce((s,c)=>s+(pred(c)?c.p:0),0);
 const binary=(key,name,p)=>add(key,name,[{name:"Var",p},{name:"Yok",p:1-p}]);
 for(const line of [0.5,1.5,2.5,3.5,4.5,5.5]){const p=sum(c=>c.hh+c.ha+c.sh+c.sa>line);add("total_goals_"+line,"Toplam Gol",[{name:"Üst "+line,p},{name:"Alt "+line,p:1-p}],line);}
 binary("btts","Karşılıklı Gol",sum(c=>c.hh+c.sh>0&&c.ha+c.sa>0));
 binary("btts_first_half","İlk Yarı Karşılıklı Gol",sum(c=>c.hh>0&&c.ha>0));
 binary("btts_second_half","İkinci Yarı Karşılıklı Gol",sum(c=>c.sh>0&&c.sa>0));
 binary("both_halves_btts","Her İki Yarı KG",sum(c=>c.hh>0&&c.ha>0&&c.sh>0&&c.sa>0));
 binary("both_halves_over15","Her İki Yarı 1.5 Üst",sum(c=>c.hh+c.ha>=2&&c.sh+c.sa>=2));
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
 return markets;
}
function outcome(snapshot,match){
 const completed=match.completed===true||match.status==="post"||match.status==="Final";
 const hg=Number(match.homeScore),ag=Number(match.awayScore);
 if(!completed||!Number.isFinite(hg)||!Number.isFinite(ag))return null;
 const htH=Number(match.halfTimeHomeScore??match.htHomeScore),htA=Number(match.halfTimeAwayScore??match.htAwayScore);
 const key=snapshot.marketKey,sel=snapshot.selection,point=snapshot.point;
 if(key==="match_result")return sel===(hg>ag?"Ev Sahibi":hg<ag?"Deplasman":"Beraberlik");
 if(key==="correct_score")return sel===hg+":"+ag;
 if(key==="correct_score_h1")return Number.isFinite(htH)&&Number.isFinite(htA)?sel===htH+":"+htA:null;
 if(key==="halftime_fulltime"){if(!Number.isFinite(htH)||!Number.isFinite(htA))return null;const s=(h,a)=>h>a?"1":h<a?"2":"X";return sel===s(htH,htA)+"/"+s(hg,ag);}
 if(key.startsWith("total_goals_"))return sel.startsWith("Üst")?hg+ag>point:hg+ag<point;
 if(key==="btts")return sel==="Var"?(hg>0&&ag>0):!(hg>0&&ag>0);
 if(key==="btts_first_half")return Number.isFinite(htH)&&Number.isFinite(htA)?(sel==="Var"?(htH>0&&htA>0):!(htH>0&&htA>0)):null;
 if(key==="btts_second_half"){if(!Number.isFinite(htH)||!Number.isFinite(htA))return null;const yes=hg-htH>0&&ag-htA>0;return sel==="Var"?yes:!yes;}
 if(key==="both_halves_btts"||key==="both_halves_over15"){if(!Number.isFinite(htH)||!Number.isFinite(htA))return null;const yes=key==="both_halves_btts"?htH>0&&htA>0&&hg-htH>0&&ag-htA>0:htH+htA>=2&&hg+ag-htH-htA>=2;return sel==="Var"?yes:!yes;}
 return null;
}
const matches=[...(latest.matches||[]),...(archive.matches||[])];
const byId=new Map(matches.map(m=>[String(m.id),m]));
const byKey=new Map(file.snapshots.map(s=>[s.id,s]));
let created=0,settled=0;
for(const m of latest.matches||[]){
 if(m.completed||!m.id||!m.home||!m.away)continue;
 const kickoff=Date.parse(m.date);if(!Number.isFinite(kickoff)||kickoff<Date.now()-4*3600000)continue;
 const feature=features.features?.[String(m.id)];if(!feature)continue;
 for(const pick of picksFor(m,feature)){
  const id=[m.id,pick.marketKey,pick.point??""].join("|");
  if(byKey.has(id))continue;
  const row={id,matchId:String(m.id),league:m.league||"",leagueSlug:m.leagueSlug||"",home:m.home,away:m.away,kickoff:m.date,marketKey:pick.marketKey,market:pick.market,point:pick.point,selection:pick.selection,probability:pick.probability,status:"pending",createdAt:new Date().toISOString(),result:null};
  file.snapshots.push(row);byKey.set(id,row);created++;
 }
}
for(const s of file.snapshots){
 if(s.status!=="pending")continue;
 const m=byId.get(String(s.matchId));if(!m)continue;
 const won=outcome(s,m);
 if(won===null)continue;
 s.status="settled";s.result=won?"correct":"wrong";s.settledAt=new Date().toISOString();s.finalScore=String(m.homeScore)+":"+String(m.awayScore);s.halfTimeScore=(m.halfTimeHomeScore??m.htHomeScore)!=null?String(m.halfTimeHomeScore??m.htHomeScore)+":"+(m.halfTimeAwayScore??m.htAwayScore):null;settled++;
}
file.generatedAt=new Date().toISOString();
file.summary={total:file.snapshots.length,pending:file.snapshots.filter(x=>x.status==="pending").length,settled:file.snapshots.filter(x=>x.status==="settled").length,correct:file.snapshots.filter(x=>x.result==="correct").length,wrong:file.snapshots.filter(x=>x.result==="wrong").length,createdThisRun:created,settledThisRun:settled};
write("bot-performance.json",file);
console.log("BOT BAŞARI TAKİP GÜNCELLEMESİ");
console.log(JSON.stringify(file.summary,null,2));
