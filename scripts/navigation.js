"use strict";
(function(root){
  let botPicksData={picks:[]},botPicksLoadedAt=0,botPicksLoading=false,botSearchText="";
  let bsdArchiveStatusData=null,bsdArchiveStatusLoadedAt=0;
  function setActive(){
    const selectedView=activeMainView==="performance"?"bot":activeMainView;
    document.querySelectorAll(".main-nav-button").forEach(button => button.classList.toggle("active", button.dataset.view === selectedView));
  }
  async function ensureArchive(){
    if(archiveDatabaseLoadedAt && Date.now()-archiveDatabaseLoadedAt < 15*60*1000) return;
    const response=await fetch("data/mackolik-archive-lite.json",{cache:"no-cache"});
    if(!response.ok) throw new Error("Arşiv HTTP "+response.status);
    archiveDatabase=await response.json(); archiveDatabaseLoadedAt=Date.now();
  }
  async function ensureBsdArchiveStatus(){
    if(bsdArchiveStatusLoadedAt && Date.now()-bsdArchiveStatusLoadedAt<60*60*1000)return;
    try{
      const response=await fetch("data/bsd-archive-status.json",{cache:"no-cache"});
      if(!response.ok)throw new Error("BSD arşiv özeti HTTP "+response.status);
      bsdArchiveStatusData=await response.json();
    }catch(error){
      bsdArchiveStatusData=null;
      console.warn("BSD Supabase arşiv özeti henüz yüklenemedi.",error);
    }finally{bsdArchiveStatusLoadedAt=Date.now();}
  }
  async function ensureDetailData(match){
    const tasks=[];
    if(match && match.leagueSlug){
      const slug=String(match.leagueSlug).replace(/[^a-zA-Z0-9._-]/g,"_");
      if(!Array.isArray(database.stats_history[match.leagueSlug])) tasks.push(fetch("data/stats-history/"+encodeURIComponent(slug)+".json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).then(data=>{if(data && Array.isArray(data.rows))database.stats_history[match.leagueSlug]=data.rows;}));
    }
    if(!archiveDatabaseLoadedAt || Date.now()-archiveDatabaseLoadedAt>=15*60*1000) tasks.push(ensureArchive().catch(error=>console.warn("Arşiv ayrıntısı yüklenemedi.",error)));
    if(!matchFeatureDataLoadedAt || Date.now()-matchFeatureDataLoadedAt>=6*60*60*1000) tasks.push(fetch("data/match-features.json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).then(data=>{if(data){matchFeatureData=data;matchFeatureDataLoadedAt=Date.now();}}));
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
  function searchText(value){return String(value||"").toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ı/g,"i").replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");}
  function renderRows(rows){
    return rows.map(match=>{
      const live=liveMatch(match);
      const time=live ? String(match.status || "CANLI").toUpperCase() + (match.homeScore!==null && match.homeScore!==undefined ? " · "+match.homeScore+" - "+match.awayScore : "") : new Date(match.date).toLocaleString("tr-TR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});
      const picks=picksForMatch(match);
      const picksHtml=picks.length?'<div class="match-prediction">'+picks.map(row=>safe(row.market)+': <b>'+safe(row.selection)+'</b>').join(' · ')+'</div>':'';
      const searchable=[match.home,match.away,getLeague(match),getMatchCountry(match)].join(" ");
      return '<button class="match bot-match-card" data-search="'+safe(searchable)+'" onclick="selectMatch(\''+safe(match.id)+'\')"><div class="teams">'+safe(match.home)+" – "+safe(match.away)+'</div><div class="meta">'+time+" · "+safe(getLeague(match))+'</div>'+picksHtml+'</button>';
    }).join("");
  }
  function renderLeagueGroups(rows){
    const groups=new Map();
    rows.forEach(match=>{
      const country=String(getMatchCountry(match)||"Diğer").trim();
      const league=String(getLeague(match)||"Diğer").trim();
      const key=country+"|"+league;
      if(!groups.has(key))groups.set(key,{country,league,matches:[]});
      groups.get(key).matches.push(match);
    });
    return [...groups.values()].sort((a,b)=>Date.parse(a.matches[0]?.date||0)-Date.parse(b.matches[0]?.date||0)).map(group=>
      '<section class="bot-league-group"><div class="bot-league-head"><strong>'+safe(group.country)+' · '+safe(group.league)+'</strong><span>'+group.matches.length+' maç</span></div><div class="match-list">'+renderRows(group.matches)+'</div></section>'
    ).join("");
  }
  root.filterBotMatches=function(value){
    botSearchText=String(value||"");
    const query=searchText(botSearchText);
    let totalVisible=0;
    document.querySelectorAll(".bot-match-section").forEach(section=>{
      let sectionVisible=0;
      section.querySelectorAll(".bot-match-card").forEach(card=>{
        const haystack=searchText(card.getAttribute("data-search"));
        const visible=!query||query.split(" ").every(term=>haystack.includes(term));
        card.hidden=!visible;
        if(visible){sectionVisible++;totalVisible++;}
      });
      section.querySelectorAll(".bot-league-group").forEach(group=>{
        const count=group.querySelectorAll(".bot-match-card:not([hidden])").length;
        group.hidden=count===0;
        const label=group.querySelector(".bot-league-head span");
        if(label)label.textContent=count+" maç";
      });
      section.hidden=sectionVisible===0;
      const countLabel=section.querySelector(".bot-section-count");
      if(countLabel)countLabel.textContent=sectionVisible+(section.classList.contains("live-match-section")?" canlı maç":" maç");
      const empty=section.querySelector(".bot-search-empty");
      if(empty)empty.hidden=sectionVisible!==0;
    });
    const globalEmpty=document.querySelector(".bot-search-no-results");
    if(globalEmpty)globalEmpty.hidden=totalVisible!==0;
  };
  root.clearBotSearch=function(){botSearchText="";renderMatches();};
  function renderMatches(){
    ensureBotPicks();
    const all=getMatches();
    const live=all.filter(liveMatch).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
    const upcoming=all.filter(match=>!liveMatch(match)&&!isMatchCompleted(match)&&!isArchivedMatch(match)&&isWithinUpcomingWindow(match)).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
    $("rightTitle").textContent="TAHMİN BOTU";
    $("content").innerHTML='<div class="main-view-actions"><button type="button" onclick="openPerformance()">BOT BAŞARI İSTATİSTİKLERİ</button></div><div class="bot-search-toolbar"><input type="search" class="bot-search-input" value="'+safe(botSearchText)+'" placeholder="Lig veya takım ara..." aria-label="Lig veya maç ara" oninput="filterBotMatches(this.value)"><button type="button" class="bot-search-clear" onclick="clearBotSearch()">Temizle</button></div><div class="match-sections"><section class="match-section bot-match-section"><div class="match-section-head"><strong>YAKLAŞAN MAÇLAR</strong><span class="bot-section-count">'+upcoming.length+' maç · saate göre sıralı</span></div>'+(upcoming.length?renderLeagueGroups(upcoming):'<div class="empty">Yaklaşan maç bulunmuyor.</div>')+'<div class="empty bot-search-empty" hidden>Aramayla eşleşen yaklaşan maç bulunamadı.</div></section><section class="match-section live-match-section bot-match-section"><div class="match-section-head"><strong>CANLI MAÇLAR · MAÇKOLİK</strong><span class="bot-section-count">'+live.length+' canlı maç</span></div>'+(live.length?renderLeagueGroups(live):'<div class="empty">Şu anda Maçkolik kaynaklı canlı maç bulunmuyor.</div>')+'<div class="empty bot-search-empty" hidden>Aramayla eşleşen canlı maç bulunamadı.</div></section></div><div class="empty bot-search-no-results" hidden>Aramayla eşleşen maç bulunamadı.</div>';
    root.filterBotMatches(botSearchText);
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
    $("content").innerHTML='<div class="data-pool-note"><b>Geçmiş maç analizleri</b><br>Maçkolik fikstür ve tamamlanan maçları kendi arşivinde saklanır. BSD geçmiş maçları ve istatistikleri Supabase’de ayrı tutulur; iki havuz birbirine yazılmaz.<div class="main-view-actions"><button type="button" onclick="loadDataPool()">ARŞİVİ AÇ</button></div><div id="dataPoolResults"></div></div>';
  };
  root.loadDataPool=async function(){
    const host=$("dataPoolResults");if(host)host.innerHTML='<div class="empty">Arşiv yükleniyor...</div>';
    try{
      await Promise.all([ensureArchive(),ensureBsdArchiveStatus()]);
      const rows=(archiveDatabase.matches||[]).slice().sort((a,b)=>Date.parse(b.date||0)-Date.parse(a.date||0)).slice(0,30);
      const bsd=bsdArchiveStatusData||{},totals=bsd.backfillCheckpointTotals||{};
      const bsdCard=Number(bsd.archiveRowsScanned)>0
        ? '<div class="data-pool-note"><b>BSD SUPABASE TARİHSEL ARŞİVİ</b><div>'+Number(bsd.archiveRowsScanned).toLocaleString("tr-TR")+' tamamlanmış maç · '+Number(bsd.finishedMatchesWithStats||0).toLocaleString("tr-TR")+' istatistikli · %'+Number(bsd.finishedMatchStatsCoveragePercent||0).toFixed(2)+' kapsam</div><div>Backfill: '+Number(totals.checkpointArchivedMatches||0).toLocaleString("tr-TR")+' / '+Number(totals.expectedFinishedMatches||0).toLocaleString("tr-TR")+' maç · '+Number(totals.pendingSeasons||0).toLocaleString("tr-TR")+' sezon bekliyor</div></div>'
        : '<div class="data-pool-note"><b>BSD SUPABASE TARİHSEL ARŞİVİ</b><div>Arşiv denetim özeti henüz yüklenmedi.</div></div>';
      if(host)host.innerHTML=bsdCard+'<div class="match-section-head"><strong>MAÇKOLİK AYRI GEÇMİŞ ARŞİVİ</strong><span>'+(archiveDatabase.matches||[]).length+' kayıt · son 30</span></div><div class="data-pool-list">'+rows.map(match=>'<div class="data-pool-row"><span>'+safe(match.home)+" – "+safe(match.away)+'</span><b>'+safe((match.homeScore??"—")+" - "+(match.awayScore??"—"))+'</b></div>').join("")+'</div>';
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