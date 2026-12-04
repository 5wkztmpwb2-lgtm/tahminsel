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
 {id:"both-halves-btts",family:"both_teams_to_score",labelTr:"Her İki Yarı Karşılıklı Gol (İki takım da her yarıda gol atar)",verification:"unverified",selections:[binary("yes","Var"),binary("no","Yok")]},
 {id:"home-team-scores-both-halves",family:"goals",labelTr:"Ev Sahibi Her İki Yarıda Gol Atar",verification:"unverified",selections:[binary("yes","Evet"),binary("no","Hayır")]},
 {id:"away-team-scores-both-halves",family:"goals",labelTr:"Deplasman Her İki Yarıda Gol Atar",verification:"unverified",selections:[binary("yes","Evet"),binary("no","Hayır")]},
 {id:"first-half-score",family:"other_score",labelTr:"İlk Yarı Skoru",verification:"unverified",selections:selections([["0-0","0-0"],["1-0","1-0"],["0-1","0-1"],["1-1","1-1"],["2-0","2-0"],["0-2","0-2"],["2-1","2-1"],["1-2","1-2"],["2-2","2-2"],["other","Diğer"]])},
 {id:"total-goals-over-under",family:"goals",labelTr:"Toplam Gol Alt/Üst",verification:"unverified",selections:selections([["over-0.5","0.5 Üst"],["under-0.5","0.5 Alt"],["over-1.5","1.5 Üst"],["under-1.5","1.5 Alt"],["over-2.5","2.5 Üst"],["under-2.5","2.5 Alt"],["over-3.5","3.5 Üst"],["under-3.5","3.5 Alt"]])},
 {id:"total-goals-6-plus",family:"goals",labelTr:"Toplam Gol 6+",verification:"unverified",selections:[binary("yes","6+ gol"),binary("no","0–5 gol")]},
 {id:"first-half-goals-over-under",family:"half_goals",labelTr:"İlk Yarı Gol Alt/Üst",verification:"unverified",selections:selections([["over-0.5","0.5 Üst"],["under-0.5","0.5 Alt"],["over-1.5","1.5 Üst"],["under-1.5","1.5 Alt"],["over-2.5","2.5 Üst"],["under-2.5","2.5 Alt"]])},
 {id:"second-half-goals-over-under",family:"half_goals",labelTr:"İkinci Yarı Gol Alt/Üst",verification:"unverified",selections:selections([["over-0.5","0.5 Üst"],["under-0.5","0.5 Alt"],["over-1.5","1.5 Üst"],["under-1.5","1.5 Alt"],["over-2.5","2.5 Üst"],["under-2.5","2.5 Alt"]])},
 {id:"total-corners-over-under",family:"corners",labelTr:"Toplam Korner Alt/Üst",verification:"unverified",selections:selections([["over-8.5","8.5 Üst"],["under-8.5","8.5 Alt"],["over-9.5","9.5 Üst"],["under-9.5","9.5 Alt"],["over-10.5","10.5 Üst"],["under-10.5","10.5 Alt"]])},
 {id:"first-half-corners-over-under",family:"corners",labelTr:"İlk Yarı Korner Alt/Üst",verification:"unverified",selections:selections([["over-3.5","3.5 Üst"],["under-3.5","3.5 Alt"],["over-4.5","4.5 Üst"],["under-4.5","4.5 Alt"]])},
 {id:"total-cards-over-under",family:"cards",labelTr:"Toplam Kart Alt/Üst",verification:"unverified",selections:selections([["over-3.5","3.5 Üst"],["under-3.5","3.5 Alt"],["over-4.5","4.5 Üst"],["under-4.5","4.5 Alt"]])},
 {id:"total-offsides-over-under",family:"offsides",labelTr:"Toplam Ofsayt Alt/Üst",verification:"unverified",selections:selections([["over-2.5","2.5 Üst"],["under-2.5","2.5 Alt"],["over-3.5","3.5 Üst"],["under-3.5","3.5 Alt"]])},
 {id:"total-shots-over-under",family:"shots",labelTr:"Toplam Şut Alt/Üst",verification:"unverified",selections:selections([["over-19.5","19.5 Üst"],["under-19.5","19.5 Alt"],["over-21.5","21.5 Üst"],["under-21.5","21.5 Alt"]])}
];
