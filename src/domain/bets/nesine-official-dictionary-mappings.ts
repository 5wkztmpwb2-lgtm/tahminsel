import type { SourceMarketLabel } from "./types.js";

const checkedAt = "2026-12-08T20:12:15.349Z";
const nesineMarketDictionaryUrl = "https://www.nesine.com/iddaa/futbol";

const goalTimeEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion: "Official CCAll.min.js OutcomeGroups[1][567] and BetListConstants MarketTypeInfo(567)",
  notes: "Official Nesine market title Gol Hangi Aralıkta Olur? and MarketTypeInfo(567) define the next goal time window; 41-50 includes first-half stoppage and 81-90 includes second-half stoppage. All ten BultenValue outcomes are captured exactly.",
}];

const goalkeeperTotalEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion: "Official CCAll.min.js OutcomeGroups[1][803], BetListConstants MarketTypeInfo(803), and same-run Nesine bulletin snapshot",
  notes: "The official Kaleci En Az Kaç Kurtarış Yapar? (Uzt. Dahil) market contains player-specific thresholds and separate Toplam 6+, Toplam 7+ match-total selections. Only the Toplam subset maps to the match-total goalkeeper-saves market; player selections remain separate and are not redirected.",
}];

const teamStatisticsEvidence = (marketTypeId:string,notes:string) => [{
  bookmaker:"nesine" as const,
  sourceUrl:nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion:`Official CCAll.min.js OutcomeGroups[1][${marketTypeId}] and BetListConstants.min.js MarketTypeInfo(${marketTypeId})`,
  notes,
}];

const teamTacklesEvidence = teamStatisticsEvidence("873","Official MarketTypeInfo(873) states that each team's minimum tackles or the match total tackles are predicted; 90-minute regulation only, extra time excluded. OutcomeGroups[1][873] title is Takım Top Çalma.");
const teamPossessionEvidence = teamStatisticsEvidence("809","Official MarketTypeInfo(809) states that the market predicts which team will have at least the stated possession percentage. OutcomeGroups[1][809] title is Takım Topa Sahip Olma Yüzdesi.");
const teamInterceptionsEvidence = teamStatisticsEvidence("874","Official MarketTypeInfo(874) defines each team's minimum interceptions or the match total interceptions; 90-minute regulation only, extra time excluded. OutcomeGroups[1][874] title is Takım Pas Arası.");
const teamDribblesEvidence = teamStatisticsEvidence("888","Official MarketTypeInfo(888) defines the team and match-total successful dribbles market. OutcomeGroups[1][888] title is Takım Başarılı Dripling.");
const teamAerialDuelsEvidence = teamStatisticsEvidence("889","Official MarketTypeInfo(889) defines the team and match-total won aerial duels market. OutcomeGroups[1][889] title is Takım Kazanılan Hava Topu Mücadelesi.");
const totalThrowInsEvidence = teamStatisticsEvidence("872","Official MarketTypeInfo(872) defines both each team's minimum throw-ins and the match-total throw-ins market. OutcomeGroups[1][872] title is Takım Taç Atışı; cancelled/re-taken throw-ins are excluded and extra time is excluded.");
const whichTeamScoresEvidence = [{
  bookmaker:"nesine" as const,
  sourceUrl:nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion:"Official CCAll.min.js OutcomeGroups[1][41]",
  notes:"Official Gol Atacak Takım outcomes are exact: 1=Yalnız 1, 2=Yalnız 2, 3=Her İkisi, 4=Hiçbiri.",
}];
const extraTimeOccursEvidence = [{
  bookmaker:"nesine" as const,
  sourceUrl:nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion:"Official CCAll.min.js OutcomeGroups[1][203,226,227]",
  notes:"Official Uzatma Oynanır outcomes are 1=Evet and 2=Hayır. MarketTypeInfo(227) describes a tied match going to extra time; this is distinct from in-match penalties.",
}];
const homeCardPointsEvidence = [{
  bookmaker:"nesine" as const,
  sourceUrl:nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion:"Official CCAll.min.js OutcomeGroups[1][526] and BetListConstants.min.js MarketTypeInfo(526)",
  notes:"Official Ev Sahibi Kart Puanı Alt/Üst market. Yellow card=1 point; red or second-yellow red=2 points; regulation 90 minutes only.",
}];
const awayCardPointsEvidence = [{
  bookmaker:"nesine" as const,
  sourceUrl:nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion:"Official CCAll.min.js OutcomeGroups[1][527] and BetListConstants.min.js MarketTypeInfo(527)",
  notes:"Official Deplasman Kart Puanı Alt/Üst market. Yellow card=1 point; red or second-yellow red=2 points; regulation 90 minutes only.",
}];
const mostCardPointsEvidence = [{
  bookmaker:"nesine" as const,
  sourceUrl:nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion:"Official CCAll.min.js OutcomeGroups[1][761] and BetListConstants.min.js MarketTypeInfo(761)",
  notes:"Official Hangi Takım Daha Çok Kart Görür? outcomes are 1, Eşit, 2; MarketTypeInfo(761) confirms card-points settlement, not card-count settlement.",
}];
const remainingMatchResultEvidence = [{
  bookmaker:"nesine" as const,
  sourceUrl:nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion:"Official CCAll.min.js OutcomeGroups[1][56,686]",
  notes:"Official Kalan Süreyi Kim Kazanır? outcomes are 1=home, X=draw, 2=away; settlement applies only to the remaining match time.",
}];
const firstLastGoalPeriodEvidence = [{
  bookmaker:"nesine" as const,
  sourceUrl:nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion:"Official CCAll.min.js OutcomeGroups[1][674,676] and BetListConstants.min.js MarketTypeInfo(674,676)",
  notes:"Official first/last goal in a specified period markets. Period number is a dynamic market parameter; outcomes are 1=home, 2=does not happen, 3=away.",
}];
const totalCornerHandicapEvidence = [{
  bookmaker:"nesine" as const,
  sourceUrl:nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion:"Official CCAll.min.js OutcomeGroups[1][798] and captured live bulletin lines",
  notes:"Official two-way corner handicap; outcomes 1 and 2. Only signed half-point lines with absolute values 0.5, 1.5, 2.5 and 3.5 are mapped; source lines 4.5 and above remain unsupported.",
}];
const firstHalfCornerHandicapEvidence = [{
  bookmaker:"nesine" as const,
  sourceUrl:nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion:"Official CCAll.min.js OutcomeGroups[1][799] and captured live bulletin lines",
  notes:"Official first-half two-way corner handicap; outcomes 1 and 2. Only signed half-point lines with absolute values 0.5 and 1.5 are mapped from the captured bulletin.",
}];
const nextCornerOrdinalEvidence = [{
  bookmaker:"nesine" as const,
  sourceUrl:nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion:"Official CCAll.min.js OutcomeGroups[1][454,773] and BetListConstants.min.js MarketTypeInfo(454,773)",
  notes:"Official {{ordinal}}. Korneri Hangi Takım Kullanır? market. The market name carries the exact corner ordinal; outcomes are 1=Ev., 2=Dep., 3=Olmaz.",
}];
const secondHalfGoalsOddEvenEvidence = [{
  bookmaker:"nesine" as const,
  sourceUrl:nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion:"Official CCAll.min.js OutcomeGroups[1][677]",
  notes:"Official {{handicap}}. Periyot Tek/Çift market; period number is dynamic, outcomes are 1=Tek and 2=Çift. The second-half mapping uses period 2.",
}];
const remainingFirstHalfResultEvidence = [{
  bookmaker:"nesine" as const,
  sourceUrl:nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion:"Official CCAll.min.js OutcomeGroups[1][413,793]",
  notes:"Official 1.Y Kalan Süreyi Kim Kazanır? outcomes are 1=home, X=draw, 2=away; settlement applies only to the remaining first-half time.",
}];
const penaltyShootoutEvidence = [{
  bookmaker:"nesine" as const,
  sourceUrl:nesineMarketDictionaryUrl,
  checkedAt,
  sourceVersion:"Official CCAll.min.js OutcomeGroups[1][274]",
  notes:"Official Penaltılara Gider outcomes are 1=Evet and 2=Hayır; this is a penalty shootout, not whether an in-match penalty is awarded.",
}];

const goalTimeSelections = [
  ["1-10", "1-10"],
  ["11-20", "11-20"],
  ["21-30", "21-30"],
  ["31-40", "31-40"],
  ["41-50", "41-50"],
  ["51-60", "51-60"],
  ["61-70", "61-70"],
  ["71-80", "71-80"],
  ["81-90", "81-90"],
  ["none", "Olmaz"],
] as const;

export const NESINE_OFFICIAL_DICTIONARY_MAPPING_EXTENSIONS: readonly SourceMarketLabel[] = [
  ...([
    ["Yalnız 1","home-only"],
    ["Yalnız 2","away-only"],
    ["Her İkisi","both"],
    ["Hiçbiri","none"],
  ] as const).map(([rawSelectionName,selectionId])=>({
    bookmaker:"nesine" as const,
    rawMarketName:"Gol Atacak Takım",
    rawSelectionName,
    marketId:"which-team-scores",
    selectionId,
    verification:"verified" as const,
    evidence:whichTeamScoresEvidence,
  })),
  ...([
    ["Evet","yes"],
    ["Hayır","no"],
  ] as const).flatMap(([rawSelectionName,selectionId])=>[
    {
      bookmaker:"nesine" as const,
      rawMarketName:"Uzatma Oynanır",
      rawSelectionName,
      marketId:"extra-time-occurs",
      selectionId,
      verification:"verified" as const,
      evidence:extraTimeOccursEvidence,
    },
    {
      bookmaker:"nesine" as const,
      rawMarketName:"Penaltılara Gider",
      rawSelectionName,
      marketId:"penalty-shootout-occurs",
      selectionId,
      verification:"verified" as const,
      evidence:penaltyShootoutEvidence,
    },
  ]),
  {
    bookmaker:"nesine",
    rawMarketName:"Takım Taç Atışı",
    rawSelectionName:"Toplam {{threshold}}+",
    marketId:"total-throw-ins",
    selectionId:"at-least",
    verification:"verified",
    evidence:totalThrowInsEvidence,
  },
  ...([
    ["1","1"],
    ["Eşit","X"],
    ["2","2"],
  ] as const).map(([rawSelectionName,selectionId])=>({
    bookmaker:"nesine" as const,
    rawMarketName:"Hangi Takım Daha Çok Kart Görür?",
    rawSelectionName,
    marketId:"team-most-card-points",
    selectionId,
    verification:"verified" as const,
    evidence:mostCardPointsEvidence,
  })),
  ...([0.5,1.5,2.5,3.5] as const).flatMap(line=>{
    const sourceLine=String(line).replace(".",",");
    return ([
      {
        rawMarketName:`Ev Sahibi ${sourceLine} Kart Puanı Alt/Üst`,
        marketId:"home-team-card-points-over-under",
        evidence:homeCardPointsEvidence,
      },
      {
        rawMarketName:`Deplasman ${sourceLine} Kart Puanı Alt/Üst`,
        marketId:"away-team-card-points-over-under",
        evidence:awayCardPointsEvidence,
      },
    ] as const).flatMap(market=>[
      {
        bookmaker:"nesine" as const,
        rawMarketName:market.rawMarketName,
        rawSelectionName:"Alt",
        marketId:market.marketId,
        selectionId:"under",
        line,
        verification:"verified" as const,
        evidence:market.evidence,
      },
      {
        bookmaker:"nesine" as const,
        rawMarketName:market.rawMarketName,
        rawSelectionName:"Üst",
        marketId:market.marketId,
        selectionId:"over",
        line,
        verification:"verified" as const,
        evidence:market.evidence,
      },
    ]);
  }),
  ...([
    ["1","1"],
    ["X","X"],
    ["2","2"],
  ] as const).flatMap(([rawSelectionName,selectionId])=>[
    {
      bookmaker:"nesine" as const,
      rawMarketName:"Kalan Süreyi Kim Kazanır?",
      rawSelectionName,
      marketId:"remaining-match-result",
      selectionId,
      verification:"verified" as const,
      evidence:remainingMatchResultEvidence,
    },
    {
      bookmaker:"nesine" as const,
      rawMarketName:"1.Y Kalan Süreyi Kim Kazanır?",
      rawSelectionName,
      marketId:"remaining-first-half-result",
      selectionId,
      verification:"verified" as const,
      evidence:remainingFirstHalfResultEvidence,
    },
  ]),
  ...([
    ["1.Y 1","1"],
    ["1.Y X","X"],
    ["1.Y 2","2"],
  ] as const).map(([rawSelectionName,selectionId])=>({
    bookmaker:"nesine" as const,
    rawMarketName:"1.Y Kalan Süreyi Kim Kazanır?",
    rawSelectionName,
    marketId:"remaining-first-half-result",
    selectionId,
    verification:"verified" as const,
    evidence:remainingFirstHalfResultEvidence,
  })),
  ...([1,2] as const).flatMap(period=>{
    const firstName=`${period}. Periyotta İlk Golü Hangi Takım Atar?`;
    const lastName=`${period}. Periyotta Son Golü Hangi Takım Atar?`;
    const periodOutcomes=[
      ["1",`period-${period}-home`],
      ["Olmaz",`period-${period}-none`],
      ["2",`period-${period}-away`],
    ] as const;
    return [
      ...periodOutcomes.map(([rawSelectionName,selectionId])=>({
        bookmaker:"nesine" as const,
        rawMarketName:firstName,
        rawSelectionName,
        marketId:"first-goal-team-and-period",
        selectionId,
        verification:"verified" as const,
        evidence:firstLastGoalPeriodEvidence,
      })),
      ...periodOutcomes.map(([rawSelectionName,selectionId])=>({
        bookmaker:"nesine" as const,
        rawMarketName:lastName,
        rawSelectionName,
        marketId:"last-goal-team-and-period",
        selectionId,
        verification:"verified" as const,
        evidence:firstLastGoalPeriodEvidence,
      })),
    ];
  }),
  ...([
    ["Tek","odd"],
    ["Çift","even"],
  ] as const).map(([rawSelectionName,selectionId])=>({
    bookmaker:"nesine" as const,
    rawMarketName:"2. Periyot Tek/Çift",
    rawSelectionName,
    marketId:"second-half-goals-odd-even",
    selectionId,
    verification:"verified" as const,
    evidence:secondHalfGoalsOddEvenEvidence,
  })),
  ...([
    ["Ev.","home"],
    ["Dep.","away"],
    ["Olmaz","no-corner"],
  ] as const).map(([rawSelectionName,selectionId])=>({
    bookmaker:"nesine" as const,
    rawMarketName:"{{ordinal}}. Korneri Hangi Takım Kullanır?",
    rawSelectionName,
    marketId:"next-corner-team",
    selectionId,
    verification:"verified" as const,
    evidence:nextCornerOrdinalEvidence,
  })),
  ...([-3.5,-2.5,-1.5,-0.5,0.5,1.5,2.5,3.5] as const).flatMap(line=>[
    {
      bookmaker:"nesine" as const,
      rawMarketName:"Korner Handikap ({{handicap}})",
      rawSelectionName:"1",
      marketId:"nesine-two-way-corner-handicap",
      selectionId:"1",
      line,
      verification:"verified" as const,
      evidence:totalCornerHandicapEvidence,
    },
    {
      bookmaker:"nesine" as const,
      rawMarketName:"Korner Handikap ({{handicap}})",
      rawSelectionName:"2",
      marketId:"nesine-two-way-corner-handicap",
      selectionId:"2",
      line,
      verification:"verified" as const,
      evidence:totalCornerHandicapEvidence,
    },
  ]),
  ...([-1.5,-0.5,0.5,1.5] as const).flatMap(line=>[
    {
      bookmaker:"nesine" as const,
      rawMarketName:"1. Yarı Korner Handikap  ({{handicap}})",
      rawSelectionName:"1",
      marketId:"nesine-first-half-two-way-corner-handicap",
      selectionId:"1",
      line,
      verification:"verified" as const,
      evidence:firstHalfCornerHandicapEvidence,
    },
    {
      bookmaker:"nesine" as const,
      rawMarketName:"1. Yarı Korner Handikap  ({{handicap}})",
      rawSelectionName:"2",
      marketId:"nesine-first-half-two-way-corner-handicap",
      selectionId:"2",
      line,
      verification:"verified" as const,
      evidence:firstHalfCornerHandicapEvidence,
    },
  ]),
  ...goalTimeSelections.map(([selectionId, rawSelectionName]) => ({
    bookmaker: "nesine" as const,
    rawMarketName: "Gol Hangi Aralıkta Olur?",
    rawSelectionName,
    marketId: "goal-time",
    selectionId,
    verification: "verified" as const,
    evidence: goalTimeEvidence,
  })),
  {
    bookmaker:"nesine",
    rawMarketName:"Takım Pas Arası",
    rawSelectionName:"{{team}} {{threshold}}+",
    marketId:"team-interceptions",
    selectionId:"at-least",
    verification:"verified",
    evidence:teamInterceptionsEvidence,
  },
  {
    bookmaker:"nesine",
    rawMarketName:"Takım Pas Arası",
    rawSelectionName:"Toplam {{threshold}}+",
    marketId:"team-interceptions",
    selectionId:"at-least",
    verification:"verified",
    evidence:teamInterceptionsEvidence,
  },
  {
    bookmaker:"nesine",
    rawMarketName:"Takım Başarılı Dripling",
    rawSelectionName:"{{team}} {{threshold}}+",
    marketId:"team-successful-dribbles",
    selectionId:"at-least",
    verification:"verified",
    evidence:teamDribblesEvidence,
  },
  {
    bookmaker:"nesine",
    rawMarketName:"Takım Başarılı Dripling",
    rawSelectionName:"Toplam {{threshold}}+",
    marketId:"team-successful-dribbles",
    selectionId:"at-least",
    verification:"verified",
    evidence:teamDribblesEvidence,
  },
  {
    bookmaker:"nesine",
    rawMarketName:"Takım Kazanılan Hava Topu Mücadelesi",
    rawSelectionName:"{{team}} {{threshold}}+",
    marketId:"team-aerial-duels-won",
    selectionId:"at-least",
    verification:"verified",
    evidence:teamAerialDuelsEvidence,
  },
  {
    bookmaker:"nesine",
    rawMarketName:"Takım Kazanılan Hava Topu Mücadelesi",
    rawSelectionName:"Toplam {{threshold}}+",
    marketId:"team-aerial-duels-won",
    selectionId:"at-least",
    verification:"verified",
    evidence:teamAerialDuelsEvidence,
  },
  {
    bookmaker:"nesine",
    rawMarketName:"Takım Top Çalma",
    rawSelectionName:"{{team}} {{threshold}}+",
    marketId:"team-tackles",
    selectionId:"at-least",
    verification:"verified",
    evidence:teamTacklesEvidence,
  },
  {
    bookmaker:"nesine",
    rawMarketName:"Takım Top Çalma",
    rawSelectionName:"Toplam {{threshold}}+",
    marketId:"team-tackles",
    selectionId:"at-least",
    verification:"verified",
    evidence:teamTacklesEvidence,
  },
  {
    bookmaker:"nesine",
    rawMarketName:"Takım Topa Sahip Olma Yüzdesi",
    rawSelectionName:"{{team}} {{threshold}}+",
    marketId:"team-possession",
    selectionId:"at-least",
    verification:"verified",
    evidence:teamPossessionEvidence,
  },
  {
    bookmaker:"nesine",
    rawMarketName:"Takım Topa Sahip Olma Yüzdesi",
    rawSelectionName:"{{team}} {{threshold}}%+",
    marketId:"team-possession",
    selectionId:"at-least",
    verification:"verified",
    evidence:teamPossessionEvidence,
  },
  {
    bookmaker: "nesine",
    rawMarketName: "Kaleci En Az Kaç Kurtarış Yapar? (Uzt. Dahil)",
    rawSelectionName: "Toplam {{threshold}}+",
    marketId: "total-goalkeeper-saves",
    selectionId: "at-least",
    verification: "verified",
    evidence: goalkeeperTotalEvidence,
  },
];
