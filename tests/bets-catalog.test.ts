import {describe,expect,it} from "vitest";
import {describeFirstHalfResultAndBttsSelection} from "../src/domain/bets/first-half-result-btts-semantics.js";
import {FIRST_HALF_RESULT_AND_BTTS,HALF_TIME_FULL_TIME_MARKET,INITIAL_MARKET_CATALOG,auditCanonicalMarketCatalog,createProductionBettingMappingRegistry,hasVerifiedCatalogEvidence,normalizeMatchResultSelection,normalizeFirstHalfResultSelection,normalizeHalfTimeFullTimeSelection} from "../src/domain/bets/index.js";
describe("canonical betting vocabulary",()=>{
  it("defines exact-score meanings and settlement periods without inventing score options",()=>{
    const firstHalf=INITIAL_MARKET_CATALOG.find(x=>x.id==="first-half-score")!;
    expect(firstHalf.verification).toBe("verified");
    expect(firstHalf.timeScope).toBe("first_half_plus_stoppage");
    expect(firstHalf.selections.map(x=>x.id)).toEqual(["score"]);
    expect(firstHalf.selections[0]?.verification).toBe("verified");
    expect(firstHalf.labelTr).toContain("listelenmeyen skorlar");
    expect(firstHalf.labelTr).toContain("3+ gol");
    expect(firstHalf.evidence?.some(e=>e.bookmaker==="nesine" && e.sourceUrl.includes("Iddaa_Oyun_Kurallari.pdf"))).toBe(true);
    expect(hasVerifiedCatalogEvidence(firstHalf,"nesine")).toBe(true);
    const fullTime=INITIAL_MARKET_CATALOG.find(x=>x.id==="match-score")!;
    expect(fullTime.verification).toBe("verified");
    expect(fullTime.timeScope).toBe("regulation_90_plus_stoppage");
    expect(fullTime.selections.map(x=>x.id)).toEqual(["score"]);
    expect(fullTime.selections[0]?.verification).toBe("verified");
    expect(fullTime.labelTr).toContain("uzatma ve penaltılar hariç");
    expect(fullTime.evidence?.some(e=>e.bookmaker==="nesine" && e.sourceUrl.includes("Iddaa_Oyun_Kurallari.pdf"))).toBe(true);
    expect(hasVerifiedCatalogEvidence(fullTime,"nesine")).toBe(true);
  });
it("limits event-time markets to regulation and stoppage while keeping intervals bulletin-driven",()=>{
  for(const id of ["corner-time","card-time"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.timeScope).toBe("regulation_90_plus_stoppage");
   expect(market.selections).toEqual([]);
   expect(market.evidence?.some(e=>e.sourceUrl.endsWith("iddaa-oyun-kurallari.pdf"))).toBe(true);
  }
 });
 it("keeps the complete market catalog structurally unambiguous and fail-closed",()=>{
  const issues=auditCanonicalMarketCatalog(INITIAL_MARKET_CATALOG);
  const critical=new Set(["duplicate_market_id","invalid_market_identity","invalid_selection_identity","duplicate_selection_id","invalid_selection_model","invalid_threshold_policy","dynamic_market_missing_threshold_policy","dynamic_market_missing_selection_templates","dynamic_market_has_static_selections","invalid_line_policy"]);
  expect(issues.filter(issue=>critical.has(issue.code))).toEqual([]);
  for(const market of INITIAL_MARKET_CATALOG){
   if(market.selectionModel!==undefined){
    expect(market.selections).toEqual([]);
    expect(market.selectionTemplates?.length).toBeGreaterThan(0);
    if(market.selectionModel==="player_selection" || market.selectionModel==="over_under_line" || market.selectionModel==="handicap_result" || market.selectionModel==="both_halves_over_under" || market.selectionModel==="match_yes_no") expect(market.thresholdPolicy).toBeUndefined();
    else expect(market.thresholdPolicy).toBeDefined();
    if(market.selectionModel==="over_under_line") expect(market.linePolicy).toBe("european_half");
   }
   if(market.linePolicy==="integer") expect(["goal-method","next-goal-team","next-corner-team"]).toContain(market.id);
   else if(["nesine-two-way-corner-handicap","nesine-first-half-two-way-corner-handicap"].includes(market.id)) expect(market.linePolicy).toBe("european_half_handicap");
   else if(market.linePolicy!==undefined) expect(market.linePolicy).toBe(market.selectionModel==="handicap_result"?"european_handicap":"european_half");
  }
 });


 it("uses at-least templates for official team event-count markets",()=>{
  for(const id of ["team-goal-kicks","total-goal-kicks","first-half-team-goal-kicks","first-half-total-goal-kicks","team-tackles","team-interceptions","team-successful-dribbles","team-aerial-duels-won","team-throw-ins","team-offsides","total-throw-ins","first-half-team-fouls","first-half-team-shots-on-target","first-half-team-offsides","first-half-team-shots","first-half-team-throw-ins"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.selectionTemplates?.map(x=>x.id)).toEqual(["at-least"]);
  }
 });
  it("gives every dynamic market reusable semantic templates without inventing static threshold options",()=>{
    const ids=["team-goal-kicks","total-goal-kicks","first-half-team-goal-kicks","first-half-total-goal-kicks","team-tackles","team-interceptions","team-successful-dribbles","team-aerial-duels-won","team-throw-ins","team-offsides","home-team-fouls","away-team-fouls","team-shots","team-shots-on-target","first-half-offsides-over-under","total-offsides-over-under","first-half-shots-over-under","total-shots-over-under","total-shots-on-target-over-under","first-half-shots-on-target-over-under","first-half-throw-ins","total-throw-ins","first-half-team-fouls","first-half-team-shots-on-target","first-half-team-offsides","first-half-team-shots","first-half-team-throw-ins","first-half-fouls-committed","total-fouls","first-half-team-possession","second-half-team-possession","team-possession"];
    const verifiedNesine=new Set(["match-combo","total-card-points-over-under","first-half-card-points-over-under","team-most-card-points","team-goal-kicks","total-goal-kicks","first-half-team-goal-kicks","first-half-total-goal-kicks","team-tackles","team-interceptions","team-successful-dribbles","team-aerial-duels-won","team-throw-ins","total-throw-ins","team-offsides","team-shots","team-shots-on-target","team-possession","first-half-team-fouls","first-half-team-shots-on-target","first-half-team-offsides","first-half-team-shots","first-half-team-throw-ins"]);
    const verifiedIddaaOnly=new Set(["home-team-fouls","away-team-fouls","total-offsides-over-under","total-shots-over-under","total-shots-on-target-over-under","total-fouls"]);
    for(const id of ids){
      const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
      expect(market.selectionModel).toBeDefined();
      expect(market.selections).toEqual([]);
      expect(market.selectionTemplates?.length).toBeGreaterThan(0);
      if(verifiedNesine.has(id)){
        expect(market.verification).toBe("verified");
        expect(market.selectionTemplates?.every(x=>x.verification==="verified" && x.evidence.some(e=>e.bookmaker==="nesine"))).toBe(true);
      }else if(verifiedIddaaOnly.has(id)){
        expect(market.verification).toBe("verified");
        expect(market.selectionTemplates?.every(x=>x.verification==="verified" && x.evidence.some(e=>e.bookmaker==="iddaa"))).toBe(true);
        expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(false);
      }else{
        expect(market.verification).toBe("unverified");
        expect(market.selectionTemplates?.every(x=>x.verification==="unverified" && x.evidence.length===0)).toBe(true);
      }
    }
    expect(auditCanonicalMarketCatalog(INITIAL_MARKET_CATALOG).filter(x=>x.code==="dynamic_market_missing_selection_templates")).toEqual([]);
  });
it("keeps official completed-pass markets as at-least thresholds and half variants unverified",()=>{
  for(const id of ["team-passes-completed","total-passes-completed"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.selectionModel).toBe(id==="team-passes-completed"?"team_threshold":"match_threshold");
   expect(market.thresholdPolicy).toBe("integer_at_least");
   expect(market.selectionTemplates?.map(x=>x.id)).toEqual(["at-least"]);
   expect(market.timeScope).toBe("regulation_90_plus_stoppage");
   expect(market.evidence?.some(e=>e.sourceUrl.endsWith("karsilasma-ozel-bahisleri-20393") && (e.notes ?? "").includes("en az X"))).toBe(true);
   expect(market.selections).toEqual([]);
  }
  for(const id of ["first-half-passes-completed","second-half-passes-completed"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.selections).toEqual([]);
   expect(market.evidence?.some(e=>(e.notes ?? "").includes("yarı başarılı pas marketi"))).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(false);
  }
 });
 it("models every dynamic Alt/Üst market as a European half line, not an integer threshold",()=>{
  const ids=[
   "second-half-goals-over-under","second-half-total-cards-over-under","referee-var-review-count-over-under",
   "home-team-fouls","away-team-fouls","first-half-offsides-over-under","total-offsides-over-under",
   "first-half-shots-over-under","total-shots-over-under","total-shots-on-target-over-under",
   "first-half-shots-on-target-over-under",
   "first-half-throw-ins","second-half-throw-ins","first-half-fouls-committed","second-half-fouls-committed",
   "total-fouls","fouls-won","first-half-fouls-won","second-half-fouls-won",
   "first-half-passes-attempted","second-half-passes-attempted","total-passes",
   "first-half-passes-completed","second-half-passes-completed",
   "first-half-passes-failed","second-half-passes-failed","total-passes-failed",
   "first-half-team-possession","second-half-team-possession","first-half-penalties-over-under","second-half-penalties-over-under","total-penalties-over-under","second-half-corners-over-under","extra-time-corners-over-under","extra-time-goals-over-under"
  ];
  const possession=INITIAL_MARKET_CATALOG.find(x=>x.id==="team-possession")!;
  expect(possession).toMatchObject({selectionModel:"team_threshold",thresholdPolicy:"percentage_point",selections:[]});
  expect(possession.selectionTemplates?.map(x=>x.id)).toEqual(["at-least"]);
  for(const id of ids){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toMatchObject({selectionModel:"over_under_line",linePolicy:"european_half",selections:[]});
   expect(market.thresholdPolicy).toBeUndefined();
   expect(market.selectionTemplates?.map(x=>x.id)).toEqual(["under","over"]);
  }
 });
 it("documents first- and second-half added-time goal scopes without inventing source options",()=>{
  for(const [id,timeScope] of [
   ["first-half-added-time-goal","first_half_added_time_only"],
   ["second-half-added-time-goal","second_half_added_time_only"],
  ] as const){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toMatchObject({verification:"unverified",timeScope,selections:[]});
   expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(false);
   expect(market.evidence?.some(e=>e.bookmaker==="nesine" && (e.notes ?? "").includes("Madde 17"))).toBe(true);
  }
 });
 it("verifies extra-time goals market only for extra time and excludes penalty shootouts",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="extra-time-goals-over-under")!;
  expect(market.verification).toBe("verified");
  expect(market.timeScope).toBe("extra_time_only");
  expect(market.labelTr).toContain("Yalnızca Uzatma Devreleri");
  expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
  expect(market.evidence?.some(e=>(e.notes ?? "").includes("yalnızca uzatma devrelerinde") && (e.notes ?? "").includes("Seri penaltı"))).toBe(true);
  for(const id of ["extra-time-corners-over-under","extra-time-most-corners-team"]){
   const extra=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(extra.timeScope).toBe("extra_time_only");
   expect(extra.verification).toBe("unverified");
   expect(extra.selections).toEqual([]);
   expect(extra.evidence?.some(e=>e.sourceUrl.endsWith("iddaa-oyun-kurallari.pdf#page=14") && (e.notes ?? "").includes("eşitse beraberlik"))).toBe(true);
  }
 });
 it("keeps handicap markets tied to official dynamic line and period rules",()=>{
  const matchHandicap=INITIAL_MARKET_CATALOG.find(x=>x.id==="handicap-match-result")!;
  expect(matchHandicap.verification).toBe("verified");
  expect(matchHandicap.selections).toEqual([]);
  expect(matchHandicap.timeScope).toBe("regulation_90_plus_stoppage");
   expect(matchHandicap.linePolicy).toBe("european_handicap");
   expect(matchHandicap.selectionTemplates?.map(x=>x.id)).toEqual(["1","X","2"]);
   expect(matchHandicap.selectionTemplates?.every(x=>x.verification==="verified" && x.evidence.some(e=>e.bookmaker==="nesine"))).toBe(true);
  expect(matchHandicap.evidence?.some(e=>(e.notes ?? "").includes("tam sayı handikapında sonuç beraberliktir") && (e.notes ?? "").includes("yalnızca uzatma devreleri"))).toBe(true);
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="extra-time-corner-handicap")?.timeScope).toBe("extra_time_only");
  for(const id of ["first-half-corner-handicap","second-half-corner-handicap","total-corner-handicap","extra-time-corner-handicap"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.selections).toEqual([]);
   expect(market.evidence?.some(e=>(e.notes ?? "").includes("korner handikapı ilk yarı, ikinci yarı"))).toBe(true);
  }
 });
 it("keeps newly documented period cards, penalties and corners hidden until bulletin options are verified",()=>{
  for(const id of ["second-half-total-cards-over-under","first-half-most-cards-team","second-half-most-cards-team","most-cards-team","first-half-penalties-over-under","second-half-penalties-over-under","total-penalties-over-under","second-half-corners-over-under","extra-time-corners-over-under","second-half-most-corners-team","extra-time-most-corners-team"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.selections).toEqual([]);
   expect(market.evidence?.some(e=>e.bookmaker==="iddaa")).toBe(true);
  }
 });
 it("catalogs remaining official player and match special markets without inventing options",()=>{
  for(const id of ["three-substitutions-same-time","direct-red-card","goalkeeper-opponent-half-touch","halftime-substitution","any-player-two-plus-assists","team-running-distance","total-running-distance"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.selections).toEqual([]);
   expect(market.evidence?.some(e=>e.sourceUrl.endsWith("oyuncu-ozel-bahisleri-45983"))).toBe(true);
   if(id==="halftime-substitution")expect(market.timeScope).toBe("half_time_interval_only");
   if(id==="direct-red-card")expect(market.labelTr).toContain("Öncesinde Sarı Kart Görmeden");
  }
 });
 it("keeps undocumented provider markets hidden until a rule source is verified",()=>{
  for(const id of ["first-half-passes-attempted","second-half-passes-attempted","total-passes","first-half-passes-failed","second-half-passes-failed","total-passes-failed","var-check","var-decision-changed"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.selections).toEqual([]);
   expect(market.evidence ?? []).toEqual([]);
  }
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
  expect(describeFirstHalfResultAndBttsSelection("0-yes")).toMatchObject({selectionId:"X-yes",displayLabel:"0 ve Var"});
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
    const verifiedSelections=market.selections.length>0?market.selections:market.selectionTemplates??[];
    expect(verifiedSelections.length).toBeGreaterThan(0);
    expect(verifiedSelections.every(selection=>selection.verification==="verified" && selection.evidence.length>0)).toBe(true);
   } else if(market.verification==="unverified") {
    expect(market.selections.every(selection=>selection.verification==="unverified")).toBe(true);
   } else {
    expect(market.selections.every(selection=>["verified","conflicted"].includes(selection.verification))).toBe(true);
   }
  }
  expect(FIRST_HALF_RESULT_AND_BTTS.verification).toBe("verified");
  expect(FIRST_HALF_RESULT_AND_BTTS.selections.filter(selection=>selection.verification==="verified")).toHaveLength(6);
  expect(FIRST_HALF_RESULT_AND_BTTS.selections.find(selection=>selection.id==="2-no")?.verification).toBe("verified");
  expect(FIRST_HALF_RESULT_AND_BTTS.selections.every(selection=>selection.evidence.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.includes("ilk-yari-sonucu-ve-karsilikli-gol")))).toBe(true);
  expect(hasVerifiedCatalogEvidence(FIRST_HALF_RESULT_AND_BTTS,"nesine")).toBe(true);
  expect(hasVerifiedCatalogEvidence(FIRST_HALF_RESULT_AND_BTTS,"iddaa","1-yes")).toBe(true);
  expect(hasVerifiedCatalogEvidence(FIRST_HALF_RESULT_AND_BTTS,"iddaa","2-no")).toBe(true);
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
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="total-goals-over-under-and-btts")).toMatchObject({
    verification:"verified",
    timeScope:"regulation_90_plus_stoppage",
    selections:[{id:"under-yes",labelTr:"Alt & Var"},{id:"over-yes",labelTr:"Üst & Var"},{id:"under-no",labelTr:"Alt & Yok"},{id:"over-no",labelTr:"Üst & Yok"}]
   });
   expect(hasVerifiedCatalogEvidence(INITIAL_MARKET_CATALOG.find(x=>x.id==="total-goals-over-under-and-btts")!,"nesine")).toBe(true);
 });
 it("verifies both-halves 1.5 meanings from Nesine's official outcome dictionary",()=>{
  for(const id of ["both-halves-over","both-halves-under"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("verified");
   expect(market.selectionModel).toBe("both_halves_over_under");
    expect(market.linePolicy).toBeUndefined();
    expect(market.selectionTemplates?.map(x=>x.id)).toEqual(["yes","no"]);
   expect(market.selectionTemplates?.map(x=>x.labelTr)).toEqual(["Evet","Hayır"]);
   expect(market.evidence?.some(e=>e.bookmaker==="nesine" && e.notes?.includes("OutcomeGroups[1]")===true)).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
  }
 });
 it("keeps home and away card-points markets distinct from card-count markets",()=>{
  for(const [id,marketType] of [["home-team-card-points-over-under","526"],["away-team-card-points-over-under","527"]] as const){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toMatchObject({verification:"verified",settlementPolicy:"nesine_card_points",linePolicy:"european_half",selectionModel:"over_under_line",selections:[]});
   expect(market.selectionTemplates?.map(x=>x.id)).toEqual(["under","over"]);
   expect(market.evidence?.some(e=>e.bookmaker==="nesine" && e.notes?.includes(`OutcomeGroups[1][${marketType}]`)===true)).toBe(true);
   expect(market.selectionTemplates?.every(x=>x.evidence.some(e=>e.bookmaker==="nesine"))).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
  }
 });
 it("attaches exact Nesine dictionary outcomes to goal, knockout, and live markets",()=>{
  const cases=[
   ["which-team-scores","41",["home-only","away-only","both","none"]],
   ["extra-time-occurs","203",["yes","no"]],
   ["penalty-shootout-occurs","274",["yes","no"]],
   ["remaining-match-result","56",["1","X","2"]],
   ["remaining-first-half-result","413",["1","X","2"]],
  ] as const;
  for(const [id,marketType,selectionIds] of cases){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("verified");
   expect(market.selections.map(x=>x.id)).toEqual(selectionIds);
   expect(market.evidence?.some(e=>e.bookmaker==="nesine" && e.notes?.includes(`OutcomeGroups[1][${marketType}`)===true)).toBe(true);
   expect(market.selections.every(x=>x.evidence.some(e=>e.bookmaker==="nesine"))).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
  }
 });
 it("records iddaa directory-only markets without promoting their unknown selections",()=>{
  for(const id of ["total-corner-handicap","first-half-corner-handicap"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.selections).toEqual([]);
   expect(market.evidence?.some(e=>e.bookmaker==="iddaa")).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(false);
  }
 });
 it("keeps total and first-half card markets verified with the iddaa count rule",()=>{
  for(const id of ["total-cards-over-under","first-half-total-cards-over-under"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("verified");
   expect(market).toMatchObject({linePolicy:"european_half",settlementPolicy:"iddaa_card_count"});
   expect(market.selections.map(x=>x.id)).toEqual(["under","over"]);
   expect(market.selections.every(x=>x.verification==="verified" && x.evidence.some(e=>e.bookmaker==="iddaa"))).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(false);
  }
 });
 it("keeps unverified conceded-in-both-halves combinations hidden without source selections",()=>{
  for(const id of ["most-cards-team","total-penalties-over-under","home-team-concede-half-pattern","away-team-concede-half-pattern"]){
   expect(INITIAL_MARKET_CATALOG.find(x=>x.id===id)).toMatchObject({verification:"unverified",selections:[]});
  }
 });
 it("verifies home and away full-match clean-sheet meanings separately from clean-sheet wins",()=>{
  for(const [id,urlPart] of [["home-full_time-clean-sheet","ev-sahibi-takim-maci-gol-yemeden-bitirir-mi-251"],["away-full_time-clean-sheet","deplasman-takimi-maci-gol-yemeden-bitirir-mi-252"]] as const){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toMatchObject({verification:"verified",timeScope:"regulation_90_plus_stoppage"});
   expect(market.selections.map(x=>x.id)).toEqual(["yes","no"]);
   expect(market.evidence?.some(e=>e.sourceUrl.endsWith(urlPart))).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
  }
 });
 it("verifies the separate live next-goal market and its three official outcomes",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="next-goal-team")!;
  expect(market).toMatchObject({verification:"verified",timeScope:"regulation_90_plus_stoppage"});
  expect(market.selections.map(x=>x.id)).toEqual(["home","no-goal","away"]);
  expect(market.evidence?.some(e=>e.sourceUrl.endsWith("siradaki-golu-kim-atar-278"))).toBe(true);
  expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
  expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
 });
 it("verifies first-goal team options, timing and own-goal attribution",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="first-goal-team")!;
  expect(market).toMatchObject({verification:"verified",timeScope:"regulation_90_plus_stoppage"});
  expect(market.selections.map(x=>x.id)).toEqual(["1","none","2"]);
  expect(market.evidence?.some(e=>e.sourceUrl.endsWith("ilk-golu-kim-atar-235"))).toBe(true);
  expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
 });
 it("verifies penalty shootout occurrence and winner options from the official rulebook",()=>{
  const occurs=INITIAL_MARKET_CATALOG.find(x=>x.id==="penalty-shootout-occurs")!;
  const winner=INITIAL_MARKET_CATALOG.find(x=>x.id==="penalty-shootout-winner")!;
  expect(occurs).toMatchObject({verification:"verified"});
  expect(occurs.selections.map(x=>x.id)).toEqual(["yes","no"]);
  expect(winner).toMatchObject({verification:"verified"});
  expect(winner.selections.map(x=>x.id)).toEqual(["home","away"]);
  for(const market of [occurs,winner]) expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
 });
 it("verifies the official kickoff team choices",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="kickoff-team")!;
  expect(market.verification).toBe("verified");
  expect(market.selections.map(x=>x.id)).toEqual(["home","away"]);
  expect(market.evidence?.some(e=>e.sourceUrl.endsWith("iddaa-oyun-kurallari.pdf"))).toBe(true);
  expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
 });
 it("verifies the distinct VAR monitor visit market, not generic VAR checks",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="var-review")!;
  expect(market).toMatchObject({verification:"verified",timeScope:"regulation_90_plus_stoppage",labelTr:"Hakem VAR Monitörüne Gider mi?"});
  expect(market.selections.map(x=>x.id)).toEqual(["yes","no"]);
  expect(market.evidence?.some(e=>e.sourceUrl.includes("karsilasma-ozel-bahisleri-20393"))).toBe(true);
  expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
 });
 it("verifies red-card yes/no and its regulation-time scope from iddaa",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="red-card-occurs")!;
  expect(market).toMatchObject({verification:"verified",timeScope:"regulation_90_plus_stoppage"});
  expect(market.selections.map(x=>x.id)).toEqual(["yes","no"]);
  expect(market.evidence?.some(e=>e.sourceUrl.endsWith("kirmizi-kart-olur-mu-271"))).toBe(true);
  expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
 });
 it("verifies home and away team card totals with exact official rules",()=>{
  for(const [id,urlPart] of [["home-team-cards-over-under","ev-sahibi-toplam-kart-alti-ustu-7438"],["away-team-cards-over-under","deplasman-toplam-kart-alti-ustu-7439"]] as const){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toMatchObject({verification:"verified",timeScope:"regulation_90_plus_stoppage",settlementPolicy:"iddaa_card_count",linePolicy:"european_half"});
   expect(market.selections.map(x=>x.id)).toEqual(["under","over"]);
   expect(market.evidence?.some(e=>e.sourceUrl.includes(urlPart))).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
  }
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
  const verifiedIds=["corner-odd-even","first-half-score-odd-even","total-goals-odd-even","first-half-corners-odd-even","second-half-goals-odd-even"];
  for(const id of verifiedIds){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("verified");
   expect(market.selections.map(x=>x.id)).toEqual(["odd","even"]);
   expect(market.selections.every(x=>x.evidence.some(e=>e.bookmaker==="nesine"))).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
  }
  const unverifiedIds=["home-team-goals-odd-even","away-team-goals-odd-even","second-half-corners-odd-even","home-team-corners-odd-even","away-team-corners-odd-even"];
  for(const id of unverifiedIds){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.selections.map(x=>x.id)).toEqual(["odd","even"]);
   expect(market.selections.every(x=>x.verification==="unverified" && x.evidence.length===0)).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(false);
  }
 });
 it("uses one canonical first-half/second-half BTTS market across Nesine and iddaa",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="first-second-half-btts-combination")!;
  expect(market.labelTr).toBe("İlk Yarıda / İkinci Yarıda Karşılıklı Gol Olur");
  expect(market.selections.map(x=>x.id)).toEqual(["no-no","yes-no","yes-yes","no-yes"]);
  expect(market.selections.map(x=>x.labelTr)).toEqual(["Hayır / Hayır","Evet / Hayır","Evet / Evet","Hayır / Evet"]);
  expect(market.evidence?.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.endsWith("ilk-yarida-ikinci-yarida-karsilikli-gol-olur-35346"))).toBe(true);
  expect(market.verification).toBe("verified");
  expect(market.selections.every(selection=>selection.verification==="verified" && selection.evidence.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.endsWith("ilk-yarida-ikinci-yarida-karsilikli-gol-olur-35346")))).toBe(true);
  expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
  expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
  expect(INITIAL_MARKET_CATALOG.filter(x=>x.family==="both_teams_to_score" && x.labelTr.includes("İlk Yarıda / İkinci Yarıda Karşılıklı Gol"))).toHaveLength(1);
 });
 it("defines the official Nesine goal-time market with all ten dictionary outcomes",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="goal-time")!;
  expect(market.verification).toBe("verified");
  expect(market.selections.map(x=>x.id)).toEqual(["1-10","11-20","21-30","31-40","41-50","51-60","61-70","71-80","81-90","none"]);
  expect(market.selections.map(x=>x.labelTr)).toEqual(["1–10","11–20","21–30","31–40","41–50","51–60","61–70","71–80","81–90","Olmaz"]);
  expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
  expect(market.selections.every(selection=>selection.verification==="verified" && selection.evidence.some(e=>e.bookmaker==="nesine" && e.notes?.includes("Gol Hangi Aralıkta Olur?") === true))).toBe(true);
 });
 it("uses the six defined first-half result + BTTS outcomes without an unresolved duplicate",()=>{
  expect(FIRST_HALF_RESULT_AND_BTTS.selections.map(x=>x.id)).toEqual(["1-yes","1-no","X-yes","X-no","2-yes","2-no"]);
  expect(INITIAL_MARKET_CATALOG.some(x=>x.id==="first-half-team-goals-special")).toBe(false);
 });
 it("includes additional football markets listed in the official Nesine football program without inventing source selections",()=>{
  const required=["handicap-match-result","which-team-advances","first-half-most-corners-team","first-half-result-and-total-goals","match-result-and-total-goals","home-team-total-goals-over-under","away-team-total-goals-over-under","home-team-first-half-goals-over-under","away-team-first-half-goals-over-under","first-half-goals-over-under","second-half-goals-over-under","first-half-result-and-btts","match-result-and-btts","total-goals-over-under-and-btts","which-team-scores","most-goals-half","home-team-most-goals-half","away-team-most-goals-half","home-team-wins-both-halves","away-team-wins-both-halves","home-team-wins-a-half","away-team-wins-a-half","home-team-corners-over-under","away-team-corners-over-under","home-team-cards-over-under","away-team-cards-over-under","total-cards-over-under","second-half-total-cards-over-under","first-half-most-cards-team","second-half-most-cards-team","first-half-penalties-over-under","second-half-penalties-over-under","total-penalties-over-under","second-half-corners-over-under","extra-time-corners-over-under","second-half-most-corners-team","extra-time-most-corners-team","second-half-corner-handicap","extra-time-corner-handicap","total-corner-handicap","first-half-corner-handicap","nesine-two-way-corner-handicap","nesine-first-half-two-way-corner-handicap","handicap-match-result","total-corners-over-under","red-card-occurs","penalty-occurs","next-goal-team","first-goal-team","last-goal-team","first-goal-team-and-period","last-goal-team-and-period","nesine-two-way-corner-handicap","nesine-first-half-two-way-corner-handicap","next-corner-team","remaining-match-result","remaining-first-half-result","home-team-scores-both-halves","away-team-scores-both-halves","home-team-win-to-nil","away-team-win-to-nil","match-score","first-half-score","referee-var-review-count-over-under","team-fouls","winning-margin","total-corners-range","first-half-corners-range","goal-time","corner-time","card-time","team-passes-completed","total-passes-completed","first-half-added-time-goal","second-half-added-time-goal","three-substitutions-same-time","direct-red-card","goalkeeper-opponent-half-touch","halftime-substitution","any-player-two-plus-assists","team-running-distance","total-running-distance","kickoff-team","added-time-minutes","woodwork-count","total-penalties-over-under","most-cards-team","most-corners-team","match-result-method","extra-time-occurs","extra-time-result","extra-time-goals-over-under","penalty-shootout-occurs","penalty-shootout-winner"];
  const verified=new Set(["match-score","match-result-and-total-goals","home-team-total-goals-over-under","away-team-total-goals-over-under","first-half-goals-over-under","first-half-result-and-total-goals","home-team-first-half-goals-over-under","away-team-first-half-goals-over-under","second-half-goals-over-under","first-half-result-and-btts","which-team-advances","next-goal-team","total-corners-over-under","first-half-corners-over-under","total-cards-over-under","red-card-occurs","first-corner-team","first-half-most-corners-team","most-corners-team","home-team-most-goals-half","away-team-most-goals-half","home-team-win-to-nil","away-team-win-to-nil","match-result-and-btts","var-review","kickoff-team","penalty-shootout-occurs","penalty-shootout-winner","match-result-method","handicap-match-result","extra-time-occurs","extra-time-result","extra-time-goals-over-under","most-goals-half","home-team-wins-both-halves","away-team-wins-both-halves","home-team-wins-a-half","away-team-wins-a-half","winning-margin","total-corners-range","first-half-corners-range","which-team-scores","home-team-corners-over-under","away-team-corners-over-under","home-team-cards-over-under","away-team-cards-over-under","first-goal-team","last-goal-team","first-goal-team-and-period","last-goal-team-and-period","nesine-two-way-corner-handicap","nesine-first-half-two-way-corner-handicap","next-corner-team","remaining-match-result","remaining-first-half-result","home-team-scores-both-halves","away-team-scores-both-halves","penalty-occurs","both-halves-over","both-halves-under","total-goals-over-under-and-btts","first-half-score","second-half-goals-odd-even","goal-time","referee-var-review-count-over-under","team-fouls"]);
  for(const id of required){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id);
   expect(market).toBeDefined();
   expect(market?.verification).toBe(verified.has(id)?"verified":"unverified");
  }
  for(const id of ["handicap-match-result"]){
   expect(INITIAL_MARKET_CATALOG.find(x=>x.id===id)?.selections).toEqual([]);
  }
 });
 it("maps first and last goal outcomes separately for each official period",()=>{
  for(const id of ["first-goal-team-and-period","last-goal-team-and-period"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("verified");
   expect(market.timeScope).toBe("regulation_90_plus_stoppage");
   expect(market.selections.map(x=>x.id)).toEqual(["period-1-home","period-1-none","period-1-away","period-2-home","period-2-none","period-2-away"]);
   expect(market.selections.every(x=>x.evidence.some(e=>e.bookmaker==="nesine"))).toBe(true);
   expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
  }
 });
 it("models official two-way corner handicaps with supported half-point lines",()=>{
  for(const [id,marketType,timeScope,lines] of [
   ["nesine-two-way-corner-handicap","798","regulation_90_plus_stoppage",[-3.5,-2.5,-1.5,-0.5,0.5,1.5,2.5,3.5]],
   ["nesine-first-half-two-way-corner-handicap","799","first_half_plus_stoppage",[-1.5,-0.5,0.5,1.5]],
  ] as const){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toMatchObject({verification:"verified",linePolicy:"european_half_handicap",timeScope});
   expect(market.selections.map(x=>x.id)).toEqual(["1","2"]);
   expect(market.evidence?.some(e=>e.bookmaker==="nesine" && e.notes?.includes(`OutcomeGroups[1][${marketType}]`)===true)).toBe(true);
   expect(market.selections.every(x=>x.evidence.some(e=>e.bookmaker==="nesine"))).toBe(true);
   expect(lines.every(line=>[0.5,1.5,2.5,3.5].includes(Math.abs(line)))).toBe(true);
  }
 });
 it("models the next-corner ordinal and keeps two-way corner handicaps quarantined",()=>{
  const nextCorner=INITIAL_MARKET_CATALOG.find(x=>x.id==="next-corner-team")!;
  expect(nextCorner.verification).toBe("verified");
  expect(nextCorner.linePolicy).toBe("integer");
  expect(nextCorner.selections.every(x=>x.verification==="verified" && x.evidence.some(e=>e.bookmaker==="nesine"))).toBe(true);
  expect(nextCorner.evidence?.some(e=>e.bookmaker==="nesine" && e.notes?.includes("OutcomeGroups[1][454,773]")===true)).toBe(true);
  for(const id of ["total-corner-handicap","first-half-corner-handicap"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.selections).toEqual([]);
   expect(market.linePolicy).toBeUndefined();
   expect(market.evidence?.some(e=>e.bookmaker==="nesine" && e.notes?.includes("OutcomeGroups[1][798,799]")===true)).toBe(true);
  }
 });
 it("verifies last-goal team outcomes and excludes extra time",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="last-goal-team")!;
  expect(market.verification).toBe("verified");
  expect(market.timeScope).toBe("regulation_90_plus_stoppage");
  expect(market.selections.map(x=>x.id)).toEqual(["1","2","none"]);
  expect(market.selections.every(x=>x.verification==="verified" && x.evidence.length>0)).toBe(true);
  expect(market.evidence?.some(e=>e.sourceUrl.endsWith("iddaa-oyun-kurallari.pdf"))).toBe(true);
  expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
 });
 it("attaches official iddaa rulebook sections 19-22 to goal and clean-sheet markets without promoting them",()=>{
  const ids=["home-first_half-goal-band","home-second_half-goal-band","home-full_time-goal-band","away-first_half-goal-band","away-second_half-goal-band","away-full_time-goal-band","home-first_half-to-score","home-first_half-clean-sheet","home-second_half-to-score","home-second_half-clean-sheet","home-full_time-to-score","away-first_half-to-score","away-first_half-clean-sheet","away-second_half-to-score","away-second_half-clean-sheet","away-full_time-to-score","home-team-concede-half-pattern","away-team-concede-half-pattern","home-half-goals-and-full-time-result","home-half-conceded-and-full-time-result","away-half-goals-and-full-time-result","away-half-conceded-and-full-time-result","home-team-goals-and-match-result","away-team-goals-and-match-result"];
  for(const id of ids){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.verification).toBe("unverified");
   expect(market.selections).toEqual([]);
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
   expect(market.verification).toBe("verified");
   expect(market.selections.every(selection=>selection.verification==="verified" && selection.evidence.some(e=>e.bookmaker==="iddaa"))).toBe(true);
  }
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="match-result-method")?.selections.map(x=>x.id)).toEqual(["home-regular","home-extra-time","home-penalties","away-regular","away-extra-time","away-penalties"]);
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="extra-time-occurs")?.selections.map(x=>x.id)).toEqual(["yes","no"]);
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="extra-time-result")?.selections.map(x=>x.id)).toEqual(["1","X","2"]);
 });

 it("attaches official source evidence to additional market definitions without falsely verifying them",()=>{
  const evidenceByMarket:Record<string,string>={
   
   "most-cards-team":"iddaa-oyun-kurallari.pdf",
   "total-penalties-over-under":"iddaa-oyun-kurallari.pdf",
   
   "added-time-minutes":"iddaa-oyun-kurallari.pdf",
   
   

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
   ["home-team-scores-both-halves","ev-sahibi-her-iki-yarida-da-gol-atar-35341"],
   ["away-team-scores-both-halves","deplasman-her-iki-yarida-da-gol-atar-35342"]
  ] as const;
  for(const [id,urlPart] of cases){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.evidence?.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.includes(urlPart))).toBe(true);
   if(id.endsWith("scores-both-halves")){
    expect(market.verification).toBe("verified");
    expect(market.selections.map(x=>x.id)).toEqual(["yes","no"]);
    expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
   }
  }
 });

 it("models the official four outcomes for which-team-scores and keeps one winning-margin market",()=>{
  const market=INITIAL_MARKET_CATALOG.find(x=>x.id==="which-team-scores")!;
  expect(market).toMatchObject({verification:"verified",timeScope:"regulation_90_plus_stoppage"});
  expect(market.selections.map(x=>x.id)).toEqual(["home-only","away-only","both","none"]);
  expect(market.evidence?.some(e=>e.sourceUrl.endsWith("hangi-takim-gol-atar-247"))).toBe(true);
  expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(true);
  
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
  it("uses official Nesine rules for score, remaining-match, next-goal and event-time markets",()=>{
    for(const id of ["first-half-score","match-score"]){
      const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
      expect(market.verification).toBe("verified");
      expect(market.selections.map(x=>x.id)).toEqual(["score"]);
      expect(market.evidence?.some(e=>e.bookmaker==="nesine" && e.sourceUrl.includes("Iddaa_Oyun_Kurallari.pdf"))).toBe(true);
      expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
    }

const goalTime=INITIAL_MARKET_CATALOG.find(x=>x.id==="goal-time")!;
  expect(goalTime.verification).toBe("verified");
  expect(goalTime.selections).toHaveLength(10);
  expect(hasVerifiedCatalogEvidence(goalTime,"nesine")).toBe(true);
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="next-goal-team")?.evidence?.some(e=>e.sourceUrl.endsWith("siradaki-golu-kim-atar-278"))).toBe(true);
  expect(hasVerifiedCatalogEvidence(INITIAL_MARKET_CATALOG.find(x=>x.id==="next-goal-team")!,"nesine")).toBe(true);
  const remaining=INITIAL_MARKET_CATALOG.find(x=>x.id==="remaining-match-result")!;
  const remainingHalf=INITIAL_MARKET_CATALOG.find(x=>x.id==="remaining-first-half-result")!;
  expect(remainingHalf).toMatchObject({verification:"verified",timeScope:"first_half_plus_stoppage"});
  expect(remainingHalf.selections.map(x=>x.id)).toEqual(["1","X","2"]);
  expect(remainingHalf.evidence?.some(e=>e.sourceUrl.endsWith("ilk-yari-kalanini-kim-kazanir-7446"))).toBe(true);
  expect(hasVerifiedCatalogEvidence(remainingHalf,"iddaa")).toBe(true);
  expect(remaining).toMatchObject({verification:"verified"});
  expect(remaining.selections.map(x=>x.id)).toEqual(["1","X","2"]);
  expect(remaining.evidence?.some(e=>e.sourceUrl.endsWith("macin-kalanini-kim-kazanir-277"))).toBe(true);
  expect(hasVerifiedCatalogEvidence(remaining,"iddaa")).toBe(true);
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="next-goal-team")).toMatchObject({verification:"verified",selections:[{id:"home"},{id:"no-goal"},{id:"away"}]});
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
    const verifiedNesine=["total-card-points-over-under","first-half-card-points-over-under","team-most-card-points","team-goal-kicks","total-goal-kicks","first-half-team-goal-kicks","first-half-total-goal-kicks","team-shots","team-shots-on-target","team-fouls","team-offsides","team-throw-ins","team-possession","team-tackles","team-interceptions","team-successful-dribbles","team-aerial-duels-won","home-team-card-points-over-under","away-team-card-points-over-under","total-throw-ins","remaining-match-result","remaining-first-half-result","total-goalkeeper-saves"];
    for(const id of verifiedNesine){
      const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
      expect(market.verification).toBe("verified");
      expect(market.evidence?.some(e=>e.bookmaker==="nesine")).toBe(true);
      if (["total-card-points-over-under","first-half-card-points-over-under","team-most-card-points","team-fouls","team-successful-dribbles","team-aerial-duels-won","home-team-card-points-over-under","away-team-card-points-over-under"].includes(id)) {
        expect(market.evidence?.some(e=>e.bookmaker==="iddaa")).toBe(false);
      } else {
        expect(market.evidence?.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.startsWith("https://www.iddaa.com/yardim/futbol/"))).toBe(true);
      }
      expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
    }
    for(const id of ["team-goal-kicks","total-goal-kicks","first-half-team-goal-kicks","first-half-total-goal-kicks"]){
      const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
      expect(market).toMatchObject({verification:"verified",thresholdPolicy:"integer_at_least",selections:[]});
      expect(market.evidence?.some(e=>e.sourceUrl.includes("takim-kale-vurusu"))).toBe(true);
      expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
    }
    const indexOnly: string[]=[];
    for(const id of indexOnly){
      const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id);
      expect(market?.verification).toBe("unverified");
      expect(market?.evidence?.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.startsWith("https://www.iddaa.com/yardim/futbol"))).toBe(true);
    }
    const varCount=INITIAL_MARKET_CATALOG.find(x=>x.id==="referee-var-review-count-over-under")!;
    expect(varCount).toMatchObject({verification:"verified",timeScope:"regulation_90_plus_stoppage",linePolicy:"european_half",selectionModel:"over_under_line"});
    expect(varCount.evidence?.some(e=>e.bookmaker==="nesine")).toBe(true);
    expect(hasVerifiedCatalogEvidence(varCount,"nesine")).toBe(true);
    for(const id of ["first-half-shots-over-under","first-half-shots-on-target-over-under","first-half-offsides-over-under","first-half-throw-ins","second-half-throw-ins","first-half-fouls-committed","second-half-fouls-committed","fouls-won","first-half-fouls-won","second-half-fouls-won","first-half-team-possession","second-half-team-possession"]){
      const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id);
      expect(market?.verification).toBe("unverified");
      expect(market?.selections).toEqual([]);
      expect(market?.evidence?.some(e=>e.bookmaker==="iddaa" && (e.notes ?? "").includes("ayrıca"))).toBe(true);
      expect(hasVerifiedCatalogEvidence(market!,"iddaa")).toBe(false);
    }
  });
  it("keeps bookmaker threshold markets dynamic instead of fabricating Alt/Üst selections",()=>{
    const cases=[
      ["team-offsides","team_or_total_threshold","integer_at_least","verified"],
      ["team-fouls","team_or_total_threshold","integer_at_least","verified"],
      ["team-throw-ins","team_or_total_threshold","integer_at_least","verified"],
      ["total-throw-ins","match_threshold","integer_at_least","verified"],
      ["team-tackles","team_or_total_threshold","integer_at_least","verified"],
      ["team-interceptions","team_or_total_threshold","integer_at_least","verified"],
      ["team-successful-dribbles","team_or_total_threshold","integer_at_least","verified"],
      ["team-aerial-duels-won","team_or_total_threshold","integer_at_least","verified"],
      ["team-shots","team_or_total_threshold","integer_at_least","verified"],
      ["team-shots-on-target","team_or_total_threshold","integer_at_least","verified"],
      ["team-goal-kicks","team_or_total_threshold","integer_at_least","verified"],
      ["total-goal-kicks","match_threshold","integer_at_least","verified"],
      ["first-half-team-goal-kicks","team_or_total_threshold","integer_at_least","verified"],
      ["first-half-total-goal-kicks","match_threshold","integer_at_least","verified"],
      ["total-goalkeeper-saves","match_threshold","integer_at_least","verified"],
      ["team-possession","team_threshold","percentage_point","verified"],
      ["total-passes-completed","match_threshold","integer_at_least","unverified"],
      ["team-passes-completed","team_threshold","integer_at_least","unverified"],
    ] as const;
    for(const [id,marketType] of [["team-interceptions","874"],["team-successful-dribbles","888"],["team-aerial-duels-won","889"]] as const){
      const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
      expect(market.verification).toBe("verified");
      expect(market.evidence?.some(e=>e.bookmaker==="nesine" && e.notes?.includes(`OutcomeGroups[1][${marketType}]`)===true)).toBe(true);
      expect(hasVerifiedCatalogEvidence(market,"nesine")).toBe(true);
    }
    const possession=INITIAL_MARKET_CATALOG.find(x=>x.id==="team-possession")!;
    expect(possession.evidence?.some(e=>e.bookmaker==="nesine" && e.notes?.includes("OutcomeGroups[1][809]")===true)).toBe(true);
    expect(hasVerifiedCatalogEvidence(possession,"nesine")).toBe(true);
    const goalkeeperSaves=INITIAL_MARKET_CATALOG.find(x=>x.id==="total-goalkeeper-saves")!;
    expect(goalkeeperSaves.evidence?.some(e=>e.bookmaker==="nesine" && e.notes?.includes("OutcomeGroups[1][803]")===true)).toBe(true);
    expect(hasVerifiedCatalogEvidence(goalkeeperSaves,"nesine")).toBe(true);
    for(const [id,selectionModel,thresholdPolicy,verification] of cases){
      const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
      expect(market).toMatchObject({verification,selectionModel,thresholdPolicy,selections:[]});
    }
  });
it("blocks dynamic threshold markets that carry guessed static selections or omit their threshold policy",()=>{
  const original=INITIAL_MARKET_CATALOG.find(x=>x.id==="team-goal-kicks")!;
  const missingThresholdPolicy=Object.fromEntries(Object.entries(original).filter(([key])=>key!=="thresholdPolicy")) as typeof original;
  const broken=[
   {...original,selections:[{id:"over",labelTr:"Üst",verification:"unverified" as const,evidence:[]}]},
   missingThresholdPolicy,
  ];
  const issues=auditCanonicalMarketCatalog(broken);
  expect(issues.map(x=>x.code)).toContain("dynamic_market_has_static_selections");
  expect(issues.map(x=>x.code)).toContain("dynamic_market_missing_threshold_policy");
 });


 it("distinguishes first-half and second-half settlement clocks",()=>{
  for(const id of ["first-half-goals-over-under","first-half-result-and-btts","first-half-added-time-goal","home-first_half-goal-band","away-first_half-goal-band","home-first_half-to-score","home-first_half-clean-sheet","away-first_half-to-score","away-first_half-clean-sheet","first-half-result","first-half-score-odd-even","first-half-double-chance","first-half-btts","first-half-corners-over-under","first-half-corners-odd-even","first-half-total-cards-over-under","first-half-most-cards-team","first-half-penalties-over-under","first-half-corner-handicap","first-half-offsides-over-under","first-half-shots-over-under","first-half-shots-on-target-over-under","first-half-throw-ins","first-half-fouls-committed","first-half-fouls-won","first-half-passes-attempted","first-half-passes-completed","first-half-passes-failed","first-half-team-possession"]){
   expect(INITIAL_MARKET_CATALOG.find(x=>x.id===id)?.timeScope).toBe(id==="first-half-added-time-goal"?"first_half_added_time_only":"first_half_plus_stoppage");
  }
  for(const id of ["second-half-goals-over-under","second-half-total-cards-over-under","second-half-most-cards-team","second-half-penalties-over-under","second-half-corners-over-under","second-half-most-corners-team","second-half-corner-handicap","home-second_half-goal-band","away-second_half-goal-band","home-second_half-to-score","home-second_half-clean-sheet","away-second_half-to-score","away-second_half-clean-sheet","second-half-result","second-half-double-chance","second-half-btts","second-half-goals-odd-even","second-half-corners-odd-even","second-half-throw-ins","second-half-fouls-committed","second-half-fouls-won","second-half-passes-attempted","second-half-passes-completed","second-half-passes-failed","second-half-team-possession"]){
   expect(INITIAL_MARKET_CATALOG.find(x=>x.id===id)?.timeScope).toBe(id==="second-half-added-time-goal"?"second_half_added_time_only":"second_half_plus_stoppage");
  }
  for(const id of ["home-full_time-goal-band","away-full_time-goal-band","home-full_time-to-score","away-full_time-to-score","home-team-concede-half-pattern","away-team-concede-half-pattern","home-half-goals-and-full-time-result","home-half-conceded-and-full-time-result","away-half-goals-and-full-time-result","away-half-conceded-and-full-time-result","home-team-goals-and-match-result","away-team-goals-and-match-result"]){
   expect(INITIAL_MARKET_CATALOG.find(x=>x.id===id)?.timeScope).toBe("regulation_90_plus_stoppage");
  }
 });
 it("requires an explicit settlement clock for every verified market except kickoff",()=>{
  const missing=INITIAL_MARKET_CATALOG.filter(m=>m.verification==="verified" && m.timeScope===undefined).map(m=>m.id);
  expect(missing).toEqual([]);
  const halfMarkets=INITIAL_MARKET_CATALOG.filter(m=>m.id.startsWith("first-half-") || m.id.startsWith("second-half-"));
  expect(halfMarkets.every(m=>m.timeScope!==undefined)).toBe(true);
 });
 it("assigns regulation, live-remaining, extra-time and shootout scopes explicitly",()=>{
  const regulation=["match-result","double-chance","both-teams-to-score","first-second-half-btts-combination","both-halves-over","both-halves-under","total-goals-over-under","total-goals-range","total-corners-over-under","total-corner-handicap","goal-method","corner-odd-even","total-goals-odd-even","home-team-win-to-nil","away-team-win-to-nil","match-result-and-total-goals","home-team-total-goals-over-under","away-team-total-goals-over-under","match-result-and-btts","most-goals-half","home-team-most-goals-half","away-team-most-goals-half","home-team-wins-both-halves","away-team-wins-both-halves","home-team-wins-a-half","away-team-wins-a-half","penalty-occurs","draw-no-bet","home-team-goals-odd-even","away-team-goals-odd-even","extra-time-occurs"];
  for(const id of regulation)expect(INITIAL_MARKET_CATALOG.find(x=>x.id===id)?.timeScope).toBe("regulation_90_plus_stoppage");
  for(const id of ["next-corner-team","remaining-match-result"])expect(INITIAL_MARKET_CATALOG.find(x=>x.id===id)?.timeScope).toBe("remaining_match_only");
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="extra-time-result")?.timeScope).toBe("extra_time_only");
  for(const id of ["penalty-shootout-occurs","penalty-shootout-winner"])expect(INITIAL_MARKET_CATALOG.find(x=>x.id===id)?.timeScope).toBe("regulation_plus_extra_time_and_shootout");
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="kickoff-team")?.timeScope).toBe("pre_match_only");
 });
 it("pins official operator settlement clocks to the documented match period",()=>{
  const regulation=["team-shots","team-shots-on-target","total-shots-over-under","total-shots-on-target-over-under","home-team-fouls","away-team-fouls","total-fouls","team-offsides","total-offsides-over-under","team-throw-ins","total-throw-ins","team-possession","total-cards-over-under","most-cards-team","total-penalties-over-under","home-team-most-goals-half","winning-margin"];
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
  for(const id of [
   "first-half-offsides-over-under","first-half-shots-over-under",
   "first-half-shots-on-target-over-under","first-half-throw-ins",
   "first-half-fouls-committed","first-half-team-possession"
  ]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market).toMatchObject({verification:"unverified",selectionModel:"over_under_line",linePolicy:"european_half",selections:[]});
   expect(market.thresholdPolicy).toBeUndefined();
   expect(hasVerifiedCatalogEvidence(market,"iddaa")).toBe(false);
  }
 });


 it("keeps player goal-scorer clocks distinct from player-special 120-minute markets",()=>{
  for(const id of ["player-to-score","player-first-goalscorer","player-last-goalscorer"]){
   const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
   expect(market.timeScope).toBe("regulation_90_plus_stoppage");
   expect(market.labelTr).toContain("Kendi Kalesine Gol Hariç");
   const nesineEvidence=market.evidence?.find(e=>e.bookmaker==="nesine");
   expect(nesineEvidence,`${id} Nesine goal-rule evidence`).toBeDefined();
   expect(nesineEvidence?.sourceUrl,`${id} evidence source`).toContain("sc.nesine.com");
   expect(nesineEvidence?.notes,`${id} own-goal rule`).toContain("Kendi kalesine goller");
   expect(nesineEvidence?.notes,`${id} non-participation rule`).toContain("1.00");
  }
  const extraTimePlayerMarkets=["player-scores-both-halves","player-hat-trick","player-to-score-and-team-win","player-header-goal","player-outside-box-goal","player-free-kick-goal","player-to-be-carded","player-to-score-and-carded","player-to-assist","player-to-score-or-assist","player-shots-on-target","player-goalkeeper-saves","player-passes-completed","player-passes","player-tackles","player-shots","player-special-action","player-combo","player-fouls-committed","player-offside","player-right-foot-shot-on-target","player-left-foot-shot-on-target","player-header-shot-on-target","player-shot-on-target-both-halves","player-two-plus-goals","player-assist-to-player-goal","player-commits-and-wins-foul","player-perfect-hat-trick-shots","player-perfect-hat-trick-shots-on-target","player-score-and-correct-match-score","player-right-foot-goal","player-left-foot-goal","player-scores-after-missing-penalty","either-player-assists","either-player-scores","either-player-carded","player-to-score-or-carded","player-to-be-sent-off","player-man-of-the-match","player-wins-penalty","player-substituted-off","player-outside-box-shot-on-target","player-shots-and-goals-combo","player-shots-shots-on-target-goals-combo","player-shots-on-target-and-goals-combo","player-shots-on-target-and-team-win-combo","player-goals-and-team-win-combo","player-goals-team-win-and-match-over-combo"];
  for(const id of extraTimePlayerMarkets){
   expect(INITIAL_MARKET_CATALOG.find(x=>x.id===id)?.timeScope).toBe("regulation_plus_extra_time");
  }
  const saves=INITIAL_MARKET_CATALOG.find(x=>x.id==="player-goalkeeper-saves")!;
  expect(saves.evidence?.some(e=>e.bookmaker==="nesine" && e.sourceUrl.includes("Iddaa_Oyun_Kurallari.pdf") && (e.notes ?? "").includes("Madde 55") && (e.notes ?? "").includes("kurtarış"))).toBe(true);
 });
  it("catalogs player markets separately without fabricating live player selections",()=>{
    const ids=[
      "player-to-score","player-first-goalscorer","player-last-goalscorer","player-scores-both-halves",
      "player-hat-trick","player-to-score-and-team-win","player-header-goal","player-outside-box-goal",
      "player-free-kick-goal","player-to-be-carded","player-to-score-and-carded","player-to-assist",
      "player-to-score-or-assist","player-shots-on-target","player-goalkeeper-saves","player-passes-completed","player-passes","player-tackles","player-shots","player-fouls-won",
      "player-special-action","player-combo","player-fouls-committed","player-offside","player-right-foot-shot-on-target","player-left-foot-shot-on-target","player-header-shot-on-target","player-shot-on-target-both-halves","player-two-plus-goals","player-assist-to-player-goal","player-commits-and-wins-foul","player-perfect-hat-trick-shots","player-perfect-hat-trick-shots-on-target","player-score-and-correct-match-score","player-right-foot-goal","player-left-foot-goal","player-scores-after-missing-penalty","goalkeepers-face-penalty","either-player-assists","player-man-of-the-match","player-wins-penalty","player-substituted-off","player-outside-box-shot-on-target","player-shots-and-goals-combo","player-shots-shots-on-target-goals-combo","player-shots-on-target-and-goals-combo","player-shots-on-target-and-team-win-combo","player-goals-and-team-win-combo","player-goals-team-win-and-match-over-combo"
    ];
    const numericPlayerMarkets=new Set(["player-to-assist","player-shots","player-shots-on-target","player-goalkeeper-saves","player-passes-completed","player-passes","player-tackles","player-fouls-committed","player-fouls-won","player-offside","player-to-be-carded"]);
    const verifiedNesinePlayerMarkets=new Set(["player-to-score","player-first-goalscorer","player-last-goalscorer","player-to-assist","player-shots-on-target","player-goalkeeper-saves","player-passes-completed","player-tackles","player-shots","player-fouls-committed","player-offside","player-fouls-won","player-two-plus-goals","either-player-assists","player-outside-box-goal","player-free-kick-goal","player-to-score-and-team-win","player-to-score-or-assist","player-hat-trick","player-scores-both-halves","player-header-goal","player-to-be-carded","player-combo","either-player-scores","either-player-carded","player-to-score-or-carded","player-to-be-sent-off"]);
    const matchLevelPlayerMarkets=new Set(["goalkeepers-face-penalty"]);
    for(const id of ids){
      const market=INITIAL_MARKET_CATALOG.find(x=>x.id===id)!;
      expect(market).toBeDefined();
      expect(market.family).toBe("player_stats");
      expect(market.selectionModel).toBe(matchLevelPlayerMarkets.has(id)?"match_yes_no":numericPlayerMarkets.has(id)?"player_threshold":"player_selection");
      expect(market.selectionTemplates?.map(x=>x.id)).toEqual(matchLevelPlayerMarkets.has(id)?["yes","no"]:["player"]);
      if(numericPlayerMarkets.has(id)) expect(market.thresholdPolicy).toBe("integer_at_least");
      else expect(market.thresholdPolicy).toBeUndefined();
      expect(market.verification).toBe(verifiedNesinePlayerMarkets.has(id)?"verified":"unverified");
      expect(market.selections).toEqual([]);
      if(verifiedNesinePlayerMarkets.has(id)){
        expect(market.evidence?.some(e=>e.bookmaker==="nesine")).toBe(true);
        expect(market.selectionTemplates?.every(x=>x.verification==="verified" && x.evidence.some(e=>e.bookmaker==="nesine"))).toBe(true);
      }else{
        expect(market.evidence?.some(e=>e.bookmaker==="iddaa")).toBe(true);
      }
    }
    const playerPasses=INITIAL_MARKET_CATALOG.find(x=>x.id==="player-passes-completed")!;
    const playerPassesTotal=INITIAL_MARKET_CATALOG.find(x=>x.id==="player-passes")!;
    const playerTackles=INITIAL_MARKET_CATALOG.find(x=>x.id==="player-tackles")!;
    const playerFoulsCommitted=INITIAL_MARKET_CATALOG.find(x=>x.id==="player-fouls-committed")!;
    const playerFoulsWon=INITIAL_MARKET_CATALOG.find(x=>x.id==="player-fouls-won")!;
    const playerOffside=INITIAL_MARKET_CATALOG.find(x=>x.id==="player-offside")!;
    expect(playerPasses.labelTr).toContain("Orta, Kale Vuruşu ve Taç Hariç");
    expect(playerPassesTotal.labelTr).toContain("Başarılı + Başarısız");
    expect(playerTackles.labelTr).toContain("Pas Arası Hariç");
    expect(playerFoulsCommitted.selectionModel).toBe("player_threshold");
    expect(playerFoulsWon.selectionModel).toBe("player_threshold");
    expect(playerOffside.selectionModel).toBe("player_threshold");
    expect(playerPasses.evidence?.some(e=>(e.notes ?? "").includes("orta, kale vuruşu ve taç atışı") && (e.notes ?? "").includes("pas arası sayılmaz"))).toBe(true);
    expect(playerFoulsCommitted.evidence?.some(e=>(e.notes ?? "").includes("serbest vuruş veya penaltıyla sonuçlanan") && (e.notes ?? "").includes("ofsayt faul değildir"))).toBe(true);
    expect(playerOffside.evidence?.some(e=>(e.notes ?? "").includes("en aktif pozisyona dahil olan oyuncu"))).toBe(true);
    expect(INITIAL_MARKET_CATALOG.filter(x=>x.family==="player_stats").length).toBeGreaterThanOrEqual(ids.length);
  });
it("enforces bulletin-supplied European goal lines and keeps unsupported goal variants closed",()=>{
  const production=createProductionBettingMappingRegistry();
  for(const line of [1.5,2.5,3.5]){
   const label=line.toString().replace(".",",");
   expect(production.resolve("nesine",`${label} Gol Alt/Üst`,`${label} Üst`,line)).toMatchObject({status:"matched",marketId:"total-goals-over-under",selectionId:"over",line});
  }
  expect(production.resolve("nesine","1,5 Gol Alt/Üst","1,5 Üst",1.75)).toMatchObject({status:"unknown"});
  expect(production.resolve("nesine","İki Yarı da 1,5 Üst","Evet",1.5)).toMatchObject({status:"matched",marketId:"both-halves-over",selectionId:"yes"});
  expect(production.resolve("nesine","İki Yarı da 1,5 Üst","Hayır",1.5)).toMatchObject({status:"matched",marketId:"both-halves-over",selectionId:"no"});
  expect(production.resolve("nesine","İki Yarı da 1,5 Alt","Evet",1.5)).toMatchObject({status:"matched",marketId:"both-halves-under",selectionId:"yes"});
  expect(production.resolve("nesine","İki Yarı da 1,5 Alt","Hayır",1.5)).toMatchObject({status:"matched",marketId:"both-halves-under",selectionId:"no"});
  expect(production.resolve("nesine","İki Yarı da 1,5 Üst","Evet")).toMatchObject({status:"matched",marketId:"both-halves-over",selectionId:"yes",firstHalfLine:1.5,secondHalfLine:1.5});
  expect(production.resolve("nesine","İki Yarı da 1,5 Üst","Evet",1.75)).toMatchObject({status:"unknown"});
  // Numeric feed IDs are not accepted directly; only official dictionary labels are mapped.
  for (const market of ["İki Yarı da 1,5 Alt","İki Yarı da 1,5 Üst"]) {
   for (const rawCode of ["1","2","0/2"]) expect(production.resolve("nesine",market,rawCode,1.5)).toMatchObject({status:"unknown"});
  }
  // No exact Nesine source label has been established for the second-half total-goals line.
  expect(production.resolve("nesine","2.Y 1,5 Gol Alt/Üst","2.Y 1,5 Üst",1.5)).toMatchObject({status:"unknown"});
 });
 it("rejects goal lines above the supported 3.5 European ceiling while preserving 3.5",()=>{
  const production=createProductionBettingMappingRegistry();
  expect(production.resolve("nesine","Maç Sonucu ve 3,5 Alt/Üst","MS1 & 3,5 Alt",3.5)).toMatchObject({status:"matched",marketId:"match-result-and-total-goals",line:3.5});
  expect(production.resolve("nesine","Maç Sonucu ve 4,5 Alt/Üst","MS1 & 4,5 Alt",4.5)).toMatchObject({status:"unknown"});
 });

  it("models match-level player events with explicit yes/no templates, not player names", () => {
    for (const id of ["three-substitutions-same-time", "halftime-substitution", "any-player-two-plus-assists", "goalkeepers-face-penalty"]) {
      const market = INITIAL_MARKET_CATALOG.find(item => item.id === id)!;
      expect(market.selectionModel).toBe("match_yes_no");
      expect(market.selectionTemplates?.map(item => item.id)).toEqual(["yes", "no"]);
      expect(market.selections).toEqual([]);
      expect(market.verification).toBe("unverified");
    }
  });

});