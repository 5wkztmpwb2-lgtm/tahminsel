"use strict";
(function(root){
  function readStore(){
    try {
      const raw = localStorage.getItem("tahminselCouponUserRecordsV1");
      const value = raw ? JSON.parse(raw) : null;
      couponUserStore = value && value.records && typeof value.records === "object" ? value : {records:{}};
    } catch { couponUserStore = {records:{}}; }
    return couponUserStore;
  }
  function writeStore(){
    try { localStorage.setItem("tahminselCouponUserRecordsV1", JSON.stringify(couponUserStore)); return true; }
    catch { return false; }
  }
  function syncAutoPlayedCoupons(coupons){
    readStore();
    let changed = false;
    for(const coupon of coupons || []){
      const id = String(coupon.id);
      const current = couponUserStore.records[id] || {};
      const next = Object.assign({}, current, {
        played:true, simulatedPlay:true,
        stakeAmount:Number(coupon.stakeAmount)>0?Number(coupon.stakeAmount):1000,
        playedAt:current.playedAt || coupon.playedAt || coupon.createdAt || new Date().toISOString()
      });
      if(coupon.status === "settled" && Number.isFinite(Number(coupon.returnAmount))){
        next.returnAmount = Number(coupon.returnAmount);
        next.net = next.returnAmount - next.stakeAmount;
        next.actualOutcome = coupon.outcome === "won" ? "won" : "lost";
        next.returnedAt = coupon.settledAt || new Date().toISOString();
      }
      if(JSON.stringify(current)!==JSON.stringify(next)){couponUserStore.records[id]=next;changed=true;}
    }
    if(changed)writeStore();
  }
  async function refresh(){
    try {
      const response = await fetch("data/coupons.json", {cache:"no-store"});
      if(!response.ok)return;
      const fresh = await response.json();
      const freshIds = (fresh.coupons || []).map(item=>String(item.id));
      let knownIds = null;
      try {
        const savedIds = localStorage.getItem("tahminselKnownCouponIdsV1");
        knownIds = savedIds ? JSON.parse(savedIds) : null;
      } catch { knownIds = null; }
      const newlyCreated = Array.isArray(knownIds)
        ? (fresh.coupons || []).filter(item=>!knownIds.includes(String(item.id)))
        : [];
      try { localStorage.setItem("tahminselKnownCouponIdsV1", JSON.stringify(freshIds)); } catch {}
      syncAutoPlayedCoupons([...(fresh.coupons || []), ...(fresh.archive || [])]);
      couponData = fresh;
      if(newlyCreated.length && "Notification" in window && Notification.permission === "granted"){
        const title = "Tahminsel yeni sistem kuponu hazırladı";
        const options = {
          body:newlyCreated.length+" yeni kupon hazır. Kuponlar sekmesinden inceleyebilirsin.",
          tag:"tahminsel-coupons-"+new Date().toISOString().slice(0,10),
          renotify:false,
          icon:"./assets/tahminsel-icon.svg"
        };
        if("serviceWorker" in navigator){
          navigator.serviceWorker.ready
            .then(registration => registration.showNotification(title, options))
            .catch(error => console.warn("Kupon bildirimi gösterilemedi.", error));
        } else {
          try { new Notification(title, options); }
          catch(error) { console.warn("Kupon bildirimi gösterilemedi.", error); }
        }
      }
      if(activeMainView === "coupons")renderCoupons();
    } catch(error) {
      console.warn("Kupon verisi yenilenemedi; son kayıt korunuyor.",error);
    }
  }
  function openCoupons(){
    activeMainView = "coupons";
    selectedMatch = null;
    activeCouponTab = "ready";
    if("Notification" in window && Notification.permission === "default"){
      Notification.requestPermission().catch(()=>{});
    }
    renderCoupons();
    refresh();
  }
  function closeCoupons(){
    activeMainView = "matches";
    render();
  }
  function setCouponTab(tab){
    activeCouponTab = tab === "settled" ? "settled" : "ready";
    renderCoupons();
  }
  function saveCouponStake(id){
    const misli = Number(String(prompt("Kaç misli oynadın?", "1") || "").replace(",", "."));
    if (!Number.isFinite(misli) || misli <= 0) return;
    const amount = Number(String(prompt("Oynadığın toplam kupon tutarı (TL):", "100") || "").replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) return;
    readStore();
    couponUserStore.records[String(id)] = Object.assign({}, couponUserStore.records[String(id)] || {}, {
      played:true, misli, stakeAmount:amount, playedAt:new Date().toISOString()
    });
    writeStore();
    renderCoupons();
  }
  function saveCouponReturn(id){
    readStore();
    const current = couponUserStore.records[String(id)] || {};
    if (!current.played || !(Number(current.stakeAmount) > 0)) {
      alert("Önce oynadığın tutarı kaydet."); return;
    }
    const amount = Number(String(prompt("Kupondan geri dönen toplam tutar (TL):", "0") || "").replace(",", "."));
    if (!Number.isFinite(amount) || amount < 0) return;
    current.returnAmount = amount;
    current.net = amount - Number(current.stakeAmount);
    current.actualOutcome = amount > Number(current.stakeAmount) ? "won" : "lost";
    current.returnedAt = new Date().toISOString();
    couponUserStore.records[String(id)] = current;
    writeStore();
    renderCoupons();
  }
  function couponMarketLabel(pick){
    const key = String(pick.marketKey || pick.market || "").toLowerCase().replace(/ı/g,"i").replace(/[^a-z0-9]/g,"");
    if (key.includes("firsthalfgoalhome") || key.includes("ilkyarigolvar1") || key.includes("evsahibi1yari")) return "İlk yarı gol var 1";
    if (key.includes("firsthalfgoalaway") || key.includes("ilkyarigolvar2") || key.includes("deplasman1yari")) return "İlk yarı gol var 2";
    return pick.market || "Bahis";
  }
  function dateInIstanbul(value){
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    const parts = new Intl.DateTimeFormat("en-US", {timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
    const get = type => parts.find(part=>part.type===type).value;
    return get("year")+"-"+get("month")+"-"+get("day");
  }
  function renderCoupons(){
    syncAutoPlayedCoupons([...(couponData.coupons || []), ...(couponData.archive || [])]);
    readStore();
    const coupons = [...(couponData.coupons || []), ...(couponData.archive || [])];
    const outcomeFor = item => couponUserStore.records[String(item.id)]?.actualOutcome || item.outcome;
    const isSettled = item => item.status === "settled" || Boolean(couponUserStore.records[String(item.id)]?.actualOutcome);
    const ready = coupons.filter(item => !isSettled(item));
    const settled = coupons.filter(isSettled);
    const rows = activeCouponTab === "settled" ? settled : ready;
    const wins = settled.filter(item => outcomeFor(item) === "won").length;
    const losses = settled.filter(item => outcomeFor(item) === "lost").length;
    const success = settled.length ? "%" + (wins * 100 / settled.length).toFixed(1) : "—";
    const finance = Object.values(couponUserStore.records).filter(item =>
      item.played && Number.isFinite(Number(item.stakeAmount)) && Number(item.stakeAmount)>0
    );
    const settledFinance = finance.filter(item => Number.isFinite(Number(item.returnAmount)));
    const totalStake = finance.reduce((sum,item)=>sum+Number(item.stakeAmount),0);
    const totalReturn = settledFinance.reduce((sum,item)=>sum+Number(item.returnAmount),0);
    const settledStake = settledFinance.reduce((sum,item)=>sum+Number(item.stakeAmount),0);
    const net = totalReturn-settledStake;
    const today = dateInIstanbul(new Date());
    const todayCoupons = coupons.filter(item=>String(item.date||"").slice(0,10)===today);
    const todaySettled = todayCoupons.filter(isSettled);
    const todayWins = todaySettled.filter(item=>outcomeFor(item)==="won").length;
    const todayLosses = todaySettled.filter(item=>outcomeFor(item)==="lost").length;
    const todayPlayed = finance.filter(item=>dateInIstanbul(item.playedAt)===today);
    const todaySettledFinance = settledFinance.filter(item=>dateInIstanbul(item.returnedAt||item.playedAt)===today);
    const todayStake = todayPlayed.reduce((sum,item)=>sum+Number(item.stakeAmount),0);
    const todayReturn = todaySettledFinance.reduce((sum,item)=>sum+Number(item.returnAmount),0);
    const todaySettledStake = todaySettledFinance.reduce((sum,item)=>sum+Number(item.stakeAmount),0);
    const todayNet = todayReturn-todaySettledStake;
    const chartRows = settledFinance.slice(-12).map((item,index)=>({label:"Kupon "+(index+1),net:Number(item.net)||0}));
    const maxBar = Math.max(1,...chartRows.map(item=>Math.abs(item.net)));
    $("rightTitle").textContent = "KUPON MERKEZİ";
    let html = '<section class="detail"><button class="back" onclick="closeCoupons()">← Maçlara dön</button>';
    html += '<h2>KUPON MERKEZİ</h2><div class="notice">Kuponları yalnızca Tahminsel botu oluşturur. Kuponlar oluşturulduktan sonra sabitlenir; seçimleri ve olasılıkları değiştirilemez. Sistem başarı ihtimali, bağımsız maçlar ve eşit kolon birim tutarı varsayımıyla hesaplanır.</div>';
    html += '<div class="coupon-summary">';
    html += '<div class="coupon-stat"><small>HAZIR KUPON</small><strong>'+ready.length+'</strong></div>';
    html += '<div class="coupon-stat"><small>SONUÇLANAN</small><strong>'+settled.length+'</strong></div>';
    html += '<div class="coupon-stat"><small>BOT KUPON BAŞARISI</small><strong>'+success+'</strong></div>';
    html += '<div class="coupon-stat"><small>KÂR / ZARAR</small><strong style="color:'+(net>=0?"#6ce0b1":"#ef9696")+'">'+(net>=0?"+":"")+net.toLocaleString("tr-TR",{maximumFractionDigits:2})+' ₺</strong></div></div>';
    html += '<div class="market-browser-heading" style="margin-top:20px"><span>BUGÜNÜN KUPON RAPORU</span><b>'+today+'</b></div>';
    html += '<div class="coupon-summary">';
    html += '<div class="coupon-stat"><small>BUGÜN HAZIRLANAN</small><strong>'+todayCoupons.length+'</strong></div>';
    html += '<div class="coupon-stat"><small>BUGÜN SONUÇLANAN</small><strong>'+todaySettled.length+'</strong></div>';
    html += '<div class="coupon-stat"><small>BUGÜN TUTTU</small><strong>'+todayWins+'</strong></div>';
    html += '<div class="coupon-stat"><small>BUGÜN TUTMADI</small><strong>'+todayLosses+'</strong></div>';
    html += '<div class="coupon-stat"><small>BUGÜN NET</small><strong style="color:'+(todayNet>=0?"#6ce0b1":"#ef9696")+'">'+(todayNet>=0?"+":"")+todayNet.toLocaleString("tr-TR",{maximumFractionDigits:2})+' ₺</strong></div></div>';
    html += '<div class="coupon-toolbar"><button class="coupon-tab '+(activeCouponTab==="ready"?"active":"")+'" onclick="setCouponTab(\'ready\')">HAZIR KUPONLAR ('+ready.length+')</button>';
    html += '<button class="coupon-tab '+(activeCouponTab==="settled"?"active":"")+'" onclick="setCouponTab(\'settled\')">SONUÇLANMIŞ KUPONLAR ('+settled.length+')</button></div>';
    if(rows.length){
      html += rows.slice().sort((a,b)=>String(a.date||"").localeCompare(String(b.date||"")) || String(b.createdAt).localeCompare(String(a.createdAt))).map((coupon,index)=>{
        const user = couponUserStore.records[String(coupon.id)] || {};
        const actualOutcome = outcomeFor(coupon);
        const outcome = actualOutcome === "won" ? "TUTTU" : actualOutcome === "lost" ? "TUTMADI" : "BEKLEMEDE";
        const pill = actualOutcome === "won" ? "won" : actualOutcome === "lost" ? "lost" : "";
        const system = (coupon.system || []).join("-");
        const prob = Number(coupon.systemSuccessProbability);
        let picksHtml = "";
        if(activeCouponTab === "ready"){
          picksHtml = '<div class="coupon-picks">'+(coupon.picks||[]).map(pick=>{
            const location = [pick.country,pick.league].filter(Boolean).join(" · ");
            return '<div class="coupon-pick"><b>'+safe(pick.home)+' – '+safe(pick.away)+'</b>'+(location?'<br><span style="color:#91a4bb">'+safe(location)+'</span>':'')+'<br>'+safe(couponMarketLabel(pick))+' · '+safe(pick.selection)+
            '<br>Olasılık: %'+(Number(pick.probability)*100).toFixed(1)+' · Oran: '+Number(pick.odds).toFixed(2)+
            '<br><span style="color:#91a4bb">'+safe(pick.provider)+' · '+safe(pick.probabilitySource||"Olasılık kaynağı doğrulanıyor")+'</span></div>';
          }).join("")+'</div>';
        }
        const actionHtml = '<div class="coupon-actions"><span class="coupon-action">SİMÜLASYONDA OYNANDI · '+Number(user.stakeAmount||1000).toLocaleString("tr-TR")+' ₺</span></div>';
        const metaHtml = activeCouponTab === "ready" ? '<div class="coupon-meta">Maç günü: '+new Date(String(coupon.date||"")+"T12:00:00+03:00").toLocaleDateString("tr-TR")+' · Hazırlanma: '+new Date(coupon.createdAt).toLocaleString("tr-TR")+' · '+(coupon.picks||[]).length+' maç · '+system+' sistem · '+(coupon.lineCount||0)+' kolon<br>Sistem başarı ihtimali: '+(Number.isFinite(prob)?"%"+(prob*100).toFixed(1):"—")+' · Sabit kupon</div>' : "";
        return '<article class="coupon-card"><div class="coupon-card-head"><div class="coupon-card-title">SİSTEM KUPONU '+(index+1)+'</div><span class="coupon-pill '+pill+'">'+outcome+'</span></div>'+
          metaHtml+picksHtml+actionHtml+'</article>';
      }).join("");
    } else {
      html += '<div class="coupon-empty">'+(activeCouponTab==="ready"?"Henüz hazır sistem kuponu yok. Bot, önümüzdeki 7 günün maçlarında yeterli ve doğrulanmış seçim bulduğunda kuponları otomatik oluşturacak.":"Henüz sonuçlanmış kupon bulunmuyor.")+'</div>';
    }
    html += '<div class="market-browser-heading" style="margin-top:24px"><span>SİMÜLASYON KÂR / ZARAR GRAFİĞİ</span><b>'+finance.length+' oynanmış kupon</b></div>';
    html += '<div class="coupon-summary"><div class="coupon-stat"><small>TOPLAM YATIRILAN</small><strong>'+totalStake.toLocaleString("tr-TR",{maximumFractionDigits:2})+' ₺</strong></div>';
    html += '<div class="coupon-stat"><small>TOPLAM GERİ DÖNÜŞ</small><strong>'+totalReturn.toLocaleString("tr-TR",{maximumFractionDigits:2})+' ₺</strong></div>';
    html += '<div class="coupon-stat"><small>NET KÂR / ZARAR</small><strong style="color:'+(net>=0?"#6ce0b1":"#ef9696")+'">'+(net>=0?"+":"")+net.toLocaleString("tr-TR",{maximumFractionDigits:2})+' ₺</strong></div></div>';
    html += '<div class="coupon-chart">'+(chartRows.map(row=>
      '<div class="coupon-chart-row"><span>'+row.label+'</span><div class="coupon-chart-track"><div class="coupon-chart-bar '+(row.net<0?"negative":"")+'" style="width:'+Math.max(2,Math.abs(row.net)/maxBar*100)+'%"></div></div><b style="color:'+(row.net>=0?"#6ce0b1":"#ef9696")+'">'+(row.net>=0?"+":"")+row.net.toLocaleString("tr-TR",{maximumFractionDigits:2})+' ₺</b></div>'
    ).join("") || '<div class="coupon-empty">Gerçek kâr-zarar grafiği, oynadığın kuponların tutar ve geri dönüş bilgilerini girdikçe oluşacak.</div>')+'</div>';
    html += '<div class="notice">Kupon tahminleri ve sonuçları merkezi veri havuzunda tutulur. Her hazır kupon 1.000 TL simülasyon bahsi olarak otomatik kaydedilir. Sonuçlar merkezi maç verileri geldikçe otomatik hesaplanır; gerçek bahis hesabına bağlanmaz.</div></section>';
    $("content").innerHTML = html;
  }
  root.openCoupons = openCoupons;
  root.closeCoupons = closeCoupons;
  root.setCouponTab = setCouponTab;
  root.saveCouponStake = saveCouponStake;
  root.saveCouponReturn = saveCouponReturn;
  root.TahminselCouponUI = {render:renderCoupons,refresh,syncAutoPlayedCoupons};
})(typeof globalThis !== "undefined" ? globalThis : this);
