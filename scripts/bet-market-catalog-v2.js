"use strict";
(function(root,factory){
  const api=factory();
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  root.TahminselMarketCatalogV2=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  const PERIODS=[["MS","Maç Sonu (normal süre)"],["IY","İlk Yarı"],["2Y","İkinci Yarı"]];
  const TARGETS=[["GENEL","Maç Geneli","maçtaki toplam"],["EV","Ev Sahibi","ev sahibi takımın"],["DEP","Deplasman","deplasman takımının"]];
  const STAT_METRICS=[
    ["KRN","Korner","kullanılan korner sayısının",[5.5,6.5,7.5,8.5,9.5,10.5,11.5,12.5,13.5,14.5],["MS","IY","2Y"]],
    ["KRT","Kart","görülen kart sayısının",[1.5,2.5,3.5,4.5,5.5,6.5,7.5],["MS","IY","2Y"]],
    ["SUT","Toplam Şut","çekilen toplam şut sayısının",[16.5,18.5,20.5,22.5,24.5,26.5,28.5,30.5],["MS","IY","2Y"]],
    ["ISUT","İsabetli Şut","kaleyi bulan isabetli şut sayısının",[5.5,6.5,7.5,8.5,9.5,10.5,11.5,12.5],["MS","IY","2Y"]],
    ["FAUL","Faul","yapılan toplam faul sayısının",[16.5,18.5,20.5,22.5,24.5,26.5,28.5],["MS","IY"]],
    ["OFS","Ofsayt","yakalanan ofsayt sayısının",[1.5,2.5,3.5,4.5,5.5,6.5],["MS","IY"]],
    ["TAC","Taç Atışı","kullanılan taç atışı sayısının",[26.5,30.5,34.5,38.5,42.5,46.5],["MS","IY"]],
    ["KURTARIS","Kaleci Kurtarışı","kalecilerin yaptığı kurtarış sayısının",[4.5,5.5,6.5,7.5,8.5,9.5],["MS","IY"]],
    ["DIREK","Direkten Dönen Top","direğe çarpan şut sayısının",[0.5,1.5,2.5],["MS"]]
  ];
  const PLAYER_LINES=[
    ["GOL_LINE","Oyuncu Gol","oyuncunun attığı gol sayısının",[0.5,1.5,2.5]],
    ["ASIST_LINE","Oyuncu Asist","oyuncunun yaptığı asist sayısının",[0.5,1.5]],
    ["GOL_ASIST","Oyuncu Gol + Asist","oyuncunun toplam gol ve asist katkısının",[0.5,1.5,2.5]],
    ["SUT_LINE","Oyuncu Şut","oyuncunun çektiği toplam şut sayısının",[0.5,1.5,2.5,3.5,4.5,5.5]],
    ["ISUT_LINE","Oyuncu İsabetli Şut","oyuncunun kaleyi bulan şut sayısının",[0.5,1.5,2.5,3.5]],
    ["KART_LINE","Oyuncu Kart","oyuncunun gördüğü kart sayısının",[0.5]],
    ["FAUL_YAPILAN","Oyuncu Yaptığı Faul","oyuncunun yaptığı faul sayısının",[0.5,1.5,2.5,3.5]],
    ["FAUL_MARUZ","Oyuncu Maruz Kaldığı Faul","oyuncunun maruz kaldığı faul sayısının",[0.5,1.5,2.5,3.5]],
    ["PAS_LINE","Oyuncu Pas","oyuncunun tamamladığı pas sayısının",[29.5,39.5,49.5,59.5,69.5]],
    ["KURTARIS_LINE","Kaleci Kurtarışı","kalecinin yaptığı kurtarış sayısının",[1.5,2.5,3.5,4.5,5.5]]
  ];
  function scaledLine(line,period,target){
    const factor={MS:1,IY:.48,"2Y":.52}[period]||1;
    const targetFactor=target==="GENEL"?1:.54;
    return Math.max(.5,Math.round(line*factor*targetFactor-.5)+.5);
  }
  function generateAllFootballMarkets(){
    const out=[],seen=new Set();
    const add=o=>{if(!seen.has(o.market_id)){seen.add(o.market_id);out.push(Object.freeze(o));}};
    const make=(id,category,period,target,name,selection,meaning,requires_player=false)=>add({market_id:id,category,period,target,market_name:name,selection,requires_player,meaning});
    for(const [p,desc] of PERIODS){
      for(const [s,label] of [["1","Ev sahibi kazanır"],["X","Maç berabere biter"],["2","Deplasman kazanır"]])make(`FUT_${p}_1X2_${s}`,"Maç Sonucu / Kazanan",p,"Maç Geneli",`${p} Sonucu`,s,`${desc} diliminde ${label}.`);
      for(const [s,label] of [["1-X","Ev sahibi veya beraberlik"],["1-2","Ev sahibi veya deplasman (beraberlikte kaybeder)"],["X-2","Beraberlik veya deplasman"]])make(`FUT_${p}_CS_${s.replace("-","")}`,"Çifte Şans",p,"Maç Geneli",`${p} Çifte Şans`,s,`${desc} diliminde ${label}.`);
      for(const [tc,tl,tp] of TARGETS)for(const [parity,meaning] of [["Tek","tek sayı"],["Çift","çift sayı"]])make(`FUT_${p}_${tc}_GOL_TC_${parity.toUpperCase()}`,"Tek / Çift",p,tl,`${p} ${tl} Gol Tek/Çift`,parity,`${desc} diliminde ${tp} gol sayısının ${meaning} olması.`);
      for(const [v,meaning] of [["Var","her iki takımın da en az 1 gol atması"],["Yok","en az bir takımın gol atamaması"]])make(`FUT_${p}_KG_${v.toUpperCase()}`,"Karşılıklı Gol",p,"İki Takım",`${p} Karşılıklı Gol (KG)`,`KG ${v}`,`${desc} diliminde ${meaning}.`);
    }
    const combos=[["1/1","İlk yarı ve maç sonunda ev sahibi kazanır."],["1/X","İlk yarı ev sahibi önde bitirir, maç berabere biter."],["1/2","İlk yarı ev sahibi önde bitirir, deplasman maçı çevirip kazanır."],["X/1","İlk yarı berabere biter, maçı ev sahibi kazanır."],["X/X","Hem ilk yarı hem maç sonu berabere biter."],["X/2","İlk yarı berabere biter, maçı deplasman kazanır."],["2/1","İlk yarı deplasman önde kapatır, maçı ev sahibi kazanır."],["2/X","İlk yarı deplasman önde kapatır, maç berabere biter."],["2/2","İlk yarı ve maç sonunda deplasman kazanır."]];
    for(const [s,m] of combos)make(`FUT_IYMS_${s.replace("/","")}`,"İlk Yarı / Maç Sonucu","İY/MS","Maç Geneli","İY/MS",s,m);
    const goalLines={MS:[.5,1.5,2.5,3.5,4.5,5.5,6.5],IY:[.5,1.5,2.5,3.5],"2Y":[.5,1.5,2.5,3.5]};
    for(const [p,desc] of PERIODS)for(const [tc,tl,tp] of TARGETS)for(const line of goalLines[p])for(const [side,word] of [["Alt","altında"],["Üst","üstünde"]])make(`FUT_${p}_${tc}_GOL_AU_${side==="Üst"?"UST":"ALT"}_${line}`,"Gol Alt / Üst",p,tl,`${p} ${tl} Gol A/Ü`,`${line} ${side}`,`${desc} diliminde ${tp} gol sayısının ${line} sınırının ${word} kalması.`);
    const ranges=[["0-1","0 veya 1 gol"],["2-3","2 veya 3 gol"],["4-6","4, 5 veya 6 gol"],["7+","7 veya daha fazla gol"],["0-2","0, 1 veya 2 gol"],["2-4","2, 3 veya 4 gol"]];
    for(const [p,desc] of PERIODS)for(const [tc,tl,tp] of TARGETS)for(const [range,meaning] of ranges)make(`FUT_${p}_${tc}_TG_${range.replace("+","PLUS").replace("-","_")}`,"Toplam Gol Aralığı",p,tl,`${p} ${tl} Gol Aralığı`,range,`${desc} diliminde ${tp} gol sayısının ${meaning} olması.`);
    for(const [p,desc] of PERIODS)for(const h of [-3,-2,-1,1,2,3])for(const [side,team] of [["1","Ev sahibi"],["2","Deplasman"]])make(`FUT_${p}_HND_${side}_${h>0?"+":""}${h}`,"Handikap",p,"Maç Geneli",`${p} Handikap (${h>0?"+":""}${h})`,`${side} (${h>0?"+":""}${h})`,`${desc} skorunda ${team} için ${h>0?"+":""}${h} handikap uygulandıktan sonra üstün gelmesi.`);
    for(let h=0;h<=5;h++)for(let a=0;a<=5;a++)make(`FUT_MS_SKOR_${h}_${a}`,"Kesin Skor","MS","Maç Geneli","MS Kesin Skor",`${h}-${a}`,`Maçın normal süresinin tam olarak ${h}-${a} skorla bitmesi.`);
    for(const [code,name,phrase,lines,periods] of STAT_METRICS){
      const category=code==="KRN"?"Korner Bahisleri":code==="KRT"?"Kart Bahisleri":"İstatistik Bahisleri";
      for(const p of periods){const desc=PERIODS.find(x=>x[0]===p)[1];
        for(const [tc,tl,tp] of TARGETS){
          const scaled=[...new Set(lines.map(line=>scaledLine(line,p,tc)))].sort((a,b)=>a-b);
          for(const line of scaled)for(const [side,word] of [["Alt","altında"],["Üst","üstünde"]])make(`FUT_${p}_${tc}_${code}_AU_${side==="Üst"?"UST":"ALT"}_${line}`,category,p,tl,`${p} ${tl} ${name} A/Ü`,`${line} ${side}`,`${desc} diliminde ${tp} ${phrase} ${line} sınırının ${word} kalması.`);
          for(const [parity,word] of [["Tek","tek sayı"],["Çift","çift sayı"]])make(`FUT_${p}_${tc}_${code}_TC_${parity.toUpperCase()}`,category,p,tl,`${p} ${tl} ${name} Tek/Çift`,parity,`${desc} diliminde ${tp} ${phrase} ${word} olması.`);
        }
        for(const [side,word] of [["1","ev sahibinin"],["X","iki takımın eşit sayıda"],["2","deplasmanın"]])make(`FUT_${p}_${code}_KAZANAN_${side}`,category,p,"Maç Geneli",`${p} ${name} Kazananı`,side,`${desc} diliminde ${word} ${name.toLowerCase()} üretmesi.`);
      }
    }
    for(const n of [1,3,5,7,9])for(const [side,team] of [["1","Ev sahibi"],["2","Deplasman"]])make(`FUT_MS_KRN_SIRALI_${n}_${side}`,"Korner Bahisleri","MS","Maç Geneli",`${n}. Korneri Hangi Takım Kullanır`,side,`Maçtaki ${n}. korner atışını ${team} takımın kullanması.`);
    for(const [result,resultMeaning] of [["1","Ev sahibi kazanır"],["X","Maç berabere biter"],["2","Deplasman kazanır"]]){
      for(const line of [1.5,2.5,3.5])for(const [side,meaning] of [["Alt",`${line} gol altında kalır`],["Üst",`${line} gol üstüne çıkar`]])make(`FUT_CMB_MS_${result}_AU_${side==="Üst"?"UST":"ALT"}_${line}`,"Kombine Piyasalar","MS","Maç Geneli",`MS ve ${line} Gol A/Ü`,`${result} & ${line} ${side}`,`${resultMeaning} VE maçta toplam gol ${meaning}.`);
      for(const [kg,meaning] of [["Var","her iki takım da gol atar"],["Yok","en az bir takım gol atamaz"]])make(`FUT_CMB_MS_${result}_KG_${kg.toUpperCase()}`,"Kombine Piyasalar","MS","Maç Geneli","MS ve KG Var/Yok",`${result} & KG ${kg}`,`${resultMeaning} VE ${meaning}.`);
    }
    const special=[["PENALTI_VERILIR","Maçta Penaltı Verilir","En az bir penaltı kararı çıkması."],["PENALTI_GOL","Penaltıdan Gol Olur","Penaltı vuruşundan gol kaydedilmesi."],["KIRMIZI_KART","Maçta Kırmızı Kart Çıkar","En az bir oyuncunun kırmızı kart görmesi."],["DIREKTEN_DONER","Şut Direkten Döner","En az bir topun direğe çarpması."],["KENDI_KALESINE","Kendi Kalesine Gol Olur","En az bir kendi kalesine gol olması."],["ILK_GOL_EV","İlk Golü Ev Sahibi Atar","İlk golün ev sahibi tarafından atılması."],["ILK_GOL_DEP","İlk Golü Deplasman Atar","İlk golün deplasman tarafından atılması."],["GOLSUZ_BERABERLIK","Maç 0-0 Biter","Karşılaşmanın 0-0 bitmesi."],["ILK_KORNER_EV","İlk Korneri Ev Sahibi Kullanır","İlk korneri ev sahibinin kullanması."],["ILK_KORNER_DEP","İlk Korneri Deplasman Kullanır","İlk korneri deplasmanın kullanması."],["ILK_KART_EV","İlk Kartı Ev Sahibi Görür","İlk kartın ev sahibine çıkması."],["ILK_KART_DEP","İlk Kartı Deplasman Görür","İlk kartın deplasmana çıkması."],["GERI_DONUS","Geri Dönüş Galibiyeti Olur","Gerideki takımın maçı kazanması."],["EV_IKI_YARI_KAZANIR","Ev Sahibi İki Yarıyı da Kazanır","Ev sahibinin iki yarıyı da kazanması."],["DEP_IKI_YARI_KAZANIR","Deplasman İki Yarıyı da Kazanır","Deplasmanın iki yarıyı da kazanması."],["EV_IKI_YARI_GOL","Ev Sahibi İki Yarıda da Gol Atar","Ev sahibinin her iki yarıda da gol atması."],["DEP_IKI_YARI_GOL","Deplasman İki Yarıda da Gol Atar","Deplasmanın her iki yarıda da gol atması."]];
    for(const [code,name,meaning] of special)for(const ans of ["Evet","Hayır"])make(`FUT_OZEL_${code}_${ans.toUpperCase()}`,"Özel Futbol Bahisleri","MS","Maç Geneli",name,ans,`${meaning} Sonuç: ${ans==="Evet"?"gerçekleşir":"gerçekleşmez"}.`);
    const playerEvents=[["GOL_ATAR","Oyuncu Gol Atar","Oyuncunun en az bir gol atması."],["ILK_GOL_ATAR","Oyuncu İlk Golü Atar","Oyuncunun maçın ilk golünü atması."],["SON_GOL_ATAR","Oyuncu Son Golü Atar","Oyuncunun maçın son golünü atması."],["ASIST_YAPAR","Oyuncu Asist Yapar","Oyuncunun en az bir asist yapması."],["KART_GORUR","Oyuncu Kart Görür","Oyuncunun sarı veya kırmızı kart görmesi."],["KIRMIZI_GORUR","Oyuncu Kırmızı Kart Görür","Oyuncunun kırmızı kart görmesi."]];
    for(const [code,name,meaning] of playerEvents)for(const ans of ["Evet","Hayır"])make(`FUT_OYUNCU_${code}_${ans.toUpperCase()}`,"Oyuncu Bahisleri","MS","Oyuncu",name,ans,`${meaning} Sonuç: ${ans==="Evet"?"gerçekleşir":"gerçekleşmez"}.`,true);
    for(const [code,name,phrase,lines] of PLAYER_LINES)for(const line of lines)for(const [side,word] of [["Alt","altında"],["Üst","üstünde"]])make(`FUT_OYUNCU_${code}_${side==="Üst"?"UST":"ALT"}_${line}`,"Oyuncu Bahisleri","MS","Oyuncu",`${name} A/Ü`,`${line} ${side}`,`Maç sonunda ${phrase} ${line} sınırının ${word} kalması.`,true);
    return out;
  }
  const ALL_FOOTBALL_MARKETS=generateAllFootballMarkets();
  const MARKET_BY_ID=Object.freeze(Object.fromEntries(ALL_FOOTBALL_MARKETS.map(m=>[m.market_id,m])));
  // Reference catalog is not a provider feed. Match-facing reads require explicit
  // provider market IDs so generated templates can never masquerade as live offers.
  function getMarketsForMatch(ids,category,period,includePlayer=true){
    if(!Array.isArray(ids)||ids.length===0)return [];
    const allowed=new Set(ids);
    return ALL_FOOTBALL_MARKETS.filter(m=>allowed.has(m.market_id)&&(includePlayer||!m.requires_player)&&(!category||m.category.toLocaleLowerCase("tr").includes(category.toLocaleLowerCase("tr")))&&(!period||m.period.toLocaleLowerCase("tr").includes(period.toLocaleLowerCase("tr"))));
  }
  function getReferenceMarkets(category,period,includePlayer=true){
    return ALL_FOOTBALL_MARKETS.filter(m=>(includePlayer||!m.requires_player)&&(!category||m.category.toLocaleLowerCase("tr").includes(category.toLocaleLowerCase("tr")))&&(!period||m.period.toLocaleLowerCase("tr").includes(period.toLocaleLowerCase("tr"))));
  }
  function getMarketById(id){return MARKET_BY_ID[id]||null;}
  function audit(){const ids=ALL_FOOTBALL_MARKETS.map(m=>m.market_id);return {count:ids.length,uniqueIds:new Set(ids).size,duplicates:ids.length-new Set(ids).size,playerCount:ALL_FOOTBALL_MARKETS.filter(m=>m.requires_player).length,periods:[...new Set(ALL_FOOTBALL_MARKETS.map(m=>m.period))]};}
  return Object.freeze({VERSION:"2.0.0",PERIODS,TARGETS,ALL_FOOTBALL_MARKETS,MARKET_BY_ID,getMarketsForMatch,getReferenceMarkets,getMarketById,audit,generateAllFootballMarkets});
});
