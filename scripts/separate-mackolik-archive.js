"use strict";
const fs=require("node:fs");
const path=require("node:path");
const DATA=path.join(process.cwd(),"data");
const FILES={
 archive:path.join(DATA,"match-archive.json"),
 publicArchive:path.join(DATA,"match-archive-lite.json"),
 mackolik:path.join(DATA,"mackolik-archive.json"),
 publicMackolik:path.join(DATA,"mackolik-archive-lite.json")
};
function read(file,fallback){try{return JSON.parse(fs.readFileSync(file,"utf8"));}catch{return fallback;}}
function write(file,value){fs.writeFileSync(file,JSON.stringify(value,null,2)+"\n","utf8");}
function isMackolik(row){
 const providers=[row?.sourceProvider,row?.fixtureSource,...(Array.isArray(row?.sourceProviders)?row.sourceProviders:[])].filter(Boolean).map(value=>String(value).toLowerCase());
 return providers.includes("maçkolik")||providers.includes("mackolik")||Boolean(row?.mackolikId);
}
function key(row){
 return String(row?.id||"")+"|"+String(row?.leagueSlug||"")+"|"+String(row?.date||"").slice(0,10)+"|"+
  String(row?.home||"").toLocaleLowerCase("tr-TR")+"|"+String(row?.away||"").toLocaleLowerCase("tr-TR");
}
function merge(target,rows){
 const map=new Map((Array.isArray(target)?target:[]).map(row=>[key(row),row]));
 for(const row of rows){
  const k=key(row),old=map.get(k);
  map.set(k,old?{...old,...row,sourceProvider:"Maçkolik",sourceProviders:["Maçkolik"],fixtureSource:"Maçkolik",statistics:old.statistics?.available?old.statistics:(row.statistics||old.statistics)}:
   {...row,sourceProvider:"Maçkolik",sourceProviders:["Maçkolik"],fixtureSource:"Maçkolik"});
 }
 return [...map.values()].sort((a,b)=>Date.parse(b.date||0)-Date.parse(a.date||0));
}
// Idempotent: safe to run before every Maçkolik fixture refresh.
function main(){
 const archive=read(FILES.archive,{matches:[]}),publicArchive=read(FILES.publicArchive,{matches:[]});
 const mackolik=read(FILES.mackolik,{matches:[]}),publicMackolik=read(FILES.publicMackolik,{matches:[]});
 const movedFull=(archive.matches||[]).filter(isMackolik);
 const movedPublic=(publicArchive.matches||[]).filter(isMackolik);
 archive.matches=(archive.matches||[]).filter(row=>!isMackolik(row));
 publicArchive.matches=(publicArchive.matches||[]).filter(row=>!isMackolik(row));
 mackolik.matches=merge(mackolik.matches,movedFull);
 publicMackolik.matches=merge(publicMackolik.matches,movedPublic);
 archive.total_matches=archive.matches.length;
 archive.matches_with_statistics=archive.matches.filter(row=>row.statistics?.available===true).length;
 publicArchive.total_matches=publicArchive.matches.length;
 mackolik.total_matches=mackolik.matches.length;
 mackolik.matches_with_statistics=mackolik.matches.filter(row=>row.statistics?.available===true).length;
 publicMackolik.total_matches=publicMackolik.matches.length;
 write(FILES.archive,archive);write(FILES.publicArchive,publicArchive);
 write(FILES.mackolik,mackolik);write(FILES.publicMackolik,publicMackolik);
 const result={movedFull:movedFull.length,movedPublic:movedPublic.length,bsdArchiveRemaining:archive.matches.length,mackolikArchiveTotal:mackolik.matches.length};
 console.log("MAÇKOLİK / BSD ARŞİV AYRIMI",JSON.stringify(result,null,2));
 return result;
}
if(require.main===module)main();
module.exports={isMackolik,merge,main};
