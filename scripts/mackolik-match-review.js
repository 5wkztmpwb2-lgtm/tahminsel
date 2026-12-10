"use strict";
(function(root){
  const state=new Map();
  const normalize=value=>{const normalized=String(value||"").toLocaleLowerCase("tr-TR").replace(/[ø]/g,"o").replace(/[æ]/g,"ae").replace(/[å]/g,"aa").replace(/[ä]/g,"a").replace(/[ö]/g,"o").replace(/[ð]/g,"d").replace(/[þ]/g,"th").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ı/g,"i").replace(/[^a-z0-9]/g,"");return ({vaalerenga:"valerenga"})[normalized]||normalized;};
  const kickoff=match=>Date.parse(match?.date||match?.kickoff||"");
  const COMPETITIONS=[
    {slug:"tur.1",country:["turkiye","turkey"],aliases:["superlig","trendyolsuperlig","turkishsuperlig","turkishsuperleague"]},
    {slug:"tur.2",country:["turkiye","turkey"],aliases:["1lig","tff1lig","turkiye1lig","turkey1lig"]},
    {slug:"eng.1",country:["ingiltere","england","unitedkingdom"],aliases:["premierleague","ingilterepremierleague","englishpremierleague"]},
    {slug:"eng.2",country:["ingiltere","england","unitedkingdom"],aliases:["championship","eflchampionship"]},
    {slug:"esp.1",country:["ispanya","spain"],aliases:["laliga","primera","primeradivision"]},
    {slug:"esp.2",country:["ispanya","spain"],aliases:["laliga2","segundadivision"]},
    {slug:"ger.1",country:["almanya","germany"],aliases:["bundesliga"]},
    {slug:"ger.2",country:["almanya","germany"],aliases:["2bundesliga","zweitebundesliga"]},
    {slug:"ita.1",country:["italya","italy"],aliases:["seriea"]},
    {slug:"ita.2",country:["italya","italy"],aliases:["serieb"]},
    {slug:"fra.1",country:["fransa","france"],aliases:["ligue1"]},
    {slug:"fra.2",country:["fransa","france"],aliases:["ligue2"]},
    {slug:"ned.1",country:["hollanda","netherlands"],aliases:["eredivisie"]},
    {slug:"ned.2",country:["hollanda","netherlands"],aliases:["eerstedivisie"]},
    {slug:"bel.1",country:["belcika","belgium"],aliases:["proleague","jupilerproleague"]},
    {slug:"nor.1",country:["norvec","norway"],aliases:["eliteserien","norveceliteserien"]},
    {slug:"den.1",country:["danimarka","denmark"],aliases:["superliga","danishsuperliga"]},
    {slug:"fin.1",country:["finlandiya","finland"],aliases:["veikkausliiga"]},
    {slug:"isl.1",country:["izlanda","iceland"],aliases:["bestadeildkarla","urvalsdeild"]},
    {slug:"uefa.champions",country:["uefa","avrupa","uluslararasi","international"],aliases:["uefachampionsleague","sampiyonlarligi","championsleague"]},
    {slug:"uefa.europa",country:["uefa","avrupa","uluslararasi","international"],aliases:["uefaeuropaleague","uefaavrupaligi","europaleague","avrupaligi"]},
    {slug:"uefa.europa.conf",country:["uefa","avrupa","uluslararasi","international"],aliases:["uefaeuropaconferenceleague","uefakonferansligi","europaconferenceleague","konferansligi"]}
  ];
  function competitionIdentity(match){
    const direct=String(match?.leagueSlug||"").trim();
    if(direct&&!/^(nesine-|odds-)/i.test(direct))return direct;
    const country=normalize(match?.country||"");
    const names=[match?.leagueName,match?.competition,match?.league].map(normalize).filter(Boolean);
    const candidates=COMPETITIONS.filter(item=>{
      if(!item.country.includes(country))return false;
      return names.some(name=>item.aliases.some(alias=>name===alias||name.endsWith(alias)));
    });
    return candidates.length===1?candidates[0].slug:null;
  }
  function sameFixture(nesine,mackolik){
    if(!nesine||!mackolik)return false;
    const aLeague=competitionIdentity(nesine),bLeague=competitionIdentity(mackolik);
    if(!aLeague||aLeague!==bLeague)return false;
    if(normalize(nesine.home)!==normalize(mackolik.home)||normalize(nesine.away)!==normalize(mackolik.away))return false;
    const a=kickoff(nesine),b=kickoff(mackolik);
    return Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=5*60*1000;
  }
  function mackolikIdOf(row){
    const explicit=String(row?.mackolikId||"").trim();
    if(explicit)return explicit;
    const id=String(row?.id||"");
    return id.startsWith("mackolik-")?id.slice("mackolik-".length):"";
  }
  async function review(match){
    const key=String(match?.id||"");
    if(!key)throw new Error("Seçili maç kimliği bulunamadı.");
    const pending={status:"checking",matchId:key,updatedAt:new Date().toISOString()};
    state.set(key,pending);
    try{
      const response=await fetch("data/match-pool/index.json?mackolikReview="+Date.now(),{cache:"no-store"});
      if(!response.ok)throw new Error("Maçkolik maç havuzu indeksi HTTP "+response.status);
      const payload=await response.json();
      const archiveRows=Array.isArray(payload.matches)?payload.matches:[];
      let liveRows=[],manualRows=[];
      try{
        const liveResponse=await fetch("data/latest-lite.json?mackolikReview="+Date.now(),{cache:"no-store"});
        if(liveResponse.ok){
          const livePayload=await liveResponse.json();
          liveRows=Array.isArray(livePayload.matches)?livePayload.matches:[];
        }
      }catch(_error){}
      // This crosswalk is curated one fixture at a time after a human checks the public Maçkolik match page.
      try{
        const manualResponse=await fetch("data/mackolik-manual-crosswalk.json?mackolikReview="+Date.now(),{cache:"no-store"});
        if(manualResponse.ok){
          const manualPayload=await manualResponse.json();
          const nesineProviderIds=Object.entries(match.providerEventIds||{})
            .filter(([provider])=>normalize(provider).includes("nesine"))
            .map(([,providerId])=>String(providerId));
          const hasNesineSource=nesineProviderIds.length>0||
            (Array.isArray(match.oddsProviders)&&match.oddsProviders.some(provider=>normalize(provider).includes("nesine")))||
            normalize(match.sourceProvider||"").includes("nesine")||
            normalize(match.fixtureSource||"").includes("nesine")||
            String(match.id||"").startsWith("odds-nesine-");
          if(!nesineProviderIds.length&&hasNesineSource&&match.eventId)nesineProviderIds.push(String(match.eventId));
          manualRows=(Array.isArray(manualPayload.matches)?manualPayload.matches:[])
            .filter(row=>row.manualVerified===true&&(nesineProviderIds.includes(String(row.nesineEventId||""))||
              String(row.nesineFixtureId||"")===String(match.id||"")))
            .map(row=>({...row,manualVerified:true}));
        }
      }catch(_error){}
// Archive, live fixture and manually verified crosswalk candidates are checked together; no provider feed is collected here.
      const byId=new Map();
      for(const row of [...archiveRows,...liveRows,...manualRows]){
        const id=mackolikIdOf(row);
        if(!id||!sameFixture(match,row))continue;
        const previous=byId.get(id);
        if(!previous||(row.path&&!previous.path)||(row.statistics?.available===true&&previous.statistics?.available!==true))byId.set(id,row);
      }
      const candidates=[...byId.values()];
      if(candidates.length===0){
        const result={status:"not_found",matchId:key,checkedAt:new Date().toISOString(),message:"Bu Nesine maçı için Maçkolik fikstür veya arşivinde aynı doğrulanmış lig, ev/deplasman sırası ve ±5 dakika başlama saatiyle eşleşen kayıt bulunamadı. İstatistikler analize aktarılmadı."};
        state.set(key,result);return result;
      }
      if(candidates.length!==1){
        const result={status:"ambiguous",matchId:key,candidateCount:candidates.length,checkedAt:new Date().toISOString(),message:"Birden fazla farklı Maçkolik ID'si eşleşti. Yanlış maç verisi kullanılmaması için işlem durduruldu."};
        state.set(key,result);return result;
      }
      const fixture=candidates[0],mackolikId=mackolikIdOf(fixture);
      let detail=fixture,detailPath=String(fixture.path||"");
      if(detailPath){
        if(!detailPath.startsWith("data/match-pool/")||detailPath.includes("..")){
          const result={status:"identity_conflict",matchId:key,mackolikId,checkedAt:new Date().toISOString(),message:"Maçkolik havuzundaki detay dosyası yolu güvenli ve doğrulanabilir değil. Veri reddedildi."};
          state.set(key,result);return result;
        }
        const detailResponse=await fetch(detailPath+"?review="+Date.now(),{cache:"no-store"});
        if(!detailResponse.ok)throw new Error("Maçkolik maç detay kaydı HTTP "+detailResponse.status);
        detail=await detailResponse.json();
        if(mackolikIdOf(detail)!==mackolikId||!sameFixture(match,detail)){
          const result={status:"identity_conflict",matchId:key,mackolikId,checkedAt:new Date().toISOString(),message:"Maçkolik ID kaydının maç bilgileri tekrar doğrulanamadı. Veri reddedildi."};
          state.set(key,result);return result;
        }
      }else if(!sameFixture(match,detail)){
        const result={status:"identity_conflict",matchId:key,mackolikId,checkedAt:new Date().toISOString(),message:"Canlı Maçkolik fikstüründeki maç bilgileri tekrar doğrulanamadı. Veri reddedildi."};
        state.set(key,result);return result;
      }
      const statistics=detail.statistics&&detail.statistics.available===true?detail.statistics:null;
      const result={status:statistics?"matched_with_statistics":"matched_without_statistics",matchId:key,mackolikId,mackolikUrl:detail.mackolikUrl||"https://arsiv.mackolik.com/Futbol-Mac/"+encodeURIComponent(mackolikId),fixture:{home:detail.home,away:detail.away,leagueSlug:detail.leagueSlug,date:detail.date||detail.kickoff},statistics,statisticsSource:statistics?(statistics.source||"Kaynak belirtilmemiş"):null,detailSource:detailPath||(fixture.manualVerified?"data/mackolik-manual-crosswalk.json":"data/latest-lite.json"),manualVerified:fixture.manualVerified===true,mackolikIdType:fixture.idType||"archive_id",checkedAt:new Date().toISOString(),message:statistics?"Maçkolik ID doğrulandı; bu maça bağlı istatistikler alındı. İstatistik sağlayıcısı: "+(statistics.source||"belirtilmemiş")+".":"Maçkolik ID doğrulandı; ancak bu maç için kullanılabilir istatistik kaydı yok. Eksik alanlar tahmin edilmedi."};
      state.set(key,result);return result;
    }catch(error){
      const result={status:"error",matchId:key,checkedAt:new Date().toISOString(),message:"Maçkolik kontrolü tamamlanamadı: "+String(error?.message||error)};
      state.set(key,result);return result;
    }
  }
  function renderAnalysis(match){
    const result=state.get(String(match?.id||""));
    if(!result||result.status!=="matched_with_statistics"||!result.statistics)return "";
    const teams=(result.statistics.teamStatistics||[]).map(team=>{
      const values=(team.statistics||[]).map(item=>'<span>'+escapeHtml(item.name||item.abbreviation||"İstatistik")+': <b>'+escapeHtml(item.displayValue??item.value??"—")+'</b></span>').join("");
      return '<div class="mackolik-stat-team"><strong>'+escapeHtml(team.team||"Takım")+'</strong><div>'+values+'</div></div>';
    }).join("");
    return '<section class="mackolik-review-panel"><div class="mackolik-review-head"><b>DOĞRULANMIŞ MAÇ İSTATİSTİKLERİ</b><strong>MAÇKOLİK ID '+escapeHtml(result.mackolikId)+'</strong></div><p>Maç kimliği ve fikstür bilgileri doğrulandı. İstatistik sağlayıcısı: '+escapeHtml(result.statisticsSource||"Belirtilmemiş")+'. Maç sonu gözlemleri maç önü olasılıklarını geriye dönük değiştirmez.</p>'+(teams||'<p>Gösterilebilir takım istatistiği bulunamadı.</p>')+'</section>';
  }
  function render(match){
    const result=state.get(String(match?.id||""));
    const button='<button type="button" class="mackolik-review-button" onclick="reviewSelectedMatchWithMackolik()">MAÇKOLİK ID İLE DOĞRULA VE İNCELE</button>';
    if(!result)return '<section class="mackolik-review-panel"><div><b>MAÇKOLİK MAÇ DOĞRULAMASI</b><p>Yalnızca bu maç için kontrol başlatılır. Lig, takımların saha sırası ve başlama saati doğrulanmadan istatistik kullanılmaz.</p></div>'+button+'</section>';
    const statusLabel=result.manualVerified?(result.statistics?"MANUEL SAYFA ID DOĞRULANDI · İSTATİSTİK VAR":"MANUEL SAYFA ID DOĞRULANDI · İSTATİSTİK YOK"):{checking:"MAÇKOLİK KAYDI KONTROL EDİLİYOR",not_found:"EŞLEŞME BULUNAMADI",ambiguous:"BİRDEN FAZLA EŞLEŞME",identity_conflict:"KİMLİK ÇAKIŞMASI",matched_with_statistics:"ID DOĞRULANDI · İSTATİSTİK VAR",matched_without_statistics:"ID DOĞRULANDI · İSTATİSTİK YOK",error:"KONTROL HATASI"}[result.status]||"KONTROL";
    let stats="";
    if(result.statistics){
      const rows=(result.statistics.teamStatistics||[]).map(team=>{
        const values=(team.statistics||[]).map(item=>'<span>'+escapeHtml(item.name||item.abbreviation||"İstatistik")+': <b>'+escapeHtml(item.displayValue??item.value??"—")+'</b></span>').join("");
        return '<div class="mackolik-stat-team"><strong>'+escapeHtml(team.team||"Takım")+'</strong><div>'+values+'</div></div>';
      }).join("");
      stats=rows||'<p>İstatistik kaydı mevcut olarak işaretli, ancak gösterilebilir takım satırı yok.</p>';
    }
    return '<section class="mackolik-review-panel"><div class="mackolik-review-head"><b>MAÇKOLİK MAÇ DOĞRULAMASI</b><strong>'+statusLabel+'</strong></div><p>'+escapeHtml(result.message||"")+'</p>'+
      (result.mackolikId?'<p><b>'+(result.manualVerified?"Maçkolik sayfa ID:":"Maçkolik ID:")+'</b> '+escapeHtml(result.mackolikId)+' · <a href="'+escapeHtml(result.mackolikUrl)+'" target="_blank" rel="noopener noreferrer">Maçkolik maç kaydı</a></p>':"")+
      (result.statisticsSource?'<p><b>İstatistik sağlayıcısı:</b> '+escapeHtml(result.statisticsSource)+'</p>':"")+
      (stats?'<div class="mackolik-statistics">'+stats+'</div>':"")+button+'</section>';
  }
  function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));}
  root.TahminselMackolikReview={review,render,renderAnalysis,sameFixture,normalize,competitionIdentity,getState:matchId=>state.get(String(matchId||""))||null};
})(window);
