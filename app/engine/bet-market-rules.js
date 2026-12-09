"use strict";
(function(root,factory){
  const api=factory();
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  root.TahminselBetRules=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  const PROVIDERS=["Nesine"];
  const DEFINITIONS=[
    {key:"h2h_3_way",name:"Maç Sonucu",type:"threeway",meaning:"Maçın normal süresi sonunda ev sahibi, beraberlik veya deplasman sonucu."},
    {key:"h2h_3_way_h1",name:"İlk Yarı Maç Sonucu",type:"threeway",meaning:"İlk 45 dakika ve hakemin eklediği süre sonunda oluşan sonuç."},
    {key:"h2h_3_way_h2",name:"İkinci Yarı Maç Sonucu",type:"threeway",meaning:"Yalnızca ikinci yarıda atılan gollere göre oluşan sonuç."},
    {key:"double_chance",name:"Çifte Şans",type:"doublechance",meaning:"Üç maç sonucu ihtimalinden ikisini kapsayan 1X, 12 veya X2 seçimi."},
    {key:"draw_no_bet",name:"Beraberlikte İade",type:"drawNoBet",meaning:"Ev sahibi veya deplasman galibiyeti seçilir; maç berabere biterse bahis iade edilir."},
    {key:"btts",name:"Karşılıklı Gol",type:"binary",meaning:"Normal süre içinde iki takımın da en az bir gol atması."},
    {key:"btts_h1",name:"İlk Yarı Karşılıklı Gol",type:"binary",meaning:"İlk yarıda iki takımın da en az bir gol atması."},
    {key:"btts_h2",name:"İkinci Yarı Karşılıklı Gol",type:"binary",meaning:"İkinci yarıda iki takımın da en az bir gol atması; ilk yarı golleri sayılmaz."},
    {key:"both_halves_btts",name:"Her İki Yarı Karşılıklı Gol",type:"bothHalvesBtts",meaning:"İlk yarıda da ikinci yarıda da iki takımın ayrı ayrı en az bir gol atması."},
    {key:"halftime_fulltime",name:"İlk Yarı / Maç Sonucu (İY/MS)",type:"combo",meaning:"İlk yarı sonucu ile normal süre maç sonucu sırasıyla değerlendirilir. Dokuz kombinasyon vardır."},
    {key:"totals",name:"Toplam Gol Alt/Üst",type:"total",meaning:"Maçın toplam gol sayısının belirtilen çizginin üstünde veya altında kalması."},
    {key:"total_goals_6_plus",name:"+6 Gol",type:"sixPlus",meaning:"Normal süre içinde toplam en az 6 gol atılması; uzatma ve penaltı atışları sayılmaz."},
    {key:"totals_h1",name:"İlk Yarı Toplam Gol",type:"total",meaning:"Yalnızca ilk yarıda atılan toplam gol sayısının çizgiyle karşılaştırılması."},
    {key:"totals_h2",name:"İkinci Yarı Toplam Gol",type:"total",meaning:"Yalnızca ikinci yarıda atılan toplam gol sayısının çizgiyle karşılaştırılması."},
    {key:"alternate_totals",name:"Alternatif Toplam Gol",type:"total",meaning:"Maç toplam golünün seçilen alternatif gol çizgisiyle karşılaştırılması."},
    {key:"alternate_totals_h1",name:"Alternatif İlk Yarı Gol",type:"total",meaning:"İlk yarı toplam golünün seçilen çizgiyle karşılaştırılması."},
    {key:"alternate_totals_h2",name:"Alternatif İkinci Yarı Gol",type:"total",meaning:"İkinci yarı toplam golünün seçilen çizgiyle karşılaştırılması."},
    {key:"alternate_totals_corners",name:"Toplam Korner",type:"total",meaning:"Maç boyunca kullanılan toplam korner sayısının çizgiyle karşılaştırılması."},
    {key:"alternate_totals_cards",name:"Toplam Kart",type:"total",meaning:"Bahis sağlayıcısının kart puanlama kuralına göre maç kart toplamının çizgiyle karşılaştırılması."},
    {key:"alternate_totals_yellow_cards",name:"Toplam Sarı Kart",type:"total",meaning:"Maç boyunca gösterilen sarı kart sayısının belirtilen çizgiyle karşılaştırılması."},
    {key:"alternate_totals_red_cards",name:"Toplam Kırmızı Kart",type:"total",meaning:"Maç boyunca gösterilen kırmızı kart sayısının belirtilen çizgiyle karşılaştırılması."},
    {key:"alternate_totals_shots",name:"Toplam Şut",type:"total",meaning:"İki takımın toplam şut sayısının belirtilen çizgiyle karşılaştırılması."},
    {key:"alternate_totals_shots_on_target",name:"Toplam İsabetli Şut",type:"total",meaning:"İki takımın toplam isabetli şut sayısının belirtilen çizgiyle karşılaştırılması."},
    {key:"alternate_totals_fouls",name:"Toplam Faul",type:"total",meaning:"İki takımın toplam faul sayısının belirtilen çizgiyle karşılaştırılması."},
    {key:"alternate_totals_offsides",name:"Toplam Ofsayt",type:"total",meaning:"İki takımın toplam ofsayt sayısının belirtilen çizgiyle karşılaştırılması."},
    {key:"alternate_totals_throw_ins",name:"Toplam Taç Atışı",type:"total",meaning:"İki takımın toplam taç atışı sayısının belirtilen çizgiyle karşılaştırılması."},
    {key:"alternate_totals_goal_kicks",name:"Toplam Aut Atışı",type:"total",meaning:"İki takımın toplam kale vuruşu sayısının belirtilen çizgiyle karşılaştırılması."},
    {key:"alternate_totals_saves",name:"Toplam Kaleci Kurtarışı",type:"total",meaning:"İki takım kalecilerinin toplam kurtarış sayısının belirtilen çizgiyle karşılaştırılması."},
    {key:"correct_score",name:"Maç Sonu Doğru Skor",type:"score",meaning:"Normal süre sonunda iki takımın gol sayısının tam olarak tahmin edilmesi."},
    {key:"correct_score_h1",name:"İlk Yarı Doğru Skor",type:"score",meaning:"İlk yarı sonunda iki takımın gol sayısının tam olarak tahmin edilmesi."},
    {key:"first_half_result_btts",name:"İlk Yarı Sonucu ve Karşılıklı Gol",type:"firstHalfCombo",meaning:"İlk yarı sonucu ve ilk yarıda iki takımın da gol atması/atmaması birlikte değerlendirilir."},
    {key:"first_half_home_goal",name:"İlk Yarı Ev Sahibi Golü",type:"binary",meaning:"Ev sahibi takımın ilk yarıda en az bir gol atması."},
    {key:"first_half_away_goal",name:"İlk Yarı Deplasman Golü",type:"binary",meaning:"Deplasman takımının ilk yarıda en az bir gol atması."},
    {key:"home_team_total_goals",name:"Ev Sahibi Toplam Gol",type:"total",meaning:"Yalnızca ev sahibi takımın normal sürede attığı gol sayısının belirtilen çizgiyle karşılaştırılması."},
    {key:"away_team_total_goals",name:"Deplasman Toplam Gol",type:"total",meaning:"Yalnızca deplasman takımının normal sürede attığı gol sayısının belirtilen çizgiyle karşılaştırılması."},
    {key:"first_half_home_total_goals",name:"İlk Yarı Ev Sahibi Gol Var/Yok",type:"binary",meaning:"Yalnızca ev sahibi takımın ilk yarıda attığı gol sayısının belirtilen çizgiyle karşılaştırılması."},
    {key:"first_half_away_total_goals",name:"İlk Yarı Deplasman Gol Var/Yok",type:"binary",meaning:"Yalnızca deplasman takımının ilk yarıda attığı gol sayısının belirtilen çizgiyle karşılaştırılması."},
    {key:"most_goals_half",name:"En Çok Gol Atılan Yarı",type:"halfComparison",meaning:"İlk yarı ve ikinci yarıda atılan gol sayıları karşılaştırılır; eşitlik ayrı seçenektir."},
    {key:"first_goal",name:"İlk Golü Atan Takım",type:"firstGoal",meaning:"Maçta ilk golü atan taraf veya maçta gol olmaması seçilir."},
    {key:"odd_even_goals",name:"Toplam Gol Tek/Çift",type:"oddEven",meaning:"Normal sürede atılan toplam gol sayısının tek veya çift olması."},
    {key:"player_goals",name:"Oyuncu Gol",type:"playerTotal",meaning:"Belirtilen oyuncunun attığı gol sayısı."},
    {key:"player_assists",name:"Oyuncu Asist",type:"playerTotal",meaning:"Belirtilen oyuncunun yaptığı asist sayısı."},
    {key:"player_shots",name:"Oyuncu Şut",type:"playerTotal",meaning:"Belirtilen oyuncunun çektiği toplam şut sayısı."},
    {key:"player_shots_on_target",name:"Oyuncu İsabetli Şut",type:"playerTotal",meaning:"Belirtilen oyuncunun kaleyi bulan şut sayısı."},
    {key:"player_cards",name:"Oyuncu Kart",type:"playerTotal",meaning:"Belirtilen oyuncunun gördüğü toplam kart sayısı."},
    {key:"player_yellow_cards",name:"Oyuncu Sarı Kart",type:"playerTotal",meaning:"Belirtilen oyuncunun gördüğü sarı kart sayısı."},
    {key:"player_red_cards",name:"Oyuncu Kırmızı Kart",type:"playerTotal",meaning:"Belirtilen oyuncunun gördüğü kırmızı kart sayısı."},
    {key:"player_passes",name:"Oyuncu Pas",type:"playerTotal",meaning:"Belirtilen oyuncunun tamamladığı pas sayısı."},
    {key:"player_fouls",name:"Oyuncu Yaptığı Faul",type:"playerTotal",meaning:"Belirtilen oyuncunun yaptığı faul sayısı."},
    {key:"player_fouled",name:"Oyuncu Maruz Kalınan Faul",type:"playerTotal",meaning:"Belirtilen oyuncunun maruz kaldığı faul sayısı."},
    {key:"player_goal_or_assist",name:"Oyuncu Gol veya Asist",type:"playerBinary",meaning:"Belirtilen oyuncunun en az bir gol veya asist yapması."},
    {key:"player_to_score",name:"Oyuncu Gol Atar",type:"playerBinary",meaning:"Belirtilen oyuncunun en az bir gol atması."},
    {key:"player_to_assist",name:"Oyuncu Asist Yapar",type:"playerBinary",meaning:"Belirtilen oyuncunun en az bir asist yapması."},
    {key:"player_to_be_booked",name:"Oyuncu Kart Görür",type:"playerBinary",meaning:"Belirtilen oyuncunun kart görmesi."},
    {key:"penalty_awarded",name:"Penaltı Verilir",type:"binary",meaning:"Maçta en az bir penaltı kararı verilmesi."},
    {key:"penalty_scored",name:"Penaltıdan Gol",type:"binary",meaning:"Penaltı vuruşundan gol atılması."},
    {key:"red_card",name:"Kırmızı Kart",type:"binary",meaning:"Maçta en az bir kırmızı kart gösterilmesi."},
    {key:"own_goal",name:"Kendi Kalesine Gol",type:"binary",meaning:"Maçta en az bir kendi kalesine gol atılması."},
    {key:"comeback_win",name:"Geri Dönüş Galibiyeti",type:"binary",meaning:"Geride olan takımın maçı kazanması."},
    {key:"home_win_both_halves",name:"Ev Sahibi İki Yarıyı Kazanır",type:"binary",meaning:"Ev sahibinin iki yarıyı ayrı ayrı kazanması."},
    {key:"away_win_both_halves",name:"Deplasman İki Yarıyı Kazanır",type:"binary",meaning:"Deplasmanın iki yarıyı ayrı ayrı kazanması."},
    {key:"home_score_both_halves",name:"Ev Sahibi İki Yarıda Gol Atar",type:"binary",meaning:"Ev sahibinin iki yarıda da gol atması."},
    {key:"away_score_both_halves",name:"Deplasman İki Yarıda Gol Atar",type:"binary",meaning:"Deplasmanın iki yarıda da gol atması."},
    {key:"home_total_corners",name:"Ev Sahibi Korner",type:"total",meaning:"Ev sahibinin kullandığı korner sayısının çizgiyle karşılaştırılması."},
    {key:"away_total_corners",name:"Deplasman Korner",type:"total",meaning:"Deplasmanın kullandığı korner sayısının çizgiyle karşılaştırılması."},
    {key:"home_total_cards",name:"Ev Sahibi Kart",type:"total",meaning:"Ev sahibinin gördüğü kart sayısının sağlayıcı kuralına göre çizgiyle karşılaştırılması."},
    {key:"away_total_cards",name:"Deplasman Kart",type:"total",meaning:"Deplasmanın gördüğü kart sayısının sağlayıcı kuralına göre çizgiyle karşılaştırılması."},
    {key:"home_total_yellow_cards",name:"Ev Sahibi Sarı Kart",type:"total",meaning:"Ev sahibinin gördüğü sarı kart sayısının çizgiyle karşılaştırılması."},
    {key:"away_total_yellow_cards",name:"Deplasman Sarı Kart",type:"total",meaning:"Deplasmanın gördüğü sarı kart sayısının çizgiyle karşılaştırılması."},
    {key:"home_total_shots",name:"Ev Sahibi Şut",type:"total",meaning:"Ev sahibinin çektiği şut sayısının çizgiyle karşılaştırılması."},
    {key:"away_total_shots",name:"Deplasman Şut",type:"total",meaning:"Deplasmanın çektiği şut sayısının çizgiyle karşılaştırılması."},
    {key:"home_total_shots_on_target",name:"Ev Sahibi İsabetli Şut",type:"total",meaning:"Ev sahibinin isabetli şut sayısının çizgiyle karşılaştırılması."},
    {key:"away_total_shots_on_target",name:"Deplasman İsabetli Şut",type:"total",meaning:"Deplasmanın isabetli şut sayısının çizgiyle karşılaştırılması."},
    {key:"home_total_fouls",name:"Ev Sahibi Faul",type:"total",meaning:"Ev sahibinin yaptığı faul sayısının çizgiyle karşılaştırılması."},
    {key:"away_total_fouls",name:"Deplasman Faul",type:"total",meaning:"Deplasmanın yaptığı faul sayısının çizgiyle karşılaştırılması."},
    {key:"home_total_offsides",name:"Ev Sahibi Ofsayt",type:"total",meaning:"Ev sahibinin ofsayt sayısının çizgiyle karşılaştırılması."},
    {key:"away_total_offsides",name:"Deplasman Ofsayt",type:"total",meaning:"Deplasmanın ofsayt sayısının çizgiyle karşılaştırılması."},
    {key:"home_total_red_cards",name:"Ev Sahibi Kırmızı Kart",type:"total",meaning:"Ev sahibinin gördüğü kırmızı kart sayısının çizgiyle karşılaştırılması."},
    {key:"away_total_red_cards",name:"Deplasman Kırmızı Kart",type:"total",meaning:"Deplasmanın gördüğü kırmızı kart sayısının çizgiyle karşılaştırılması."},
    {key:"home_total_throw_ins",name:"Ev Sahibi Taç Atışı",type:"total",meaning:"Ev sahibinin kullandığı taç atışı sayısının çizgiyle karşılaştırılması."},
    {key:"away_total_throw_ins",name:"Deplasman Taç Atışı",type:"total",meaning:"Deplasmanın kullandığı taç atışı sayısının çizgiyle karşılaştırılması."},
    {key:"home_total_goal_kicks",name:"Ev Sahibi Aut Atışı",type:"total",meaning:"Ev sahibinin kullandığı kale vuruşu sayısının çizgiyle karşılaştırılması."},
    {key:"away_total_goal_kicks",name:"Deplasman Aut Atışı",type:"total",meaning:"Deplasmanın kullandığı kale vuruşu sayısının çizgiyle karşılaştırılması."},
    {key:"home_total_saves",name:"Ev Sahibi Kaleci Kurtarışı",type:"total",meaning:"Ev sahibi kalecisinin kurtarış sayısının çizgiyle karşılaştırılması."},
    {key:"away_total_saves",name:"Deplasman Kaleci Kurtarışı",type:"total",meaning:"Deplasman kalecisinin kurtarış sayısının çizgiyle karşılaştırılması."}
  ];
  const KEY_ALIASES={
    "h2h_3_way":["h2h_3_way"],"h2h_3_way_h1":["h2h_3_way_h1"],"h2h_3_way_h2":["h2h_3_way_h2"],
    "double_chance":["double_chance"],"draw_no_bet":["draw_no_bet"],"btts":["btts"],"btts_h1":["btts_h1"],"btts_h2":["btts_h2"],
    "halftime_fulltime":["halftime_fulltime"],"total_goals_6_plus":["total_goals_6_plus"],"totals":["totals"],"totals_h1":["totals_h1","alternate_totals_h1"],
    "totals_h2":["totals_h2","alternate_totals_h2"],"alternate_totals":["alternate_totals"],
    "alternate_totals_h1":["alternate_totals_h1"],"alternate_totals_h2":["alternate_totals_h2"],
    "alternate_totals_corners":["alternate_totals_corners"],"alternate_totals_cards":["alternate_totals_cards"],
    "alternate_totals_yellow_cards":["alternate_totals_yellow_cards"],"alternate_totals_red_cards":["alternate_totals_red_cards"],
    "alternate_totals_shots":["alternate_totals_shots"],"alternate_totals_shots_on_target":["alternate_totals_shots_on_target"],
    "alternate_totals_fouls":["alternate_totals_fouls"],"alternate_totals_offsides":["alternate_totals_offsides"],
    "alternate_totals_throw_ins":["alternate_totals_throw_ins"],"alternate_totals_goal_kicks":["alternate_totals_goal_kicks"],
    "alternate_totals_saves":["alternate_totals_saves"],
    "correct_score":["correct_score"],"correct_score_h1":["correct_score_h1"],
    "both_halves_btts":["both_halves_btts"],"first_half_result_btts":["first_half_result_btts"],
    "first_half_home_goal":["first_half_home_goal","first_half_goal_home","first_half_goal_yes_home"],
    "first_half_away_goal":["first_half_away_goal","first_half_goal_away","first_half_goal_yes_away"],
    "home_team_total_goals":["home_team_total_goals"],"away_team_total_goals":["away_team_total_goals"],
    "first_half_home_total_goals":["first_half_home_total_goals"],"first_half_away_total_goals":["first_half_away_total_goals"],
    "most_goals_half":["most_goals_half"],"first_goal":["first_goal"],"odd_even_goals":["odd_even_goals"],
    "player_goals":["player_goals","player_goal","player_total_goals","player_goals_scored"],
    "player_assists":["player_assists","player_assist"],
    "player_shots":["player_shots","player_total_shots"],
    "player_shots_on_target":["player_shots_on_target","player_shots_on_goal"],
    "player_cards":["player_cards"],"player_yellow_cards":["player_yellow_cards","player_yellow_card"],"player_red_cards":["player_red_cards","player_red_card"],
    "player_passes":["player_passes","player_total_passes","player_passes_completed"],
    "player_fouls":["player_fouls","player_fouls_committed"],
    "player_fouled":["player_fouled","player_fouls_suffered"],
    "player_goal_or_assist":["player_goal_or_assist","player_goal_assist"],
    "player_to_score":["player_to_score","player_anytime_goalscorer","player_goalscorer"],
    "player_to_assist":["player_to_assist","player_to_record_assist"],
    "player_to_be_booked":["player_to_be_booked","player_card"],
    "penalty_awarded":["penalty_awarded","penalty"],"penalty_scored":["penalty_scored","penalty_goal"],
    "red_card":["red_card","match_red_card"],"own_goal":["own_goal"],"comeback_win":["comeback_win","comeback"],
    "home_win_both_halves":["home_win_both_halves"],"away_win_both_halves":["away_win_both_halves"],
    "home_score_both_halves":["home_score_both_halves"],"away_score_both_halves":["away_score_both_halves"],
    "home_total_corners":["home_total_corners"],
    "away_total_corners":["away_total_corners"],
    "home_total_cards":["home_total_cards"],
    "away_total_cards":["away_total_cards"],
    "home_total_yellow_cards":["home_total_yellow_cards"],
    "away_total_yellow_cards":["away_total_yellow_cards"],
    "home_total_shots":["home_total_shots"],
    "away_total_shots":["away_total_shots"],
    "home_total_shots_on_target":["home_total_shots_on_target"],
    "away_total_shots_on_target":["away_total_shots_on_target"],
    "home_total_fouls":["home_total_fouls"],
    "away_total_fouls":["away_total_fouls"],
    "home_total_offsides":["home_total_offsides"],
    "away_total_offsides":["away_total_offsides"],
    "home_total_red_cards":["home_total_red_cards"],
    "away_total_red_cards":["away_total_red_cards"],
    "home_total_throw_ins":["home_total_throw_ins"],
    "away_total_throw_ins":["away_total_throw_ins"],
    "home_total_goal_kicks":["home_total_goal_kicks"],
    "away_total_goal_kicks":["away_total_goal_kicks"],
    "home_total_saves":["home_total_saves"],
    "away_total_saves":["away_total_saves"]
  };
  function normalize(value){
    return String(value||"").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ı/g,"i").replace(/[^a-z0-9/+.-]+/g," ").trim().replace(/\s+/g," ");
  }
  function normalizeSelection(value,type,match){
    const raw=normalize(value),compact=raw.replace(/\s+/g,"");
    if(type==="playerTotal")return normalizeSelection(value,"total",match);
    if(type==="playerBinary")return normalizeSelection(value,"binary",match);
    if(type==="drawNoBet"){
      if(["1","home","ev sahibi"].includes(raw)||normalize(match?.home)===raw)return "1";
      if(["2","away","deplasman"].includes(raw)||normalize(match?.away)===raw)return "2";
      return null;
    }
    if(type==="sixPlus"){
      return /^(?:6\+|6plus|6 or more|6 or more goals|at least 6|6 veya fazla|6 veya daha fazla|6 ve ustu|6 ve uzeri|6 gol ve uzeri|6 gol ve ustu)$/.test(raw) ? "6plus" : null;
    }
    if(type==="score"){const original=String(value||"").trim().toLowerCase().replace(/\s+/g,"");const normalized=normalize(value).replace(/\s+/g,"");if(/^(other|diger)$/.test(normalized))return "diger";return /^\d+[:\-]\d+$/.test(original)?original:null;}
    if(type==="halfComparison"){
      if(/^(1\.y|1y|ilk yari|first half|iy)$/.test(raw))return "first";
      if(/^(2\.y|2y|ikinci yari|second half)$/.test(raw))return "second";
      if(/^(esit|equal|tie|beraberlik|x)$/.test(raw))return "tie";
      return null;
    }
    if(type==="bothHalvesBtts"){
      let parts=raw.split(/\s*(?:\/|&|\+)\s*|\s+ve\s+/).filter(Boolean);
      if(parts.length===1)parts=raw.split(/\s+/).filter(Boolean);
      const side=value=>{
        if(["var","yes","evet","y"].includes(value))return "yes";
        if(["yok","no","hayir","n"].includes(value))return "no";
        return null;
      };
      if(parts.length===2){
        const first=side(parts[0]),second=side(parts[1]);
        return first&&second?first+"_"+second:null;
      }
      const value=compact.replace(/[^a-z]/g,"");
      const aliases={"evetevet":"yes_yes","yesyes":"yes_yes","varvar":"yes_yes","evethayir":"yes_no","evetyok":"yes_no","yesno":"yes_no","varyok":"yes_no","hayirevet":"no_yes","hayirvar":"no_yes","hayiryes":"no_yes","noyes":"no_yes","novar":"no_yes","yokvar":"no_yes","yokyes":"no_yes","yokevet":"no_yes","hayirhayir":"no_no","nono":"no_no","yokyok":"no_no"};
      return aliases[value]||null;
    }
    if(type==="firstGoal"){
      if(["1","home","ev sahibi"].includes(raw)||normalize(match?.home)===raw)return "1";
      if(["2","away","deplasman"].includes(raw)||normalize(match?.away)===raw)return "2";
      if(["no goal","gol yok","gol olmaz","none"].includes(raw))return "none";
      return null;
    }
    if(type==="oddEven"){
      if(["tek","odd"].includes(raw))return "odd";
      if(["cift","even"].includes(raw))return "even";
      return null;
    }
    if(type==="combo"){
      const tokens=raw.split(/\s*(?:\/|&|\+|-)\s*|\s+ve\s+/).filter(Boolean);
      const resultSide=token=>{
        const value=token.replace(/0/g,"x").trim();
        if(["1","home","ev sahibi"].includes(value)||normalize(match?.home)===value)return "1";
        if(["x","draw","tie","beraberlik"].includes(value))return "x";
        if(["2","away","deplasman"].includes(value)||normalize(match?.away)===value)return "2";
        return null;
      };
      if(tokens.length===2){
        const first=resultSide(tokens[0]),second=resultSide(tokens[1]);
        return first&&second?first+second:null;
      }
      const aliases={"homehome":"11","homedraw":"1x","homeaway":"12","drawhome":"x1","drawdraw":"xx","drawaway":"x2","awayhome":"21","awaydraw":"2x","awayaway":"22","evsahibievsahibi":"11","evsahiberaberlik":"1x","evsahibideplasman":"12","beraberlikevsahibi":"x1","beraberlikberaberlik":"xx","beraberlikdeplasman":"x2","deplasmanevsahibi":"21","deplasmanberaberlik":"2x","deplasmandeplasman":"22"};
      const canonical=compact.replace(/0/g,"x").replace(/[^a-z0-9]/g,"");
      return aliases[canonical]||(/^(?:11|1x|12|x1|xx|x2|21|2x|22)$/.test(canonical)?canonical:null);
    }
    if(type==="firstHalfCombo"){
      let resultPart="",bttsValue="";
      const suffix=raw.match(/(?:^|\s)(?:kg|btts|karsilikli gol)\s+(var|yok|yes|no|evet|hayir)$/);
      const bareSuffix=raw.match(/(?:^|\s)(var|yok|yes|no|evet|hayir)$/);
      if(suffix){
        bttsValue=suffix[1];
        resultPart=raw.slice(0,suffix.index).trim();
      }else if(bareSuffix){
        bttsValue=bareSuffix[1];
        resultPart=raw.slice(0,bareSuffix.index).trim();
      }else{
        const parts=raw.split(/\s*(?:\/|&|\+)\s*|\s+ve\s+/).filter(Boolean);
        if(parts.length!==2)return null;
        resultPart=parts[0];
        bttsValue=parts[1].replace(/^(?:kg|btts|karsilikli gol)\s*/,"").trim();
      }
      resultPart=resultPart
        .replace(/^(?:(?:ilk|first)\s*yari|1st\s+half|1\.?\s*yari|iy|ht|1h)\s*/,"")
        .replace(/\b0\b/g,"x").replace(/\s+(?:ve|\+)$/,"").trim();
      const home=normalize(match?.home),away=normalize(match?.away);
      let selected=null;
      if(["1","home","ev sahibi"].includes(resultPart)||home===resultPart)selected="1";
      else if(["x","draw","tie","beraberlik"].includes(resultPart))selected="x";
      else if(["2","away","deplasman"].includes(resultPart)||away===resultPart)selected="2";
      const yes=["var","yes","evet","y"].includes(bttsValue);
      const no=["yok","no","hayir","n"].includes(bttsValue);
      if(!selected||yes===no)return null;
      return selected+"_"+(yes?"yes":"no");
    }
    if(type==="threeway"){
      const selected=raw.replace(/^(ms|iy|1y|1\.y|2y|2\.y)\s*/,"").trim();
      if(["x","0","draw","tie","beraberlik"].includes(selected))return "x";
      if(["1","home","ev sahibi"].includes(selected)||normalize(match?.home)===selected)return "1";
      if(["2","away","deplasman"].includes(selected)||normalize(match?.away)===selected)return "2";
      return null;
    }
    if(type==="doublechance"){
      const value=compact.replace(/^(cs|cifte sans)/,"");
      const aliases={"1x":"1x","x1":"1x","12":"12","21":"12","x2":"x2","2x":"x2","1-0":"1x","0-1":"1x","1-2":"12","2-1":"12","0-2":"x2","2-0":"x2","x-2":"x2","2-x":"x2","1-x":"1x","x-1":"1x","1ve0":"1x","0ve1":"1x","1ve2":"12","2ve1":"12","0ve2":"x2","2ve0":"x2"};
      return aliases[value]||null;
    }
    if(type==="binary"){
      if(["var","yes","evet","y"].includes(raw))return "yes";
      if(["yok","no","hayir","n"].includes(raw))return "no";
      return null;
    }
    if(type==="total"){
      // Provider outcomes may include the line on either side: "2.5 Üst" or "Over 2.5".
      const direction=raw.replace(/\d+(?:[.,]\d+)?/g," ").replace(/\s+/g," ").trim();
      if(/(^|\s)(over|more than|ust)(\s|$)/.test(direction))return "over";
      if(/(^|\s)(under|less than|alt)(\s|$)/.test(direction))return "under";
      return null;
    }
    return raw||null;
  }
  function identifyMarket(market){
    const key=String(market?.key||market?.market_key||market?.marketKey||"").toLowerCase();
    const name=normalize(market?.name||market?.market||"");
    if(name&&(/^(nesine )?pazari? \d+$/.test(name)||/^(bilyoner|oley|misli|iddaa) pazari/.test(name)))return null;
    const category=normalize(market?.category||market?.group||"");
    const playerMarket=/oyuncu|player/.test(category)||/^(bsd_)?player[_-]/.test(key)||/player/.test(name)||Boolean(market?.playerId??market?.player_id??market?.playerName??market?.player_name);
    if(playerMarket){
      const playerRule=DEFINITIONS.find(item=>item.key.startsWith("player_")&&(KEY_ALIASES[item.key]||[]).includes(key));
      if(playerRule)return playerRule;
      if(/isabetli sut|shots on target|shots on goal/.test(name))return DEFINITIONS.find(x=>x.key==="player_shots_on_target");
      if(/asist|assist/.test(name)&&/(gol|goal|score)/.test(name))return DEFINITIONS.find(x=>x.key==="player_goal_or_assist");
      if(/asist|assist/.test(name))return DEFINITIONS.find(x=>x.key==="player_assists");
      if(/pas|pass/.test(name))return DEFINITIONS.find(x=>x.key==="player_passes");
      if(/maruz.*faul|fouled|fouls suffered/.test(name))return DEFINITIONS.find(x=>x.key==="player_fouled");
      if(/faul|foul/.test(name))return DEFINITIONS.find(x=>x.key==="player_fouls");
      if(/kirmizi kart|red card/.test(name))return DEFINITIONS.find(x=>x.key==="player_red_cards");
      if(/sari kart|yellow card/.test(name))return DEFINITIONS.find(x=>x.key==="player_yellow_cards");
      if(/to be booked|kart gorur|kart gosterilir/.test(name))return DEFINITIONS.find(x=>x.key==="player_to_be_booked");
      if(/kart|booked|card/.test(name))return DEFINITIONS.find(x=>x.key==="player_cards");
      if(/sut|shots/.test(name))return DEFINITIONS.find(x=>x.key==="player_shots");
      if(/gol atar|golcu|to score|anytime goalscorer|goalscorer/.test(name))return DEFINITIONS.find(x=>x.key==="player_to_score");
      if(/gol|goal/.test(name))return DEFINITIONS.find(x=>x.key==="player_goals");
      return null;
    }
    // Explicit half-specific names override generic provider keys such as h2h_3_way or alternate_totals.
    if(/iy\s*\/?\s*ms|halftime fulltime|1\. yari\s*\/\s*mac sonucu|ilk yari\s*\/\s*mac sonucu/.test(name))return DEFINITIONS.find(x=>x.key==="halftime_fulltime");
    if(/1\. yari.*2\. yari.*karsilikli gol|both halves btts|both teams.*score.*both halves|both halves.*both teams|her iki yari.*karsilikli gol|her iki yari(da)? kg/.test(name))return DEFINITIONS.find(x=>x.key==="both_halves_btts");
    if(/^(iy|1y|1 yari|ilk yari).*(sonuc|mac sonucu).*(kg|karsilikli gol)|^(iy|1y|1 yari|ilk yari).*(kg|karsilikli gol).*(sonuc|mac sonucu)|first half.*(result|outcome).*(btts|both teams)|first half.*(btts|both teams).*(result|outcome)/.test(name))return DEFINITIONS.find(x=>x.key==="first_half_result_btts");
    if(/ilk yari.*(dogru skor|kesin skor|skor)|1\. yari.*(dogru skor|kesin skor|skor)|first half.*score/.test(name))return DEFINITIONS.find(x=>x.key==="correct_score_h1");
    if(/ikinci yari mac sonucu|2\.y sonucu|2\. yari sonucu/.test(name))return DEFINITIONS.find(x=>x.key==="h2h_3_way_h2");
    if(/ilk yari mac sonucu|1\.y sonucu|1\. yari sonucu/.test(name))return DEFINITIONS.find(x=>x.key==="h2h_3_way_h1");
    // When the provider supplies a generic market key/name plus an explicit period,
    // the period metadata is authoritative and must resolve the correct half.
    const suppliedPeriod=canonicalPeriod(market?.period ?? market?.periodName ?? market?.period_name);
    if(suppliedPeriod==="IY"){
      if(["h2h_3_way","h2h_3_way_h1"].includes(key)||/^(mac sonucu|1x2|full time result)$/.test(name))return DEFINITIONS.find(x=>x.key==="h2h_3_way_h1");
      if(["btts","btts_h1"].includes(key)||/^(karsilikli gol|kg|both teams to score)$/.test(name))return DEFINITIONS.find(x=>x.key==="btts_h1");
      if(["totals","alternate_totals","totals_h1","alternate_totals_h1"].includes(key)||/^(toplam gol|alternatif toplam gol|alt ust|over under)$/.test(name))return DEFINITIONS.find(x=>x.key==="totals_h1");
    }
    if(suppliedPeriod==="2Y"){
      if(["h2h_3_way","h2h_3_way_h2"].includes(key)||/^(mac sonucu|1x2|full time result)$/.test(name))return DEFINITIONS.find(x=>x.key==="h2h_3_way_h2");
      if(["btts","btts_h2"].includes(key)||/^(karsilikli gol|kg|both teams to score)$/.test(name))return DEFINITIONS.find(x=>x.key==="btts_h2");
      if(["totals","alternate_totals","totals_h2","alternate_totals_h2"].includes(key)||/^(toplam gol|alternatif toplam gol|alt ust|over under)$/.test(name))return DEFINITIONS.find(x=>x.key==="totals_h2");
    }
    if(/ilk yari karsilikli gol|ilk yari kg|1\. yari karsilikli gol/.test(name))return DEFINITIONS.find(x=>x.key==="btts_h1");
    if(/ikinci yari karsilikli gol|ikinci yari kg|2\. yari karsilikli gol/.test(name))return DEFINITIONS.find(x=>x.key==="btts_h2");
    if(/ilk yari gol var 1|first half goal.*home|first half home goal/.test(name))return DEFINITIONS.find(x=>x.key==="first_half_home_goal");
    if(/ilk yari gol var 2|first half goal.*away|first half away goal/.test(name))return DEFINITIONS.find(x=>x.key==="first_half_away_goal");
    if(/ev sahibi.*(1\. yari|ilk yari).*0\.5/.test(name))return DEFINITIONS.find(x=>x.key==="first_half_home_goal");
    if(/deplasman.*(1\. yari|ilk yari).*0\.5/.test(name))return DEFINITIONS.find(x=>x.key==="first_half_away_goal");
    if(/en cok gol/.test(name))return DEFINITIONS.find(x=>x.key==="most_goals_half");
    if(/penalti.*(verilir|award)|penalty awarded/.test(name))return DEFINITIONS.find(x=>x.key==="penalty_awarded");
    if(/penalti.*gol|penalty.*scored/.test(name))return DEFINITIONS.find(x=>x.key==="penalty_scored");
    if(/^(?:mac)?ta? ?kirmizi kart(?: cikar)?$|^red card(?: shown)?$/.test(name))return DEFINITIONS.find(x=>x.key==="red_card");
    if(/kendi kalesine|own goal/.test(name))return DEFINITIONS.find(x=>x.key==="own_goal");
    if(/geri donus|comeback/.test(name))return DEFINITIONS.find(x=>x.key==="comeback_win");
    if(/ev sahibi.*iki yari.*(kazan|galip)/.test(name))return DEFINITIONS.find(x=>x.key==="home_win_both_halves");
    if(/deplasman.*iki yari.*(kazan|galip)/.test(name))return DEFINITIONS.find(x=>x.key==="away_win_both_halves");
    if(/ev sahibi.*iki yari.*gol/.test(name))return DEFINITIONS.find(x=>x.key==="home_score_both_halves");
    if(/deplasman.*iki yari.*gol/.test(name))return DEFINITIONS.find(x=>x.key==="away_score_both_halves");
    if(/ilk gol/.test(name))return DEFINITIONS.find(x=>x.key==="first_goal");
    if(/tek.?cift|tek cift/.test(name))return DEFINITIONS.find(x=>x.key==="odd_even_goals");
    const teamSide=/ev sahibi|home/.test(name)?"home":/deplasman|away|visiting/.test(name)?"away":null;
    if(teamSide){
      const stat=/isabetli sut|shots on target|shots on goal/.test(name)?"total_shots_on_target":
        /sut|shots/.test(name)?"total_shots":
        /sari kart|yellow card/.test(name)?"total_yellow_cards":
        /kirmizi kart|red card/.test(name)?"total_red_cards":
        /kart|card/.test(name)?"total_cards":
        /korner|corner/.test(name)?"total_corners":
        /faul|foul/.test(name)?"total_fouls":
        /ofsayt|offside/.test(name)?"total_offsides":
        /tac atisi|throw in/.test(name)?"total_throw_ins":
        /aut atisi|kale vurusu|goal kick/.test(name)?"total_goal_kicks":
        /kurtaris|save/.test(name)?"total_saves":null;
      if(stat)return DEFINITIONS.find(x=>x.key===teamSide+"_"+stat);
    }
    // Explicit market names take precedence over generic provider keys.
    if(/isabetli sut|shots on target|shots on goal/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_shots_on_target");
    if(/sut|shots/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_shots");
    if(/sari kart|yellow card/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_yellow_cards");
    if(/kirmizi kart|red card/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_red_cards");
    if(/kart/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_cards");
    if(/korner|corner/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_corners");
    if(/faul|foul/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_fouls");
    if(/ofsayt|offside/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_offsides");
    if(/tac atisi|tac|throw in/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_throw_ins");
    if(/aut atisi|kale vurusu|goal kick/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_goal_kicks");
    if(/kurtaris|save/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_saves");
    const byKey=DEFINITIONS.find(item=>(KEY_ALIASES[item.key]||[item.key]).includes(key));
    if(byKey)return byKey;
    if(!name)return null;
    if(/mac sonu dogru skor|dogru skor/.test(name))return DEFINITIONS.find(x=>x.key==="correct_score");
    if(/mac sonucu|1x2|full time result/.test(name))return DEFINITIONS.find(x=>x.key==="h2h_3_way");
    if(/cifte sans|double chance/.test(name))return DEFINITIONS.find(x=>x.key==="double_chance");
    if(/karsilikli gol|both teams to score|kg/.test(name))return DEFINITIONS.find(x=>x.key==="btts");
    if(/ev sahibi.*(1\. yari|ilk yari).*(alt|ust)|ev sahibi.*(alt|ust).*(1\. yari|ilk yari)/.test(name))return DEFINITIONS.find(x=>x.key==="first_half_home_total_goals");
    if(/deplasman.*(1\. yari|ilk yari).*(alt|ust)|deplasman.*(alt|ust).*(1\. yari|ilk yari)/.test(name))return DEFINITIONS.find(x=>x.key==="first_half_away_total_goals");
    if(/ev sahibi gol|ev\.? gol/.test(name))return DEFINITIONS.find(x=>x.key==="home_team_total_goals");
    if(/deplasman gol|dep\.? gol/.test(name))return DEFINITIONS.find(x=>x.key==="away_team_total_goals");
    if(/1\.y gol|1\. yari gol|ilk yari gol/.test(name))return DEFINITIONS.find(x=>x.key==="totals_h1");
    if(/2\.y gol|2\. yari gol|ikinci yari gol/.test(name))return DEFINITIONS.find(x=>x.key==="totals_h2");
    if(/isabetli sut|shots on target|shots on goal/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_shots_on_target");
    if(/sut|shots/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_shots");
    if(/faul|foul/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_fouls");
    if(/ofsayt|offside/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_offsides");
    if(/tac atisi|tac|throw in/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_throw_ins");
    if(/aut atisi|kale vurusu|goal kick/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_goal_kicks");
    if(/kurtaris|save/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_saves");
    if(/sari kart|yellow card/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_yellow_cards");
    if(/kirmizi kart|red card/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_red_cards");
    if(/korner/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_corners");
    if(/kart/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals_cards");
    if(/toplam gol|alternatif toplam gol|alt.?ust|over.?under/.test(name))return DEFINITIONS.find(x=>x.key==="alternate_totals");
    return null;
  }
  function canonicalPeriod(value){
    const period=normalize(value);
    if(!period)return null;
    // Combined half-time/full-time markets span both periods; audit them as full-match markets.
    if(/^(iy\s*\/\s*ms|1y\s*\/\s*ms|ht\s*\/\s*ft|half time\s*\/\s*full time|ilk yari\s*\/\s*mac sonucu)$/.test(period))return "MS";
    if(/^(iy|1y|1 yari|ilk yari|first half|1st half|1h|h1|ht|half time|half 1)$/.test(period))return "IY";
    if(/^(2y|2 yari|ikinci yari|second half|2nd half|2h|h2|half 2)$/.test(period))return "2Y";
    if(/^(ms|mac sonu|mac sonu normal sure|full time|fulltime|ft|ft90|match)$/.test(period))return "MS";
    return null;
  }
  function expectedPeriod(rule){
    if(!rule)return null;
    if(rule.key.startsWith("player_")||["penalty_awarded","penalty_scored","red_card","own_goal","comeback_win","home_win_both_halves","away_win_both_halves","home_score_both_halves","away_score_both_halves"].includes(rule.key))return "MS";
    if(["h2h_3_way_h1","btts_h1","totals_h1","alternate_totals_h1","correct_score_h1","first_half_result_btts","first_half_home_goal","first_half_away_goal","first_half_home_total_goals","first_half_away_total_goals"].includes(rule.key))return "IY";
    if(["h2h_3_way_h2","btts_h2","totals_h2","alternate_totals_h2"].includes(rule.key))return "2Y";
    if(["halftime_fulltime","both_halves_btts","total_goals_6_plus","correct_score","h2h_3_way","btts","totals","alternate_totals","alternate_totals_corners","alternate_totals_cards","alternate_totals_yellow_cards","alternate_totals_red_cards","alternate_totals_shots","alternate_totals_shots_on_target","alternate_totals_fouls","alternate_totals_offsides","alternate_totals_throw_ins","alternate_totals_goal_kicks","alternate_totals_saves","home_team_total_goals","away_team_total_goals","home_total_corners","away_total_corners","home_total_cards","away_total_cards","home_total_yellow_cards","away_total_yellow_cards","home_total_shots","away_total_shots","home_total_shots_on_target","away_total_shots_on_target","home_total_fouls","away_total_fouls","home_total_offsides","away_total_offsides","home_total_red_cards","away_total_red_cards","home_total_throw_ins","away_total_throw_ins","home_total_goal_kicks","away_total_goal_kicks","home_total_saves","away_total_saves"].includes(rule.key))return "MS";
    return null;
  }
  function selectionConditions(rule,selection,match,market={}){
    if(!rule)return null;
    const canonical=normalizeSelection(selection,rule.type,match);
    if(!canonical)return null;
    const period=expectedPeriod(rule)||canonicalPeriod(market.period ?? market.periodName ?? market.period_name);
    const rawLine=market.point ?? market.line;
    const line=rawLine===null||rawLine===undefined||rawLine===""?null:Number(String(rawLine).replace(",", "."));
    if(rule.type==="combo")return {period:"MS",firstHalfResult:canonical[0],fullTimeResult:canonical[1]};
    if(rule.type==="firstHalfCombo"){
      const [result,btts]=canonical.split("_");
      return {period:"IY",firstHalfResult:result,firstHalfBtts:btts==="yes"};
    }
    if(rule.type==="bothHalvesBtts"){
      const [first,second]=canonical.split("_");
      return {period:"MS",firstHalfBtts:first==="yes",secondHalfBtts:second==="yes"};
    }
    if(rule.type==="sixPlus")return {period:"MS",metric:"goals",operator:"gte",threshold:6};
    if(rule.type==="total")return {period,metric:rule.key,operator:canonical,line:Number.isFinite(line)?line:null};
    if(rule.type==="playerTotal"||rule.type==="playerBinary")return {period:"MS",entityType:"player",playerId:market.playerId??market.player_id??market.entityId??null,playerName:market.playerName??market.player_name??(typeof market.player==="string"?market.player:null)??market.entityName??null,metric:rule.key,operator:canonical,line:Number.isFinite(line)?line:null};
    if(rule.type==="score")return {period,exactScore:canonical==="diger"?null:canonical,other:canonical==="diger"};
    if(rule.type==="threeway")return {period,result:canonical};
    if(rule.type==="doublechance")return {period,coveredResults:canonical==="1x"?["1","x"]:canonical==="x2"?["x","2"]:["1","2"]};
    if(rule.type==="drawNoBet")return {period:"MS",result:canonical,drawRefund:true};
    if(rule.type==="binary")return {period,value:canonical==="yes"};
    if(rule.type==="oddEven")return {period,parity:canonical};
    if(rule.type==="halfComparison")return {period:"MS",winningHalf:canonical};
    if(rule.type==="firstGoal")return {period:"MS",firstGoal:canonical};
    return {period,canonical};
  }
  // Provider-independent market audit: unknown markets stay visible to diagnostics and are never guessed.
  function auditMarkets(markets,match){
    const rows=Array.isArray(markets)?markets:[];
    const recognized=[],unrecognized=[];
    for(const market of rows){
      const rule=identifyMarket(market);
      const outcomes=Array.isArray(market?.outcomes)?market.outcomes:[];
      const normalized=rule?outcomes.map(outcome=>({
        sourceName:String(outcome?.name||outcome?.label||outcome?.selection||""),
        canonical:normalizeSelection(outcome?.name||outcome?.label||outcome?.selection,rule.type,match),
        providerSelectionId:outcome?.providerSelectionId==null?null:String(outcome.providerSelectionId),
        providerSelectionIds:Array.isArray(outcome?.providerSelectionIds)?outcome.providerSelectionIds.map(String):outcome?.providerSelectionId==null?[]:[String(outcome.providerSelectionId)],
        conditions:selectionConditions(rule,outcome?.name||outcome?.label||outcome?.selection,match,market),
        odds:Number(outcome?.odds??outcome?.price)||null
      })):[];
      const invalid=rule?normalized.filter(x=>!x.canonical):[];
      const outcomeSetValid=rule?validateOutcomes(rule,outcomes.map(outcome=>({name:outcome?.name||outcome?.label||outcome?.selection||""})),match):false;
      const suppliedPeriod=market?.period ?? market?.periodName ?? market?.period_name ?? null;
      const canonicalSuppliedPeriod=canonicalPeriod(suppliedPeriod);
      const requiredPeriod=expectedPeriod(rule);
      const rawLine=market?.point ?? market?.line ?? market?.handicap ?? null;
      const parsedLine=rawLine===null||rawLine===undefined||rawLine===""?null:Number(String(rawLine).replace(",", "."));
      const lineRequired=Boolean(rule&&(rule.type==="total"||rule.type==="playerTotal"));
      const missingLine=lineRequired&&!Number.isFinite(parsedLine);
      const goalLineKeys=new Set(["totals","totals_h1","totals_h2","alternate_totals","alternate_totals_h1","alternate_totals_h2","home_team_total_goals","away_team_total_goals","first_half_home_total_goals","first_half_away_total_goals"]);
      const quarterGoalLine=Boolean(rule&&goalLineKeys.has(rule.key)&&Number.isFinite(parsedLine)&&Math.abs((parsedLine%1)-0.25)<1e-9||rule&&goalLineKeys.has(rule.key)&&Number.isFinite(parsedLine)&&Math.abs((parsedLine%1)-0.75)<1e-9);
      const periodMismatch=Boolean(suppliedPeriod && requiredPeriod && canonicalSuppliedPeriod && canonicalSuppliedPeriod!==requiredPeriod);
      const periodUnknown=Boolean(suppliedPeriod && !canonicalSuppliedPeriod);
      const row={
        sourceProvider:String(market?.sourceProvider||market?.provider||""),
        sourceProviders:Array.isArray(market?.sourceProviders)?market.sourceProviders.map(String):market?.sourceProvider?[String(market.sourceProvider)]:[],
        providerMarketId:market?.providerMarketId==null?null:String(market.providerMarketId),
        providerMarketIds:Array.isArray(market?.providerMarketIds)?market.providerMarketIds.map(String):market?.providerMarketId==null?[]:[String(market.providerMarketId)],
        sourceKey:String(market?.key||market?.market_key||market?.marketKey||""),
        sourceName:String(market?.name||market?.market||""),
        ruleKey:rule?.key||null,
        type:rule?.type||null,
        suppliedPeriod:suppliedPeriod==null?null:String(suppliedPeriod),
        canonicalPeriod:canonicalSuppliedPeriod,
        expectedPeriod:requiredPeriod,
        periodMismatch,
        periodUnknown,
        line:parsedLine,
        missingLine,
        quarterGoalLine,
        outcomeCount:outcomes.length,
        invalidOutcomeCount:invalid.length,
        outcomeSetValid,
        valid:!!rule&&outcomes.length>0&&invalid.length===0&&outcomeSetValid&&!periodMismatch&&!periodUnknown&&!missingLine&&!quarterGoalLine
      };
      (rule?recognized:unrecognized).push({...row,normalizedOutcomes:normalized});
    }
    return {total:rows.length,recognizedCount:recognized.length,unrecognizedCount:unrecognized.length,recognized,unrecognized};
  }
  function explainMarket(market,selection,match){
    const rule=identifyMarket(market);
    if(!rule)return {recognized:false,market:String(market?.name||market?.market||market?.key||""),meaning:null,selection:null,warning:"Pazar tanınmadı; seçim anlamı tahmin edilmedi."};
    const canonical=normalizeSelection(selection,rule.type,match);
    return {recognized:true,key:rule.key,type:rule.type,market:rule.name,meaning:canonical?selectionMeaning(rule,selection,match):null,selection:canonical,warning:canonical?null:"Seçim bu pazar türüyle eşleşmedi; otomatik yorum yapılmadı."};
  }
  function validateOutcomes(rule,outcomes,match){
    const rows=Array.isArray(outcomes)?outcomes:[];
    const values=rows.map(row=>normalizeSelection(row.name,rule.type,match));
    if(values.some(value=>!value))return false;
    const unique=new Set(values);
    if(rule.type==="threeway")return rows.length===3&&unique.size===3&&["1","x","2"].every(value=>unique.has(value));
    if(rule.type==="doublechance")return rows.length===3&&unique.size===3&&["1x","12","x2"].every(value=>unique.has(value));
    if(rule.type==="drawNoBet")return rows.length===2&&unique.size===2&&["1","2"].every(value=>unique.has(value));
    if(rule.type==="sixPlus")return rows.length===1&&unique.size===1&&unique.has("6plus");
    if(rule.type==="combo")return rows.length===9&&unique.size===9&&["11","1x","12","x1","xx","x2","21","2x","22"].every(value=>unique.has(value));
    if(rule.type==="binary")return rows.length===2&&unique.size===2&&unique.has("yes")&&unique.has("no");
    if(rule.type==="total"||rule.type==="playerTotal")return rows.length===2&&unique.size===2&&unique.has("over")&&unique.has("under");
    if(rule.type==="playerBinary")return rows.length===2&&unique.size===2&&unique.has("yes")&&unique.has("no");
    if(rule.type==="firstHalfCombo")return rows.length===6&&unique.size===6&&["1_yes","1_no","x_yes","x_no","2_yes","2_no"].every(value=>unique.has(value));
    if(rule.type==="bothHalvesBtts")return rows.length===4&&unique.size===4&&["yes_yes","yes_no","no_yes","no_no"].every(value=>unique.has(value));
    if(rule.type==="halfComparison")return rows.length===3&&unique.size===3&&["first","second","tie"].every(value=>unique.has(value));
    if(rule.type==="firstGoal")return rows.length===3&&unique.size===3&&["1","2","none"].every(value=>unique.has(value));
    if(rule.type==="oddEven")return rows.length===2&&unique.size===2&&["odd","even"].every(value=>unique.has(value));
    if(rule.type==="score")return rows.length>=2&&unique.size===rows.length&&values.every(value=>/^(other|diger|\d+[:\-]\d+)$/.test(value));
    return false;
  }
  function buildFirstHalfComboOutcomes(cells){
    const totals={"1_yes":0,"1_no":0,"x_yes":0,"x_no":0,"2_yes":0,"2_no":0};
    for(const cell of Array.isArray(cells)?cells:[]){
      const home=Number(cell.hh),away=Number(cell.ha),probability=Number(cell.p ?? cell.probability);
      if(!Number.isFinite(home)||!Number.isFinite(away)||!Number.isFinite(probability))continue;
      const result=home>away?"1":home<away?"2":"x";
      const btts=home>0&&away>0;
      totals[result+"_"+(btts?"yes":"no")]+=probability;
    }
    return Object.entries(totals).map(([key,probability])=>({
      name:key.replace("_yes"," ve Var").replace("_no"," ve Yok").replace(/^x /,"0 ").replace(/^x ve/,"0 ve"),
      p:probability
    }));
  }
  function bothHalvesBttsOutcomes(cells){
    const totals={yes_yes:0,yes_no:0,no_yes:0,no_no:0};
    for(const cell of Array.isArray(cells)?cells:[]){
      const hh=Number(cell.hh),ha=Number(cell.ha),sh=Number(cell.sh),sa=Number(cell.sa),p=Number(cell.p ?? cell.probability);
      if([hh,ha,sh,sa,p].some(value=>!Number.isFinite(value))||p<0)continue;
      const first=hh>0&&ha>0,second=sh>0&&sa>0;
      totals[(first?"yes":"no")+"_"+(second?"yes":"no")]+=p;
    }
    return Object.entries(totals).map(([key,probability])=>({
      name:({yes_yes:"Var/Var",yes_no:"Var/Yok",no_yes:"Yok/Var",no_no:"Yok/Yok"})[key],
      p:probability,
      probability
    }));
  }
  function settleBothHalvesBtts(halfHome,halfAway,fullHome,fullAway){
    const raw=[halfHome,halfAway,fullHome,fullAway];
    if(raw.some(value=>value===null||value===undefined||value===""))return null;
    const values=raw.map(Number);
    if(values.some(value=>!Number.isFinite(value)||value<0||!Number.isInteger(value)))return null;
    if(values[0]>values[2]||values[1]>values[3])return null;
    const firstHalf=values[0]>0&&values[1]>0;
    const secondHalf=values[2]-values[0]>0&&values[3]-values[1]>0;
    return (firstHalf?"yes":"no")+"_"+(secondHalf?"yes":"no");
  }
  function selectionMeaning(rule,selection,match){
    if(!rule)return null;
    const value=normalizeSelection(selection,rule.type,match);
    if(!value)return null;
    const sides={"1":"ev sahibi takım","x":"beraberlik","2":"deplasman takımı"};
    if(rule.type==="combo")return sides[value[0]]+" / "+sides[value[1]];
    if(rule.type==="bothHalvesBtts"){
      const [first,second]=value.split("_");
      return "İlk yarı: "+(first==="yes"?"iki takım da gol atar":"en az bir takım gol atamaz")+"; ikinci yarı: "+(second==="yes"?"iki takım da gol atar":"en az bir takım gol atamaz");
    }
    if(rule.type==="firstHalfCombo"){
      const [side,btts]=value.split("_");
      return "İlk yarı sonucu "+sides[side]+"; ilk yarı karşılıklı gol "+(btts==="yes"?"var":"yok");
    }
    if(rule.type==="threeway")return sides[value];
    if(rule.type==="doublechance")return ({ "1x":"Ev sahibi veya beraberlik","12":"Ev sahibi veya deplasman","x2":"Beraberlik veya deplasman" })[value]||null;
    if(rule.type==="binary"||rule.type==="playerBinary")return value==="yes"?"Evet / Var":"Hayır / Yok";
    if(rule.type==="total"||rule.type==="playerTotal")return value==="over"?"Belirtilen çizginin üstü":"Belirtilen çizginin altı";
    if(rule.type==="score")return value==="diger"?"Listelenen skorların dışındaki skor":"Skor "+String(selection);
    if(rule.type==="halfComparison")return ({first:"İlk yarı",second:"İkinci yarı",tie:"Eşit"})[value];
    if(rule.type==="oddEven")return value==="odd"?"Tek":"Çift";
    if(rule.type==="firstGoal")return value==="1"?"İlk gol ev sahibi":value==="2"?"İlk gol deplasman":"Gol olmaz";
    return String(selection);
  }
  function description(market,selection,match){
    const rule=identifyMarket(market);
    if(!rule)return "Bahis tanımı doğrulanamadı; otomatik tahmin üretilmemeli.";
    const meaning=selectionMeaning(rule,selection,match);
    return rule.meaning+(meaning?" Seçim anlamı: "+meaning+".":" Seçim tanınmadı; otomatik tahmin üretilmemeli.");
  }
  return {PROVIDERS,DEFINITIONS,normalize,normalizeSelection,identifyMarket,canonicalPeriod,expectedPeriod,selectionConditions,validateOutcomes,auditMarkets,explainMarket,buildFirstHalfComboOutcomes,bothHalvesBttsOutcomes,settleBothHalvesBtts,selectionMeaning,description};
});