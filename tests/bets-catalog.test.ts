import {describe,expect,it} from "vitest";
import {describeFirstHalfResultAndBttsSelection} from "../src/domain/bets/first-half-result-btts-semantics.js";
import {FIRST_HALF_RESULT_AND_BTTS,HALF_TIME_FULL_TIME_MARKET,INITIAL_MARKET_CATALOG,auditCanonicalMarketCatalog,hasVerifiedCatalogEvidence,normalizeMatchResultSelection,normalizeFirstHalfResultSelection,normalizeHalfTimeFullTimeSelection} from "../src/domain/bets/index.js";
describe("canonical betting vocabulary",()=>{
 it("keeps the complete market catalog structurally unambiguous and fail-closed",()=>{
  const issues=auditCanonicalMarketCatalog(INITIAL_MARKET_CATALOG);
  const critical=new Set(["duplicate_market_id","invalid_market_identity","invalid_selection_identity","duplicate_selection_id","invalid_selection_model","invalid_threshold_policy","dynamic_market_missing_threshold_policy","dynamic_market_missing_selection_templates","dynamic_market_has_static_selections","invalid_line_policy"]);
  expect(issues.filter(issue=>critical.has(issue.code))).toEqual([]);
  for(const market of INITIAL_MARKET_CATALOG){
   if(market.selectionModel!==undefined){
    expect(market.selections).toEqual([]);
    expect(market.selectionTemplates?.length).toBeGreaterThan(0);
    if(market.selectionModel==="player_selection") expect(market.thresholdPolicy).toBeUndefined();
    else expect(market.thresholdPolicy).toBeDefined();
   }
   if(market.linePolicy!==undefined) expect(market.linePolicy).toBe("european_half");
  }
 });


 it("uses at-least templates for official team event-count markets",()=>{
  for(const id of ["team-goal-kicks","total-goal-kicks","team-tackles","team-interceptions","team-throw-ins","team-offsides","total-throw-ins"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.selectionTemplates?.map(x=>x.id)).toEqual(["at-least"]);
  }
 });
 it("gives every dynamic market reusable semantic templates without inventing static threshold options",()=>{
  const ids=["team-goal-kicks","total-goal-kicks","team-tackles","team-interceptions","team-throw-ins","team-offsides","home-team-fouls","away-team-fouls","first-half-offsides-over-under","total-offsides-over-under","first-half-shots-over-under","total-shots-over-under","total-shots-on-target-over-under","first-half-shots-on-target-over-under","team-shots","team-shots-on-target","first-half-throw-ins","total-throw-ins","first-half-fouls-committed","total-fouls","first-half-team-possession","team-possession"];
  for(const id of ids){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.selectionModel).toBeDefined();
   expect(market.selections).toEqual([]);
   expect(market.selectionTemplates?.length).toBeGreaterThan(0);
   expect(market.selectionTemplates?.every(x=>x.verification==="unverified" && x.evidence.length===0)).toBe(true);
  }
  expect(auditCanonicalMarketCatalog(INITIAL_MARKET_CATALOG).filter(x=>x.code==="dynamic_market_missing_selection_templates")).toEqual([]);
 });
 it("keeps canonical market IDs globally unique",()=>expect(new Set(INITIAL_MARKET_CATALOG.map(x=>x.id)).size).toBe(INITIAL_MARKET_CATALOG.length));
 it("contains all nine HFT outcomes",()=>expect(HALF_TIME_FULL_TIME_MARKET.selections.map(x=>x.id)).toEqual(["1-1","1-X","1-2","X-1","X-X","X-2","2-1","2-X","2-2"]));
 it("normalizes 0 and X as the same draw for match and first-half results",()=>{
  for(const raw of ["0","X"," x "," 0 "]) {
   expect(normalizeMatchResultSelection("iddaa",raw)).toMatchObject({status:"matched",marketId:"match-result",selectionId:"X"});
   expect(normalizeFirstHalfResultSelection("nesine",raw)).toMatchObject({status:"matched",marketId:"first-half-result",selectionId:"X"});
  }
  expect(normalizeMatchResultSelection("iddaa","1").selectionId).toBe("1");
  expect(normalizeMatchResultSelection("iddaa","2").selectionId).toBe("2");
  for(const raw of ["draw","beraberlik","X0","3"]) expect(normalizeMatchResultSelection("iddaa",raw).status).toBe("unknown");
 });
 it("normalizes all nine HFT outcomes across 0, X and mixed draw aliases",()=>{
  const cases=[
   ["1/1","1-1"],["1/0","1-X"],["1/X","1-X"],["1/2","1-2"],
   ["0/1","X-1"],["X/1","X-1"],["0/0","X-X"],["0/X","X-X"],["X/0","X-X"],["X/X","X-X"],
   ["0/2","X-2"],["X/2","X-2"],["2/1","2-1"],["2/0","2-X"],["2/X","2-X"],["2/2","2-2"]
  ] as const;
  for(const [raw,selectionId] of cases) {
   expect(normalizeHalfTimeFullTimeSelection("iddaa",raw)).toMatchObject({
    status:"matched",marketId:"half-time-full-time",selectionId
   });
  }
  expect(new Set(HALF_TIME_FULL_TIME_MARKET.selections.map(x=>x.id))).toEqual(
   new Set(["1-1","1-X","1-2","X-1","X-X","X-2","2-1","2-X","2-2"])
  );
  expect(normalizeHalfTimeFullTimeSelection("iddaa","1/3").status).toBe("unknown");
  expect(normalizeHalfTimeFullTimeSelection("iddaa","1/X/2").status).toBe("unknown");
 });
 it("keeps first-half result + first-half BTTS separate with six outcomes",()=>expect(FIRST_HALF_RESULT_AND_BTTS.selections).toHaveLength(6));

 it("describes all six first-half result + BTTS outcomes with exact 0/X draw display",()=>{
  const expected=[
   ["1-yes","1 ve Var","2-1"],
   ["1-no","1 ve Yok","1-0"],
   ["X-yes","0 ve Var","1-1"],
   ["X-no","0 ve Yok","0-0"],
   ["2-yes","2 ve Var","1-2"],
   ["2-no","2 ve Yok","0-1"]
  ] as const;
  for(const [id,label,example] of expected){
   const meaning=describeFirstHalfResultAndBttsSelection(id);
   expect(meaning).not.toBeNull();
   expect(meaning).toMatchObject({selectionId:id,displayLabel:label});
   expect(meaning?.exampleHalfTimeScores).toContain(example);
   expect(meaning?.fullMeaning.length).toBeGreaterThan(10);
  }
  expect(describeFirstHalfResultAndBttsSelection("0-yes")).toBeNull();
  expect(describeFirstHalfResultAndBttsSelection("X-unknown")).toBeNull();
 });

 it("covers documented major match and statistics families",()=>{
  const families=new Set(INITIAL_MARKET_CATALOG.map(x=>x.family));
  for(const family of ["match_result","double_chance","half_time_full_time","half_result_and_btts","both_teams_to_score","goals","half_goals","other_score","corners","cards","offsides","shots","throw_ins","fouls","passes","possession","var","goal_method","odd_even","team_stats","match_events","live_match"]) expect(families.has(family as never)).toBe(true);
 });
 it("defines separate home and away team both-halves scoring markets",()=>{
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="home-team-scores-both-halves")?.selections.map(x=>x.id)).toEqual(["yes","no"]);
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="away-team-scores-both-halves")?.selections.map(x=>x.id)).toEqual(["yes","no"]);
 });
 it("preserves four distinct first-half and second-half BTTS outcomes",()=>expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="first-second-half-btts-combination")?.selections.map(x=>x.id)).toEqual(["no-no","yes-no","yes-yes","no-yes"]));
 it("verifies only markets backed by official operator sources",()=>{
  expect(HALF_TIME_FULL_TIME_MARKET.verification).toBe("verified");
  expect(HALF_TIME_FULL_TIME_MARKET.selections.every(x=>x.verification==="verified" && x.evidence.length>=2)).toBe(true);
  for(const market of INITIAL_MARKET_CATALOG){
   if(market.verification==="verified"){
    expect(market.evidence?.length ?? 0).toBeGreaterThan(0);
    expect(market.selections.length).toBeGreaterThan(0);
    expect(market.selections.every(selection=>selection.verification==="verified" && selection.evidence.length>0)).toBe(true);
   } else if(market.verification==="unverified") {
    expect(market.selections.every(selection=>selection.verification==="unverified")).toBe(true);
   } else {
    expect(market.selections.every(selection=>["verified","conflicted"].includes(selection.verification))).toBe(true);
   }
  }
  expect(FIRST_HALF_RESULT_AND_BTTS.verification).toBe("conflicted");
  expect(FIRST_HALF_RESULT_AND_BTTS.selections.filter(selection=>selection.verification==="verified")).toHaveLength(5);
  expect(FIRST_HALF_RESULT_AND_BTTS.selections.find(selection=>selection.id==="2-no")?.verification).toBe("conflicted");
  expect(FIRST_HALF_RESULT_AND_BTTS.selections.every(selection=>selection.evidence.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.includes("ilk-yari-sonucu-ve-karsilikli-gol")))).toBe(true);
  expect(hasVerifiedCatalogEvidence(FIRST_HALF_RESULT_AND_BTTS,"nesine")).toBe(false);
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="first-second-half-btts-combination")?.selections.map(x=>x.id)).toEqual(["no-no","yes-no","yes-yes","no-yes"]);
 });
 it("scopes evidence to official sources and supports multiple bookmakers",()=>{
  const match=INITIAL_MARKET_CATALOG.find(x=>x.id==="match-result")!;
  const hft=HALF_TIME_FULL_TIME_MARKET;
  expect(hasVerifiedCatalogEvidence(match,"nesine")).toBe(true);
  expect(hasVerifiedCatalogEvidence(match,"iddaa")).toBe(true);
  expect(hasVerifiedCatalogEvidence(hft,"iddaa")).toBe(true);
  expect(hasVerifiedCatalogEvidence(hft,"bilyoner")).toBe(true);
  expect(hasVerifiedCatalogEvidence(hft,"nesine")).toBe(true);
 });
 it("verifies Nesine match-result and BTTS selection identities",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="match-result-and-btts")!;
  expect(market.verification).toBe("verified");
  expect(market.selections.map(x=>x.id)).toEqual(["1-yes","X-yes","2-yes","1-no","X-no","2-no"]);
  expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
 });
 it("defines all six match-result and BTTS combinations",()=>{
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="match-result-and-btts")?.selections.map(x=>x.id)).toEqual(["1-yes","X-yes","2-yes","1-no","X-no","2-no"]);
 });
 it("keeps composite line markets complete instead of flattening their outcomes",()=>{
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="match-result-and-total-goals")?.selections.map(x=>x.id)).toEqual(["1-under","X-under","2-under","1-over","X-over","2-over"]);
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="total-goals-over-under-and-btts")?.selections.map(x=>x.id)).toEqual(["under-yes","over-yes","under-no","over-no"]);
 });
 it("records iddaa directory-only markets without promoting their unknown selections",()=>{
  for(const id of ["team-goal-kicks","team-tackles","team-interceptions","team-throw-ins","team-offsides","home-team-fouls","away-team-fouls","both-halves-over","both-halves-under","total-corner-handicap","first-half-corner-handicap","remaining-first-half-result"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.selections).toEqual([]);
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(false);
  }
  for(const id of ["team-shots","team-shots-on-target","team-possession"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.evidence?.some(e=>e.bookmaker==="iddaa")).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(false);
  }
  for(const id of ["total-cards-over-under","first-half-total-cards-over-under"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("verified");
   expect(market).toMatchObject({linePolicy:"european_half",settlementPolicy:"iddaa_card_count"});
   expect(market.selections.map(x=>x.id)).toEqual(["under","over"]);
   expect(market.selections.every(x=>x.verification==="verified" && x.evidence.some(e=>e.bookmaker==="iddaa"))).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
  }
  for(const id of ["home-team-cards-over-under","away-team-cards-over-under"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.selections.every(x=>x.verification==="unverified")).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(false);
  }
  for(const id of ["most-corners-team","first-half-most-corners-team"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("verified");
   expect(market.selections.map(x=>x.id)).toEqual(["1","X","2"]);
   expect(market.selections.every(x=>x.verification==="verified" && x.evidence.some(e=>e.bookmaker==="iddaa"))).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
  }
  const firstHalfCards=INITIAL_MARKET_CATALOG.find(x=>x.id==="first-half-total-cards-over-under")!;
  const firstHalfCombo=INITIAL_MARKET_CATALOG.find(x=>x.id==="first-half-result-and-total-goals")!;
  expect(firstHalfCombo.verification).toBe("verified");
  expect(firstHalfCombo.linePolicy).toBe("european_half");
  expect(firstHalfCombo.selections.map(x=>x.id)).toEqual(["1-under","X-under","2-under","1-over","X-over","2-over"]);
  expect(firstHalfCombo.selections.every(x=>x.verification==="verified" && x.evidence.some(e=>e.sourceUrl.includes("ilk-yari-sonucu-ve-alti-ustu")))).toBe(true);
  expect(firstHalfCards.verification).toBe("verified");
  expect(firstHalfCards.selections.map(x=>x.id)).toEqual(["under","over"]);
  expect(firstHalfCards.selections.every(x=>x.verification==="verified" && x.evidence.some(e=>e.sourceUrl.includes("ilk-yari-toplam-kart")))).toBe(true);
 });
 it("verifies home and away team card Alt/Üst settlement from official iddaa rules",()=>{
  for(const [id,urlPart] of [["home-team-cards-over-under","ev-sahibi-toplam-kart-alti-ustu-7438"],["away-team-cards-over-under","deplasman-toplam-kart-alti-ustu-7439"]] as const){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toMatchObject({verification:"verified",timeScope:"regulation_90_plus_stoppage",settlementPolicy:"iddaa_card_count",linePolicy:"european_half"});
   expect(market.selections.map(x=>x.id)).toEqual(["under","over"]);
   expect(market.evidence?.some(e=>e.sourceUrl.includes(urlPart))).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
  }
 });
 it("verifies iddaa bulletin evidence for mapped result, total and card markets",()=>{
  for(const id of ["match-result","double-chance","match-result-and-total-goals","total-goals-over-under","first-half-goals-over-under","red-card-occurs","total-cards-over-under","first-half-total-cards-over-under","total-corners-over-under"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
  }
 });
 it("uses the official iddaa rules and full-match scope for first corner",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="first-corner-team")!;
  expect(market).toMatchObject({verification:"verified",timeScope:"regulation_90_plus_stoppage"});
  expect(market.selections.map(x=>x.id)).toEqual(["1","none","2"]);
  expect(market.selections.map(x=>x.labelTr)).toEqual(["Ev Sahibi","Korner Olmaz","Deplasman"]);
  expect(market.evidence?.some(e=>e.sourceUrl.endsWith("ilk-korneri-hangi-takim-kullanir-267"))).toBe(true);
  expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
 });
 it("separates the live next-corner market from the first-corner market",()=>{
  const next=INITIAL_MARKET_CATALOG.find(x=>x.id==="next-corner-team")!;
  const first=INITIAL_MARKET_CATALOG.find(x=>x.id==="first-corner-team")!;
  expect(next).toMatchObject({family:"live_match",verification:"verified"});
  expect(next.selections.map(x=>x.id)).toEqual(["home","no-corner","away"]);
  expect(next.selections.map(x=>x.labelTr)).toEqual(["Ev Sahibi (1)","Olmaz (2)","Deplasman (3)"]);
  expect(next.evidence?.some(e=>e.sourceUrl.endsWith("siradaki-korneri-hangi-takim-atar-7443"))).toBe(true);
  expect(hasVerifiedCatalogEvidence(next,"iddaa")).toBe(true);
  expect(first.id).not.toBe(next.id);
 });
 it("verifies home and away team corner Alt/Üst semantics from official iddaa rules",()=>{
  for(const [id,urlPart] of [["home-team-corners-over-under","ev-sahibi-toplam-korner-alti-ustu-7436"],["away-team-corners-over-under","deplasman-toplam-korner-alti-ustu-7437"]] as const){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toMatchObject({verification:"verified",timeScope:"regulation_90_plus_stoppage",linePolicy:"european_half"});
   expect(market.selections.map(x=>x.id)).toEqual(["under","over"]);
   expect(market.evidence?.some(e=>e.sourceUrl.includes(urlPart))).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
  }
 });
  
 it("verifies the official iddaa full-match corner range and settlement rules",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="total-corners-range")!;
  expect(market).toMatchObject({verification:"verified",timeScope:"regulation_90_plus_stoppage"});
  expect(market.selections.map(x=>x.id)).toEqual(["0-8","9-11","12-plus"]);
  expect(market.evidence?.some(e=>e.sourceUrl.endsWith("korner-sayisi-261"))).toBe(true);
  expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
 });
 it("verifies the official iddaa first-half corner range and settlement rules",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="first-half-corners-range")!;
  expect(market).toMatchObject({verification:"verified",timeScope:"first_half_plus_stoppage"});
  expect(market.selections.map(x=>x.id)).toEqual(["0-4","5-6","7-plus"]);
  expect(market.evidence?.some(e=>e.sourceUrl.endsWith("ilk-yari-korner-sayisi-262"))).toBe(true);
  expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
 });
 it("verifies the four official Nesine total-goal range selections",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="total-goals-range")!;
  expect(market.verification).toBe("verified");
  expect(market.selections.map(x=>x.id)).toEqual(["0-1","2-3","4-5","6-plus"]);
  expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
 });
 it("attaches exact official iddaa rules to corner and team-stat threshold markets without inventing outcomes",()=>{
  const evidenceById:Record<string,string>={
   "first-half-corners-over-under":"ilk-yari-korner-sayisi-a-u-264",
   "home-team-corners-over-under":"ev-sahibi-toplam-korner-alti-ustu-7436",
   "away-team-corners-over-under":"deplasman-toplam-korner-alti-ustu-7437",
   "team-tackles":"takim-top-calma-43413",
   "team-interceptions":"takim-pas-arasi-43414",
  };
for(const [id,urlPart] of Object.entries(evidenceById)){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   if(["first-half-corners-over-under","home-team-corners-over-under","away-team-corners-over-under"].includes(id)){
    expect(market.verification).toBe("verified");
    expect(market.selections.map(x=>x.id)).toEqual(["under","over"]);
    expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
   }else{
    expect(market.verification).toBe("unverified");
    expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(false);
   }
   expect(market.evidence?.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.includes(urlPart))).toBe(true);
  }
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="team-tackles")).toMatchObject({selectionModel:"team_or_total_threshold",thresholdPolicy:"integer_at_least",selections:[]});
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="team-interceptions")).toMatchObject({selectionModel:"team_or_total_threshold",thresholdPolicy:"integer_at_least",selections:[]});
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="team-interceptions")).toMatchObject({timeScope:"regulation_plus_extra_time"});
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="team-tackles")).toMatchObject({timeScope:"regulation_90_plus_stoppage"});
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="team-throw-ins")).toMatchObject({selectionModel:"team_or_total_threshold",thresholdPolicy:"integer_at_least",selections:[]});
 });
 it("declares European half-line policy for verified total goals Alt/Üst",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="total-goals-over-under");
  expect(market).toMatchObject({verification:"verified",linePolicy:"european_half"});
  expect(hasVerifiedCatalogEvidence(market!,"nesine")).toBe(true);
 });
 it("uses iddaa 0 as the displayed draw while retaining canonical X",()=>{
  const match=INITIAL_MARKET_CATALOG.find(x=>x.id==="match-result");
  expect(match?.selections.map(x=>[x.id,x.labelTr])).toEqual([["1","1 (Ev Sahibi)"],["X","0 (Beraberlik)"],["2","2 (Deplasman)"]]);
  const doubleChance=INITIAL_MARKET_CATALOG.find(x=>x.id==="double-chance");
  expect(doubleChance?.selections.map(x=>x.labelTr)).toEqual(["1 veya 0","0 veya 2","1 veya 2"]);
 });
 it("verifies draw-no-bet and first-half double-chance options",()=>{
  const drawNoBet=INITIAL_MARKET_CATALOG.find(x=>x.id==="draw-no-bet");
  expect(drawNoBet?.verification).toBe("verified");
  expect(drawNoBet?.selections.map(x=>x.id)).toEqual(["1","2"]);
  const firstHalf=INITIAL_MARKET_CATALOG.find(x=>x.id==="first-half-double-chance");
  expect(firstHalf?.verification).toBe("verified");
  expect(firstHalf?.selections.map(x=>x.id)).toEqual(["1x","x2","12"]);
  const secondHalf=INITIAL_MARKET_CATALOG.find(x=>x.id==="second-half-double-chance");
  expect(secondHalf?.verification).toBe("verified");
  expect(secondHalf?.selections.map(x=>x.id)).toEqual(["1x","x2","12"]);
 });
 it("verifies first-half and second-half result markets from official football rules",()=>{
  for(const id of ["first-half-result","second-half-result"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id);
   expect(market?.verification).toBe("verified");
   expect(market?.selections.map(x=>x.id)).toEqual(["1","X","2"]);
   expect(market?.selections.every(x=>x.evidence.some(e=>e.bookmaker==="nesine"))).toBe(true);
  }
 });
 it("verifies goal-method outcomes against the official iddaa football rules",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="goal-method");
  expect(market?.verification).toBe("verified");
  expect(market?.selections.map(x=>x.id)).toEqual(["free-kick","penalty","own-goal","header","shot","none"]);
  expect(market?.selections.every(x=>x.verification==="verified" && x.evidence.some(e=>e.bookmaker==="nesine" && e.sourceUrl.endsWith("Iddaa_Oyun_Kurallari.pdf")))).toBe(true);
 });
 it("defines only odd/even choices for official goal and corner odd-even markets",()=>{
  const ids=["corner-odd-even","first-half-score-odd-even","total-goals-odd-even","second-half-goals-odd-even","home-team-goals-odd-even","away-team-goals-odd-even","first-half-corners-odd-even","second-half-corners-odd-even","home-team-corners-odd-even","away-team-corners-odd-even"];
  for(const id of ids){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id);
   expect(market?.verification).toBe("verified");
   expect(market?.selections.map(x=>x.id)).toEqual(["odd","even"]);
   expect(market?.selections.every(x=>x.evidence.some(e=>e.bookmaker==="nesine"))).toBe(true);
  }
 });
 it("models first-half/second-half BTTS as four independent outcomes from the official iddaa definition",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="both-halves-btts")!;
  expect(market.labelTr).toBe("İlk Yarıda / İkinci Yarıda Karşılıklı Gol");
  expect(market.selections.map(x=>x.id)).toEqual(["yes-yes","yes-no","no-no","no-yes"]);
  expect(market.selections.map(x=>x.labelTr)).toEqual(["Evet / Evet","Evet / Hayır","Hayır / Hayır","Hayır / Evet"]);
  expect(market.evidence?.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.endsWith("ilk-yarida-ikinci-yarida-karsilikli-gol-olur-35346"))).toBe(true);
  expect(market.verification).toBe("verified");
  expect(market.selections.every(selection=>selection.verification==="verified" && selection.evidence.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.endsWith("ilk-yarida-ikinci-yarida-karsilikli-gol-olur-35346")))).toBe(true);
  expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
 });
 it("uses the six defined first-half result + BTTS outcomes without an unresolved duplicate",()=>{
  expect(FIRST_HALF_RESULT_AND_BTTS.selections.map(x=>x.id)).toEqual(["1-yes","1-no","X-yes","X-no","2-yes","2-no"]);
  expect(INITIAL_MARKET_CATALOG.some(x=>x.id==="first-half-team-goals-special")).toBe(false);
 });
 it("includes additional football markets listed in the official Nesine football program without inventing source selections",()=>{
  const required=["handicap-match-result","which-team-advances","first-half-most-corners-team","first-half-result-and-total-goals","match-result-and-total-goals","home-team-total-goals-over-under","away-team-total-goals-over-under","home-team-first-half-goals-over-under","away-team-first-half-goals-over-under","first-half-goals-over-under","match-result-and-btts","total-goals-over-under-and-btts","which-team-scores","most-goals-half","home-team-most-goals-half","away-team-most-goals-half","home-team-wins-both-halves","away-team-wins-both-halves","home-team-wins-a-half","away-team-wins-a-half","home-team-corners-over-under","away-team-corners-over-under","home-team-cards-over-under","away-team-cards-over-under","total-corners-over-under","red-card-occurs","penalty-occurs","next-goal-team","first-goal-team","home-team-scores-both-halves","away-team-scores-both-halves","home-team-win-to-nil","away-team-win-to-nil","match-score","winning-margin","total-corners-range","first-half-corners-range","goal-time","corner-time","card-time","kickoff-team","added-time-minutes","woodwork-count","total-penalties-over-under","most-cards-team","most-corners-team","match-result-method","extra-time-occurs","extra-time-result","extra-time-goals-over-under","penalty-shootout-occurs","penalty-shootout-winner","remaining-match-result"];
  const verified=new Set(["match-result-and-total-goals","home-team-total-goals-over-under","away-team-total-goals-over-under","first-half-goals-over-under","first-half-result-and-total-goals","home-team-first-half-goals-over-under","away-team-first-half-goals-over-under","which-team-advances","total-corners-over-under","red-card-occurs","first-corner-team","first-half-most-corners-team","most-corners-team","home-team-most-goals-half","away-team-most-goals-half","home-team-win-to-nil","away-team-win-to-nil","match-result-and-btts","most-goals-half","home-team-wins-both-halves","away-team-wins-both-halves","home-team-wins-a-half","away-team-wins-a-half","winning-margin","total-corners-range","first-half-corners-range","first-goal-team","home-team-scores-both-halves","away-team-scores-both-halves","penalty-occurs"]);
  for(const id of required){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id);
   expect(market).toBeDefined();
   expect(market?.verification).toBe(verified.has(id)?"verified":"unverified");
  }
  for(const id of ["handicap-match-result","next-goal-team"]){
   expect(INITIAL_MARKET_CATALOG.find(x=>x.id===id)?.selections).toEqual([]);
  }
 });
 it("attaches official iddaa rulebook sections 19-22 to goal and clean-sheet markets without promoting them",()=>{
  const ids=["home-first_half-to-score","home-first_half-clean-sheet","home-second_half-to-score","home-second_half-clean-sheet","home-full_time-to-score","home-full_time-clean-sheet","away-first_half-to-score","away-first_half-clean-sheet","away-second_half-to-score","away-second_half-clean-sheet","away-full_time-to-score","away-full_time-clean-sheet"];
  for(const id of ids){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.evidence?.some(e=>e.bookmaker==="iddaa" && e.sourceUrl==="https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf")).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(false);
  }
 });
 it("uses exact official iddaa options for match-result method and extra-time markets",()=>{
  const cases=[
   ["match-result-method","mac-sonucuna-nasil-ulasilir-269"],
   ["extra-time-occurs","uzatma-olur-mu-270"],
   ["extra-time-result","uzatmalari-kim-kazanir-275"],
  ] as const;
  for(const [id,urlPart] of cases){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.evidence?.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.includes(urlPart))).toBe(true);
   expect(market.verification).toBe("unverified");
  }
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="match-result-method")?.selections.map(x=>x.id)).toEqual(["home-regular","home-extra-time","home-penalties","away-regular","away-extra-time","away-penalties"]);
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="extra-time-occurs")?.selections.map(x=>x.id)).toEqual(["yes","no"]);
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="extra-time-result")?.selections.map(x=>x.id)).toEqual(["1","X","2"]);
 });

 it("attaches official source evidence to additional market definitions without falsely verifying them",()=>{
  const evidenceByMarket:Record<string,string>={
   "second-half-goals-over-under":"iddaa-oyun-kurallari.pdf",
   "var-review":"karsilasma-ozel-bahisleri-20393",
   "most-cards-team":"iddaa-oyun-kurallari.pdf",
   "total-penalties-over-under":"iddaa-oyun-kurallari.pdf",
   "kickoff-team":"iddaa-oyun-kurallari.pdf",
   "added-time-minutes":"iddaa-oyun-kurallari.pdf",
   "extra-time-goals-over-under":"iddaa-oyun-kurallari.pdf",
   "penalty-shootout-occurs":"iddaa-oyun-kurallari.pdf",
   "penalty-shootout-winner":"iddaa-oyun-kurallari.pdf",
   "handicap-match-result":"iddaa-oyun-kurallari.pdf"
  };
  for(const [id,urlPart] of Object.entries(evidenceByMarket)){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toBeDefined();
   expect(market.evidence?.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.includes(urlPart))).toBe(true);
   expect(market.verification).toBe("unverified");
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(false);
  }
 });


 it("uses exact iddaa definitions for first-half, home/away total goals and both-halves team scoring",()=>{
  const cases=[
   ["first-half-goals-over-under","ilk-yari-toplam-gol-alt-ust-6599"],
   ["home-team-total-goals-over-under","ev-sahibi-a-u-245"],
   ["away-team-total-goals-over-under","deplasman-a-u-246"],
   ["home-team-score-half-pattern","ev-sahibi-her-iki-yarida-da-gol-atar-35341"],
   ["away-team-score-half-pattern","deplasman-her-iki-yarida-da-gol-atar-35342"]
  ] as const;
  for(const [id,urlPart] of cases){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.evidence?.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.includes(urlPart))).toBe(true);
   if(id.endsWith("score-half-pattern")){
    expect(market.verification).toBe("unverified");
    expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(false);
   }
  }
 });

 it("models the official four outcomes for which-team-scores and keeps one winning-margin market",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="which-team-scores")!;
  expect(market.selections.map(x=>x.id)).toEqual(["home-only","away-only","both","none"]);
  expect(market.evidence?.some(e=>e.sourceUrl.endsWith("hangi-takim-gol-atar-247"))).toBe(true);
  expect(market.verification).toBe("unverified");
  expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(false);
  expect(INITIAL_MARKET_CATALOG.filter(x=>x.id==="winning-margin")).toHaveLength(1);
  expect(INITIAL_MARKET_CATALOG.some(x=>x.id==="home-team-win-margin"||x.id==="away-team-win-margin")).toBe(false);
 });
 it("does not reuse full-match stat definitions as proof for half-specific markets",()=>{
  for(const id of ["first-half-offsides-over-under","first-half-shots-over-under","first-half-shots-on-target-over-under","first-half-throw-ins","second-half-throw-ins","first-half-fouls-committed","second-half-fouls-committed","first-half-team-possession","second-half-team-possession"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toBeDefined();
   expect(market.verification).toBe("unverified");
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(false);
  }
 });
 it("uses official iddaa definitions for score, remaining-match, next-goal and event-time markets",()=>{
  const cases=[
   ["first-half-score","ilk-yari-skoru-7434"],
   ["match-score","mac-skoru-274"],
   ["remaining-match-result","macin-kalanini-kim-kazanir-277"],
  ] as const;
  for(const [id,urlPart] of cases){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.evidence?.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.includes(urlPart))).toBe(true);
   expect(market.verification).toBe("unverified");
  }
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="remaining-match-result")?.selections.map(x=>x.id)).toEqual(["1","X","2"]);
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="next-goal-team")?.evidence?.some(e=>e.sourceUrl.endsWith("iddaa-oyun-kurallari.pdf"))).toBe(true);
  for(const id of ["goal-time","corner-time","card-time"]){
   expect(INITIAL_MARKET_CATALOG.find(x=>x.id===id)?.evidence?.some(e=>e.sourceUrl.endsWith("iddaa-oyun-kurallari.pdf"))).toBe(true);
  }
  expect(INITIAL_MARKET_CATALOG.some(x=>x.id==="goal-minute-interval")).toBe(false);
 });
 it("keeps one canonical market identity for each home/away team-goal Alt/Üst period",()=>{
  const ids=["home-team-first-half-goals-over-under","away-team-first-half-goals-over-under","home-team-total-goals-over-under","away-team-total-goals-over-under"];
  for(const id of ids) expect(INITIAL_MARKET_CATALOG.filter(x=>x.id===id)).toHaveLength(1);
  for(const id of ["home-team-first-half-goals","away-team-first-half-goals","home-team-second-half-goals","away-team-second-half-goals","home-team-total-goals","away-team-total-goals"]){
   expect(INITIAL_MARKET_CATALOG.some(x=>x.id===id)).toBe(false);
  }
 });
 it("does not fabricate +6 goals semantics or fixed market lines",()=>{
  const goalsRange=INITIAL_MARKET_CATALOG.find(x=>x.id==="total-goals-range");
  expect(goalsRange?.selections.map(x=>x.id)).toEqual(["0-1","2-3","4-5","6-plus"]);
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="total-goals-over-under")?.selections.map(x=>x.id)).toEqual(["under","over"]);
 });

 it("passes a whole-catalog integrity audit before production mapping readiness",()=>{
  expect(auditCanonicalMarketCatalog(INITIAL_MARKET_CATALOG)).toEqual([]);
 });
 it("detects duplicate markets, duplicate selections, and incomplete verified evidence",()=>{
  const original=INITIAL_MARKET_CATALOG.find(x=>x.id==="match-result")!;
  const broken={...original,selections:[{...original.selections[0]!},{...original.selections[0]!},{...original.selections[1]!,evidence:[]}],evidence:[]};
  const issues=auditCanonicalMarketCatalog([broken,broken]);
  expect(issues.map(x=>x.code)).toContain("duplicate_market_id");
  expect(issues.map(x=>x.code)).toContain("duplicate_selection_id");
  expect(issues.map(x=>x.code)).toContain("verified_market_missing_evidence");
  expect(issues.map(x=>x.code)).toContain("verified_selection_missing_evidence");
 });


 it("attaches direct iddaa definitions to statistical markets without promoting unsupported lines",()=>{
  const directlyDocumented=["team-shots","team-shots-on-target","total-shots-over-under","total-shots-on-target-over-under","home-team-fouls","away-team-fouls","total-fouls","team-offsides","total-offsides-over-under","team-throw-ins","total-throw-ins","team-possession","referee-var-review-count-over-under","woodwork-count"];
  for(const id of directlyDocumented){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id);
   expect(market).toBeDefined();
   expect(market?.verification).toBe("unverified");
   expect(market?.evidence?.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.startsWith("https://www.iddaa.com/yardim/futbol/"))).toBe(true);
  }
  for(const id of ["team-goal-kicks","total-goal-kicks"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toMatchObject({verification:"unverified",timeScope:"regulation_90_plus_stoppage",selectionModel:id==="team-goal-kicks"?"team_or_total_threshold":"match_threshold",thresholdPolicy:"integer_at_least",selections:[]});
   expect(market.evidence?.some(e=>e.sourceUrl.includes("takim-kale-vurusu"))).toBe(true);
  }
  const indexOnly=["team-tackles","team-interceptions"];
  for(const id of indexOnly){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id);
   expect(market?.verification).toBe("unverified");
   expect(market?.evidence?.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.startsWith("https://www.iddaa.com/yardim/futbol"))).toBe(true);
  }
  for(const id of ["first-half-shots-over-under","first-half-shots-on-target-over-under","first-half-offsides-over-under","first-half-throw-ins","first-half-fouls-committed","first-half-team-possession"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id);
   expect(market?.verification).toBe("unverified");
   expect((market?.evidence ?? []).some(e=>e.sourceUrl.includes("karsilasma-ozel-bahisleri"))).toBe(false);
  }
 });


 it("keeps bookmaker threshold markets dynamic instead of fabricating Alt/Üst selections",()=>{
  const cases=[
   ["team-shots","team_threshold","integer_at_least"],
   ["team-shots-on-target","team_threshold","integer_at_least"],
   ["total-shots-over-under","match_threshold","integer_at_least"],
   ["total-shots-on-target-over-under","match_threshold","integer_at_least"],
   ["home-team-fouls","team_threshold","integer_at_least"],
   ["away-team-fouls","team_threshold","integer_at_least"],
   ["total-fouls","match_threshold","integer_at_least"],
   ["team-offsides","team_threshold","integer_at_least"],
   ["total-offsides-over-under","match_threshold","integer_at_least"],
   ["team-throw-ins","team_or_total_threshold","integer_at_least"],
   ["total-throw-ins","match_threshold","integer_at_least"],
   ["team-goal-kicks","team_or_total_threshold","integer_at_least"],
   ["total-goal-kicks","match_threshold","integer_at_least"],
   ["team-possession","percentage_threshold","percentage_point"],
  ] as const;
  for(const [id,selectionModel,thresholdPolicy] of cases){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toMatchObject({verification:"unverified",selectionModel,thresholdPolicy,selections:[]});
  }
 });
 it("blocks dynamic threshold markets that carry guessed static selections or omit their threshold policy",()=>{
  const original=INITIAL_MARKET_CATALOG.find(x=>x.id==="team-shots")!;
  const missingThresholdPolicy=Object.fromEntries(Object.entries(original).filter(([key])=>key!=="thresholdPolicy")) as typeof original;
  const broken=[
   {...original,selections:[{id:"over",labelTr:"Üst",verification:"unverified" as const,evidence:[]}]},
   missingThresholdPolicy,
  ];
  const issues=auditCanonicalMarketCatalog(broken);
  expect(issues.map(x=>x.code)).toContain("dynamic_market_has_static_selections");
  expect(issues.map(x=>x.code)).toContain("dynamic_market_missing_threshold_policy");
 });


 it("pins official operator settlement clocks to the documented match period",()=>{
  const regulation=["team-shots","team-shots-on-target","total-shots-over-under","total-shots-on-target-over-under","home-team-fouls","away-team-fouls","total-fouls","team-offsides","total-offsides-over-under","team-throw-ins","total-throw-ins","team-possession","total-cards-over-under","home-team-most-goals-half","winning-margin"];
  for(const id of regulation){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id);
   if(market?.evidence?.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.includes("karsilasma-ozel-bahisleri"))){
    expect(market?.timeScope).toBe("regulation_90_plus_stoppage");
   }
  }
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="first-half-total-cards-over-under")?.timeScope).toBe("first_half_plus_stoppage");
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="first-half-result-and-total-goals")?.timeScope).toBe("first_half_plus_stoppage");
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="which-team-advances")?.timeScope).toBe("regulation_plus_extra_time_and_shootout");
 });
 it("keeps first-half stat thresholds dynamic and unverified until first-half-specific operator evidence exists",()=>{
  for(const [id,selectionModel,thresholdPolicy] of [
   ["first-half-offsides-over-under","match_threshold","integer_at_least"],
   ["first-half-shots-over-under","match_threshold","integer_at_least"],
   ["first-half-shots-on-target-over-under","match_threshold","integer_at_least"],
   ["first-half-throw-ins","match_threshold","integer_at_least"],
   ["first-half-fouls-committed","match_threshold","integer_at_least"],
   ["first-half-team-possession","percentage_threshold","percentage_point"]
  ] as const){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toMatchObject({verification:"unverified",selectionModel,thresholdPolicy,selections:[]});
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(false);
  }
 });


 it("catalogs player markets separately without fabricating live player selections",()=>{
  const ids=[
   "player-to-score","player-first-goalscorer","player-last-goalscorer","player-scores-both-halves",
   "player-hat-trick","player-to-score-and-team-win","player-header-goal","player-outside-box-goal",
   "player-free-kick-goal","player-to-be-carded","player-to-score-and-carded","player-to-assist",
   "player-to-score-or-assist","player-shots-on-target","player-shots","player-fouls-won",
   "player-special-action","player-combo","player-right-foot-shot-on-target","player-left-foot-shot-on-target","player-header-shot-on-target","player-shot-on-target-both-halves","player-two-plus-goals","player-assist-to-player-goal","player-commits-and-wins-foul","player-perfect-hat-trick-shots","player-perfect-hat-trick-shots-on-target","player-score-and-correct-match-score","player-right-foot-goal","player-left-foot-goal","player-scores-after-missing-penalty","goalkeepers-face-penalty","either-player-assists","player-man-of-the-match","player-wins-penalty","player-substituted-off","player-outside-box-shot-on-target","player-shots-and-goals-combo","player-shots-shots-on-target-goals-combo","player-shots-on-target-and-goals-combo","player-shots-on-target-and-team-win-combo","player-goals-and-team-win-combo","player-goals-team-win-and-match-over-combo"
  ];
  for(const id of ids){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toBeDefined();
   expect(market.family).toBe("player_stats");
   const numericPlayerMarkets=new Set(["player-shots","player-shots-on-target","player-fouls-won","player-two-plus-goals"]);
   expect(market.selectionModel).toBe(numericPlayerMarkets.has(id)?"player_threshold":"player_selection");
   expect(market.selectionTemplates?.map(x=>x.id)).toEqual(["player"]);
   if(numericPlayerMarkets.has(id)) expect(market.thresholdPolicy).toBe("integer_at_least");
   else expect(market.thresholdPolicy).toBeUndefined();
   expect(market.verification).toBe("unverified");
   expect(market.selections).toEqual([]);
   expect(market.evidence?.some(e=>e.bookmaker==="iddaa")).toBe(true);
  }
  expect(INITIAL_MARKET_CATALOG.filter(x=>x.family==="player_stats").length).toBeGreaterThanOrEqual(ids.length);
 });
});
