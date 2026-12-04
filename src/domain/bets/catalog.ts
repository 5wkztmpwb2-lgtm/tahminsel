import type { CanonicalMarket } from "./types.js";
const u={verification:"unverified" as const,evidence:[]};
const binary=(id:string,labelTr:string)=>({id,labelTr,...u});
const selections=(pairs:readonly (readonly [string,string])[])=>pairs.map(([id,labelTr])=>({id,labelTr,...u}));
export const HALF_TIME_FULL_TIME_MARKET:CanonicalMarket={id:"half-time-full-time",family:"half_time_full_time",labelTr:"İlk Yarı / Maç Sonucu",verification:"unverified" as const,selections:selections([["1-1","1/1"],["1-X","1/X"],["1-2","1/2"],["X-1","X/1"],["X-X","X/X"],["X-2","X/2"],["2-1","2/1"],["2-X","2/X"],["2-2","2/2"]])};
export const FIRST_HALF_RESULT_AND_BTTS:CanonicalMarket={id:"first-half-result-and-btts",family:"half_result_and_btts" as const,labelTr:"İlk Yarı Sonucu ve İlk Yarı Karşılıklı Gol",verification:"unverified" as const,selections:selections([["1-yes","1 ve Var"],["1-no","1 ve Yok"],["X-yes","X ve Var"],["X-no","X ve Yok"],["2-yes","2 ve Var"],["2-no","2 ve Yok"]])};
export const INITIAL_MARKET_CATALOG:CanonicalMarket[]=[
 HALF_TIME_FULL_TIME_MARKET,FIRST_HALF_RESULT_AND_BTTS,
 {id:"match-result",family:"match_result",labelTr:"Maç Sonucu",verification:"unverified",selections:selections([["1","Ev sahibi"],["X","Beraberlik"],["2","Deplasman"]])},
 {id:"double-chance",family:"match_result",labelTr:"Çifte Şans",verification:"unverified",selections:selections([["1x","1 veya X"],["x2","X veya 2"],["12","1 veya 2"]])},
 {id:"both-teams-to-score",family:"both_teams_to_score",labelTr:"Karşılıklı Gol",verification:"unverified",selections:[binary("yes","Var"),binary("no","Yok")]},
 {id:"first-half-btts",family:"both_teams_to_score",labelTr:"İlk Yarı Karşılıklı Gol",verification:"unverified",selections:[binary("yes","Var"),binary("no","Yok")]},
 {id:"second-half-btts",family:"both_teams_to_score",labelTr:"İkinci Yarı Karşılıklı Gol",verification:"unverified",selections:[binary("yes","Var"),binary("no","Yok")]},
 {id:"first-second-half-btts-combination",family:"both_teams_to_score",labelTr:"İlk Yarıda / İkinci Yarıda Karşılıklı Gol Olur",verification:"unverified",selections:selections([["no-no","Hayır / Hayır"],["yes-no","Evet / Hayır"],["yes-yes","Evet / Evet"],["no-yes","Hayır / Evet"]])},
 {id:"both-halves-btts",family:"both_teams_to_score",labelTr:"Her İki Yarıda da Karşılıklı Gol Var (iki takım da iki yarıda gol atar)",verification:"unverified",selections:[binary("yes","Evet"),binary("no","Hayır")]},
 {id:"home-team-scores-both-halves",family:"goals",labelTr:"Ev Sahibi Her İki Yarıda Gol Atar",verification:"unverified",selections:[binary("yes","Evet"),binary("no","Hayır")]},
 {id:"away-team-scores-both-halves",family:"goals",labelTr:"Deplasman Her İki Yarıda Gol Atar",verification:"unverified",selections:[binary("yes","Evet"),binary("no","Hayır")]},
 {id:"first-half-score",family:"other_score",labelTr:"İlk Yarı Skoru",verification:"unverified",selections:selections([["0-0","0-0"],["1-0","1-0"],["0-1","0-1"],["1-1","1-1"],["2-0","2-0"],["0-2","0-2"],["2-1","2-1"],["1-2","1-2"],["2-2","2-2"],["other","Diğer"]])},
 {id:"total-goals-over-under",family:"goals",labelTr:"Toplam Gol Alt/Üst (oran kaynağındaki çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"total-goals-range",family:"goals",labelTr:"Toplam Gol Sayısı (Aralığı)",verification:"unverified",selections:selections([["0-1","0–1 Gol"],["2-3","2–3 Gol"],["4-5","4–5 Gol"],["6-plus","6+ Gol"]])},
 {id:"first-half-goals-over-under",family:"half_goals",labelTr:"İlk Yarı Gol Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"second-half-goals-over-under",family:"half_goals",labelTr:"İkinci Yarı Gol Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"total-corners-over-under",family:"corners",labelTr:"Toplam Korner Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"first-half-corners-over-under",family:"corners",labelTr:"İlk Yarı Korner Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"total-cards-over-under",family:"cards",labelTr:"Toplam Kart Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"first-half-offsides-over-under",family:"offsides",labelTr:"İlk Yarı Ofsayt Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"total-offsides-over-under",family:"offsides",labelTr:"Toplam Ofsayt Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"first-half-shots-over-under",family:"shots",labelTr:"İlk Yarı Toplam Şut Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"total-shots-over-under",family:"shots",labelTr:"Toplam Şut Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"total-shots-on-target-over-under",family:"shots",labelTr:"Toplam İsabetli Şut Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"first-half-shots-on-target-over-under",family:"shots",labelTr:"İlk Yarı İsabetli Şut Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"team-shots",family:"team_stats",labelTr:"Takım Toplam Şut (kaynak tanımı/çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"team-shots-on-target",family:"team_stats",labelTr:"Takım İsabetli Şut (kaynak tanımı/çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"total-throw-ins",family:"throw_ins",labelTr:"Toplam Taç Atışı (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"first-half-fouls-committed",family:"fouls",labelTr:"İlk Yarı Yapılan Faul Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"second-half-fouls-committed",family:"fouls",labelTr:"İkinci Yarı Yapılan Faul Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"total-fouls",family:"fouls",labelTr:"Maç Geneli Yapılan Faul Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"fouls-won",family:"fouls",labelTr:"Kazanılan Faul Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"first-half-fouls-won",family:"fouls",labelTr:"İlk Yarı Kazanılan Faul Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"second-half-fouls-won",family:"fouls",labelTr:"İkinci Yarı Kazanılan Faul Alt/Üst (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"total-passes",family:"passes",labelTr:"Toplam Pas (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"team-possession",family:"possession",labelTr:"Takım Topa Sahip Olma (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"goalkeeper-saves",family:"goalkeeper_saves",labelTr:"Kaleci Kurtarışları (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"total-cards-points",family:"cards",labelTr:"Kart Ceza Puanı (kaynak puanlama kuralı doğrulanacak)",verification:"unverified",selections:[]},
 {id:"var-review",family:"var",labelTr:"VAR Monitör İncelemesi (çizgiler dinamik)",verification:"unverified",selections:[]},
 {id:"goal-method",family:"goal_method",labelTr:"Golün Atılış Şekli (kaynak seçenekleri dinamik)",verification:"unverified",selections:[]},
 {id:"corner-odd-even",family:"odd_even",labelTr:"Korner Tek/Çift",verification:"unverified",selections:[]},
 {id:"first-half-score-odd-even",family:"odd_even",labelTr:"İlk Yarı Skoru Tek/Çift",verification:"unverified",selections:[]}
];
