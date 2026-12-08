import {describe,expect,it} from "vitest";
import {getMarketUiCategory,INITIAL_MARKET_CATALOG,MARKET_UI_CATEGORY_LABELS} from "../src/domain/bets/index.js";

describe("market UI categories",()=>{
 it("assigns every canonical market to a supported category",()=>{
  const allowed=new Set(["general","new","side","over_under","goals","corners_cards","score","player_special","team"]);
  for(const market of INITIAL_MARKET_CATALOG) expect(allowed.has(getMarketUiCategory(market))).toBe(true);
 });
 it.each([
  ["match-result","side"],
  ["total-goals-over-under","over_under"],
  ["home-team-first-half-goals-over-under","over_under"],
  ["away-team-first-half-goals-over-under","over_under"],
  ["home-full_time-goals-over-under","over_under"],
  ["away-full_time-goals-over-under","over_under"],
  ["first-half-result-and-btts","goals"],
  ["goal-time","goals"],
  ["corner-time","corners_cards"],
  ["card-time","corners_cards"],
  ["corner-odd-even","corners_cards"],
  ["match-score","score"],
  ["team-shots","team"],
  ["home-team-goals-odd-even","team"],
  ["var-check","general"]
 ] as const)("routes %s to %s", (id,expected)=>{
  const market=INITIAL_MARKET_CATALOG.find(item=>item.id===id)!;
  expect(getMarketUiCategory(market)).toBe(expected);
 });
 it("preserves the nine Turkish market tab labels",()=>{
  expect(Object.values(MARKET_UI_CATEGORY_LABELS)).toEqual(["Genel","Yeni","Taraf","Alt Üst","Goller","Korner/Kart","Skor","Oyuncu/Özel","Takım"]);
 });
 it("uses the New tab only when the source explicitly marks a market as new",()=>{
  const market=INITIAL_MARKET_CATALOG.find(item=>item.id==="match-result")!;
  expect(getMarketUiCategory(market)).toBe("side");
  expect(getMarketUiCategory(market,true)).toBe("new");
 });
});


describe("player market category",()=>{
 it("routes player performance markets to Oyuncu/Özel",()=>{
  expect(getMarketUiCategory({id:"player-shots",family:"player_stats"})).toBe("player_special");
  expect(MARKET_UI_CATEGORY_LABELS.player_special).toBe("Oyuncu/Özel");
 });
});
