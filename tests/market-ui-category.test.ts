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
  ["first-half-result-and-btts","goals"],
  ["corner-odd-even","corners_cards"],
  ["match-score","score"],
  ["player-shots-over-under","player_special"],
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
