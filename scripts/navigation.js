"use strict";
(function(root){
  let botPicksData={picks:[]},botPicksLoadedAt=0,botPicksLoading=false,botSearchText="";
  let nesineFixturesData={fixtures:[]},nesineFixturesLoadedAt=0,nesineFixturesLoading=false,nesineFixturesPromise=null;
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
        botPicksLoading=false;
        if(data&&activeMainView==="bot"&&selectedMatch===null)renderMatches();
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
  function ensureNesineFixtures(){
    if(nesineFixturesLoading)return nesineFixturesPromise;
    if(nesineFixturesLoadedAt&&Date.now()-nesineFixturesLoadedAt<15*60*1000)return Promise.resolve(nesineFixturesData);
    nesineFixturesLoading=true;
    nesineFixturesPromise=fetch("data/nesine-open-fixtures.json",{cache:"no-cache"})
      .then(response=>{if(!response.ok)throw new Error("Nesine fikstür HTTP "+response.status);return response.json();})
      .then(data=>{nesineFixturesData={fixtures:Array.isArray(data.fixtures)?data.fixtures:[]};nesineFixturesLoadedAt=Date.now();return nesineFixturesData;})
      .finally(()=>{nesineFixturesLoading=false;});
    return nesineFixturesPromise;
  }
  function hasNesineOdds(match){
    const home=searchText(match.home),away=searchText(match.away),kickoff=matchTimestamp(match);
    return (nesineFixturesData.fixtures||[]).some(fixture=>
      searchText(fixture.home)===home&&searchText(fixture.away)===away&&
      Math.abs(Date.parse(fixture.kickoff)-kickoff)<=4*60*60*1000
    );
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
      return '<button type="button" class="match bot-match-card" data-match-id="'+safe(match.id)+'" data-search="'+safe(searchable)+'" onclick="window.selectMatch(this.dataset.matchId)"><div class="teams">'+safe(match.home)+" – "+safe(match.away)+'</div><div class="meta">'+time+" · "+safe(getLeague(match))+'</div>'+picksHtml+'</button>';
    }).join("");
  }
  function matchTimestamp(match){
    const timestamp=Date.parse(match&&match.date||"");
    return Number.isFinite(timestamp)?timestamp:Number.MAX_SAFE_INTEGER;
  }
  function sortMatchesByDate(rows){
    return rows.slice().sort((a,b)=>matchTimestamp(a)-matchTimestamp(b)||String(a.id||"").localeCompare(String(b.id||""),"tr"));
  }
  function hasResolvedLeague(match){
    const league=String(getLeague(match)||"").trim();
    const country=String(getMatchCountry(match)||"").trim();
    return Boolean(league&&country&&!/^(diğer|lig adı doğrulanıyor|undefined|null)$/i.test(league)&&!/^(diğer|undefined|null)$/i.test(country));
  }
  function renderLeagueGroups(rows){
    const groups=new Map();
    rows.forEach(match=>{
      const country=String(match.country||match.countryName||getMatchCountry(match)||"Ülke bilgisi doğrulanıyor").trim();
      const league=String(match.leagueName||match.competition||getLeague(match)||match.league||match.leagueSlug||"Lig adı doğrulanıyor").trim();
      // Aynı ülke ve lig adı, sağlayıcıların farklı slug'ları olsa da tek başlıkta birleşir.
      const leagueGroupPart=value=>String(value||"").toLocaleLowerCase("tr").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/ı/g,"i").replace(/[^a-z0-9]+/g," ").trim().replace(/\\s+/g," ");
      const key=leagueGroupPart(country)+"|"+leagueGroupPart(league);
      if(!groups.has(key))groups.set(key,{country,league,matches:[]});
      groups.get(key).matches.push(match);
    });
    return [...groups.values()].map(group=>({...group,matches:sortMatchesByDate(group.matches)})).sort((a,b)=>matchTimestamp(a.matches[0])-matchTimestamp(b.matches[0])||a.country.localeCompare(b.country,"tr")||a.league.localeCompare(b.league,"tr")).map(group=>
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

  function buildNesineFixtureMatch(fixture){
    const stableId="nesine-"+String(fixture.eventId||[fixture.home,fixture.away,fixture.kickoff].join("-")).replace(/[^a-zA-Z0-9_-]/g,"-");
    return {id:stableId,eventId:fixture.eventId||null,leagueSlug:fixture.leagueSlug||fixture.league||"nesine-open",
      leagueName:fixture.leagueName||fixture.competition||"Nesine’de açılan maç",
      country:fixture.country||"Uluslararası",home:fixture.home,away:fixture.away,date:fixture.kickoff,
      status:"scheduled",completed:false,markets:[],fixtureSource:"Nesine",sourceProvider:"Nesine",sourceProviders:["Nesine"],oddsProviders:["Nesine"]};
  }
  function renderMatches(){
    ensureBotPicks();
    if(!nesineFixturesLoadedAt){
      $("rightTitle").textContent="TAHMİN BOTU";
      $("content").innerHTML='<div class="empty">Nesine’de bahse açık maçlar yükleniyor...</div>';
      ensureNesineFixtures().then(()=>{if(activeMainView==="bot"&&selectedMatch===null)renderMatches();})
        .catch(error=>{$("content").innerHTML='<div class="empty">Nesine fikstürü şu anda alınamadı. <button type="button" onclick="location.reload()">Yeniden dene</button></div>';console.warn(error);});
      return;
    }
    const all=getMatches();
    (nesineFixturesData.fixtures||[]).forEach(fixture=>{
      const kickoff=Date.parse(fixture.kickoff||"");
      const exists=all.some(match=>searchText(match.home)===searchText(fixture.home)&&
        searchText(match.away)===searchText(fixture.away)&&Math.abs(matchTimestamp(match)-kickoff)<=4*60*60*1000);
      if(exists||!fixture.home||!fixture.away||!Number.isFinite(kickoff))return;
      const syntheticMatch=buildNesineFixtureMatch(fixture);
      // Ekrana eklenen Nesine fikstürü ana maç deposuna da yazılır; böylece
      // selectMatch/getMatches aynı kimlikle maç detayını bulabilir.
      if(!Array.isArray(database.matches))database.matches=[];
      if(!database.matches.some(match=>String(match.id)===String(syntheticMatch.id))){
        database.matches.push(syntheticMatch);
      }
      all.push(syntheticMatch);
    });
    const live=sortMatchesByDate(all.filter(liveMatch));
    const upcoming=sortMatchesByDate(all.filter(match=>!liveMatch(match)&&!isMatchCompleted(match)&&!isArchivedMatch(match)&&isWithinUpcomingWindow(match)&&hasNesineOdds(match)&&hasResolvedLeague(match)));
    $("rightTitle").textContent="TAHMİN BOTU";
    $("content").innerHTML='<div class="main-view-actions"><button type="button" onclick="openPerformance()">BOT BAŞARI İSTATİSTİKLERİ</button></div><div class="bot-search-toolbar"><input type="search" class="bot-search-input" value="'+safe(botSearchText)+'" placeholder="Lig veya takım ara..." aria-label="Lig veya maç ara" oninput="filterBotMatches(this.value)"><button type="button" class="bot-search-clear" onclick="clearBotSearch()">Temizle</button></div><div class="match-sections"><section class="match-section bot-match-section"><div class="match-section-head"><strong>YAKLAŞAN MAÇLAR</strong><span class="bot-section-count">'+upcoming.length+' maç · saate göre sıralı</span></div>'+(upcoming.length?renderLeagueGroups(upcoming):'<div class="empty">Nesine’de şu anda oranı açılmış yaklaşan maç bulunmuyor.</div>')+'<div class="empty bot-search-empty" hidden>Aramayla eşleşen yaklaşan maç bulunamadı.</div></section><section class="match-section live-match-section bot-match-section"><div class="match-section-head"><strong>CANLI MAÇLAR · MAÇKOLİK</strong><span class="bot-section-count">'+live.length+' canlı maç</span></div>'+(live.length?renderLeagueGroups(live):'<div class="empty">Şu anda Maçkolik kaynaklı canlı maç bulunmuyor.</div>')+'<div class="empty bot-search-empty" hidden>Aramayla eşleşen canlı maç bulunamadı.</div></section></div><div class="empty bot-search-no-results" hidden>Aramayla eşleşen maç bulunamadı.</div>';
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
    selectedMatch=String(id);selectedCategory="Tümü";selectedDetailSection="markets";
    if(typeof root.refreshOddsData==="function")root.refreshOddsData();
    let match=getMatches().find(item=>String(item.id)===String(id));
    if(!match){
      const fixture=(nesineFixturesData.fixtures||[]).find(item=>{
        const stableId="nesine-"+String(item.eventId||[item.home,item.away,item.kickoff].join("-")).replace(/[^a-zA-Z0-9_-]/g,"-");
        return stableId===String(id);
      });
      if(fixture){
        match=buildNesineFixtureMatch(fixture);
        if(!Array.isArray(database.matches))database.matches=[];
        database.matches.push(match);
      }
    }
    if(!match){
      console.warn("Maç detayı için fikstür kaydı bulunamadı:",id);
      selectedMatch=null;
      $("rightTitle").textContent="MAÇ DETAYI AÇILAMADI";
      $("content").innerHTML='<div class="empty">Bu maçın detay kaydı bulunamadı. Fikstür ve oran eşleşmesi yenileniyor; lütfen maç listesine dönüp tekrar deneyin.<br><button type="button" class="back" onclick="renderMatches()">Maçlara dön</button></div>';
      return;
    }
    ensureDetailData(match).then(()=>{if(selectedMatch===String(id))renderMatch();});
    renderMatch();
  };
  root.openPerformance=function(){
    activeMainView="performance";selectedMatch=null;setActive();
    ensurePerformanceData().then(renderPerformance).catch(error=>console.warn("Başarı özeti yüklenemedi.",error));renderPerformance();
  };
  root.closePerformance=function(){activeMainView="bot";selectedMatch=null;setActive();renderMatches();};
  root.closeCoupons=function(){activeMainView="bot";selectedMatch=null;setActive();renderMatches();};
  // iOS/Safari: maç kartlarını hem pointer/touch hem click aşamasında yakala.
  let lastOpenedMatchId=null,lastOpenedMatchAt=0;
  function openMatchFromEvent(event){
    const target=event.target;
    const card=target&&typeof target.closest==="function"
      ?target.closest(".bot-match-card[data-match-id], #content button.match")
      :null;
    if(!card||!document.getElementById("content")?.contains(card))return;
    let id=card.getAttribute("data-match-id")||card.dataset?.matchId||"";
    if(!id){
      const inline=card.getAttribute("onclick")||"";
      const match=inline.match(/selectMatch\(['"]([^'"]+)['"]\)/);
      if(match)id=match[1];
    }
    if(!id)return;
    const now=Date.now();
    if(lastOpenedMatchId===id&&now-lastOpenedMatchAt<900){
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    lastOpenedMatchId=id;lastOpenedMatchAt=now;
    event.preventDefault();
    event.stopImmediatePropagation();
    try{
      root.selectMatch(id);
      const content=document.getElementById("content");
      if(content&&!content.querySelector(".detail-section-nav")&&!content.querySelector(".detail-section-tabs")){
        console.warn("Maç seçildi ancak detay arayüzü henüz oluşturulmadı:",id);
      }
    }catch(error){
      console.error("Maç detayı açılamadı:",error);
      const content=document.getElementById("content");
      if(content)content.innerHTML='<div class="empty">Maç detayı açılırken hata oluştu: '+safe(error.message)+'<br><button type="button" class="back" onclick="renderMatches()">Maçlara dön</button></div>';
    }
  }
  document.addEventListener("pointerup",openMatchFromEvent,true);
  document.addEventListener("touchend",openMatchFromEvent,true);
  document.addEventListener("click",openMatchFromEvent,true);
  activeMainView="bot";
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{setActive();root.render();});
  else{setActive();root.render();}
  if(new URLSearchParams(window.location.search).get("view")==="coupons")root.openMainView("coupons");
})(window);