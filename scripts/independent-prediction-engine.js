"use strict";

// Tahminsel'in mevcut match-features.json çıktısını tüketen bağımsız tahmin zekâsı.
// Bu modül ana botun karar akışına bağlanmaz; ayrı dalda ölçüm ve doğrulama içindir.

const MODEL_VERSION = "independent-multimarket-engine-1.7.1-validated-goal-thresholds";

// Thresholds refitted from the blended-rate engine: first 70% chronological
// training data; final 30% held out. Markets without positive lift stay disabled.
const POSITIVE_THRESHOLDS = Object.freeze({
  btts: 70.3,
  first_half_total_goals_over_05: null, first_half_total_goals_over_15: null, first_half_total_goals_over_25: null,
  second_half_total_goals_over_05: null, second_half_total_goals_over_15: null, second_half_total_goals_over_25: null,
  total_goals_over_15: null, total_goals_over_25: 75.8, total_goals_over_35: 52.5,
  total_goals_over_45: 28.6, total_goals_over_55: 15.3,
  btts_h1: null,
  btts_h2: 42.1,
  both_halves_btts: 13.1,
  first_half_home_goal: 62.6,
  first_half_away_goal: 59.0,
  six_plus_goals: 15.3,
  corners_over_75: 88.5, corners_over_85: 78.9, corners_over_95: 67.7, corners_over_105: 56.4,
  first_half_corners_over_45: null, first_half_corners_over_55: null, first_half_corners_over_65: null,
  second_half_corners_over_45: null, second_half_corners_over_55: null, second_half_corners_over_65: null,
  home_corners_over_25: 91.0, home_corners_over_35: 79.2, home_corners_over_45: 67.1,
  away_corners_over_25: 90.7, away_corners_over_35: 78.1, away_corners_over_45: 65.7,
  shots_over_215: 92.7, shots_over_235: 85.4, shots_over_255: 74.5,
  // Thresholds fitted on the first 70% chronological training window; top-10% cutoffs
  // retained only after positive lift across 4-5 of 5 rolling holdout folds.
  home_shots_over_85: 93.4, home_shots_over_105: 84.5, home_shots_over_125: 72.1,
  away_shots_over_85: 93.4, away_shots_over_105: 84.0, away_shots_over_125: 70.0,
  shots_on_target_over_75: null, shots_on_target_over_85: 71.1, shots_on_target_over_95: 61.7,
  home_shots_on_target_over_25: 90.6, home_shots_on_target_over_35: 80.1, home_shots_on_target_over_45: 66.7,
  away_shots_on_target_over_25: 90.5, away_shots_on_target_over_35: 79.9, away_shots_on_target_over_45: 65.7,
  fouls_over_215: null, fouls_over_235: 78.6, fouls_over_255: 64.6,
  home_fouls_over_85: null, home_fouls_over_105: null, home_fouls_over_125: null,
  away_fouls_over_85: null, away_fouls_over_105: null, away_fouls_over_125: null,
  cards_over_25: null, cards_over_35: null, cards_over_45: null,
  home_cards_over_05: null, home_cards_over_15: 77.6, home_cards_over_25: 52.1,
  away_cards_over_05: null, away_cards_over_15: 78.1, away_cards_over_25: 52.5,
  yellow_cards_over_25: null, yellow_cards_over_35: null, yellow_cards_over_45: null,
  // Only team-yellow lines with stable rolling-fold lift are activated.
  home_yellow_cards_over_05: null, home_yellow_cards_over_15: 76.3, home_yellow_cards_over_25: 49.0,
  away_yellow_cards_over_05: null, away_yellow_cards_over_15: 77.2, away_yellow_cards_over_25: null,
  red_card_yes: null,
  offsides_over_15: null, offsides_over_25: null, offsides_over_35: null,
  saves_over_45: null, saves_over_55: null, saves_over_65: null,
  home_offsides_over_05: null, home_offsides_over_15: null, home_offsides_over_25: null,
  away_offsides_over_05: null, away_offsides_over_15: null, away_offsides_over_25: null,
  home_saves_over_15: null, home_saves_over_25: null, home_saves_over_35: null,
  away_saves_over_15: null, away_saves_over_25: null, away_saves_over_35: null,
  throw_ins_over_255: null, throw_ins_over_295: null,
  home_throw_ins_over_125: null, home_throw_ins_over_145: null, home_throw_ins_over_165: null,
  away_throw_ins_over_125: null, away_throw_ins_over_145: null, away_throw_ins_over_165: null
});
const DEFAULTS = { minSamplesPerSignal: 3, priorStrength: 6, minLeaguePriorSamples: 20 };

const MARKET_DEFINITIONS = [
  { key: "btts_h1", label: "İlk Yarı KG", signals: [["home", "btts1H"], ["away", "btts1H"]], prior: "btts1H" },
  { key: "btts_h2", label: "İkinci Yarı KG", signals: [["home", "btts2H"], ["away", "btts2H"]], prior: "btts2H" },
  { key: "both_halves_btts", label: "Her İki Yarı KG", signals: [["home", "bothHalvesBtts"], ["away", "bothHalvesBtts"]], prior: "bothHalvesBtts" },
  { key: "first_half_home_goal", label: "İlk Yarı Gol Var 1", signals: [["home", "firstHalfScored"], ["away", "firstHalfConceded"]], prior: "firstHalfHomeGoal" },
  { key: "first_half_away_goal", label: "İlk Yarı Gol Var 2", signals: [["away", "firstHalfScored"], ["home", "firstHalfConceded"]], prior: "firstHalfAwayGoal" },
  { key: "six_plus_goals", label: "+6 Gol", signals: [["home", "over55"], ["away", "over55"]], prior: "over55" },
  { key: "btts", label: "Maç Sonu KG", signals: [["home", "btts"], ["away", "btts"]], prior: "btts" },
  { key: "total_goals_over_15", label: "Toplam Gol 1.5 Üst", signals: [["home", "over15"], ["away", "over15"]], prior: "over15" },
  { key: "total_goals_over_25", label: "Toplam Gol 2.5 Üst", signals: [["home", "over25"], ["away", "over25"]], prior: "over25" },
  { key: "total_goals_over_35", label: "Toplam Gol 3.5 Üst", signals: [["home", "over35"], ["away", "over35"]], prior: "over35" },
  { key: "total_goals_over_45", label: "Toplam Gol 4.5 Üst", signals: [["home", "over45"], ["away", "over45"]], prior: "over45" },
  { key: "total_goals_over_55", label: "Toplam Gol 5.5 Üst", signals: [["home", "over55"], ["away", "over55"]], prior: "over55" },
  { key: "first_half_total_goals_over_05", label: "İlk Yarı Toplam Gol 0.5 Üst", signals: [["home", "firstHalfOver05"], ["away", "firstHalfOver05"]], prior: "firstHalfOver05" },
  { key: "first_half_total_goals_over_15", label: "İlk Yarı Toplam Gol 1.5 Üst", signals: [["home", "firstHalfOver15"], ["away", "firstHalfOver15"]], prior: "firstHalfOver15" },
  { key: "first_half_total_goals_over_25", label: "İlk Yarı Toplam Gol 2.5 Üst", signals: [["home", "firstHalfOver25"], ["away", "firstHalfOver25"]], prior: "firstHalfOver25" },
  { key: "second_half_total_goals_over_05", label: "İkinci Yarı Toplam Gol 0.5 Üst", signals: [["home", "secondHalfOver05"], ["away", "secondHalfOver05"]], prior: "secondHalfOver05" },
  { key: "second_half_total_goals_over_15", label: "İkinci Yarı Toplam Gol 1.5 Üst", signals: [["home", "secondHalfOver15"], ["away", "secondHalfOver15"]], prior: "secondHalfOver15" },
  { key: "second_half_total_goals_over_25", label: "İkinci Yarı Toplam Gol 2.5 Üst", signals: [["home", "secondHalfOver25"], ["away", "secondHalfOver25"]], prior: "secondHalfOver25" },
  { key: "corners_over_75", label: "Toplam Korner 7.5 Üst", signals: [["home", "cornersOver75"], ["away", "cornersOver75"]], prior: "cornersOver75" },
  { key: "corners_over_85", label: "Toplam Korner 8.5 Üst", signals: [["home", "cornersOver85"], ["away", "cornersOver85"]], prior: "cornersOver85" },
  { key: "corners_over_95", label: "Toplam Korner 9.5 Üst", signals: [["home", "cornersOver95"], ["away", "cornersOver95"]], prior: "cornersOver95" },
  { key: "corners_over_105", label: "Toplam Korner 10.5 Üst", signals: [["home", "cornersOver105"], ["away", "cornersOver105"]], prior: "cornersOver105" },
  { key: "first_half_corners_over_45", label: "İlk Yarı Korner 4.5 Üst", signals: [["home", "corners1Over45"], ["away", "corners1Over45"]], prior: "corners1Over45" },
  { key: "first_half_corners_over_55", label: "İlk Yarı Korner 5.5 Üst", signals: [["home", "corners1Over55"], ["away", "corners1Over55"]], prior: "corners1Over55" },
  { key: "first_half_corners_over_65", label: "İlk Yarı Korner 6.5 Üst", signals: [["home", "corners1Over65"], ["away", "corners1Over65"]], prior: "corners1Over65" },
  { key: "second_half_corners_over_45", label: "İkinci Yarı Korner 4.5 Üst", signals: [["home", "corners2Over45"], ["away", "corners2Over45"]], prior: "corners2Over45" },
  { key: "second_half_corners_over_55", label: "İkinci Yarı Korner 5.5 Üst", signals: [["home", "corners2Over55"], ["away", "corners2Over55"]], prior: "corners2Over55" },
  { key: "second_half_corners_over_65", label: "İkinci Yarı Korner 6.5 Üst", signals: [["home", "corners2Over65"], ["away", "corners2Over65"]], prior: "corners2Over65" },
  { key: "home_corners_over_25", label: "Ev Sahibi Korner 2.5 Üst", signals: [["home", "cornersForOver25"], ["away", "cornersAgainstOver25"]], prior: "cornersForOver25" },
  { key: "home_corners_over_35", label: "Ev Sahibi Korner 3.5 Üst", signals: [["home", "cornersForOver35"], ["away", "cornersAgainstOver35"]], prior: "cornersForOver35" },
  { key: "home_corners_over_45", label: "Ev Sahibi Korner 4.5 Üst", signals: [["home", "cornersForOver45"], ["away", "cornersAgainstOver45"]], prior: "cornersForOver45" },
  { key: "away_corners_over_25", label: "Deplasman Korner 2.5 Üst", signals: [["away", "cornersForOver25"], ["home", "cornersAgainstOver25"]], prior: "cornersForOver25" },
  { key: "away_corners_over_35", label: "Deplasman Korner 3.5 Üst", signals: [["away", "cornersForOver35"], ["home", "cornersAgainstOver35"]], prior: "cornersForOver35" },
  { key: "away_corners_over_45", label: "Deplasman Korner 4.5 Üst", signals: [["away", "cornersForOver45"], ["home", "cornersAgainstOver45"]], prior: "cornersForOver45" },
  { key: "shots_over_215", label: "Toplam Şut 21.5 Üst", signals: [["home", "shotsOver215"], ["away", "shotsOver215"]], prior: "shotsOver215" },
  { key: "shots_over_235", label: "Toplam Şut 23.5 Üst", signals: [["home", "shotsOver235"], ["away", "shotsOver235"]], prior: "shotsOver235" },
  { key: "shots_over_255", label: "Toplam Şut 25.5 Üst", signals: [["home", "shotsOver255"], ["away", "shotsOver255"]], prior: "shotsOver255" },
  { key: "home_shots_over_85", label: "Ev Sahibi Şut 8.5 Üst", signals: [["home", "shotsForOver85"]], prior: "shotsForOver85" },
  { key: "home_shots_over_105", label: "Ev Sahibi Şut 10.5 Üst", signals: [["home", "shotsForOver105"]], prior: "shotsForOver105" },
  { key: "home_shots_over_125", label: "Ev Sahibi Şut 12.5 Üst", signals: [["home", "shotsForOver125"]], prior: "shotsForOver125" },
  { key: "away_shots_over_85", label: "Deplasman Şut 8.5 Üst", signals: [["away", "shotsForOver85"]], prior: "shotsForOver85" },
  { key: "away_shots_over_105", label: "Deplasman Şut 10.5 Üst", signals: [["away", "shotsForOver105"]], prior: "shotsForOver105" },
  { key: "away_shots_over_125", label: "Deplasman Şut 12.5 Üst", signals: [["away", "shotsForOver125"]], prior: "shotsForOver125" },
  { key: "shots_on_target_over_75", label: "İsabetli Şut 7.5 Üst", signals: [["home", "targetOver75"], ["away", "targetOver75"]], prior: "targetOver75" },
  { key: "shots_on_target_over_85", label: "İsabetli Şut 8.5 Üst", signals: [["home", "targetOver85"], ["away", "targetOver85"]], prior: "targetOver85" },
  { key: "shots_on_target_over_95", label: "İsabetli Şut 9.5 Üst", signals: [["home", "targetOver95"], ["away", "targetOver95"]], prior: "targetOver95" },
  { key: "home_shots_on_target_over_25", label: "Ev Sahibi İsabetli Şut 2.5 Üst", signals: [["home", "targetForOver25"]], prior: "targetForOver25" },
  { key: "home_shots_on_target_over_35", label: "Ev Sahibi İsabetli Şut 3.5 Üst", signals: [["home", "targetForOver35"]], prior: "targetForOver35" },
  { key: "home_shots_on_target_over_45", label: "Ev Sahibi İsabetli Şut 4.5 Üst", signals: [["home", "targetForOver45"]], prior: "targetForOver45" },
  { key: "away_shots_on_target_over_25", label: "Deplasman İsabetli Şut 2.5 Üst", signals: [["away", "targetForOver25"]], prior: "targetForOver25" },
  { key: "away_shots_on_target_over_35", label: "Deplasman İsabetli Şut 3.5 Üst", signals: [["away", "targetForOver35"]], prior: "targetForOver35" },
  { key: "away_shots_on_target_over_45", label: "Deplasman İsabetli Şut 4.5 Üst", signals: [["away", "targetForOver45"]], prior: "targetForOver45" },
  { key: "fouls_over_215", label: "Toplam Faul 21.5 Üst", signals: [["home", "foulsOver215"], ["away", "foulsOver215"]], prior: "foulsOver215" },
  { key: "fouls_over_235", label: "Toplam Faul 23.5 Üst", signals: [["home", "foulsOver235"], ["away", "foulsOver235"]], prior: "foulsOver235" },
  { key: "fouls_over_255", label: "Toplam Faul 25.5 Üst", signals: [["home", "foulsOver255"], ["away", "foulsOver255"]], prior: "foulsOver255" },
  { key: "home_fouls_over_85", label: "Ev Sahibi Faul 8.5 Üst", signals: [["home", "foulsForOver85"]], prior: "foulsForOver85" },
  { key: "home_fouls_over_105", label: "Ev Sahibi Faul 10.5 Üst", signals: [["home", "foulsForOver105"]], prior: "foulsForOver105" },
  { key: "home_fouls_over_125", label: "Ev Sahibi Faul 12.5 Üst", signals: [["home", "foulsForOver125"]], prior: "foulsForOver125" },
  { key: "away_fouls_over_85", label: "Deplasman Faul 8.5 Üst", signals: [["away", "foulsForOver85"]], prior: "foulsForOver85" },
  { key: "away_fouls_over_105", label: "Deplasman Faul 10.5 Üst", signals: [["away", "foulsForOver105"]], prior: "foulsForOver105" },
  { key: "away_fouls_over_125", label: "Deplasman Faul 12.5 Üst", signals: [["away", "foulsForOver125"]], prior: "foulsForOver125" },
  { key: "cards_over_25", label: "Toplam Kart 2.5 Üst", signals: [["home", "cardsOver25"], ["away", "cardsOver25"]], prior: "cardsOver25" },
  { key: "cards_over_35", label: "Toplam Kart 3.5 Üst", signals: [["home", "cardsOver35"], ["away", "cardsOver35"]], prior: "cardsOver35" },
  { key: "cards_over_45", label: "Toplam Kart 4.5 Üst", signals: [["home", "cardsOver45"], ["away", "cardsOver45"]], prior: "cardsOver45" },
  { key: "home_cards_over_05", label: "Ev Sahibi Kart 0.5 Üst", signals: [["home", "cardsForOver05"]], prior: "cardsForOver05" },
  { key: "home_cards_over_15", label: "Ev Sahibi Kart 1.5 Üst", signals: [["home", "cardsForOver15"]], prior: "cardsForOver15" },
  { key: "home_cards_over_25", label: "Ev Sahibi Kart 2.5 Üst", signals: [["home", "cardsForOver25"]], prior: "cardsForOver25" },
  { key: "away_cards_over_05", label: "Deplasman Kart 0.5 Üst", signals: [["away", "cardsForOver05"]], prior: "cardsForOver05" },
  { key: "away_cards_over_15", label: "Deplasman Kart 1.5 Üst", signals: [["away", "cardsForOver15"]], prior: "cardsForOver15" },
  { key: "away_cards_over_25", label: "Deplasman Kart 2.5 Üst", signals: [["away", "cardsForOver25"]], prior: "cardsForOver25" },
  { key: "yellow_cards_over_25", label: "Sarı Kart 2.5 Üst", signals: [["home", "yellowOver25"], ["away", "yellowOver25"]], prior: "yellowOver25" },
  { key: "yellow_cards_over_35", label: "Sarı Kart 3.5 Üst", signals: [["home", "yellowOver35"], ["away", "yellowOver35"]], prior: "yellowOver35" },
  { key: "yellow_cards_over_45", label: "Sarı Kart 4.5 Üst", signals: [["home", "yellowOver45"], ["away", "yellowOver45"]], prior: "yellowOver45" },
  { key: "home_yellow_cards_over_05", label: "Ev Sahibi Sarı Kart 0.5 Üst", signals: [["home", "yellowForOver05"]], prior: "yellowForOver05" },
  { key: "home_yellow_cards_over_15", label: "Ev Sahibi Sarı Kart 1.5 Üst", signals: [["home", "yellowForOver15"]], prior: "yellowForOver15" },
  { key: "home_yellow_cards_over_25", label: "Ev Sahibi Sarı Kart 2.5 Üst", signals: [["home", "yellowForOver25"]], prior: "yellowForOver25" },
  { key: "away_yellow_cards_over_05", label: "Deplasman Sarı Kart 0.5 Üst", signals: [["away", "yellowForOver05"]], prior: "yellowForOver05" },
  { key: "away_yellow_cards_over_15", label: "Deplasman Sarı Kart 1.5 Üst", signals: [["away", "yellowForOver15"]], prior: "yellowForOver15" },
  { key: "away_yellow_cards_over_25", label: "Deplasman Sarı Kart 2.5 Üst", signals: [["away", "yellowForOver25"]], prior: "yellowForOver25" },
  { key: "red_card_yes", label: "Kırmızı Kart Var", signals: [["home", "redCard"], ["away", "redCard"]], prior: "redCard", combination: "union" },
  { key: "offsides_over_15", label: "Toplam Ofsayt 1.5 Üst", signals: [["home", "offsidesOver15"], ["away", "offsidesOver15"]], prior: "offsidesOver15" },
  { key: "offsides_over_25", label: "Toplam Ofsayt 2.5 Üst", signals: [["home", "offsidesOver25"], ["away", "offsidesOver25"]], prior: "offsidesOver25" },
  { key: "offsides_over_35", label: "Toplam Ofsayt 3.5 Üst", signals: [["home", "offsidesOver35"], ["away", "offsidesOver35"]], prior: "offsidesOver35" },
  { key: "home_offsides_over_05", label: "Ev Sahibi Ofsayt 0.5 Üst", signals: [["home", "offsidesForOver05"]], prior: "offsidesForOver05" },
  { key: "home_offsides_over_15", label: "Ev Sahibi Ofsayt 1.5 Üst", signals: [["home", "offsidesForOver15"]], prior: "offsidesForOver15" },
  { key: "home_offsides_over_25", label: "Ev Sahibi Ofsayt 2.5 Üst", signals: [["home", "offsidesForOver25"]], prior: "offsidesForOver25" },
  { key: "away_offsides_over_05", label: "Deplasman Ofsayt 0.5 Üst", signals: [["away", "offsidesForOver05"]], prior: "offsidesForOver05" },
  { key: "away_offsides_over_15", label: "Deplasman Ofsayt 1.5 Üst", signals: [["away", "offsidesForOver15"]], prior: "offsidesForOver15" },
  { key: "away_offsides_over_25", label: "Deplasman Ofsayt 2.5 Üst", signals: [["away", "offsidesForOver25"]], prior: "offsidesForOver25" },
  { key: "home_saves_over_15", label: "Ev Sahibi Kaleci Kurtarışı 1.5 Üst", signals: [["home", "savesForOver15"]], prior: "savesForOver15" },
  { key: "home_saves_over_25", label: "Ev Sahibi Kaleci Kurtarışı 2.5 Üst", signals: [["home", "savesForOver25"]], prior: "savesForOver25" },
  { key: "home_saves_over_35", label: "Ev Sahibi Kaleci Kurtarışı 3.5 Üst", signals: [["home", "savesForOver35"]], prior: "savesForOver35" },
  { key: "away_saves_over_15", label: "Deplasman Kaleci Kurtarışı 1.5 Üst", signals: [["away", "savesForOver15"]], prior: "savesForOver15" },
  { key: "away_saves_over_25", label: "Deplasman Kaleci Kurtarışı 2.5 Üst", signals: [["away", "savesForOver25"]], prior: "savesForOver25" },
  { key: "away_saves_over_35", label: "Deplasman Kaleci Kurtarışı 3.5 Üst", signals: [["away", "savesForOver35"]], prior: "savesForOver35" },
  { key: "saves_over_45", label: "Toplam Kurtarış 4.5 Üst", signals: [["home", "savesOver45"], ["away", "savesOver45"]], prior: "savesOver45" },
  { key: "saves_over_55", label: "Toplam Kurtarış 5.5 Üst", signals: [["home", "savesOver55"], ["away", "savesOver55"]], prior: "savesOver55" },
  { key: "saves_over_65", label: "Toplam Kurtarış 6.5 Üst", signals: [["home", "savesOver65"], ["away", "savesOver65"]], prior: "savesOver65" },
  { key: "throw_ins_over_255", label: "Toplam Taç 25.5 Üst", signals: [["home", "throwInsOver255"], ["away", "throwInsOver255"]], prior: "throwInsOver255" },
  { key: "throw_ins_over_295", label: "Toplam Taç 29.5 Üst", signals: [["home", "throwInsOver295"], ["away", "throwInsOver295"]], prior: "throwInsOver295" },
  { key: "home_throw_ins_over_125", label: "Ev Sahibi Taç 12.5 Üst", signals: [["home", "throwInsForOver125"]], prior: "throwInsForOver125" },
  { key: "home_throw_ins_over_145", label: "Ev Sahibi Taç 14.5 Üst", signals: [["home", "throwInsForOver145"]], prior: "throwInsForOver145" },
  { key: "home_throw_ins_over_165", label: "Ev Sahibi Taç 16.5 Üst", signals: [["home", "throwInsForOver165"]], prior: "throwInsForOver165" },
  { key: "away_throw_ins_over_125", label: "Deplasman Taç 12.5 Üst", signals: [["away", "throwInsForOver125"]], prior: "throwInsForOver125" },
  { key: "away_throw_ins_over_145", label: "Deplasman Taç 14.5 Üst", signals: [["away", "throwInsForOver145"]], prior: "throwInsForOver145" },
  { key: "away_throw_ins_over_165", label: "Deplasman Taç 16.5 Üst", signals: [["away", "throwInsForOver165"]], prior: "throwInsForOver165" },

];

function validRate(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

function getRate(profile, metric, minimumSamples = 3) {
  if (!profile) return null;
  // Blend venue performance with recent overall form instead of selecting one
  // window. The windows overlap, so sample confidence remains the largest
  // observed sample count rather than summing them as if independent.
  const sources = [
    { key: "venueLast10", weight: 0.5 },
    { key: "last5", weight: 0.3 },
    { key: "last10", weight: 0.2 }
  ];
  const usable = sources.map(source => {
    const summary = profile[source.key];
    const rate = validRate(summary?.rates?.[metric]);
    const samples = Number(summary?.rateSamples?.[metric] || 0);
    if (rate === null || !Number.isFinite(samples) || samples < minimumSamples) return null;
    return { rate, samples, windowMatches: Number(summary.matches || 0), weight: source.weight };
  }).filter(Boolean);
  if (!usable.length) {
    const fallback = profile.last15;
    const rate = validRate(fallback?.rates?.[metric]);
    const samples = Number(fallback?.rateSamples?.[metric] || 0);
    return rate === null || !Number.isFinite(samples) || samples < minimumSamples
      ? null : { rate, samples, windowMatches: Number(fallback.matches || 0) };
  }
  const weightTotal = usable.reduce((sum, item) => sum + item.weight, 0);
  const rate = usable.reduce((sum, item) => sum + item.rate * item.weight, 0) / weightTotal;
  return {
    rate: Number(rate.toFixed(2)),
    samples: Math.max(...usable.map(item => item.samples)),
    windowMatches: Math.max(...usable.map(item => item.windowMatches)),
    blendedSources: usable.length
  };
}

function getAverage(profile, metric, minimumSamples = 3) {
  if (!profile) return null;
  const sources = [
    { key: "venueLast10", weight: 0.5 },
    { key: "last5", weight: 0.3 },
    { key: "last10", weight: 0.2 }
  ];
  const usable = sources.map(source => {
    const summary = profile[source.key];
    const rawValue = summary?.averages?.[metric];
    const value = rawValue === null || rawValue === undefined ? NaN : Number(rawValue);
    const samples = Number(summary?.matches || 0);
    if (!Number.isFinite(value) || samples < minimumSamples) return null;
    return { value, samples, weight: source.weight };
  }).filter(Boolean);
  if (!usable.length) {
    const fallback = profile.last15;
    const rawValue = fallback?.averages?.[metric];
    const value = rawValue === null || rawValue === undefined ? NaN : Number(rawValue);
    const samples = Number(fallback?.matches || 0);
    return Number.isFinite(value) && samples >= minimumSamples
      ? { value, samples } : null;
  }
  const weight = usable.reduce((sum, item) => sum + item.weight, 0);
  return {
    value: usable.reduce((sum, item) => sum + item.value * item.weight, 0) / weight,
    samples: Math.max(...usable.map(item => item.samples))
  };
}

function averageAvailable(values) {
  const usable = values.filter(value => Number.isFinite(value));
  return usable.length ? usable.reduce((sum, value) => sum + value, 0) / usable.length : null;
}

function poissonTailAtLeastSix(lambda) {
  if (!Number.isFinite(lambda) || lambda < 0) return null;
  let term = Math.exp(-lambda);
  let cumulative = term;
  for (let k = 1; k <= 5; k++) {
    term *= lambda / k;
    cumulative += term;
  }
  return (1 - cumulative) * 100;
}

function goalMatchupEstimate(feature, marketKey, minimumSamples) {
  const home = feature.home;
  const away = feature.away;
  const rate = (profile, metric) => getRate(profile, metric, minimumSamples)?.rate ?? null;
  const pair = (attack, opposingConcession) => averageAvailable([attack, opposingConcession]);
  const homeFirst = pair(rate(home, "firstHalfScored"), rate(away, "firstHalfConceded"));
  const awayFirst = pair(rate(away, "firstHalfScored"), rate(home, "firstHalfConceded"));
  const homeSecond = pair(rate(home, "secondHalfScored"), rate(away, "secondHalfConceded"));
  const awaySecond = pair(rate(away, "secondHalfScored"), rate(home, "secondHalfConceded"));
  if (marketKey === "first_half_home_goal") return homeFirst;
  if (marketKey === "first_half_away_goal") return awayFirst;
  if (marketKey === "btts_h1" && homeFirst !== null && awayFirst !== null) return homeFirst * awayFirst / 100;
  if (marketKey === "btts_h2" && homeSecond !== null && awaySecond !== null) return homeSecond * awaySecond / 100;
  if (marketKey === "both_halves_btts" &&
      [homeFirst, awayFirst, homeSecond, awaySecond].every(Number.isFinite)) {
    return homeFirst * awayFirst * homeSecond * awaySecond / 1000000;
  }
  if (marketKey === "six_plus_goals") {
    const homeFor = getAverage(home, "gf", minimumSamples)?.value;
    const awayAgainst = getAverage(away, "ga", minimumSamples)?.value;
    const awayFor = getAverage(away, "gf", minimumSamples)?.value;
    const homeAgainst = getAverage(home, "ga", minimumSamples)?.value;
    const homeExpected = averageAvailable([homeFor, awayAgainst]);
    const awayExpected = averageAvailable([awayFor, homeAgainst]);
    if (homeExpected !== null && awayExpected !== null) {
      return poissonTailAtLeastSix(homeExpected + awayExpected);
    }
  }
  return null;
}

function getLeaguePrior(feature, metric, minimum) {
  const baseline = feature?.leagueBaseline;
  const rate = validRate(baseline?.rates?.[metric]);
  const samples = Number(baseline?.rateSamples?.[metric] || 0);
  if (rate === null || !Number.isFinite(samples) || samples < minimum) return null;
  return { rate, samples };
}

function shrink(signal, prior, priorStrength) {
  if (!prior) return signal.rate;
  return (signal.rate * signal.samples + prior.rate * priorStrength) /
    (signal.samples + priorStrength);
}

function confidenceFor(signals, prior) {
  const counts = signals.map(signal => signal.samples);
  const minSamples = Math.min(...counts);
  const maxSamples = Math.max(...counts);
  const spread = Math.max(...signals.map(signal => signal.adjustedRate)) -
    Math.min(...signals.map(signal => signal.adjustedRate));
  const sampleScore = Math.min(70, minSamples * 7);
  const leagueScore = prior ? Math.min(20, prior.samples / 5) : 0;
  const agreementScore = Math.max(0, 10 - spread / 5);
  const score = Math.round(Math.min(100, sampleScore + leagueScore + agreementScore));
  return {
    score,
    level: score >= 75 ? "yüksek" : score >= 50 ? "orta" : "düşük",
    minSignalSamples: minSamples,
    maxSignalSamples: maxSamples,
    signalSpread: Number(spread.toFixed(1)),
    leaguePriorSamples: prior?.samples || 0
  };
}

function predictMarkets(feature, options = {}) {
  const config = { ...DEFAULTS, ...options };
  if (!feature || typeof feature !== "object") {
    return { modelVersion: MODEL_VERSION, status: "rejected", reason: "Maç özellik verisi yok", markets: [] };
  }
  const kickoff = Date.parse(feature.kickoff || "");
  const cutoff = Date.parse(feature.dataCutoff || "");
  if (!Number.isFinite(kickoff) || !Number.isFinite(cutoff) || cutoff >= kickoff) {
    return { modelVersion: MODEL_VERSION, status: "rejected", reason: "Maç öncesi veri kesimi doğrulanamadı", markets: [] };
  }
  if (options.home && String(options.home) !== String(feature.homeTeam) ||
      options.away && String(options.away) !== String(feature.awayTeam)) {
    return { modelVersion: MODEL_VERSION, status: "rejected", reason: "Ev sahibi/deplasman eşleşmesi uyuşmuyor", markets: [] };
  }

  const markets = MARKET_DEFINITIONS.map(definition => {
    const signals = definition.signals.map(([team, metric]) => ({
      team,
      metric,
      raw: getRate(feature[team], metric, config.minSamplesPerSignal)
    }));
    if (signals.some(signal => !signal.raw)) {
      return {
        marketKey: definition.key,
        market: definition.label,
        probability: null,
        eligible: false,
        reason: "Gerekli takım geçmişi veya pazar örnek sayısı eksik"
      };
    }

    const prior = getLeaguePrior(feature, definition.prior, config.minLeaguePriorSamples);
    const adjusted = signals.map(signal => ({
      ...signal.raw,
      team: signal.team,
      metric: signal.metric,
      adjustedRate: shrink(signal.raw, prior, config.priorStrength)
    }));
    const baseProbability = definition.combination === "union"
      ? (1 - adjusted.reduce((remaining, signal) => remaining * (1 - signal.adjustedRate / 100), 1)) * 100
      : adjusted.reduce((sum, signal) => sum + signal.adjustedRate, 0) / adjusted.length;
    const matchupEstimate = goalMatchupEstimate(feature, definition.key, config.minSamplesPerSignal);
    // The five-fold training-only weight search selected zero for every tested goal market.
    // Keep matchup features for diagnostics, but do not let an unvalidated fixed blend
    // alter production probabilities.
    const matchupWeight = 0;
    const probability = baseProbability * (1 - matchupWeight) +
      (matchupEstimate ?? baseProbability) * matchupWeight;
    const confidence = confidenceFor(adjusted, prior);
    const enoughSamples = adjusted.every(signal => signal.samples >= config.minSamplesPerSignal);
    return {
      marketKey: definition.key,
      market: definition.label,
      probability: Number(probability.toFixed(1)),
      modelComponents: matchupEstimate === null ? null : {
        teamFormProbability: Number(baseProbability.toFixed(2)),
        attackVsDefenseProbability: Number(matchupEstimate.toFixed(2)),
        defensiveMatchupWeight: matchupWeight
      },
      eligible: enoughSamples,
      positiveThreshold: POSITIVE_THRESHOLDS[definition.key],
      positiveEligible: enoughSamples &&
        POSITIVE_THRESHOLDS[definition.key] !== null &&
        probability >= POSITIVE_THRESHOLDS[definition.key],
      reason: !enoughSamples
        ? "Asgari örnek sayısı karşılanmadı"
        : POSITIVE_THRESHOLDS[definition.key] === null
          ? "Pozitif seçim holdout testinde doğrulanmadı"
          : probability < POSITIVE_THRESHOLDS[definition.key]
            ? "Pozitif seçim eşiğinin altında" : null,
      confidence,
      evidence: adjusted.map(signal => ({
        teamSide: signal.team,
        metric: signal.metric,
        observedRate: Number(signal.rate.toFixed(1)),
        samples: signal.samples,
        adjustedRate: Number(signal.adjustedRate.toFixed(1))
      })),
      leaguePrior: prior ? { rate: prior.rate, samples: prior.samples } : null
    };
  });

  return {
    modelVersion: MODEL_VERSION,
    status: "ready",
    match: {
      matchId: String(feature.matchId || ""),
      home: feature.homeTeam,
      away: feature.awayTeam,
      kickoff: feature.kickoff,
      dataCutoff: feature.dataCutoff
    },
    dataQuality: feature.dataQuality || null,
    markets
  };
}

module.exports = { MODEL_VERSION, MARKET_DEFINITIONS, POSITIVE_THRESHOLDS, predictMarkets };
