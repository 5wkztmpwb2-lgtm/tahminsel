"use strict";
(function(root){
  const state=new Map();
  const normalize=value=>String(value||"").toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ı/g,"i").replace(/[^a-z0-9]/g,"");
  const kickoff=match=>Date.parse(match?.date||match?.kickoff||"");
  const LEAGUE_ALIASES={
    uefaavrupaligi:"uefa.europa",uefaeuropa:"uefa.europa",uefaeuropaleague:"uefa.europa",europaleague:"uefa.europa",
    nesineuefauefaavrupaligi:"uefa.europa",nesineuluslararasiuefaavrupaligi:"uefa.europa",
    uefakonferansligi:"uefa.europa.conf",uefaeuropakonferansligi:"uefa.europa.conf",uefaeuropaconferenceleague:"uefa.europa.conf",europaconferenceleague:"uefa.europa.conf",
    nesineuluslararasiuefakonferansligi:"uefa.europa.conf",nesineuefakonferansligi:"uefa.europa.conf",
    uefasampiyonlarligi:"uefa.champions",uefachampionsleague:"uefa.champions",championsleague:"uefa.champions",
    nesineuefasampiyonlarligi:"uefa.champions",nesineuluslararasiuefasampiyonlarligi:"uefa.champions",
    trendyolsuperlig:"tur.1",turkishsuperlig:"tur.1",nesineturkiyetrendyolsuperlig:"tur.1",nesineturkiyesuperlig:"tur.1",
    premierleague:"eng.1",nesineingilterepremierlig:"eng.1",laliga:"esp.1",nesineispanyalaliga:"esp.1",
    bundesliga:"ger.1",nesinealmanyabundesliga:"ger.1",seriea:"ita.1",nesineitalyaseriea:"ita.1",
    ligue1:"fra.1",nesinefransaligue1:"fra.1",eredivisie:"ned.1",nesinehollandayeredivisie:"ned.1",
    proleague:"bel.1",jupilerproleague:"bel.1",nesinebelcikaproleague:"bel.1"
  };
  function competitionIdentity(match){
    const fields=[match?.leagueSlug,match?.leagueName,match?.competition,match?.league];
    for(const value of fields){
      const token=normalize(value);
      if(token&&LEAGUE_ALIASES[token])return LEAGUE_ALIASES[token];
    }
    const slug=String(match?.leagueSlug||"").trim().toLowerCase();
    if(/^[a-z]{2,5}\.[a-z0-9._-]+$/.test(slug))return slug;
    return normalize(match?.leagueSlug||match?.leagueName||match?.competition||match?.league);
  }
  function sameFixture(nesine,mackolik){
    if(!nesine||!mackolik)return false;
    const aLeague=competitionIdentity(nesine),bLeague=competitionIdentity(mackolik);
    if(!aLeague||aLeague!==bLeague)return false;
    if(normalize(nesine.home)!==normalize(mackolik.home)||normalize(nesine.away)!==normalize(mackolik.away))return false;
    const a=kickoff(nesine),b=kickoff(mackolik);
    return Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=5*60*1000;
  }
  async function review(match){
    const key=String(match?.id||"");
    if(!key)throw new Error("Seçili maç kimliği bulunamadı.");
    const pending={status:"checking",matchId:key,updatedAt:new Date().toISOString()};
    state.set(key,pending);
    try{
      const response=await fetch("data/latest-lite.json?mackolikReview="+Date.now(),{cache:"no-store"});
      if(!response.ok)throw new Error("Maçkolik fikstür indeksi HTTP "+response.status);
      const payload=await response.json();
      const rows=Array.isArray(payload.matches)?payload.matches:[];
      const candidates=rows.filter(row=>row.mackolikId&&sameFixture(match,row));
      if(candidates.length===0){
        const result={status:"not_found",matchId:key,checkedAt:new Date().toISOString(),message:"Bu Nesine maçı için Maçkolik'te aynı kanonik lig, ev/deplasman sırası ve ±5 dakika başlama saatiyle eşleşen kayıt bulunamadı. İstatistikler analize aktarılmadı."};
        state.set(key,result);return result;
      }
      if(candidates.length!==1){
        const result={status:"ambiguous",matchId:key,candidateCount:candidates.length,checkedAt:new Date().toISOString(),message:"Birden fazla Maçkolik kaydı eşleşti. Yanlış maç verisi kullanılmaması için işlem durduruldu."};
        state.set(key,result);return result;
      }
      const fixture=candidates[0],mackolikId=String(fixture.mackolikId);
      const slug=String(fixture.leagueSlug||"").replace(/[^a-zA-Z0-9._-]/g,"_");
      let detail=fixture,detailSource="latest-lite";
      const detailResponse=await fetch("data/match-pool/"+encodeURIComponent(slug)+"/mackolik-"+encodeURIComponent(mackolikId)+".json?review="+Date.now(),{cache:"no-store"});
      if(detailResponse.ok){detail=await detailResponse.json();detailSource="match-pool";}
      if(String(detail.mackolikId||"")!==mackolikId||!sameFixture(match,detail)){
        const result={status:"identity_conflict",matchId:key,mackolikId,checkedAt:new Date().toISOString(),message:"Maçkolik ID kaydının maç bilgileri tekrar doğrulanamadı. Veri reddedildi."};
        state.set(key,result);return result;
      }
      const statistics=detail.statistics&&detail.statistics.available===true?detail.statistics:null;
      const result={status:statistics?"matched_with_statistics":"matched_without_statistics",matchId:key,mackolikId,mackolikUrl:"https://arsiv.mackolik.com/Futbol-Mac/"+encodeURIComponent(mackolikId),fixture:{home:detail.home,away:detail.away,leagueSlug:detail.leagueSlug,date:detail.date},statistics,detailSource,checkedAt:new Date().toISOString(),message:statistics?"Maçkolik ID doğrulandı; mevcut istatistikler aynı maç analizine eklendi.":"Maçkolik ID doğrulandı; ancak bu maç için Maçkolik istatistik verisi mevcut değil. Eksik alanlar tahmin edilmedi."};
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
    return '<section class="mackolik-review-panel"><div class="mackolik-review-head"><b>MAÇKOLİK · DOĞRULANMIŞ MAÇ İSTATİSTİKLERİ</b><strong>ID '+escapeHtml(result.mackolikId)+'</strong></div><p>Bu bölüm yalnızca seçili maçın doğrulanmış Maçkolik ID kaydından alınan gözlemleri gösterir. Canlı/maç sonu gözlemleri maç önü olasılıklarını geriye dönük değiştirmez.</p>'+(teams||'<p>Gösterilebilir takım istatistiği bulunamadı.</p>')+'</section>';
  }
  function render(match){
    const result=state.get(String(match?.id||""));
    const button='<button type="button" class="mackolik-review-button" onclick="reviewSelectedMatchWithMackolik()">MAÇKOLİK ID İLE DOĞRULA VE İNCELE</button>';
    if(!result)return '<section class="mackolik-review-panel"><div><b>MAÇKOLİK MAÇ DOĞRULAMASI</b><p>Yalnızca bu maç için kontrol başlatılır. Lig, takımların saha sırası ve başlama saati doğrulanmadan istatistik kullanılmaz.</p></div>'+button+'</section>';
    const statusLabel={checking:"MAÇKOLİK KAYDI KONTROL EDİLİYOR",not_found:"EŞLEŞME BULUNAMADI",ambiguous:"BİRDEN FAZLA EŞLEŞME",identity_conflict:"KİMLİK ÇAKIŞMASI",matched_with_statistics:"ID DOĞRULANDI · İSTATİSTİK VAR",matched_without_statistics:"ID DOĞRULANDI · İSTATİSTİK YOK",error:"KONTROL HATASI"}[result.status]||"KONTROL";
    let stats="";
    if(result.statistics){
      const rows=(result.statistics.teamStatistics||[]).map(team=>{
        const values=(team.statistics||[]).map(item=>'<span>'+escapeHtml(item.name||item.abbreviation||"İstatistik")+': <b>'+escapeHtml(item.displayValue??item.value??"—")+'</b></span>').join("");
        return '<div class="mackolik-stat-team"><strong>'+escapeHtml(team.team||"Takım")+'</strong><div>'+values+'</div></div>';
      }).join("");
      stats=rows||'<p>İstatistik kaydı mevcut olarak işaretli, ancak gösterilebilir takım satırı yok.</p>';
    }
    return '<section class="mackolik-review-panel"><div class="mackolik-review-head"><b>MAÇKOLİK MAÇ DOĞRULAMASI</b><strong>'+statusLabel+'</strong></div><p>'+escapeHtml(result.message||"")+'</p>'+
      (result.mackolikId?'<p><b>Maçkolik ID:</b> '+escapeHtml(result.mackolikId)+' · <a href="'+escapeHtml(result.mackolikUrl)+'" target="_blank" rel="noopener noreferrer">Maçkolik maç kaydı</a></p>':"")+
      (stats?'<div class="mackolik-statistics">'+stats+'</div>':"")+button+'</section>';
  }
  function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));}
  root.TahminselMackolikReview={review,render,renderAnalysis,sameFixture,normalize,competitionIdentity,getState:matchId=>state.get(String(matchId||""))||null};
})(window);
