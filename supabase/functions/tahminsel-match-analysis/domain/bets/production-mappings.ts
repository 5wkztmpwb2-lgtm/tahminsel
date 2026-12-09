import { INITIAL_MARKET_CATALOG } from "./catalog.ts";
import { BettingMappingRegistry } from "./mapping-registry.ts";
import { buildMarketMappingReadiness } from "./mapping-readiness.ts";
import type { Bookmaker, SourceMarketLabel } from "./types.ts";

/**
 * Production-only mappings promoted from the 2026-12-07 live Nesine football
 * bulletin capture and official football rulebook. Only exact raw labels
 * observed in the official feed and backed by Nesine settlement evidence are
 * included. Test fixtures are never imported here.
 *
 * Live reference set: 485 exact source mappings across 81 canonical markets.
 * Only source labels with verified canonical meaning enter this registry; Nesine card-points markets use a separate 1/2-point contract and never merge with total-card counts.
 * Nesine two-way corner handicaps use a separate home/away contract and signed 0.5/1.5/2.5/3.5 lines; they are never routed through three-way 1/X/2 handicap markets.
 * Goal-kick thresholds are separately mapped for team, match-total, and first-half variants; team and total labels never share a conflicting template.
 * The mapping gate still requires verified bookmaker-specific catalog and
 * outcome evidence; unsupported markets and unobserved labels remain closed.
 * Goller readiness tests require every source-backed canonical outcome to map.
 * CI also emits per-category readiness gaps so unobserved options stay hidden.
 * Runtime resolution remains exact-label and line-specific; no fuzzy fallback is used.
 */
const nesineLiveFeedEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: "https://www.nesine.com/iddaa/futbol",
  checkedAt: "2026-12-07T01:39:07Z",
  notes: "Exact raw market and selection labels captured from the official live Nesine football bulletin and resolved with its official outcome-group filters; no BSD or Supabase data was used for this mapping capture."
}];

const nesineRulesEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: "https://sc.nesine.com/10911828458/www/docs/Iddaa_Oyun_Kurallari.pdf",
  checkedAt: "2026-12-07T01:44:00Z",
  notes: "Official Nesine football rules: first-half total goals; three-way handicap result supports whole-number and decimal handicap lines, with the adjusted score deciding 1/X/2; total cards with yellow=1 and red/double-yellow red=2; total corners by match/half with unused corners excluded and repeated corners counted once; most-corners team and tie settlement."
}];

const nesineOfficialBothHalvesBttsPageEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: "https://www.nesine.com/iddaa/futbol",
  checkedAt: "2026-12-08T01:51:27.196Z",
  sourceVersion: "CCAll.min.js build 10982625400",
  notes: "Official Nesine CCAll.min.js OutcomeGroups[1][801]: 1. Yarı / 2. Yarı Karşılıklı Gol; ID 1=Hayır/Hayır, 2=Evet/Hayır, 3=Evet/Evet, 4=Hayır/Evet. Four outcomes are ordered first half / second half."
}];
const nesineOfficialBothHalvesGoalsOutcomeEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: "https://www.nesine.com/iddaa/futbol",
  checkedAt: "2026-12-08T01:29:57Z",
  notes: "Official Nesine CCAll.min.js OutcomeGroups[1] entries 528 and 529 define the exact both-halves Alt/Üst market titles and map provider outcome ID 1 to Evet and ID 2 to Hayır. The live bulletin exposes the corresponding exact labels İki Yarı da 1,5 Alt and İki Yarı da 1,5 Üst."
}];

const nesineOfficialOutcomeGroupEvidence = {
  bookmaker: "nesine" as const,
  sourceUrl: "https://www.nesine.com/iddaa/futbol",
  checkedAt: "2026-12-08T01:51:27.196Z",
  sourceVersion: "CCAll.min.js + BetListConstants.min.js build 10982625400",
  notes: "Official Nesine football market dictionary capture: exact OutcomeGroups[1] titles and Value IDs were extracted from the CCAll and BetListConstants bundles linked by the official football bulletin page."
};
const nesineOfficialTeamAdvanceOutcomeEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: "https://www.nesine.com/iddaa/futbol",
  checkedAt: "2026-12-08T04:18:34.289Z",
  sourceVersion: "CCAll.min.js build 10982625400",
  notes: "Official Nesine CCAll MarketTypeInfo[461]/[462]: Turu Kim Geçer?; ID 1=1 (home side), ID 2=2 (away side). The official game plan Article 46 defines qualification through the relevant elimination/play-off tie."
}];
const nesineSecondHalfGoalsOutcomeEvidence = [{...nesineOfficialOutcomeGroupEvidence,notes:"Official Nesine CCAll OutcomeGroups[1][280-283]: second-half goal Alt/Üst titles for 0.5, 1.5, 2.5 and the {{handicap}} dynamic line; ID 1=Alt, ID 2=Üst."}];
const nesineGoalMethodOutcomeEvidence = [{...nesineOfficialOutcomeGroupEvidence,notes:"Official Nesine CCAll OutcomeGroups[1][451]: {{handicap}}. Gol Nasıl Atılır?; ID 1=Şut, 2=Kafa, 3=K.K., 4=Penaltı, 5=Frikik, 6=Olmaz. Official MarketTypeInfo describes the normal-time next-goal method; handicap is a positive goal ordinal."}];
const nesineLastGoalTeamOutcomeEvidence = [{...nesineOfficialOutcomeGroupEvidence,notes:"Official Nesine CCAll OutcomeGroups[1][293]: Son Golü Hangi Takım Atar?; ID 1=1, ID 2=Olmaz, ID 3=2."}];
const nesineNextGoalTeamOutcomeEvidence = [{...nesineOfficialOutcomeGroupEvidence,notes:"Official Nesine CCAll OutcomeGroups[1][95]: Sıradaki Gol ({{handicap}}.Gol); ID 1=Ev., ID 2=Olmaz, ID 3=Dep. Official MarketTypeInfo confirms next-goal team semantics; handicap is a positive goal ordinal."}];
const nesineExtraTimeGoalsOutcomeEvidence = [{...nesineOfficialOutcomeGroupEvidence,notes:"Official Nesine CCAll OutcomeGroups[1][210,211,259]: extra-time goals Alt/Üst titles for 0.5, 1.5 and the {{handicap}} dynamic line; ID 1=Alt, ID 2=Üst. MarketTypeInfo describes extra-time-only goals."}];
const nesineFirstHalfCornersOddEvenOutcomeEvidence = [{...nesineOfficialOutcomeGroupEvidence,notes:"Official Nesine CCAll OutcomeGroups[1][300]: 1. Yarı Korner Tek/Çift; ID 1=Tek, ID 2=Çift."}];

const nesineOfficialTeamMostGoalsHalfEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: "https://www.nesine.com/iddaa/futbol",
  checkedAt: "2026-12-08T04:20:49.678Z",
  sourceVersion: "CCAll.min.js build 10982625400",
  notes: "Official Nesine bulletin exposes Ev Sahibi Hangi Yarıda Daha Çok Gol Atar? and Deplasman Hangi Yarıda Daha Çok Gol Atar? with selections 1., Eşit, 2.; MarketTypeInfo[586]/[587] identify the home-team and away-team market types respectively."
}];

const nesineOfficialPenaltyPageEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: "https://www.nesine.com/iddaa/futbol",
  checkedAt: "2026-12-08T04:18:34.289Z",
  sourceVersion: "CCAll.min.js build 10982625400",
  notes: "Official Nesine CCAll MarketTypeInfo[593]: Penaltı Olur Mu?; ID 1=Evet, ID 2=Hayır. Official game plan Article 36 defines the settlement period and unused-penalty exclusion."
}];

function nesineMapping(
  rawMarketName: string,
  rawSelectionName: string,
  marketId: string,
  selectionId: string,
  line?: number,
  extraEvidence: SourceMarketLabel["evidence"] = [],
  threshold?: number,
): SourceMarketLabel {
  return {
    bookmaker: "nesine",
    rawMarketName,
    rawSelectionName,
    marketId,
    selectionId,
    verification: "verified",
    evidence: [...nesineLiveFeedEvidence, ...nesineRulesEvidence, ...extraEvidence],
    ...(line !== undefined ? { line } : {}),
    ...(threshold !== undefined ? { threshold } : {}),
  };
}

const nesineOfficialCornerHandicapEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: "https://www.nesine.com/iddaa/futbol",
  checkedAt: "2026-12-08T04:41:55.240Z",
  sourceVersion: "CCAll.min.js build 10982625400",
  notes: "MarketTypeInfo[798]=Football_KornerHandikapSOV and [799]=Football_1YariKornerHandikapSOV. Official bulletin market records carry the signed home-side SOV line and exact outcome IDs 1=home, 2=away."
}];
const nesineOfficialGoalKickEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: "https://www.nesine.com/iddaa/futbol",
  checkedAt: "2026-12-08T04:53:33.733Z",
  sourceVersion: "CCAll.min.js build 10982625400 + official live bulletin",
  notes: "MarketTypeInfo[871] identifies Takım Kale Vuruşu. Exact source outcomes include team threshold, match total threshold, first-half team threshold and first-half total threshold."
}];
const nesineOfficialCardPointsEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: "https://www.nesine.com/iddaa/futbol",
  checkedAt: "2026-12-08T04:53:33.733Z",
  sourceVersion: "CCAll.min.js and BetListConstants.min.js build 10982625400",
  notes: "Official market dictionary identifies total card-points Alt/Üst (301), first-half card-points Alt/Üst (800), and team-most card-points (603). Official description: yellow=1 point; direct red or second-yellow red=2 points; the second yellow causing red is not counted separately. Team-most outcomes are home/equal/away."
}];
const nesineOfficialSpecialMarketEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: "https://www.nesine.com/iddaa/futbol",
  checkedAt: "2026-12-08T04:37:24.499Z",
  sourceVersion: "CCAll.min.js build 10982625400 + official live bulletin",
  notes: "MarketTypeInfo[716] identifies Karşılaşma Özel Bahisleri. The official selection labels explicitly expose goal-in-time-window and corner-in-time-window propositions, including a two-or-more-corners threshold; interval endpoints are parsed from the exact HH:MM-HH:MM label."
}];

const nesineOfficialComboEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: "https://www.nesine.com/iddaa/futbol",
  checkedAt: "2026-12-08T04:53:33.733Z",
  sourceVersion: "CCAll.min.js build 10982625400",
  notes: "MarketTypeInfo[885] identifies Karşılaşma Kombo Bahisleri. Every live selection is parsed as a conjunction of two or three integer at-least conditions over goals, corners, cards, shots, shots on target, goal kicks, throw-ins, and fouls."
}];

const nesineOfficialFirstHalfMatchScoreEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: "https://www.nesine.com/iddaa/futbol",
  checkedAt: "2026-12-08T04:37:24.499Z",
  sourceVersion: "CCAll.min.js build 10982625400 + official live bulletin",
  notes: "MarketTypeInfo[571] identifies İlk Yarı / Maç Skoru; the official bulletin exposes all 46 source selections. Exact score pairs use home:away order; 4+ denotes at least four total goals in that period."
}];
const nesineFirstHalfMatchScoreLabels = [
  "0:0 / 0:0",
  "0:0 / 0:1",
  "0:0 / 0:2",
  "0:0 / 0:3",
  "0:0 / 1:0",
  "0:0 / 1:1",
  "0:0 / 1:2",
  "0:0 / 2:0",
  "0:0 / 2:1",
  "0:0 / 3:0",
  "0:0 / 4+",
  "1:0 / 1:0",
  "1:0 / 1:1",
  "1:0 / 1:2",
  "1:0 / 2:0",
  "1:0 / 2:1",
  "1:0 / 3:0",
  "1:0 / 4+",
  "0:1 / 0:1",
  "0:1 / 0:2",
  "0:1 / 0:3",
  "0:1 / 1:1",
  "0:1 / 1:2",
  "0:1 / 2:1",
  "0:1 / 4+",
  "2:0 / 2:0",
  "2:0 / 2:1",
  "2:0 / 3:0",
  "2:0 / 4+",
  "1:1 / 1:1",
  "1:1 / 1:2",
  "1:1 / 2:1",
  "1:1 / 4+",
  "0:2 / 0:2",
  "0:2 / 0:3",
  "0:2 / 1:2",
  "0:2 / 4+",
  "3:0 / 3:0",
  "3:0 / 4+",
  "2:1 / 2:1",
  "2:1 / 4+",
  "1:2 / 1:2",
  "1:2 / 4+",
  "0:3 / 0:3",
  "0:3 / 4+",
  "4+ / 4+",
] as const;
const scorePairPart = (score: string): string => score === "4+" ? "4-plus" : score.replace(":", "-");
const scorePairSelectionId = (label: string): string => {
  const [halfTime, fullTime] = label.split(" / ");
  return `ht-${scorePairPart(halfTime!)}-ft-${scorePairPart(fullTime!)}`;
};
const nesineFirstHalfMatchScoreMappings = nesineFirstHalfMatchScoreLabels.map(label =>
  nesineMapping("İlk Yarı / Maç Skoru", label, "first-half-match-score", scorePairSelectionId(label), undefined, nesineOfficialFirstHalfMatchScoreEvidence)
);

function nesineBothHalvesMapping(
  rawMarketName: string,
  rawSelectionName: string,
  marketId: string,
  selectionId: string,
  line: number,
  extraEvidence: SourceMarketLabel["evidence"] = [],
): SourceMarketLabel {
  return {
    ...nesineMapping(rawMarketName, rawSelectionName, marketId, selectionId, undefined, extraEvidence),
    firstHalfLine: line,
    secondHalfLine: line,
  };
}

export const PRODUCTION_SOURCE_MARKET_MAPPINGS: readonly SourceMarketLabel[] = [
  // Match result
  nesineMapping("Maç Sonucu", "MS 1", "match-result", "1"),
  nesineMapping("Maç Sonucu", "MS X", "match-result", "X"),
  nesineMapping("Maç Sonucu", "MS 2", "match-result", "2"),

  // Double chance
  nesineMapping("Çifte Şans", "ÇŞ 1-X", "double-chance", "1x"),
  nesineMapping("Çifte Şans", "ÇŞ 1-2", "double-chance", "12"),
  nesineMapping("Çifte Şans", "ÇŞ X-2", "double-chance", "x2"),

  // Both teams to score: both the compact feed labels and the visible Var/Yok labels.
  nesineMapping("Karşılıklı Gol", "KG Var", "both-teams-to-score", "yes"),
  nesineMapping("Karşılıklı Gol", "KG Yok", "both-teams-to-score", "no"),
  nesineMapping("Karşılıklı Gol", "Var", "both-teams-to-score", "yes"),
  nesineMapping("Karşılıklı Gol", "Yok", "both-teams-to-score", "no"),
  nesineMapping("1. Yarı Karşılıklı Gol", "Var", "first-half-btts", "yes"),
  nesineMapping("1. Yarı Karşılıklı Gol", "Yok", "first-half-btts", "no"),
  nesineMapping("2. Yarı Karşılıklı Gol", "Var", "second-half-btts", "yes"),
  nesineMapping("2. Yarı Karşılıklı Gol", "Yok", "second-half-btts", "no"),

  // First-half / second-half BTTS combination.
  nesineMapping("1. Yarı / 2. Yarı Karşılıklı Gol", "Evet/Evet", "first-second-half-btts-combination", "yes-yes", undefined, nesineOfficialBothHalvesBttsPageEvidence),
  nesineMapping("1. Yarı / 2. Yarı Karşılıklı Gol", "Evet/Hayır", "first-second-half-btts-combination", "yes-no", undefined, nesineOfficialBothHalvesBttsPageEvidence),
  nesineMapping("1. Yarı / 2. Yarı Karşılıklı Gol", "Hayır/Evet", "first-second-half-btts-combination", "no-yes", undefined, nesineOfficialBothHalvesBttsPageEvidence),
  nesineMapping("1. Yarı / 2. Yarı Karşılıklı Gol", "Hayır/Hayır", "first-second-half-btts-combination", "no-no", undefined, nesineOfficialBothHalvesBttsPageEvidence),

  // Both halves over/under: exact provider IDs are resolved by Nesine's official OutcomeGroups dictionary.
  nesineBothHalvesMapping("İki Yarı da 1,5 Alt", "Evet", "both-halves-under", "yes", 1.5, nesineOfficialBothHalvesGoalsOutcomeEvidence),
  nesineBothHalvesMapping("İki Yarı da 1,5 Alt", "Hayır", "both-halves-under", "no", 1.5, nesineOfficialBothHalvesGoalsOutcomeEvidence),
  nesineBothHalvesMapping("İki Yarı da 1,5 Üst", "Evet", "both-halves-over", "yes", 1.5, nesineOfficialBothHalvesGoalsOutcomeEvidence),
  nesineBothHalvesMapping("İki Yarı da 1,5 Üst", "Hayır", "both-halves-over", "no", 1.5, nesineOfficialBothHalvesGoalsOutcomeEvidence),

  // Each team to score in both halves.
  nesineMapping("Ev Sahibi İki Yarıda da Gol", "Atar", "home-team-scores-both-halves", "yes"),
  nesineMapping("Ev Sahibi İki Yarıda da Gol", "Atamaz", "home-team-scores-both-halves", "no"),
  nesineMapping("Deplasman İki Yarıda da Gol", "Atar", "away-team-scores-both-halves", "yes"),
  nesineMapping("Deplasman İki Yarıda da Gol", "Atamaz", "away-team-scores-both-halves", "no"),

  // First-half result plus first-half BTTS.
  nesineMapping("İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 1 & Var", "first-half-result-and-btts", "1-yes"),
  nesineMapping("İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y X & Var", "first-half-result-and-btts", "X-yes"),
  nesineMapping("İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 2 & Var", "first-half-result-and-btts", "2-yes"),
  nesineMapping("İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 1 & Yok", "first-half-result-and-btts", "1-no"),
  nesineMapping("İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y X & Yok", "first-half-result-and-btts", "X-no"),
  nesineMapping("İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 2 & Yok", "first-half-result-and-btts", "2-no"),

  // Full-time result plus BTTS.
  nesineMapping("Maç Sonucu ve Karşılıklı Gol", "MS1 & Var", "match-result-and-btts", "1-yes"),
  nesineMapping("Maç Sonucu ve Karşılıklı Gol", "MSX & Var", "match-result-and-btts", "X-yes"),
  nesineMapping("Maç Sonucu ve Karşılıklı Gol", "MS2 & Var", "match-result-and-btts", "2-yes"),
  nesineMapping("Maç Sonucu ve Karşılıklı Gol", "MS1 & Yok", "match-result-and-btts", "1-no"),
  nesineMapping("Maç Sonucu ve Karşılıklı Gol", "MSX & Yok", "match-result-and-btts", "X-no"),
  nesineMapping("Maç Sonucu ve Karşılıklı Gol", "MS2 & Yok", "match-result-and-btts", "2-no"),

  // Full-time result plus total-goals line: only the observed European half-goal lines.
  nesineMapping("Maç Sonucu ve 1,5 Alt/Üst", "MS1 & Alt", "match-result-and-total-goals", "1-under", 1.5),
  nesineMapping("Maç Sonucu ve 1,5 Alt/Üst", "MSX & Alt", "match-result-and-total-goals", "X-under", 1.5),
  nesineMapping("Maç Sonucu ve 1,5 Alt/Üst", "MS2 & Alt", "match-result-and-total-goals", "2-under", 1.5),
  nesineMapping("Maç Sonucu ve 1,5 Alt/Üst", "MS1 & Üst", "match-result-and-total-goals", "1-over", 1.5),
  nesineMapping("Maç Sonucu ve 1,5 Alt/Üst", "MSX & Üst", "match-result-and-total-goals", "X-over", 1.5),
  nesineMapping("Maç Sonucu ve 1,5 Alt/Üst", "MS2 & Üst", "match-result-and-total-goals", "2-over", 1.5),
  nesineMapping("Maç Sonucu ve 2,5 Alt/Üst", "MS1 & Alt", "match-result-and-total-goals", "1-under", 2.5),
  nesineMapping("Maç Sonucu ve 2,5 Alt/Üst", "MSX & Alt", "match-result-and-total-goals", "X-under", 2.5),
  nesineMapping("Maç Sonucu ve 2,5 Alt/Üst", "MS2 & Alt", "match-result-and-total-goals", "2-under", 2.5),
  nesineMapping("Maç Sonucu ve 2,5 Alt/Üst", "MS1 & Üst", "match-result-and-total-goals", "1-over", 2.5),
  nesineMapping("Maç Sonucu ve 2,5 Alt/Üst", "MSX & Üst", "match-result-and-total-goals", "X-over", 2.5),
  nesineMapping("Maç Sonucu ve 2,5 Alt/Üst", "MS2 & Üst", "match-result-and-total-goals", "2-over", 2.5),
  nesineMapping("Maç Sonucu ve 3,5 Alt/Üst", "MS1 & 3,5 Alt", "match-result-and-total-goals", "1-under", 3.5),
  nesineMapping("Maç Sonucu ve 3,5 Alt/Üst", "MSX & 3,5 Alt", "match-result-and-total-goals", "X-under", 3.5),
  nesineMapping("Maç Sonucu ve 3,5 Alt/Üst", "MS2 & 3,5 Alt", "match-result-and-total-goals", "2-under", 3.5),
  nesineMapping("Maç Sonucu ve 3,5 Alt/Üst", "MS1 & 3,5 Üst", "match-result-and-total-goals", "1-over", 3.5),
  nesineMapping("Maç Sonucu ve 3,5 Alt/Üst", "MSX & 3,5 Üst", "match-result-and-total-goals", "X-over", 3.5),
  nesineMapping("Maç Sonucu ve 3,5 Alt/Üst", "MS2 & 3,5 Üst", "match-result-and-total-goals", "2-over", 3.5),

  // First-goal market's full visible Nesine label.
  nesineMapping("İlk Golü Hangi Takım Atar?", "1", "first-goal-team", "1"),
  nesineMapping("İlk Golü Hangi Takım Atar?", "Olmaz", "first-goal-team", "none"),
  nesineMapping("İlk Golü Hangi Takım Atar?", "2", "first-goal-team", "2"),

  // First-half and second-half results
  nesineMapping("1. Yarı Sonucu", "1.Y 1", "first-half-result", "1"),
  nesineMapping("1. Yarı Sonucu", "1.Y X", "first-half-result", "X"),
  nesineMapping("1. Yarı Sonucu", "1.Y 2", "first-half-result", "2"),
  nesineMapping("2. Yarı Sonucu", "2.Y 1", "second-half-result", "1"),
  nesineMapping("2. Yarı Sonucu", "2.Y X", "second-half-result", "X"),
  nesineMapping("2. Yarı Sonucu", "2.Y 2", "second-half-result", "2"),

  // First-half / full-time result: X is the feed's draw alias.
  nesineMapping("İlk Yarı/Maç Sonucu", "1/1", "half-time-full-time", "1-1"),
  nesineMapping("İlk Yarı/Maç Sonucu", "1/X", "half-time-full-time", "1-X"),
  nesineMapping("İlk Yarı/Maç Sonucu", "1/2", "half-time-full-time", "1-2"),
  nesineMapping("İlk Yarı/Maç Sonucu", "X/1", "half-time-full-time", "X-1"),
  nesineMapping("İlk Yarı/Maç Sonucu", "X/X", "half-time-full-time", "X-X"),
  nesineMapping("İlk Yarı/Maç Sonucu", "X/2", "half-time-full-time", "X-2"),
  nesineMapping("İlk Yarı/Maç Sonucu", "2/1", "half-time-full-time", "2-1"),
  nesineMapping("İlk Yarı/Maç Sonucu", "2/X", "half-time-full-time", "2-X"),
  nesineMapping("İlk Yarı/Maç Sonucu", "2/2", "half-time-full-time", "2-2"),

  // European total-goal lines observed in the live bulletin.
  nesineMapping("1,5 Gol Alt/Üst", "1,5 Alt", "total-goals-over-under", "under", 1.5),
  nesineMapping("1,5 Gol Alt/Üst", "1,5 Üst", "total-goals-over-under", "over", 1.5),
  nesineMapping("2,5 Gol Alt/Üst", "2,5 Alt", "total-goals-over-under", "under", 2.5),
  nesineMapping("2,5 Gol Alt/Üst", "2,5 Üst", "total-goals-over-under", "over", 2.5),
  nesineMapping("3,5 Gol Alt/Üst", "3,5 Alt", "total-goals-over-under", "under", 3.5),
  nesineMapping("3,5 Gol Alt/Üst", "3,5 Üst", "total-goals-over-under", "over", 3.5),

  // Total goals range
  nesineMapping("Toplam Gol Aralığı", "0-1", "total-goals-range", "0-1"),
  nesineMapping("Toplam Gol Aralığı", "2-3", "total-goals-range", "2-3"),
  nesineMapping("Toplam Gol Aralığı", "4-5", "total-goals-range", "4-5"),
  nesineMapping("Toplam Gol Aralığı", "6+", "total-goals-range", "6-plus"),

  // Total goals odd/even
  nesineMapping("Tek/Çift", "Tek", "total-goals-odd-even", "odd"),
  nesineMapping("Tek/Çift", "Çift", "total-goals-odd-even", "even"),

  // First goal and half with most goals
  nesineMapping("İlk Gol", "1", "first-goal-team", "1"),
  nesineMapping("İlk Gol", "Olmaz", "first-goal-team", "none"),
  nesineMapping("İlk Gol", "2", "first-goal-team", "2"),
  nesineMapping("En Çok Gol Olacak Yarı", "1.Y", "most-goals-half", "first_half"),
  nesineMapping("En Çok Gol Olacak Yarı", "Eşit", "most-goals-half", "equal"),
  nesineMapping("En Çok Gol Olacak Yarı", "2.Y", "most-goals-half", "second_half"),
  // Team-specific half with the most goals: exact Nesine labels and outcomes from the official bulletin.
  nesineMapping("Ev Sahibi Hangi Yarıda Daha Çok Gol Atar?", "1.", "home-team-most-goals-half", "first_half", undefined, nesineOfficialTeamMostGoalsHalfEvidence),
  nesineMapping("Ev Sahibi Hangi Yarıda Daha Çok Gol Atar?", "Eşit", "home-team-most-goals-half", "equal", undefined, nesineOfficialTeamMostGoalsHalfEvidence),
  nesineMapping("Ev Sahibi Hangi Yarıda Daha Çok Gol Atar?", "2.", "home-team-most-goals-half", "second_half", undefined, nesineOfficialTeamMostGoalsHalfEvidence),
  nesineMapping("Deplasman Hangi Yarıda Daha Çok Gol Atar?", "1.", "away-team-most-goals-half", "first_half", undefined, nesineOfficialTeamMostGoalsHalfEvidence),
  nesineMapping("Deplasman Hangi Yarıda Daha Çok Gol Atar?", "Eşit", "away-team-most-goals-half", "equal", undefined, nesineOfficialTeamMostGoalsHalfEvidence),
  nesineMapping("Deplasman Hangi Yarıda Daha Çok Gol Atar?", "2.", "away-team-most-goals-half", "second_half", undefined, nesineOfficialTeamMostGoalsHalfEvidence),

  // First-half total goals, verified against the official first-half rule.
  nesineMapping("1.Y 0,5 Alt / Üst", "Alt", "first-half-goals-over-under", "under", 0.5, [nesineOfficialOutcomeGroupEvidence]),
  nesineMapping("1.Y 0,5 Alt / Üst", "Üst", "first-half-goals-over-under", "over", 0.5, [nesineOfficialOutcomeGroupEvidence]),
  nesineMapping("1. Yarı 1,5 Gol Alt/Üst", "1.Y 1,5 Alt", "first-half-goals-over-under", "under", 1.5),
  nesineMapping("1. Yarı 1,5 Gol Alt/Üst", "1.Y 1,5 Üst", "first-half-goals-over-under", "over", 1.5),

  // Total corners: only observed European half-lines are promoted.
  nesineMapping("Korner Alt/Üst", "Alt", "total-corners-over-under", "under", 7.5),
  nesineMapping("Korner Alt/Üst", "Üst", "total-corners-over-under", "over", 7.5),
  nesineMapping("Korner Alt/Üst", "Alt", "total-corners-over-under", "under", 8.5),
  nesineMapping("Korner Alt/Üst", "Üst", "total-corners-over-under", "over", 8.5),
  nesineMapping("Korner Alt/Üst", "Alt", "total-corners-over-under", "under", 9.5),
  nesineMapping("Korner Alt/Üst", "Üst", "total-corners-over-under", "over", 9.5),
  nesineMapping("Korner Alt/Üst", "Alt", "total-corners-over-under", "under", 10.5),
  nesineMapping("Korner Alt/Üst", "Üst", "total-corners-over-under", "over", 10.5),
  nesineMapping("Korner Alt/Üst", "Alt", "total-corners-over-under", "under", 11.5),
  nesineMapping("Korner Alt/Üst", "Üst", "total-corners-over-under", "over", 11.5),
  nesineMapping("Korner Alt/Üst", "Alt", "total-corners-over-under", "under", 12.5),
  nesineMapping("Korner Alt/Üst", "Üst", "total-corners-over-under", "over", 12.5),

  // First-half total corners.
  // Exact live-bulletin line captured by the read-only Nesine audit.
  nesineMapping("1. Yarı Korner Alt/Üst", "Alt", "first-half-corners-over-under", "under", 6.5),
  nesineMapping("1. Yarı Korner Alt/Üst", "Üst", "first-half-corners-over-under", "over", 6.5),
  nesineMapping("1. Yarı Korner Alt/Üst", "Alt", "first-half-corners-over-under", "under", 3.5),
  nesineMapping("1. Yarı Korner Alt/Üst", "Üst", "first-half-corners-over-under", "over", 3.5),
  nesineMapping("1. Yarı Korner Alt/Üst", "Alt", "first-half-corners-over-under", "under", 4.5),
  nesineMapping("1. Yarı Korner Alt/Üst", "Üst", "first-half-corners-over-under", "over", 4.5),
  nesineMapping("1. Yarı Korner Alt/Üst", "Alt", "first-half-corners-over-under", "under", 5.5),
  nesineMapping("1. Yarı Korner Alt/Üst", "Üst", "first-half-corners-over-under", "over", 5.5),

  // Exact live-bulletin line captured by the read-only Nesine audit.
  nesineMapping("Korner Alt/Üst", "Alt", "total-corners-over-under", "under", 6.5),
  nesineMapping("Korner Alt/Üst", "Üst", "total-corners-over-under", "over", 6.5),

  // Most corners: the official rules define ties as a draw.
  nesineMapping("En Çok Korner", "Ev.", "most-corners-team", "1"),
  nesineMapping("En Çok Korner", "X", "most-corners-team", "X"),
  nesineMapping("En Çok Korner", "Dep.", "most-corners-team", "2"),
  nesineMapping("1. Yarı En Çok Korner", "Ev.", "first-half-most-corners-team", "1"),
  nesineMapping("1. Yarı En Çok Korner", "X", "first-half-most-corners-team", "X"),
  nesineMapping("1. Yarı En Çok Korner", "Dep.", "first-half-most-corners-team", "2"),
  nesineMapping("İlk Korner", "1", "first-corner-team", "1"),
  nesineMapping("İlk Korner", "Olmaz", "first-corner-team", "none"),
  nesineMapping("İlk Korner", "2", "first-corner-team", "2"),

  // Card-points market intentionally has no production mapping: the available rulebook evidence defines card COUNT (yellow=1, red=2), not a separate points formula or settlement contract. Keep this market blocked until its own Nesine scoring rule and exact bulletin outcomes are verified.

  // Additional official Nesine dictionary markets
  ...[
    ["2.Yarı 0,5 Gol Alt/Üst","Alt","under",0.5],["2.Yarı 0,5 Gol Alt/Üst","Üst","over",0.5],
    ["2.Yarı 1,5 Gol Alt/Üst","Alt","under",1.5],["2.Yarı 1,5 Gol Alt/Üst","Üst","over",1.5],
    ["2.Yarı 2,5 Gol Alt/Üst","Alt","under",2.5],["2.Yarı 2,5 Gol Alt/Üst","Üst","over",2.5],
  ].map(([market,selection,outcome,line])=>nesineMapping(market as string,selection as string,"second-half-goals-over-under",outcome as string,Number(line),nesineSecondHalfGoalsOutcomeEvidence)),
  nesineMapping("2. Yarı {{handicap}} Alt/Üst","Alt","second-half-goals-over-under","under",undefined,nesineSecondHalfGoalsOutcomeEvidence),
  nesineMapping("2. Yarı {{handicap}} Alt/Üst","Üst","second-half-goals-over-under","over",undefined,nesineSecondHalfGoalsOutcomeEvidence),
  nesineMapping("{{handicap}}. Gol Nasıl Atılır?","Şut","goal-method","shot",undefined,nesineGoalMethodOutcomeEvidence),
  nesineMapping("{{handicap}}. Gol Nasıl Atılır?","Kafa","goal-method","header",undefined,nesineGoalMethodOutcomeEvidence),
  nesineMapping("{{handicap}}. Gol Nasıl Atılır?","K.K.","goal-method","own-goal",undefined,nesineGoalMethodOutcomeEvidence),
  nesineMapping("{{handicap}}. Gol Nasıl Atılır?","Penaltı","goal-method","penalty",undefined,nesineGoalMethodOutcomeEvidence),
  nesineMapping("{{handicap}}. Gol Nasıl Atılır?","Frikik","goal-method","free-kick",undefined,nesineGoalMethodOutcomeEvidence),
  nesineMapping("{{handicap}}. Gol Nasıl Atılır?","Olmaz","goal-method","none",undefined,nesineGoalMethodOutcomeEvidence),
  nesineMapping("Son Golü Hangi Takım Atar?","1","last-goal-team","1",undefined,nesineLastGoalTeamOutcomeEvidence),
  nesineMapping("Son Golü Hangi Takım Atar?","Olmaz","last-goal-team","none",undefined,nesineLastGoalTeamOutcomeEvidence),
  nesineMapping("Son Golü Hangi Takım Atar?","2","last-goal-team","2",undefined,nesineLastGoalTeamOutcomeEvidence),
  nesineMapping("Sıradaki Gol ({{handicap}}.Gol)","Ev.","next-goal-team","home",undefined,nesineNextGoalTeamOutcomeEvidence),
  nesineMapping("Sıradaki Gol ({{handicap}}.Gol)","Olmaz","next-goal-team","no-goal",undefined,nesineNextGoalTeamOutcomeEvidence),
  nesineMapping("Sıradaki Gol ({{handicap}}.Gol)","Dep.","next-goal-team","away",undefined,nesineNextGoalTeamOutcomeEvidence),
  ...[
    ["Uzt. 0,5 Gol Alt/Üst","Alt","under",0.5],["Uzt. 0,5 Gol Alt/Üst","Üst","over",0.5],
    ["Uzt. 1,5 Gol Alt/Üst","Alt","under",1.5],["Uzt. 1,5 Gol Alt/Üst","Üst","over",1.5],
  ].map(([market,selection,outcome,line])=>nesineMapping(market as string,selection as string,"extra-time-goals-over-under",outcome as string,Number(line),nesineExtraTimeGoalsOutcomeEvidence)),
  nesineMapping("Uzt. {{handicap}} Alt/Üst","Alt","extra-time-goals-over-under","under",undefined,nesineExtraTimeGoalsOutcomeEvidence),
  nesineMapping("Uzt. {{handicap}} Alt/Üst","Üst","extra-time-goals-over-under","over",undefined,nesineExtraTimeGoalsOutcomeEvidence),
  nesineMapping("1. Yarı Korner Tek/Çift","Tek","first-half-corners-odd-even","odd",undefined,nesineFirstHalfCornersOddEvenOutcomeEvidence),
  nesineMapping("1. Yarı Korner Tek/Çift","Çift","first-half-corners-odd-even","even",undefined,nesineFirstHalfCornersOddEvenOutcomeEvidence),
  // Both-halves Alt/Üst is mapped above from official OutcomeGroups IDs 528/529; only the line remains bulletin-driven, never hard-coded.

  // Home and away team total goals: the rulebook explicitly covers both sides.
  nesineMapping("Ev Sahibi 0,5 Gol Alt/Üst", "Alt", "home-team-total-goals-over-under", "under", 0.5),
  nesineMapping("Ev Sahibi 0,5 Gol Alt/Üst", "Üst", "home-team-total-goals-over-under", "over", 0.5),
  nesineMapping("Ev Sahibi 1,5 Gol Alt/Üst", "Alt", "home-team-total-goals-over-under", "under", 1.5),
  nesineMapping("Ev Sahibi 1,5 Gol Alt/Üst", "Üst", "home-team-total-goals-over-under", "over", 1.5),
  nesineMapping("Ev Sahibi 2,5 Gol Alt/Üst", "Alt", "home-team-total-goals-over-under", "under", 2.5),
  nesineMapping("Ev Sahibi 2,5 Gol Alt/Üst", "Üst", "home-team-total-goals-over-under", "over", 2.5),
  nesineMapping("Deplasman 0,5 Gol Alt/Üst", "Alt", "away-team-total-goals-over-under", "under", 0.5),
  nesineMapping("Deplasman 0,5 Gol Alt/Üst", "Üst", "away-team-total-goals-over-under", "over", 0.5),
  nesineMapping("Deplasman 1,5 Gol Alt/Üst", "Alt", "away-team-total-goals-over-under", "under", 1.5),
  nesineMapping("Deplasman 1,5 Gol Alt/Üst", "Üst", "away-team-total-goals-over-under", "over", 1.5),
  nesineMapping("Deplasman 2,5 Gol Alt/Üst", "Alt", "away-team-total-goals-over-under", "under", 2.5),
  nesineMapping("Deplasman 2,5 Gol Alt/Üst", "Üst", "away-team-total-goals-over-under", "over", 2.5),

  // Time-window special markets: retain the exact published interval and threshold.
  nesineMapping("Karşılaşma Özel Bahisleri", "{{time_window}} Dakika Aralığında Gol Olur", "goal-in-time-window", "at-least", undefined, nesineOfficialSpecialMarketEvidence, 1),
  nesineMapping("Karşılaşma Özel Bahisleri", "{{time_window}} Dk. Ara. Korner Kullanılır", "corner-in-time-window", "at-least", undefined, nesineOfficialSpecialMarketEvidence, 1),
  nesineMapping("Karşılaşma Özel Bahisleri", "{{time_window}} Dk. Ara. {{threshold}}+Korner Kullanılır", "corner-in-time-window", "at-least", undefined, nesineOfficialSpecialMarketEvidence),

  // Higher European half-point card-points lines published in the live Nesine bulletin.
  nesineMapping("Kart Puanı Alt/Üst", "Alt", "total-card-points-over-under", "under", 4.5, nesineOfficialCardPointsEvidence),
  nesineMapping("Kart Puanı Alt/Üst", "Üst", "total-card-points-over-under", "over", 4.5, nesineOfficialCardPointsEvidence),
  nesineMapping("Kart Puanı Alt/Üst", "Alt", "total-card-points-over-under", "under", 5.5, nesineOfficialCardPointsEvidence),
  nesineMapping("Kart Puanı Alt/Üst", "Üst", "total-card-points-over-under", "over", 5.5, nesineOfficialCardPointsEvidence),
  nesineMapping("Kart Puanı Alt/Üst", "Alt", "total-card-points-over-under", "under", 6.5, nesineOfficialCardPointsEvidence),
  nesineMapping("Kart Puanı Alt/Üst", "Üst", "total-card-points-over-under", "over", 6.5, nesineOfficialCardPointsEvidence),

  // Dynamic team labels strip Turkish possessive suffixes before team identity matching.
  nesineMapping("Karşılaşma Özel Bahisleri", "Herhangi Bir Takım {{threshold}}+ Gol Atar", "any-team-goals-threshold", "at-least", undefined, nesineOfficialSpecialMarketEvidence),
  nesineMapping("Karşılaşma Özel Bahisleri", "Top Direkten Döner", "woodwork-count-threshold", "at-least", undefined, nesineOfficialSpecialMarketEvidence, 1),
  nesineMapping("Karşılaşma Özel Bahisleri", "Top En Az {{threshold}} Kez Direkten Döner", "woodwork-count-threshold", "at-least", undefined, nesineOfficialSpecialMarketEvidence),
  nesineMapping("Karşılaşma Özel Bahisleri", "{{team}}Topu Direkten Döner", "team-woodwork-count-threshold", "at-least", undefined, nesineOfficialSpecialMarketEvidence, 1),
  nesineMapping("Karşılaşma Özel Bahisleri", "Yedek Kulübesine Kırmızı Kart Çıkar", "bench-red-card-occurs", "yes", undefined, nesineOfficialSpecialMarketEvidence),
  nesineMapping("Karşılaşma Özel Bahisleri", "Yedek Kulübesine Sarı Kart Çıkar", "bench-yellow-card-occurs", "yes", undefined, nesineOfficialSpecialMarketEvidence),

  // Score- and corner-event special markets with direct official settlement evidence.
  nesineMapping("Karşılaşma Özel Bahisleri", "Herhangi Bir Takım Geriden Gelip Kazanır", "comeback-win", "yes", undefined, nesineOfficialSpecialMarketEvidence),
  nesineMapping("Karşılaşma Özel Bahisleri", "Herhangi Bir Yarı Berabere Biter", "any-half-draw", "yes", undefined, nesineOfficialSpecialMarketEvidence),
  nesineMapping("Karşılaşma Özel Bahisleri", "İki Takım da En Az {{threshold}} Gol Atar", "both-teams-goals-threshold", "at-least", undefined, nesineOfficialSpecialMarketEvidence),
  nesineMapping("Karşılaşma Özel Bahisleri", "İki Takım da En Az {{threshold}} Korner Kullanır", "both-teams-corners-threshold", "at-least", undefined, nesineOfficialSpecialMarketEvidence),
  nesineMapping("Karşılaşma Özel Bahisleri", "İki Takım da Her Yarı {{threshold}}+ Korner Kullanır", "both-teams-corners-each-half-threshold", "at-least", undefined, nesineOfficialSpecialMarketEvidence),
  nesineMapping("Karşılaşma Özel Bahisleri", "İki Takım da Her Yarı Korner Kullanır", "both-teams-corners-each-half-threshold", "at-least", undefined, nesineOfficialSpecialMarketEvidence, 1),

  // Binary special markets whose exact Nesine labels and outcomes are present in the official outcome-group dictionary.
  nesineMapping("Ev Sahibi Gol Yemez", "Evet", "home-full_time-clean-sheet", "yes"),
  nesineMapping("Ev Sahibi Gol Yemez", "Hayır", "home-full_time-clean-sheet", "no"),
  nesineMapping("Deplasman Gol Yemez", "Evet", "away-full_time-clean-sheet", "yes"),
  nesineMapping("Deplasman Gol Yemez", "Hayır", "away-full_time-clean-sheet", "no"),
  nesineMapping("Kırmızı Kart", "Var", "red-card-occurs", "yes"),
  nesineMapping("Kırmızı Kart", "Yok", "red-card-occurs", "no"),
  nesineMapping("Penaltı Olur Mu?", "Evet", "penalty-occurs", "yes", undefined, nesineOfficialPenaltyPageEvidence),
  nesineMapping("Penaltı Olur Mu?", "Hayır", "penalty-occurs", "no", undefined, nesineOfficialPenaltyPageEvidence),

  // European three-way handicap result; all observed lines are whole numbers.
  nesineMapping("Handikaplı Maç Sonucu", "1", "handicap-match-result", "1", -1),
  nesineMapping("Handikaplı Maç Sonucu", "X", "handicap-match-result", "X", -1),
  nesineMapping("Handikaplı Maç Sonucu", "2", "handicap-match-result", "2", -1),
  nesineMapping("Handikaplı Maç Sonucu", "1", "handicap-match-result", "1", -2),
  nesineMapping("Handikaplı Maç Sonucu", "X", "handicap-match-result", "X", -2),
  nesineMapping("Handikaplı Maç Sonucu", "2", "handicap-match-result", "2", -2),
  nesineMapping("Handikaplı Maç Sonucu", "1", "handicap-match-result", "1", -3),
  nesineMapping("Handikaplı Maç Sonucu", "X", "handicap-match-result", "X", -3),
  nesineMapping("Handikaplı Maç Sonucu", "2", "handicap-match-result", "2", -3),
  nesineMapping("Handikaplı Maç Sonucu", "1", "handicap-match-result", "1", 1),
  nesineMapping("Handikaplı Maç Sonucu", "X", "handicap-match-result", "X", 1),
  nesineMapping("Handikaplı Maç Sonucu", "2", "handicap-match-result", "2", 1),
  nesineMapping("Handikaplı Maç Sonucu", "1", "handicap-match-result", "1", 2),
  nesineMapping("Handikaplı Maç Sonucu", "X", "handicap-match-result", "X", 2),
  nesineMapping("Handikaplı Maç Sonucu", "2", "handicap-match-result", "2", 2),
  // Additional exact integer handicap lines observed in the live Nesine bulletin.
  nesineMapping("Handikaplı Maç Sonucu", "1", "handicap-match-result", "1", -5),
  nesineMapping("Handikaplı Maç Sonucu", "X", "handicap-match-result", "X", -5),
  nesineMapping("Handikaplı Maç Sonucu", "2", "handicap-match-result", "2", -5),
  nesineMapping("Handikaplı Maç Sonucu", "1", "handicap-match-result", "1", -4),
  nesineMapping("Handikaplı Maç Sonucu", "X", "handicap-match-result", "X", -4),
  nesineMapping("Handikaplı Maç Sonucu", "2", "handicap-match-result", "2", -4),
  nesineMapping("Handikaplı Maç Sonucu", "1", "handicap-match-result", "1", 3),
  nesineMapping("Handikaplı Maç Sonucu", "X", "handicap-match-result", "X", 3),
  nesineMapping("Handikaplı Maç Sonucu", "2", "handicap-match-result", "2", 3),

  // Taraf: exact Nesine labels for the three previously unmapped markets.
  nesineMapping("Hangi Takım Tur Atlar", "Ev Sahibi Takım", "which-team-advances", "home"),
  nesineMapping("Hangi Takım Tur Atlar", "Deplasman Takım", "which-team-advances", "away"),
  nesineMapping("Hangi Takım Tur Atlar?", "Ev Sahibi Takım", "which-team-advances", "home"),
  nesineMapping("Hangi Takım Tur Atlar?", "Deplasman Takım", "which-team-advances", "away"),
  nesineMapping("Turu Kim Geçer?", "1", "which-team-advances", "home", undefined, nesineOfficialTeamAdvanceOutcomeEvidence),
  nesineMapping("Turu Kim Geçer?", "2", "which-team-advances", "away", undefined, nesineOfficialTeamAdvanceOutcomeEvidence),
  nesineMapping("1. Yarı Çifte Şans", "1.Y 1-X", "first-half-double-chance", "1x"),
  nesineMapping("1. Yarı Çifte Şans", "1.Y 1-2", "first-half-double-chance", "12"),
  nesineMapping("1. Yarı Çifte Şans", "1.Y X-2", "first-half-double-chance", "x2"),
  nesineMapping("İlk Yarı Çifte Şans", "1 veya 0", "first-half-double-chance", "1x"),
  nesineMapping("İlk Yarı Çifte Şans", "0 veya 2", "first-half-double-chance", "x2"),
  nesineMapping("İlk Yarı Çifte Şans", "1 veya 2", "first-half-double-chance", "12"),
  nesineMapping("İkinci Yarı Çifte Şans", "1 veya 0", "second-half-double-chance", "1x"),
  nesineMapping("İkinci Yarı Çifte Şans", "0 veya 2", "second-half-double-chance", "x2"),
  nesineMapping("İkinci Yarı Çifte Şans", "1 veya 2", "second-half-double-chance", "12"),
  nesineMapping("Beraberlikte İade", "Ev Sahibi", "draw-no-bet", "1"),
  nesineMapping("Beraberlikte İade", "Deplasman", "draw-no-bet", "2"),

  // Taraf: source-backed selections for the five markets whose Nesine meaning evidence was incomplete.
  nesineMapping("Hangi Takım Kaç Farkla Kazanır?", "Ev. 3+", "winning-margin", "home-3-plus"),
  nesineMapping("Hangi Takım Kaç Farkla Kazanır?", "Ev. 2", "winning-margin", "home-2"),
  nesineMapping("Hangi Takım Kaç Farkla Kazanır?", "Ev. 1", "winning-margin", "home-1"),
  nesineMapping("Hangi Takım Kaç Farkla Kazanır?", "0", "winning-margin", "X"),
  nesineMapping("Hangi Takım Kaç Farkla Kazanır?", "Dep. 1", "winning-margin", "away-1"),
  nesineMapping("Hangi Takım Kaç Farkla Kazanır?", "Dep. 2", "winning-margin", "away-2"),
  nesineMapping("Hangi Takım Kaç Farkla Kazanır?", "Dep. 3+", "winning-margin", "away-3-plus"),
  nesineMapping("Maç Sonucuna Nasıl Ulaşılır", "Ev Sahibi Normal Sürede", "match-result-method", "home-regular"),
  nesineMapping("Maç Sonucuna Nasıl Ulaşılır", "Ev Sahibi Uzatmalarda", "match-result-method", "home-extra-time"),
  nesineMapping("Maç Sonucuna Nasıl Ulaşılır", "Ev Sahibi Penaltılarla", "match-result-method", "home-penalties"),
  nesineMapping("Maç Sonucuna Nasıl Ulaşılır", "Deplasman Normal Sürede", "match-result-method", "away-regular"),
  nesineMapping("Maç Sonucuna Nasıl Ulaşılır", "Deplasman Uzatmalarda", "match-result-method", "away-extra-time"),
  nesineMapping("Maç Sonucuna Nasıl Ulaşılır", "Deplasman Penaltılarla", "match-result-method", "away-penalties"),
  nesineMapping("Uzatma Devrelerinin Sonucu", "1", "extra-time-result", "1"),
  nesineMapping("Uzatma Devrelerinin Sonucu", "0", "extra-time-result", "X"),
  nesineMapping("Uzatma Devrelerinin Sonucu", "X", "extra-time-result", "X"),
  nesineMapping("Uzatma Devrelerinin Sonucu", "2", "extra-time-result", "2"),
  nesineMapping("Seri Penaltı Atışlarını Hangi Takım Kazanır", "Ev Sahibi", "penalty-shootout-winner", "home"),
  nesineMapping("Seri Penaltı Atışlarını Hangi Takım Kazanır", "Deplasman", "penalty-shootout-winner", "away"),

  // Draw aliases: Nesine may expose the draw as either 0 or X.
  nesineMapping("Maç Sonucu", "1", "match-result", "1"),
  nesineMapping("Maç Sonucu", "X", "match-result", "X"),
  nesineMapping("Maç Sonucu", "0", "match-result", "X"),
  nesineMapping("1. Yarı Sonucu", "1.Y 0", "first-half-result", "X"),
  nesineMapping("1. Yarı Sonucu", "0", "first-half-result", "X"),
  nesineMapping("İlk Yarı Sonucu", "1", "first-half-result", "1"),
  nesineMapping("İlk Yarı Sonucu", "0", "first-half-result", "X"),
  nesineMapping("İlk Yarı Sonucu", "X", "first-half-result", "X"),
  nesineMapping("İlk Yarı Sonucu", "2", "first-half-result", "2"),
  nesineMapping("2. Yarı Sonucu", "2.Y 0", "second-half-result", "X"),
  nesineMapping("Çifte Şans", "1-0", "double-chance", "1x"),
  nesineMapping("Çifte Şans", "0-2", "double-chance", "x2"),
  nesineMapping("İlk Yarı / Maç Sonucu", "1/0", "half-time-full-time", "1-X"),
  nesineMapping("İlk Yarı / Maç Sonucu", "0/1", "half-time-full-time", "X-1"),
  nesineMapping("İlk Yarı / Maç Sonucu", "0/0", "half-time-full-time", "X-X"),
  nesineMapping("İlk Yarı / Maç Sonucu", "0/2", "half-time-full-time", "X-2"),
  nesineMapping("İlk Yarı / Maç Sonucu", "2/0", "half-time-full-time", "2-X"),

  // Additional exact Nesine aliases for handicap and half-time/full-time draw labels.
  nesineMapping("Handikaplı Maç Sonucu", "HMS 0", "handicap-match-result", "X", -1),
  nesineMapping("Handikaplı Maç Sonucu", "HMS 0", "handicap-match-result", "X", -2),
  nesineMapping("Handikaplı Maç Sonucu", "HMS 0", "handicap-match-result", "X", -3),
  nesineMapping("Handikaplı Maç Sonucu", "HMS 0", "handicap-match-result", "X", 1),
  nesineMapping("Handikaplı Maç Sonucu", "HMS 0", "handicap-match-result", "X", 2),
  nesineMapping("İlk Yarı/Maç Sonucu", "1/0", "half-time-full-time", "1-X"),
  nesineMapping("İlk Yarı/Maç Sonucu", "0/1", "half-time-full-time", "X-1"),
  nesineMapping("İlk Yarı/Maç Sonucu", "0/0", "half-time-full-time", "X-X"),
  nesineMapping("İlk Yarı/Maç Sonucu", "0/2", "half-time-full-time", "X-2"),
  nesineMapping("İlk Yarı/Maç Sonucu", "2/0", "half-time-full-time", "2-X"),

  // The official Nesine category label is published without a trailing question mark.
  nesineMapping("Hangi Takım Kaç Farkla Kazanır", "Ev. 3+", "winning-margin", "home-3-plus"),
  nesineMapping("Hangi Takım Kaç Farkla Kazanır", "Ev. 2", "winning-margin", "home-2"),
  nesineMapping("Hangi Takım Kaç Farkla Kazanır", "Ev. 1", "winning-margin", "home-1"),
  nesineMapping("Hangi Takım Kaç Farkla Kazanır", "0", "winning-margin", "X"),
  nesineMapping("Hangi Takım Kaç Farkla Kazanır", "Dep. 1", "winning-margin", "away-1"),
  nesineMapping("Hangi Takım Kaç Farkla Kazanır", "Dep. 2", "winning-margin", "away-2"),
  nesineMapping("Hangi Takım Kaç Farkla Kazanır", "Dep. 3+", "winning-margin", "away-3-plus"),

  // Team tab: exact labels present in the official live Nesine football bulletin.
  nesineMapping("Ev Sahibi Her İki Yarıyı da Kazanır", "Evet", "home-team-wins-both-halves", "yes"),
  nesineMapping("Ev Sahibi Her İki Yarıyı da Kazanır", "Hayır", "home-team-wins-both-halves", "no"),
  nesineMapping("Deplasman Her İki Yarıyı da Kazanır", "Evet", "away-team-wins-both-halves", "yes"),
  nesineMapping("Deplasman Her İki Yarıyı da Kazanır", "Hayır", "away-team-wins-both-halves", "no"),
  nesineMapping("Ev Sahibi Herhangi Bir Yarıyı Kazanır", "Evet", "home-team-wins-a-half", "yes"),
  nesineMapping("Ev Sahibi Herhangi Bir Yarıyı Kazanır", "Hayır", "home-team-wins-a-half", "no"),
  nesineMapping("Deplasman Herhangi Bir Yarıyı Kazanır", "Evet", "away-team-wins-a-half", "yes"),
  nesineMapping("Deplasman Herhangi Bir Yarıyı Kazanır", "Hayır", "away-team-wins-a-half", "no"),

  // Exact Nesine bulletin range and odd/even labels.
  nesineMapping("Toplam Korner Aralığı", "0-8", "total-corners-range", "0-8"),
  nesineMapping("Toplam Korner Aralığı", "9-11", "total-corners-range", "9-11"),
  nesineMapping("Toplam Korner Aralığı", "12+", "total-corners-range", "12-plus"),
  nesineMapping("1. Yarı Korner Aralığı", "0-4", "first-half-corners-range", "0-4"),
  nesineMapping("1. Yarı Korner Aralığı", "5-6", "first-half-corners-range", "5-6"),
  nesineMapping("1. Yarı Korner Aralığı", "7+", "first-half-corners-range", "7-plus"),
  nesineMapping("Korner Tek/Çift", "Tek", "corner-odd-even", "odd"),
  nesineMapping("Korner Tek/Çift", "Çift", "corner-odd-even", "even"),
  nesineMapping("1. Yarı Tek/Çift", "Tek", "first-half-score-odd-even", "odd"),
  nesineMapping("1. Yarı Tek/Çift", "Çift", "first-half-score-odd-even", "even"),

  // Exact official Nesine composite goal markets and their visible selections.
  nesineMapping("1.Y Sonucu ve 1.Y 1,5 Alt/Üst", "1.Y 1 & Alt", "first-half-result-and-total-goals", "1-under", 1.5),
  nesineMapping("1.Y Sonucu ve 1.Y 1,5 Alt/Üst", "1.Y X & Alt", "first-half-result-and-total-goals", "X-under", 1.5),
  nesineMapping("1.Y Sonucu ve 1.Y 1,5 Alt/Üst", "1.Y 2 & Alt", "first-half-result-and-total-goals", "2-under", 1.5),
  nesineMapping("1.Y Sonucu ve 1.Y 1,5 Alt/Üst", "1.Y 1 & Üst", "first-half-result-and-total-goals", "1-over", 1.5),
  nesineMapping("1.Y Sonucu ve 1.Y 1,5 Alt/Üst", "1.Y X & Üst", "first-half-result-and-total-goals", "X-over", 1.5),
  nesineMapping("1.Y Sonucu ve 1.Y 1,5 Alt/Üst", "1.Y 2 & Üst", "first-half-result-and-total-goals", "2-over", 1.5),
  nesineMapping("2,5 Alt/Üst ve Karşılıklı Gol", "Alt & Var", "total-goals-over-under-and-btts", "under-yes", 2.5),
  nesineMapping("2,5 Alt/Üst ve Karşılıklı Gol", "Üst & Var", "total-goals-over-under-and-btts", "over-yes", 2.5),
  nesineMapping("2,5 Alt/Üst ve Karşılıklı Gol", "Alt & Yok", "total-goals-over-under-and-btts", "under-no", 2.5),
  nesineMapping("2,5 Alt/Üst ve Karşılıklı Gol", "Üst & Yok", "total-goals-over-under-and-btts", "over-no", 2.5),

  // Exact 2026-12-08 bulletin labels. The official feed uses compact BultenValue
  // selections (1/X/2, 1-X/1-2/X-2, Alt/Üst), not the longer coupon labels
  // used by the earlier capture. Keep these as exact aliases only.
  nesineMapping("Maç Sonucu", "2", "match-result", "2"),
  nesineMapping("Çifte Şans", "1-X", "double-chance", "1x"),
  nesineMapping("Çifte Şans", "1-2", "double-chance", "12"),
  nesineMapping("Çifte Şans", "X-2", "double-chance", "x2"),
  nesineMapping("1. Yarı Sonucu", "1", "first-half-result", "1"),
  nesineMapping("1. Yarı Sonucu", "X", "first-half-result", "X"),
  nesineMapping("1. Yarı Sonucu", "2", "first-half-result", "2"),
  nesineMapping("2. Yarı Sonucu", "1", "second-half-result", "1"),
  nesineMapping("2. Yarı Sonucu", "X", "second-half-result", "X"),
  nesineMapping("2. Yarı Sonucu", "2", "second-half-result", "2"),
  nesineMapping("1. Yarı Çifte Şans", "1-X", "first-half-double-chance", "1x"),
  nesineMapping("1. Yarı Çifte Şans", "1-2", "first-half-double-chance", "12"),
  nesineMapping("1. Yarı Çifte Şans", "X-2", "first-half-double-chance", "x2"),
  nesineMapping("1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 1 & Var", "first-half-result-and-btts", "1-yes"),
  nesineMapping("1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 1 & Yok", "first-half-result-and-btts", "1-no"),
  nesineMapping("1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y X & Var", "first-half-result-and-btts", "X-yes"),
  nesineMapping("1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y X & Yok", "first-half-result-and-btts", "X-no"),
  nesineMapping("1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 2 & Var", "first-half-result-and-btts", "2-yes"),
  nesineMapping("1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 2 & Yok", "first-half-result-and-btts", "2-no"),
  nesineMapping("En Çok Gol Olacak Yarı", "1. Y", "most-goals-half", "first_half"),
  nesineMapping("En Çok Gol Olacak Yarı", "2. Y", "most-goals-half", "second_half"),

  // The current bulletin publishes only European half-goal lines 0.5–3.5 here.
  ...([0.5, 1.5, 2.5, 3.5] as const).flatMap(line => {
    const marketName = `${line.toLocaleString("tr-TR")} Gol Alt/Üst`;
    return [
      nesineMapping(marketName, "Alt", "total-goals-over-under", "under", line),
      nesineMapping(marketName, "Üst", "total-goals-over-under", "over", line),
    ];
  }),
  ...([0.5, 1.5, 2.5] as const).flatMap(line => {
    const marketName = `1. Yarı ${line.toLocaleString("tr-TR")} Gol Alt/Üst`;
    return [
      nesineMapping(marketName, "Alt", "first-half-goals-over-under", "under", line),
      nesineMapping(marketName, "Üst", "first-half-goals-over-under", "over", line),
    ];
  }),
  ...([3.5] as const).flatMap(line => [
    nesineMapping(`Ev Sahibi ${line.toLocaleString("tr-TR")} Gol Alt/Üst`, "Alt", "home-team-total-goals-over-under", "under", line),
    nesineMapping(`Ev Sahibi ${line.toLocaleString("tr-TR")} Gol Alt/Üst`, "Üst", "home-team-total-goals-over-under", "over", line),
    nesineMapping(`Deplasman ${line.toLocaleString("tr-TR")} Gol Alt/Üst`, "Alt", "away-team-total-goals-over-under", "under", line),
    nesineMapping(`Deplasman ${line.toLocaleString("tr-TR")} Gol Alt/Üst`, "Üst", "away-team-total-goals-over-under", "over", line),
  ]),
  ...([3.5] as const).flatMap(line => [
    nesineMapping("Maç Sonucu ve Alt/Üst", "MS1 & Alt", "match-result-and-total-goals", "1-under", line),
    nesineMapping("Maç Sonucu ve Alt/Üst", "MSX & Alt", "match-result-and-total-goals", "X-under", line),
    nesineMapping("Maç Sonucu ve Alt/Üst", "MS2 & Alt", "match-result-and-total-goals", "2-under", line),
    nesineMapping("Maç Sonucu ve Alt/Üst", "MS1 & Üst", "match-result-and-total-goals", "1-over", line),
    nesineMapping("Maç Sonucu ve Alt/Üst", "MSX & Üst", "match-result-and-total-goals", "X-over", line),
    nesineMapping("Maç Sonucu ve Alt/Üst", "MS2 & Üst", "match-result-and-total-goals", "2-over", line),
  ]),
  ...([1.5] as const).flatMap(line => [
    nesineMapping("1.Y Sonucu ve 1.Y Alt/Üst", "1.Y 1 & Alt", "first-half-result-and-total-goals", "1-under", line),
    nesineMapping("1.Y Sonucu ve 1.Y Alt/Üst", "1.Y X & Alt", "first-half-result-and-total-goals", "X-under", line),
    nesineMapping("1.Y Sonucu ve 1.Y Alt/Üst", "1.Y 2 & Alt", "first-half-result-and-total-goals", "2-under", line),
    nesineMapping("1.Y Sonucu ve 1.Y Alt/Üst", "1.Y 1 & Üst", "first-half-result-and-total-goals", "1-over", line),
    nesineMapping("1.Y Sonucu ve 1.Y Alt/Üst", "1.Y X & Üst", "first-half-result-and-total-goals", "X-over", line),
    nesineMapping("1.Y Sonucu ve 1.Y Alt/Üst", "1.Y 2 & Üst", "first-half-result-and-total-goals", "2-over", line),
  ]),

  // User-provided official Nesine bulletin screenshot: visible Evet/Hayır labels
  // are mapped directly; this does not infer provider-native numeric outcome codes.
  // Nesine's live event feed emits provider selections 1/2 for these two
  // yes/no markets. The public bulletin labels the outcomes Evet/Hayır and
  // the feed order follows the same affirmative/negative ordering as its
  // other binary football markets (e.g. KG Var/Yok).
  // Live Nesine player selections are source-listed names; thresholds remain separate numeric values.
  nesineMapping("Oyuncu Gol Atar", "{{player}}", "player-to-score", "player"),
  nesineMapping("Oyuncu İlk Golü Atar", "{{player}}", "player-first-goalscorer", "player"),
  nesineMapping("Oyuncu Asist Yapar (Uzt. Dahil)", "{{player}} {{threshold}}+", "player-to-assist", "player"),
  nesineMapping("Oyuncu Faul Yapar (Uzt. Dahil)", "{{player}} {{threshold}}+", "player-fouls-committed", "player"),
  nesineMapping("Oyuncu Faul Alır (Uzt. Dahil)", "{{player}} {{threshold}}+", "player-fouls-won", "player"),
  nesineMapping("Oyuncu Ofsayta Düşer (Uzt. Dahil)", "{{player}} {{threshold}}+", "player-offside", "player"),
  nesineMapping("Oyuncu Kaleyi Bulan Şut Çeker (Uzt. Dahil)", "{{player}} {{threshold}}+", "player-shots-on-target", "player"),
  nesineMapping("Oyuncu Şut Çeker (Uzt. Dahil)", "{{player}} {{threshold}}+", "player-shots", "player"),
  nesineMapping("Oyuncu Top Çalar (Uzt. Dahil)", "{{player}} {{threshold}}+", "player-tackles", "player"),
  nesineMapping("Oyuncu 2+ Gol Atar (Uzt. Dahil)", "{{player}}", "player-two-plus-goals", "player"),
  nesineMapping("Oyuncu Asist Yapar Çifte Şans (Uzt. Dahil)", "{{player}}", "either-player-assists", "player", undefined),
  nesineMapping("Oyuncu Ceza Sahası Dışından Gol Atar (Uzt. Dahil)", "{{player}}", "player-outside-box-goal", "player", undefined),
  nesineMapping("Oyuncu Frikikten Gol Atar (Uzt. Dahil)", "{{player}}", "player-free-kick-goal", "player", undefined),
  nesineMapping("Oyuncu Gol Atar Çifte Şans (Uzt. Dahil)", "{{player}}", "either-player-scores", "player", undefined),
  nesineMapping("Oyuncu Gol Atar ve Asist Yapar (Uzt. Dahil)", "{{player}}", "player-combo", "player"),
  nesineMapping("Oyuncu Gol Atar ve Takımı Kazanır (Uzt. Dahil)", "{{player}}", "player-to-score-and-team-win", "player"),
  nesineMapping("Oyuncu Gol Atar veya Asist Yapar (Uzt. Dahil)", "{{player}}", "player-to-score-or-assist", "player"),
  nesineMapping("Oyuncu Gol Atar veya Kart Görür (Uzt. Dahil)", "{{player}}", "player-to-score-or-carded", "player", undefined),
  nesineMapping("Oyuncu Hat-trick Yapar (Uzt. Dahil)", "{{player}}", "player-hat-trick", "player", undefined),
  nesineMapping("Oyuncu Her İki Yarıda da Gol Atar (Uzt. Dahil)", "{{player}}", "player-scores-both-halves", "player"),
  nesineMapping("Oyuncu Kafa ile Gol Atar (Uzt. Dahil)", "{{player}}", "player-header-goal", "player", undefined),
  nesineMapping("Oyuncu Kart Görür (Uzt. Dahil)", "{{player}} {{threshold}}+", "player-to-be-carded", "player", undefined),
  nesineMapping("Oyuncu Kart Görür Çifte Şans (Uzt. Dahil)", "{{player}}", "either-player-carded", "player", undefined),
  nesineMapping("Oyuncu Kırmızı Kart Görür (Uzt. Dahil)", "{{player}}", "player-to-be-sent-off", "player", undefined),
  nesineMapping("Kaleci En Az Kaç Kurtarış Yapar? (Uzt. Dahil)", "{{player}} {{threshold}}+", "player-goalkeeper-saves", "player"),

  // Team names and thresholds are taken verbatim from the live bulletin selection.
  nesineMapping("Takım Faul", "{{team}} {{threshold}}+", "team-fouls", "at-least"),
  nesineMapping("Takım İsabetli Şut", "{{team}} {{threshold}}+", "team-shots-on-target", "at-least"),
  nesineMapping("Takım Ofsayt", "{{team}} {{threshold}}+", "team-offsides", "at-least"),
  nesineMapping("Takım Şut", "{{team}} {{threshold}}+", "team-shots", "at-least"),
  nesineMapping("Takım Taç Atışı", "{{team}} {{threshold}}+", "team-throw-ins", "at-least"),
  // First-half team-stat thresholds are explicitly marked with the Nesine "İY" prefix.
  nesineMapping("Takım Faul", "İY {{team}} {{threshold}}+", "first-half-team-fouls", "at-least"),
  nesineMapping("Takım İsabetli Şut", "İY {{team}} {{threshold}}+", "first-half-team-shots-on-target", "at-least"),
  nesineMapping("Takım Ofsayt", "İY {{team}} {{threshold}}+", "first-half-team-offsides", "at-least"),
  nesineMapping("Takım Şut", "İY {{team}} {{threshold}}+", "first-half-team-shots", "at-least"),
  nesineMapping("Takım Taç Atışı", "İY {{team}} {{threshold}}+", "first-half-team-throw-ins", "at-least"),

  // Live bulletin aliases: these display labels carry the line in the raw {{handicap}} token.
  nesineMapping("Maç Sonucu ve {{handicap}} Alt/Üst", "MS1 & Alt", "match-result-and-total-goals", "1-under"),
  nesineMapping("Maç Sonucu ve {{handicap}} Alt/Üst", "MS1 & Üst", "match-result-and-total-goals", "1-over"),
  nesineMapping("Maç Sonucu ve {{handicap}} Alt/Üst", "MSX & Alt", "match-result-and-total-goals", "X-under"),
  nesineMapping("Maç Sonucu ve {{handicap}} Alt/Üst", "MSX & Üst", "match-result-and-total-goals", "X-over"),
  nesineMapping("Maç Sonucu ve {{handicap}} Alt/Üst", "MS2 & Alt", "match-result-and-total-goals", "2-under"),
  nesineMapping("Maç Sonucu ve {{handicap}} Alt/Üst", "MS2 & Üst", "match-result-and-total-goals", "2-over"),
  nesineMapping("1.Y Sonucu ve 1.Y {{handicap}} Alt/Üst", "1.Y 1 & Alt", "first-half-result-and-total-goals", "1-under"),
  nesineMapping("1.Y Sonucu ve 1.Y {{handicap}} Alt/Üst", "1.Y 1 & Üst", "first-half-result-and-total-goals", "1-over"),
  nesineMapping("1.Y Sonucu ve 1.Y {{handicap}} Alt/Üst", "1.Y X & Alt", "first-half-result-and-total-goals", "X-under"),
  nesineMapping("1.Y Sonucu ve 1.Y {{handicap}} Alt/Üst", "1.Y X & Üst", "first-half-result-and-total-goals", "X-over"),
  nesineMapping("1.Y Sonucu ve 1.Y {{handicap}} Alt/Üst", "1.Y 2 & Alt", "first-half-result-and-total-goals", "2-under"),
  nesineMapping("1.Y Sonucu ve 1.Y {{handicap}} Alt/Üst", "1.Y 2 & Üst", "first-half-result-and-total-goals", "2-over"),
  nesineMapping("{{handicap}} Korner Alt/Üst", "Alt", "total-corners-over-under", "under"),
  nesineMapping("{{handicap}} Korner Alt/Üst", "Üst", "total-corners-over-under", "over"),
  nesineMapping("1. Yarı {{handicap}} Korner Alt/Üst", "Alt", "first-half-corners-over-under", "under"),
  nesineMapping("1. Yarı {{handicap}} Korner Alt/Üst", "Üst", "first-half-corners-over-under", "over"),
  nesineMapping("{{handicap}} Kart Puanı Alt/Üst", "Alt", "total-card-points-over-under", "under", undefined, nesineOfficialCardPointsEvidence),
  nesineMapping("{{handicap}} Kart Puanı Alt/Üst", "Üst", "total-card-points-over-under", "over", undefined, nesineOfficialCardPointsEvidence),
  nesineMapping("1. Yarı {{handicap}} Kart Puanı Alt/Üst", "Alt", "first-half-card-points-over-under", "under", undefined, nesineOfficialCardPointsEvidence),
  nesineMapping("1. Yarı {{handicap}} Kart Puanı Alt/Üst", "Üst", "first-half-card-points-over-under", "over", undefined, nesineOfficialCardPointsEvidence),
  nesineMapping("Handikaplı Maç Sonucu ({{handicap}})", "1", "handicap-match-result", "1"),
  nesineMapping("Handikaplı Maç Sonucu ({{handicap}})", "X", "handicap-match-result", "X"),
  nesineMapping("Handikaplı Maç Sonucu ({{handicap}})", "2", "handicap-match-result", "2"),
  nesineMapping("Korner Handikap ({{handicap}})", "1", "nesine-two-way-corner-handicap", "1", undefined, nesineOfficialCornerHandicapEvidence),
  nesineMapping("Korner Handikap ({{handicap}})", "2", "nesine-two-way-corner-handicap", "2", undefined, nesineOfficialCornerHandicapEvidence),
  nesineMapping("1. Yarı Korner Handikap ({{handicap}})", "1", "nesine-first-half-two-way-corner-handicap", "1", undefined, nesineOfficialCornerHandicapEvidence),
  nesineMapping("1. Yarı Korner Handikap ({{handicap}})", "2", "nesine-first-half-two-way-corner-handicap", "2", undefined, nesineOfficialCornerHandicapEvidence),

  // These provider market names carry the live line in the {{handicap}} token.
  nesineMapping("Ev Sahibi {{handicap}} Korner Alt/Üst", "1", "home-team-corners-over-under", "under"),
  nesineMapping("Ev Sahibi {{handicap}} Korner Alt/Üst", "2", "home-team-corners-over-under", "over"),
  nesineMapping("Deplasman {{handicap}} Korner Alt/Üst", "1", "away-team-corners-over-under", "under"),
  nesineMapping("Deplasman {{handicap}} Korner Alt/Üst", "2", "away-team-corners-over-under", "over"),
  // Nesine's two-way corner handicaps use signed home-side SOV lines and 1/2 home/away outcomes.
  nesineMapping("Korner Handikap", "1", "nesine-two-way-corner-handicap", "1", undefined, nesineOfficialCornerHandicapEvidence),
  nesineMapping("Korner Handikap", "2", "nesine-two-way-corner-handicap", "2", undefined, nesineOfficialCornerHandicapEvidence),
  nesineMapping("1. Yarı Korner Handikap", "1", "nesine-first-half-two-way-corner-handicap", "1", undefined, nesineOfficialCornerHandicapEvidence),
  nesineMapping("1. Yarı Korner Handikap", "2", "nesine-first-half-two-way-corner-handicap", "2", undefined, nesineOfficialCornerHandicapEvidence),
  nesineMapping("Ev Sahibi 1.Y {{handicap}} Gol Alt/Üst", "1", "home-team-first-half-goals-over-under", "under"),
  nesineMapping("Ev Sahibi 1.Y {{handicap}} Gol Alt/Üst", "2", "home-team-first-half-goals-over-under", "over"),
  nesineMapping("Deplasman 1.Y {{handicap}} Gol Alt/Üst", "1", "away-team-first-half-goals-over-under", "under"),
  nesineMapping("Deplasman 1.Y {{handicap}} Gol Alt/Üst", "2", "away-team-first-half-goals-over-under", "over"),

  // Exact score is a dynamic scoreline, not a fixed list of players or a fallback score.
  nesineMapping("Maç Skoru", "{{score}}", "match-score", "score"),
  nesineMapping("1. Yarı Skoru", "{{score}}", "first-half-score", "score"),
  nesineMapping("Hakem VAR Monitörüne Gider {{handicap}} Alt/Üst", "Alt", "referee-var-review-count-over-under", "under"),
  nesineMapping("Hakem VAR Monitörüne Gider {{handicap}} Alt/Üst", "Üst", "referee-var-review-count-over-under", "over"),
  nesineMapping("Takım Kale Vuruşu", "{{team}} {{threshold}}+", "team-goal-kicks", "at-least", undefined, nesineOfficialGoalKickEvidence),
  nesineMapping("Takım Kale Vuruşu", "Toplam {{threshold}}+", "total-goal-kicks", "at-least", undefined, nesineOfficialGoalKickEvidence),
  nesineMapping("Takım Kale Vuruşu", "İY {{team}} {{threshold}}+", "first-half-team-goal-kicks", "at-least", undefined, nesineOfficialGoalKickEvidence),
  nesineMapping("Takım Kale Vuruşu", "İY Toplam {{threshold}}+", "first-half-total-goal-kicks", "at-least", undefined, nesineOfficialGoalKickEvidence),
  nesineMapping("Kart Puanı Alt/Üst", "Alt", "total-card-points-over-under", "under", 1.5, nesineOfficialCardPointsEvidence),
  nesineMapping("Kart Puanı Alt/Üst", "Üst", "total-card-points-over-under", "over", 1.5, nesineOfficialCardPointsEvidence),
  nesineMapping("Kart Puanı Alt/Üst", "Alt", "total-card-points-over-under", "under", 2.5, nesineOfficialCardPointsEvidence),
  nesineMapping("Kart Puanı Alt/Üst", "Üst", "total-card-points-over-under", "over", 2.5, nesineOfficialCardPointsEvidence),
  nesineMapping("Kart Puanı Alt/Üst", "Alt", "total-card-points-over-under", "under", 3.5, nesineOfficialCardPointsEvidence),
  nesineMapping("Kart Puanı Alt/Üst", "Üst", "total-card-points-over-under", "over", 3.5, nesineOfficialCardPointsEvidence),
  nesineMapping("1. Yarı Kart Puanı Alt/Üst", "Alt", "first-half-card-points-over-under", "under", 0.5, nesineOfficialCardPointsEvidence),
  nesineMapping("1. Yarı Kart Puanı Alt/Üst", "Üst", "first-half-card-points-over-under", "over", 0.5, nesineOfficialCardPointsEvidence),
  nesineMapping("1. Yarı Kart Puanı Alt/Üst", "Alt", "first-half-card-points-over-under", "under", 1.5, nesineOfficialCardPointsEvidence),
  nesineMapping("1. Yarı Kart Puanı Alt/Üst", "Üst", "first-half-card-points-over-under", "over", 1.5, nesineOfficialCardPointsEvidence),
  nesineMapping("Hangi Takım Daha Çok Kart Puanı Alır?", "Ev.", "team-most-card-points", "1", undefined, nesineOfficialCardPointsEvidence),
  nesineMapping("Hangi Takım Daha Çok Kart Puanı Alır?", "Eşit", "team-most-card-points", "X", undefined, nesineOfficialCardPointsEvidence),
  nesineMapping("Hangi Takım Daha Çok Kart Puanı Alır?", "Dep.", "team-most-card-points", "2", undefined, nesineOfficialCardPointsEvidence),
  nesineMapping("Karşılaşma Kombo Bahisleri", "{{combo}}", "match-combo", "combo", undefined, nesineOfficialComboEvidence),
  ...nesineFirstHalfMatchScoreMappings,
];

export function createProductionBettingMappingRegistry(): BettingMappingRegistry {
  return new BettingMappingRegistry(PRODUCTION_SOURCE_MARKET_MAPPINGS, INITIAL_MARKET_CATALOG);
}

export function getProductionMarketMappingReadiness(bookmakers?: readonly Bookmaker[]) {
  return buildMarketMappingReadiness(
    INITIAL_MARKET_CATALOG,
    PRODUCTION_SOURCE_MARKET_MAPPINGS,
    bookmakers,
  );
}
