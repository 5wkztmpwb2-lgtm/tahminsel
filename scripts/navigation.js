"use strict";
(function(root){
  let botPicksData={picks:[]},botPicksLoadedAt=0,botPicksLoading=false;
  function setActive(){
    const selectedView=activeMainView==="performance"?"bot":activeMainView;
    document.querySelectorAll(".main-nav-button").forEach(button => button.classList.toggle("active", button.dataset.view === selectedView));
  }
  async function ensureArchive(){
    if(archiveDatabaseLoadedAt && Date.now()-archiveDatabaseLoadedAt < 15*60*1000) return;
    const response=await fetch("data/match-archive-lite.json",{cache:"no-cache"});
    if(!response.ok) throw new Error("Arşiv HTTP "+response.status);
    archiveDatabase=await response.json(); archiveDatabaseLoadedAt=Date.now();
  }
  async function ensureDetailData(match){
    const tasks=[];
    if(match && match.leagueSlug){
      const slug=String(match.leagueSlug).replace(/[^a-zA-Z0-9._-]/g,"_");
      if(!Array.isArray(database.stats_history[match.leagueSlug])) tasks.push(fetch("data/stats-history/"+encodeURIComponent(slug)+".json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).then(data=>{if(data && Array.isArray(data.rows))database.stats_history[match.leagueSlug]=data.rows;}));
    }
    if(!archiveDatabaseLoadedAt || Date.now()-archiveDatabaseLoadedAt>=15*60*1000) tasks.push(ensureArchive().catch(error=>console.warn("Arşiv ayrıntısı yüklenemedi.",error)));
    if(!matchFeatureDataLoadedAt || Date.now()-matchFeatureDataLoadedAt>=6*60*60*1000) tasks.push(fetch("data/match-features.json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).then(data=>{if(data){matchFeatureData=data;matchFeatureDataLoadedAt=Date.now();}}));
    if(!playerInsightData.loadedAt || Date.now()-playerInsightData.loadedAt>=6*60*60*1000) tasks.push(fetch("data/player-insights.json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).then(data=>{if(data){playerInsightData=data;playerInsightData.loadedAt=Date.now();}}));
    await Promise.allSettled(tasks);
  }
  function ensurePerformanceData(){
    if(botPerformanceData.loadedAt)return Promise.resolve();
    return fetch("data/bot-performance-summary.json",{cache:"no-cache"}).then(response=>response.ok?response.json():null).then(data=>{if(data){botPerformanceData=data;botPerformanceData.loadedAt=Date.now();}});
  }
  function ensureBotPicks(){
    if(botPicksLoading||(botPicksLoadedAt&&Date.now()-botPicksLoadedAt<5*60*1000))return;
    botPicksLoading=true;
    fetch("data/bot-picks.json",{cache:"no-cache"})
      .then(response=>response.ok?response.json():null)
      .then(data=>{
        if(data){botPicksData=data;botPicksLoadedAt=Date.now();}
        else botPicksLoading=false;
        if(activeMainView==="bot"&&selectedMatch===null)renderMatches();
      })
      .catch(error=>{botPicksLoading=false;console.warn("Bot tahmin paketi yüklenemedi.",error);});
  }
  function picksForMatch(match){
    const rows=(botPicksData.picks||[]).filter(row=>String(row.matchId)===String(match.id));
    return rows.filter(row=>{
      const rule=TahminselBetRules.identifyMarket({key:String(row.settlementMarketKey||row.marketKey||"").replace(/^odds:/,""),name:row.market});
      return rule&&TahminselBetRules.normalizeSelection(row.selection,rule.type,match)!==null;
    }).slice(0,3);
  }
  function liveMatch(match){
    const status=String(match && match.status || "").toLowerCase();
    const source=String(match && (match.fixtureSource || match.sourceProvider) || "").toLowerCase();
    const providers=Array.isArray(match && match.sourceProviders)?match.sourceProviders.map(value=>String(value).toLowerCase()):[];
    const mackolik=source.includes("mackolik") || providers.some(value=>value.includes("mackolik")) || Boolean(match && match.mackolikId);
    return mackolik && !isMatchCompleted(match) && /live|in.?progress|halftime|half.?time|1h|2h|ht|canli|oynaniyor|devre arasi|uzatma|penalty/.test(status);
  }
  function renderRows(rows){
    return rows.map(match=>{
      const live=liveMatch(match);
      const time=live ? String(match.status || "CANLI").toUpperCase() + (match.homeScore!==null && match.homeScore!==undefined ? " · "+match.homeScore+" - "+match.awayScore : "") : new Date(match.date).toLocaleString("tr-TR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});
      const picks=picksForMatch(match);
      const picksHtml=picks.length?'<div class="match-prediction">'+picks.map(row=>safe(row.market)+': <b>'+safe(row.selection)+'</b>').join(' · ')+'</div>':'';
      return '<button class="match" onclick="selectMatch(\''+safe(match.id)+'\')"><div class="teams">'+safe(match.home)+" – "+safe(match.away)+'</div><div class="meta">'+time+" · "+safe(getLeague(match))+'</div>'+picksHtml+'</button>';
    }).join("");
  }
  function renderMatches(){
    ensureBotPicks();
    const all=getMatches();
    const live=all.filter(liveMatch).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
    const upcoming=all.filter(match=>!liveMatch(match)&&!isMatchCompleted(match)&&!isArchivedMatch(match)&&isWithinUpcomingWindow(match)).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
    $("rightTitle").textContent="TAHMİN BOTU";
    $("content").innerHTML='<div class="main-view-actions"><button type="button" onclick="openPerformance()">BOT BAŞARI İSTATİSTİKLERİ</button></div><div class="match-sections"><section class="match-section"><div class="match-section-head"><strong>YAKLAŞAN MAÇLAR</strong><span>'+upcoming.length+' maç · saate göre sıralı</span></div>'+(upcoming.length?'<div class="match-list">'+renderRows(upcoming)+'</div>':'<div class="empty">Yaklaşan maç bulunmuyor.</div>')+'</section><section class="match-section live-match-section"><div class="match-section-head"><strong>CANLI MAÇLAR · MAÇKOLİK</strong><span>'+live.length+' canlı maç</span></div>'+(live.length?'<div class="match-list">'+renderRows(live)+'</div>':'<div class="empty">Şu anda Maçkolik kaynaklı canlı maç bulunmuyor.</div>')+'</section></div>';
  }
  root.openMainView=function(view){
    activeMainView=view;selectedMatch=null;selectedLeague=null;selectedCountry=null;setActive();
    if(view==="systemStatus"){openSystemStatus();setActive();}
    else if(view==="coupons"){openCoupons();setActive();}
    else if(view==="dataPool"){root.renderDataPool();}
    else{root.render();}
  };
  root.renderDataPool=function(){
    activeMainView="dataPool";setActive();$("rightTitle").textContent="VERİ HAVUZU";
    $("content").innerHTML='<div class="data-pool-note"><b>Geçmiş maç analizleri</b><br>Maçkolik geçmiş maç verileri ve tamamlanmış maç analizleri burada saklanır. Büyük arşiv ana ekran açılışında yüklenmez.<div class="main-view-actions"><button type="button" onclick="loadDataPool()">ARŞİVİ AÇ</button></div><div id="dataPoolResults"></div></div>';
  };
  root.loadDataPool=async function(){
    const host=$("dataPoolResults");if(host)host.innerHTML='<div class="empty">Arşiv yükleniyor...</div>';
    try{
      await ensureArchive();
      const rows=(archiveDatabase.matches||[]).slice().sort((a,b)=>Date.parse(b.date||0)-Date.parse(a.date||0)).slice(0,30);
      if(host)host.innerHTML='<div class="match-section-head"><strong>SON TAMAMLANAN MAÇLAR</strong><span>'+(archiveDatabase.matches||[]).length+' kayıt · son 30</span></div><div class="data-pool-list">'+rows.map(match=>'<div class="data-pool-row"><span>'+safe(match.home)+" – "+safe(match.away)+'</span><b>'+safe((match.homeScore??"—")+" - "+(match.awayScore??"—"))+'</b></div>').join("")+'</div>';
    }catch(error){if(host)host.innerHTML='<div class="empty">Arşiv şu anda yüklenemedi. Daha sonra tekrar deneyebilirsin.</div>';}
  };
  root.render=function(){
    setActive();
    if(activeMainView==="performance"){renderPerformance();return;}
    if(activeMainView==="coupons"){TahminselCouponUI.render();return;}
    if(activeMainView==="systemStatus"){renderSystemStatus();return;}
    if(activeMainView==="dataPool"){return;}
    if(selectedMatch!==null){renderMatch();return;}
    renderMatches();
  };
  root.selectMatch=function(id){
    selectedMatch=String(id);selectedCategory="Tümü";selectedDetailSection=null;
    if(typeof root.refreshOddsData==="function")root.refreshOddsData();
    const match=getMatches().find(item=>String(item.id)===String(id));
    ensureDetailData(match).then(()=>{if(selectedMatch===String(id))renderMatch();});
    renderMatch();
  };
  root.openPerformance=function(){
    activeMainView="performance";selectedMatch=null;setActive();
    ensurePerformanceData().then(renderPerformance).catch(error=>console.warn("Başarı özeti yüklenemedi.",error));renderPerformance();
  };
  root.closePerformance=function(){activeMainView="bot";selectedMatch=null;setActive();renderMatches();};
  root.closeCoupons=function(){activeMainView="bot";selectedMatch=null;setActive();renderMatches();};
  activeMainView="bot";
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{setActive();root.render();});
  else{setActive();root.render();}
  if(new URLSearchParams(window.location.search).get("view")==="coupons")root.openMainView("coupons");
})(window);