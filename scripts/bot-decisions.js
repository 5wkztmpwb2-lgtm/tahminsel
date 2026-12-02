
(function (root, factory) {
  const api = factory();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  root.TahminselBot = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const betRules = (typeof globalThis !== "undefined" && globalThis.TahminselBetRules) || (typeof require === "function" ? require("./bet-market-rules.js") : null);

  const DEFAULTS = {
    minSamples: 1,
    minEdge: 2,
    minExpectedValue: 2.5,
    minOdds: 1.2,
    maxOdds: 15,
    maxAgeHours: 24
  };

  function num(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }

    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function probability(value) {
    const p = num(value);
    if (p === null) return null;

    const result = p > 1 ? p / 100 : p;

    return result >= 0 && result <= 1 ? result : null;
  }

  function normalize(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/ı/g, "i")
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .replace(/\s+/g, " ");
  }

  function numberIn(value) {
    const match = String(value || "").match(/\d+(?:[.,]\d+)?/);
    return match ? Number(match[0].replace(",", ".")) : null;
  }

  function side(value) {
    const v = normalize(value);

    if (["var", "yes", "evet"].includes(v)) return "yes";
    if (["yok", "no", "hayir"].includes(v)) return "no";

    if (/^(ust|over)(\s|$)/.test(v)) return "over";
    if (/^(alt|under)(\s|$)/.test(v)) return "under";

    return v;
  }

  function lineOf(item) {
    const direct = num(item.point ?? item.line);
    if (direct !== null) return direct;

    return numberIn(item.name);
  }

  function sameNumber(a, b) {
    if (a === null || b === null) return a === b;
    return Math.abs(a - b) < 0.000001;
  }

  function definition(model) {
    const name = normalize(model.name);

    const definitions = {
      "model mac sonucu": {
        key: "h2h_3_way",
        keys: ["h2h_3_way"],
        type: "threeway"
      },
      "model ilk yari mac sonucu": {
        key: "h2h_3_way_h1",
        keys: ["h2h_3_way_h1"],
        type: "threeway"
      },
      "model ikinci yari mac sonucu": {
        key: "h2h_3_way_h2",
        keys: ["h2h_3_way_h2"],
        type: "threeway"
      },
      "model beraberlikte iade": {
        key: "draw_no_bet",
        keys: ["draw_no_bet"],
        type: "threeway"
      },
      "model gol yemeden kazanir": {
        key: "win_to_nil",
        keys: ["win_to_nil"],
        type: "threeway"
      },
      "model gol yemeden kalir": {
        key: "clean_sheet",
        keys: ["clean_sheet"],
        type: "threeway"
      },
      "model cifte sans": {
        key: "double_chance",
        keys: ["double_chance"],
        type: "doublechance"
      },
      "model toplam gol": {
        key: "alternate_totals",
        keys: ["alternate_totals", "totals"],
        type: "total"
      },
      "model iy ms": {
        key: "halftime_fulltime",
        keys: ["halftime_fulltime"],
        type: "combo"
      },
      "model karsilikli gol": {
        key: "btts",
        keys: ["btts"],
        type: "binary"
      },
      "model ilk yari karsilikli gol": {
        key: "btts_h1",
        keys: ["btts_h1"],
        type: "binary"
      },
      "model ilk yari sonucu ve karsilikli gol": {
        key: "first_half_result_btts",
        keys: ["first_half_result_btts"],
        type: "firsthalfcombo"
      },
      "model ikinci yari karsilikli gol": {
        key: "btts_h2",
        keys: ["btts_h2"],
        type: "binary"
      },
      "model her iki yarida karsilikli gol": {
        key: "model_both_halves_btts",
        keys: [],
        type: "binary"
      },
      "model her iki yarida 1 5 ust": {
        key: "model_both_halves_over15",
        keys: [],
        type: "binary"
      },
      "model her iki yarida kg ve 2 5 ust": {
        key: "model_both_halves_btts_over25",
        keys: [],
        type: "binary"
      },
      "model kg var ve 2 5 ust": {
        key: "model_btts_over25",
        keys: [],
        type: "binary"
      },
      "model kg var ve 3 5 ust": {
        key: "model_btts_over35",
        keys: [],
        type: "binary"
      },
      "ilk yari karsilikli gol": {
        key: "btts_h1",
        keys: ["btts_h1"],
        type: "binary"
      },
      "ikinci yari karsilikli gol": {
        key: "btts_h2",
        keys: ["btts_h2"],
        type: "binary"
      },
      "ilk yari toplam gol": {
        key: "totals_h1",
        keys: ["totals_h1", "alternate_totals_h1"],
        type: "total"
      },
      "ikinci yari toplam gol": {
        key: "alternate_totals_h2",
        keys: ["alternate_totals_h2", "totals_h2"],
        type: "total"
      },
      "model her iki yarida karsilikli gol": {
        key: "model_both_halves_btts",
        keys: [],
        type: "binary"
      },
      "model her iki yarida 1 5 ust": {
        key: "model_both_halves_over15",
        keys: [],
        type: "binary"
      },
      "model her iki yarida kg ve 2.5 ust": {
        key: "model_both_halves_btts_over25",
        keys: [],
        type: "binary"
      },
      "mac toplam korner": {
        key: "alternate_totals_corners",
        keys: ["alternate_totals_corners"],
        type: "total"
      },
      "ev sahibi korner": {
        key: "alternate_team_totals_corners",
        keys: ["alternate_team_totals_corners"],
        type: "team",
        team: "home"
      },
      "deplasman korner": {
        key: "alternate_team_totals_corners",
        keys: ["alternate_team_totals_corners"],
        type: "team",
        team: "away"
      },
      "toplam sari kart": {
        key: "alternate_totals_cards",
        keys: ["alternate_totals_cards"],
        type: "total"
      },
      "toplam kirmizi kart": {
        key: "model_only_total_red_cards",
        keys: [],
        type: "total"
      },
      "mac toplam sut": {
        key: "model_only_total_shots",
        keys: [],
        type: "total"
      },
      "isabetli sut": {
        key: "model_only_shots_on_target",
        keys: [],
        type: "total"
      },
      "mac toplam faul": {
        key: "model_only_total_fouls",
        keys: [],
        type: "total"
      },
      "ilk yari toplam korner": {
        key: "model_only_corners_h1",
        keys: [],
        type: "total"
      },
      "ikinci yari toplam korner": {
        key: "model_only_corners_h2",
        keys: [],
        type: "total"
      },
      "model dogru skor": {
        key: "correct_score",
        keys: ["correct_score"],
        type: "correctscore"
      },
      "model ilk yari dogru skor": {
        key: "correct_score_h1",
        keys: ["correct_score_h1"],
        type: "correctscore"
      }
    };

    const playerKeys = {
      player_goal: { key: "player_goal", keys: [], type: "binary" },
      player_assist: { key: "player_assist", keys: [], type: "binary" },
      player_card: { key: "player_card", keys: [], type: "binary" }
    };
    const marketKey = String(model.market_key || model.marketKey || "");
    return playerKeys[marketKey] || definitions[name] || null;
  }

  function isFresh(stamp, config) {
    if (!stamp) return false;

    const time = Date.parse(stamp);
    if (!Number.isFinite(time)) return false;

    const age = Date.now() - time;

    return age >= 0 &&
      age <= config.maxAgeHours * 3600000;
  }

  function matchOddsResult(result, match) {
    if (!match) return true;

    const normalizeTeam = value =>
      normalize(value).replace(/\s/g, "");

    const parts = String(result.match || "").split(" - ");

    if (parts.length !== 2) return false;

    return (
      normalizeTeam(parts[0]) === normalizeTeam(match.home) &&
      normalizeTeam(parts[1]) === normalizeTeam(match.away) &&
      (!match.leagueSlug || result.league === match.leagueSlug || (Array.isArray(match.oddsSourceLeagues) && match.oddsSourceLeagues.includes(result.league)))
    );
  }

  function modelSide(outcome, type, match) {
    if (type === "firsthalfcombo") return betRules ? betRules.normalizeSelection(outcome.name, "firstHalfCombo", match) : null;
    if (type === "combo") {
      const value = normalize(outcome.name).replace(/\s+/g, "");
      const aliases = {
        "homehome": "11", "homedraw": "1x", "homeaway": "12",
        "drawhome": "x1", "drawdraw": "xx", "drawaway": "x2",
        "awayhome": "21", "awaydraw": "2x", "awayaway": "22",
        "1/1": "11", "1/x": "1x", "1/2": "12",
        "x/1": "x1", "x/x": "xx", "x/2": "x2",
        "2/1": "21", "2/x": "2x", "2/2": "22"
      };
      return aliases[value] || value;
    }

    if (type !== "threeway") {
      return side(outcome.name);
    }

    const value = normalize(outcome.name);

    if (["beraberlik", "draw", "tie", "x"].includes(value)) {
      return "draw";
    }

    if (
      value === "ev sahibi" ||
      value === normalize(match?.home)
    ) {
      return "home";
    }

    if (
      value === "deplasman" ||
      value === normalize(match?.away)
    ) {
      return "away";
    }

    return value;
  }

  function parseCorrectScore(value, match) {
    const parts = String(value || "").split("|");

    if (parts.length !== 2) return null;

    function parsePart(part) {
      const index = part.lastIndexOf(":");
      if (index < 1) return null;

      const team = normalize(part.slice(0, index));
      const goals = Number(part.slice(index + 1).trim());

      if (
        !Number.isInteger(goals) ||
        goals < 0 ||
        goals > 20
      ) {
        return null;
      }

      return { team, goals };
    }

    const first = parsePart(parts[0]);
    const second = parsePart(parts[1]);

    if (!first || !second) return null;

    const home = normalize(match?.home);
    const away = normalize(match?.away);

    if (first.team === home && second.team === away) {
      return {
        homeGoals: first.goals,
        awayGoals: second.goals
      };
    }

    if (first.team === away && second.team === home) {
      return {
        homeGoals: second.goals,
        awayGoals: first.goals
      };
    }

    return null;
  }

  function joinCorrectScoreMarket(
    model,
    realMarket,
    book,
    match,
    def
  ) {
    const modelOutcomes = Array.isArray(model.outcomes)
      ? model.outcomes
      : [];

    const realOutcomes = Array.isArray(realMarket.outcomes)
      ? realMarket.outcomes
      : [];

    const paired = [];

    for (const real of realOutcomes) {
      const score = parseCorrectScore(real.name, match);
      const odds = num(real.price);

      if (!score || odds === null || odds <= 1) continue;

      const prediction = modelOutcomes.find(item => {
        const modelScore = parseCorrectScore(item.name, match);

        return modelScore &&
          modelScore.homeGoals === score.homeGoals &&
          modelScore.awayGoals === score.awayGoals;
      });

      if (!prediction) continue;

      paired.push({
        name: prediction.name,
        odds,
        model_probability: prediction.model_probability
      });
    }

    const uniqueScores = new Set(
      paired.map(item => item.name)
    );

    if (paired.length !== 81 || uniqueScores.size !== 81) {
      return null;
    }

    return {
      category: model.category || "Doğru Skor",
      name: model.name,
      market_key: def.key,
      outcomeCount: 81,
      samples: num(model.samples) || 0,
      bookmaker: book.name,
      updatedAt: realMarket.updatedAt || book.updatedAt,
      outcomes: paired
    };
  }

  function buildModelOnlyMarkets(model, def) {
    const outcomes = Array.isArray(model.outcomes) ? model.outcomes : [];
    const groups = new Map();
    const lineTypes = ["total", "team"];

    for (const outcome of outcomes) {
      const modelP = probability(outcome.model_probability);
      if (modelP === null) continue;
      const point = lineTypes.includes(def.type)
        ? num(outcome.point ?? lineOf(outcome))
        : null;
      if (lineTypes.includes(def.type) && point === null) continue;
      const key = point === null ? "none" : String(point);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({
        name: outcome.name,
        point,
        description: outcome.description || model.description || model.playerName || null,
        odds: null,
        model_probability: outcome.model_probability
      });
    }

    return [...groups.entries()].map(([key, paired]) => ({
      category: model.category || "Diğer",
      name: model.name,
      market_key: def.key,
      source_market_key: def.key,
      point: key === "none" ? null : Number(key),
      outcomeCount: paired.length,
      samples: num(model.samples) || 0,
      bookmaker: null,
      updatedAt: null,
      modelOnly: true,
      outcomes: paired
    }));
  }

  function joinModelAndOdds(modelMarkets, oddsData, match) {
    const models = Array.isArray(modelMarkets)
      ? modelMarkets
      : [];

    const results = Array.isArray(oddsData)
      ? oddsData
      : (
          oddsData && Array.isArray(oddsData.results)
            ? oddsData.results
            : []
        );

    const joined = [];

    for (const model of models) {
      const def = definition(model);
      if (!def) continue;

      const acceptedKeys = def.keys || [def.key];
      const samples = num(model.samples) || 0;

      if (samples < DEFAULTS.minSamples) continue;

      const modelOutcomes = Array.isArray(model.outcomes)
        ? model.outcomes
        : [];

      for (const result of results) {
        if (!matchOddsResult(result, match)) continue;

        for (const book of result.bookmakers || []) {
          for (const realMarket of book.markets || []) {
            if (!acceptedKeys.includes(realMarket.key) && betRules?.identifyMarket(realMarket)?.key !== def.key) continue;

            if (def.type === "correctscore") {
              const joinedMarket = joinCorrectScoreMarket(
                model,
                realMarket,
                book,
                match,
                def
              );

              if (joinedMarket) {
                joined.push(joinedMarket);
              }

              continue;
            }

            const groups = new Map();

            for (const real of realMarket.outcomes || []) {
              const point = ["binary", "threeway", "doublechance", "combo", "firsthalfcombo"].includes(def.type)
                ? null
                : lineOf(real);

              const team = def.type === "team"
                ? normalize(real.description)
                : "";

              if (def.type === "team") {
                const expectedTeam = normalize(
                  def.team === "home"
                    ? match?.home
                    : match?.away
                );

                if (!expectedTeam || team !== expectedTeam) {
                  continue;
                }
              }

              const groupKey = `${point ?? "none"}|${team}`;

              if (!groups.has(groupKey)) {
                groups.set(groupKey, []);
              }

              groups.get(groupKey).push(real);
            }

            for (const [groupKey, realOutcomes] of groups) {
              const pointText = groupKey.split("|")[0];

              const point = pointText === "none"
                ? null
                : Number(pointText);

              const paired = [];

              for (const real of realOutcomes) {
                const realSide = modelSide(
                  { name: real.name },
                  def.type,
                  match
                );

                const prediction = modelOutcomes.find(item => {
                  if (
                    modelSide(item, def.type, match) !== realSide
                  ) {
                    return false;
                  }

                  if (
                    ["binary", "threeway", "doublechance", "combo", "firsthalfcombo"].includes(def.type)
                  ) {
                    return true;
                  }

                  return sameNumber(
                    numberIn(item.name),
                    point
                  );
                });

                if (!prediction) continue;

                const odds = num(real.price);

                if (odds === null || odds <= 1) continue;

                paired.push({
                  name: prediction.name,
                  point,
                  description: real.description || null,
                  odds,
                  model_probability: prediction.model_probability
                });
              }

              const expectedCount =
                num(model.outcomeCount) ||
                (["threeway", "doublechance"].includes(def.type)
                  ? 3
                  : def.type === "combo" ? 9
                : def.type === "firsthalfcombo" ? 6 : 2);

              const uniqueSides = new Set(
                paired.map(item =>
                  modelSide(
                    { name: item.name },
                    def.type,
                    match
                  )
                )
              );

              if (
                paired.length !== expectedCount ||
                uniqueSides.size !== expectedCount
              ) {
                continue;
              }

              joined.push({
                category: model.category || "Diğer",
                name: model.name,
                market_key: def.key,
                source_market_key: realMarket.key,
                sourceProvider: result.sourceProvider || "unknown",
                point,
                outcomeCount: expectedCount,
                samples,
                bookmaker: book.name,
                updatedAt:
                  realMarket.updatedAt || book.updatedAt,
                outcomes: paired
              });
            }
          }
        }
      }
    }

    // Model tanımı bulunmayan sağlayıcı pazarları da dışarıda bırakma.
    // Bağımsız istatistik modeli yoksa, aynı sağlayıcı/bookmaker pazarındaki
    // oranları normalize ederek yalnızca piyasa-kökenli bir tercih üret.
    for (const result of results) {
      if (!matchOddsResult(result, match)) continue;
      for (const book of result.bookmakers || []) {
        for (const realMarket of book.markets || []) {
          const recognizedModel = models.some(model => {
            const def = definition(model);
            return def && ((def.keys || [def.key]).includes(realMarket.key) || betRules?.identifyMarket(realMarket)?.key === def.key);
          });
          if (recognizedModel) continue;
          // Tanımı ve sonuçlandırma kuralı doğrulanmayan sağlayıcı pazarları bot seçimine alınmaz.
          const betRule = betRules && betRules.identifyMarket(realMarket);
          if (!betRule) continue;
          const groups = new Map();
          for (const real of realMarket.outcomes || []) {
            const odds = num(real.price);
            if (!real.name || odds === null || odds <= 1) continue;
            const point = num(real.point);
            const team = String(real.description || "");
            const groupKey = `${point ?? "none"}|${normalize(team)}`;
            if (!groups.has(groupKey)) groups.set(groupKey, []);
            groups.get(groupKey).push({ ...real, odds, point, team });
          }
          for (const [groupKey, outcomes] of groups) {
            const pointText = groupKey.split("|")[0];
            const point = pointText === "none" ? null : Number(pointText);
            if (!betRules.validateOutcomes(betRule, outcomes, match)) continue;
            const alreadyJoined = joined.some(item =>
              item.source_market_key === realMarket.key &&
              item.bookmaker === book.name &&
              String(item.sourceProvider || "unknown") === String(result.sourceProvider || "unknown") &&
              sameNumber(item.point ?? null, point)
            );
            if (alreadyJoined || outcomes.length < 1) continue;
            const implied = outcomes.map(item => 1 / item.odds);
            const total = implied.reduce((sum, value) => sum + value, 0);
            if (!(total > 0)) continue;
            const marketKey = String(realMarket.key || "");
            const normalized = outcomes.map((item, index) => {
              const rawName = String(item.name || "");
              const normalizedName = normalize(rawName);
              let displayName = rawName;
              if (["h2h_3_way","h2h_3_way_h1","h2h_3_way_h2","draw_no_bet","clean_sheet","win_to_nil"].includes(marketKey)) {
                if (normalizedName === normalize(match?.home) || /^(ms|iy|1y)?\s*1$/.test(normalizedName.replace(/\s+/g,""))) displayName = "Ev Sahibi";
                else if (normalizedName === normalize(match?.away) || /^(ms|iy|1y)?\s*2$/.test(normalizedName.replace(/\s+/g,""))) displayName = "Deplasman";
                else if (["draw","tie","x","beraberlik"].includes(normalizedName) || /^(ms|iy|1y)?\s*x$/.test(normalizedName.replace(/\s+/g,""))) displayName = "Beraberlik";
              } else if (marketKey === "double_chance") {
                const aliases = {"1ve0":"1X","0ve1":"1X","1ve2":"12","2ve1":"12","0ve2":"X2","2ve0":"X2","1x":"1X","12":"12","x2":"X2"};
                displayName = aliases[normalizedName.replace(/\s+/g,"")] || rawName;
              } else if (marketKey === "halftime_fulltime") {
                const aliases = {"homehome":"1/1","homedraw":"1/X","homeaway":"1/2","drawhome":"X/1","drawdraw":"X/X","drawaway":"X/2","awayhome":"2/1","awaydraw":"2/X","awayaway":"2/2"};
                displayName = aliases[normalizedName.replace(/\s+/g,"")] || rawName;
              } else if (["btts","btts_h1","btts_h2"].includes(marketKey)) {
                if (["yes","var","evet"].includes(normalizedName)) displayName = "Var";
                else if (["no","yok","hayir"].includes(normalizedName)) displayName = "Yok";
              } else if (/totals|alternate_totals/.test(marketKey)) {
                const direction = side(rawName);
                if (direction === "over") displayName = point === null ? "Üst" : "Üst " + point;
                else if (direction === "under") displayName = point === null ? "Alt" : "Alt " + point;
              }
              return {
                name: displayName,
                originalName: rawName,
                point,
                description: item.description || null,
                odds: item.odds,
                model_probability: Number(((outcomes.length > 1 ? implied[index] / total : implied[index]) * 100).toFixed(3))
              };
            });
            const categoryText = normalize(marketKey + " " + String(realMarket.name || ""));
            const category = /h2h|double.?chance|draw.?no.?bet|halftime.?fulltime/.test(categoryText) ? "Maç Sonucu" :
              /corner|korner/.test(categoryText) ? "Korner" :
              /throw|tac/.test(categoryText) ? "Taç" :
              /shot|sut/.test(categoryText) ? "Şut" :
              /card|kart|booking/.test(categoryText) ? "Kart" :
              /foul|faul/.test(categoryText) ? "Faul" :
              /offside|ofsayt/.test(categoryText) ? "Ofsayt" :
              /goal.?kick|kale.?vur/.test(categoryText) ? "Kale Vuruşu" :
              /save|kurtaris/.test(categoryText) ? "Kurtarış" :
              /btts|both.?teams|karsilikli.?gol|kg/.test(categoryText) ? "KG" :
              /player|oyuncu|assists|scorer/.test(categoryText) ? "Oyuncu" :
              /team.?total|team.?to.?score|home.?team|away.?team/.test(categoryText) ? "Takım" :
              /correct.?score|dogru.?skor|scoreline/.test(categoryText) ? "Skor" :
              /goal|gol|score|total|totals/.test(categoryText) ? "Gol" :
              /handicap|spread/.test(categoryText) ? "Handikap" : "Diğer";
            joined.push({
              category,
              name: realMarket.name || realMarket.key || "Bahis pazarı",
              market_key: realMarket.key,
              source_market_key: realMarket.key,
              sourceProvider: result.sourceProvider || "unknown",
              description: outcomes[0]?.description || null,
              point,
              outcomeCount: normalized.length,
              samples: 1,
              bookmaker: book.name || book.key || result.sourceProvider || "Sağlayıcı",
              updatedAt: realMarket.updatedAt || book.updatedAt || result.updatedAt || null,
              modelOnly: false,
              marketOddsFallback: true,
              outcomes: normalized
            });
          }
        }
      }
    }

    // Gerçek, güncel ve aynı maça ait oranla eşleşmeyen model pazarları
    // seçim havuzuna alınmaz. Oransız tahmin, bahis önerisi değildir.

    return joined;
  }

  function evaluateCorrectScoreMarket(market, config) {
    const samples = num(market.samples) || 0;

    if (samples < config.minSamples) {
      return {
        pick: null,
        reason: "Yetersiz geçmiş maç örneği",
        samples
      };
    }

    if (!isFresh(market.updatedAt, config)) {
      return {
        pick: null,
        reason: "Oran verisi güncel değil",
        samples
      };
    }

    const outcomes = Array.isArray(market.outcomes)
      ? market.outcomes
      : [];

    const valid = outcomes.map(item => ({
      ...item,
      odds: num(item.odds ?? item.price),
      modelP: probability(item.model_probability)
    })).filter(item =>
      item.odds !== null &&
      item.odds > 1 &&
      item.modelP !== null
    );

    const unique = new Set(
      valid.map(item => item.name)
    );

    if (valid.length !== 81 || unique.size !== 81) {
      return {
        pick: null,
        reason: "81 skor seçeneğinin tamamı gerekli",
        samples
      };
    }

    const impliedTotal = valid.reduce(
      (sum, item) => sum + 1 / item.odds,
      0
    );

    const modelTotal = valid.reduce(
      (sum, item) => sum + item.modelP,
      0
    );

    if (impliedTotal <= 0 || modelTotal <= 0) {
      return {
        pick: null,
        reason: "Geçersiz olasılık verisi",
        samples
      };
    }

    const confidence = samples / (samples + 10);

    const candidates = valid.map(item => {
      const marketP = (1 / item.odds) / impliedTotal;
      const normalizedModelP = item.modelP / modelTotal;

      const adjustedP =
        marketP +
        (normalizedModelP - marketP) * confidence;

      const edge = (adjustedP - marketP) * 100;
      const ev = (adjustedP * item.odds - 1) * 100;

      return {
        selection: item.name,
        point: null,
        description: null,
        odds: item.odds,
        modelProbability: Number(
          (adjustedP * 100).toFixed(2)
        ),
        rawModelProbability: Number(
          (normalizedModelP * 100).toFixed(2)
        ),
        marketProbability: Number(
          (marketP * 100).toFixed(2)
        ),
        edge: Number(edge.toFixed(2)),
        expectedValue: Number(ev.toFixed(2)),
        riskPercent: Number(((1 - adjustedP) * 100).toFixed(1)),
        riskLevel: (1 - adjustedP) >= 0.8 ? "Rất cao" : (1 - adjustedP) >= 0.65 ? "Cao" : (1 - adjustedP) >= 0.4 ? "Orta" : "Düşük",
        surpriseCandidate: item.odds >= 3.5 && edge > 0 && ev > 0,
        bookmaker: market.bookmaker,
        samples
      };
    });

    candidates.sort(
      (a, b) => b.expectedValue - a.expectedValue
    );

    const outcomeCombo = ["halftime_fulltime", "first_half_result_btts"].includes(market.market_key);
    const best = outcomeCombo
      ? candidates.slice().sort((a, b) => b.rawModelProbability - a.rawModelProbability)[0]
      : candidates[0];

    if (best.edge < config.minEdge) {
      return {
        pick: null,
        preferred: best,
        reason: "Model tercihi var; oran avantajı yeterli değil",
        samples
      };
    }

    if (best.expectedValue < config.minExpectedValue) {
      return {
        pick: null,
        preferred: best,
        reason: "Model tercihi var; beklenen değer eşiği karşılanmadı",
        samples
      };
    }

    return {
      pick: best,
      preferred: best,
      reason: "Oran avantajı ve beklenen değer uygun",
      samples
    };
  }

  function evaluateModelOnlyMarket(market, samples) {
    if (samples < DEFAULTS.minSamples) {
      return { pick: null, preferred: null, reason: "Geçmiş veri örneği bulunamadı", samples };
    }
    const outcomes = Array.isArray(market.outcomes) ? market.outcomes : [];
    const valid = outcomes.map(item => ({
      ...item,
      modelP: probability(item.model_probability)
    })).filter(item => item.modelP !== null);

    if (!valid.length) {
      return { pick: null, preferred: null, reason: "Geçerli model olasılığı bulunamadı", samples };
    }

    valid.sort((a, b) => b.modelP - a.modelP);
    const best = valid[0];
    const pick = {
      selection: best.name,
      point: best.point ?? null,
      description: best.description || null,
      odds: null,
      modelProbability: Number((best.modelP * 100).toFixed(2)),
      rawModelProbability: Number((best.modelP * 100).toFixed(2)),
      marketProbability: null,
      edge: null,
      expectedValue: null,
      riskPercent: Number(((1 - best.modelP) * 100).toFixed(1)),
      riskLevel: (1 - best.modelP) >= 0.8 ? "Çok yüksek" : (1 - best.modelP) >= 0.65 ? "Yüksek" : (1 - best.modelP) >= 0.4 ? "Orta" : "Düşük",
      surpriseCandidate: false,
      bookmaker: null,
      samples,
      modelOnly: true
    };

    return {
      pick,
      preferred: pick,
      valueQualified: false,
      reason: "Model tahmini üretildi; gerçek oran bulunmadığı için değer analizi yapılmadı",
      samples
    };
  }

  function evaluateOddsOnlyMarket(market, samples = 0) {
    const outcomes = Array.isArray(market.outcomes) ? market.outcomes : [];
    const expectedCount = Number(market.outcomeCount) || 2;
    if (expectedCount < 2 || outcomes.length !== expectedCount) {
      return { pick: null, preferred: null, reason: "Oran seçenekleri eksik", samples };
    }
    const valid = outcomes.map(item => ({
      ...item,
      odds: num(item.odds ?? item.price)
    })).filter(item => item.name && item.odds !== null && item.odds > 1);
    if (valid.length !== expectedCount) {
      return { pick: null, preferred: null, reason: "Oran seçenekleri eksik", samples };
    }
    const implied = valid.map(item => 1 / item.odds);
    const total = implied.reduce((sum, value) => sum + value, 0);
    if (!(total > 0)) {
      return { pick: null, preferred: null, reason: "Geçersiz bahis oranları", samples };
    }
    const ranked = valid.map((item, index) => ({
      item,
      probability: implied[index] / total
    })).sort((a, b) => b.probability - a.probability);
    const best = ranked[0];
    const pick = {
      selection: best.item.name,
      point: best.item.point ?? null,
      description: best.item.description || null,
      odds: best.item.odds,
      modelProbability: null,
      rawModelProbability: null,
      marketProbability: Number((best.probability * 100).toFixed(2)),
      edge: null,
      expectedValue: null,
      riskPercent: Number(((1 - best.probability) * 100).toFixed(1)),
      riskLevel: (1 - best.probability) >= 0.8 ? "Çok yüksek" : (1 - best.probability) >= 0.65 ? "Yüksek" : (1 - best.probability) >= 0.4 ? "Orta" : "Düşük",
      surpriseCandidate: false,
      bookmaker: market.bookmaker || null,
      sourceProvider: market.sourceProvider || null,
      probabilitySource: "Oranlardan türetilen olasılık",
      samples
    };
    return {
      pick,
      preferred: pick,
      reason: "Model geçmişi bulunmayan pazarda normalize oran olasılığı kullanıldı",
      samples
    };
  }

  function evaluateMarket(market, options) {
    const config = {
      ...DEFAULTS,
      ...(options || {})
    };

    const samples = num(market.samples) || 0;

    if (market.marketOddsFallback === true) {
      if (!isFresh(market.updatedAt, config)) {
        return { pick: null, preferred: null, reason: "Oran verisi güncel değil", samples };
      }
      return evaluateOddsOnlyMarket(market, samples);
    }

    if (market.modelOnly === true) {
      return {
        pick: null,
        preferred: null,
        reason: "Gerçek ve güncel sağlayıcı oranı bulunamadı",
        samples
      };
    }

    if (
      market.market_key === "correct_score" ||
      market.market_key === "correct_score_h1" ||
      market.outcomeCount === 81
    ) {
      const correctScore = evaluateCorrectScoreMarket(market, config);
      if (correctScore.pick) return correctScore;
      const oddsOnly = evaluateOddsOnlyMarket(market, samples);
      return oddsOnly.pick ? oddsOnly : correctScore;
    }

    const outcomes = Array.isArray(market.outcomes)
      ? market.outcomes
      : [];
    const expectedCount = Math.max(2, Number(market.outcomeCount) || 2);

    if (!isFresh(market.updatedAt, config)) {
      return {
        pick: null,
        reason: "Oran verisi güncel değil",
        samples
      };
    }

    if (samples < config.minSamples) {
      const oddsOnly = evaluateOddsOnlyMarket(market, samples);
      if (oddsOnly.pick) return oddsOnly;
      return {
        pick: null,
        reason: "Yetersiz geçmiş maç örneği",
        samples
      };
    }

    const valid = outcomes.map(item => ({
      ...item,
      odds: num(item.odds ?? item.price),
      modelP: probability(item.model_probability)
    })).filter(item =>
      item.odds !== null &&
      item.odds > 1 &&
      item.modelP !== null
    );

    if (valid.length !== expectedCount) {
      const oddsOnly = evaluateOddsOnlyMarket(market, samples);
      if (oddsOnly.pick) return oddsOnly;
      return {
        pick: null,
        preferred: null,
        reason: "Eksik veya eşleşmeyen oran seçenekleri",
        samples
      };
    }

    const impliedTotal = valid.reduce(
      (sum, item) => sum + 1 / item.odds,
      0
    );

    if (impliedTotal <= 0) {
      return {
        pick: null,
        reason: "Geçersiz bahis oranları",
        samples
      };
    }

    const confidence = samples / (samples + 10);

    const candidates = valid.map(item => {
      const marketP =
        (1 / item.odds) / impliedTotal;

      const adjustedP =
        marketP +
        (item.modelP - marketP) * confidence;

      const edge = (adjustedP - marketP) * 100;
      const ev = (adjustedP * item.odds - 1) * 100;

      return {
        selection: item.name,
        point: item.point ?? null,
        description: item.description || null,
        odds: item.odds,
        modelProbability: Number(
          (adjustedP * 100).toFixed(2)
        ),
        rawModelProbability: Number(
          (item.modelP * 100).toFixed(2)
        ),
        marketProbability: Number(
          (marketP * 100).toFixed(2)
        ),
        edge: Number(edge.toFixed(2)),
        expectedValue: Number(ev.toFixed(2)),
        riskPercent: Number(((1 - adjustedP) * 100).toFixed(1)),
        riskLevel: (1 - adjustedP) >= 0.8 ? "Rất cao" : (1 - adjustedP) >= 0.65 ? "Cao" : (1 - adjustedP) >= 0.4 ? "Orta" : "Düşük",
        surpriseCandidate: item.odds >= 3.5 && edge > 0 && ev > 0,
        bookmaker: market.bookmaker,
        samples
      };
    });

    candidates.sort(
      (a, b) => b.expectedValue - a.expectedValue
    );

    const recognizedMarketKey=betRules?.identifyMarket({key:market.market_key,name:market.name})?.key||market.market_key;
    const outcomeCombo=["halftime_fulltime","first_half_result_btts"].includes(recognizedMarketKey);
    const modelPreferred=candidates.slice().sort((a,b)=>b.rawModelProbability-a.rawModelProbability)[0];
    const best=outcomeCombo?modelPreferred:candidates[0];

    if (best.edge < config.minEdge) {
      return {
        pick: null,
        preferred: modelPreferred,
        reason: "Model tercihi var; oran avantajı yeterli değil",
        samples
      };
    }

    if (best.expectedValue < config.minExpectedValue) {
      return {
        pick: null,
        preferred: modelPreferred,
        reason: "Model tercihi var; beklenen değer eşiği karşılanmadı",
        samples
      };
    }

    return {
      pick: best,
      preferred: modelPreferred,
      reason: "Oran avantajı ve beklenen değer uygun",
      samples
    };
  }

  function analyzeMarkets(markets, options) {
    const groups = new Map();

    for (const market of Array.isArray(markets) ? markets : []) {
      const key = [
        market.category || "Diğer",
        market.market_key || "unknown",
        market.point ?? "",
        normalize(market.name || ""),
        market.sourceProvider || "",
        market.bookmaker || "",
        normalize(market.description || "")
      ].join("|");

      if (!groups.has(key)) {
        groups.set(key, []);
      }

      groups.get(key).push(market);
    }

    const decisions = Array.from(groups.entries()).map(([key, rows]) => {
      let bestValue = null;
      let bestSurprise = null;
      let bestPreference = null;
      let reason = "Uygun seçim bulunamadı";
      let samples = 0;

      for (const market of rows) {
        const result = evaluateMarket(market, options);

        samples = Math.max(
          samples,
          result.samples || 0
        );

        if (
          result.pick &&
          (
            !bestValue ||
            result.pick.expectedValue > bestValue.expectedValue
          )
        ) {
          bestValue = result.pick;
          reason = result.reason;
        }

        const preference = result.preferred || result.pick || null;
        if (
          preference?.surpriseCandidate &&
          (
            !bestSurprise ||
            preference.expectedValue > bestSurprise.expectedValue
          )
        ) {
          bestSurprise = preference;
        }
        const preferenceProbability = Number(preference?.rawModelProbability ?? preference?.modelProbability);
        const bestPreferenceProbability = Number(bestPreference?.rawModelProbability ?? bestPreference?.modelProbability);
        if (
          preference &&
          Number.isFinite(preferenceProbability) &&
          (
            !bestPreference ||
            preferenceProbability > bestPreferenceProbability
          )
        ) {
          bestPreference = preference;
          if (!bestValue) reason = result.reason;
        } else if (!bestValue && !bestPreference) {
          reason = result.reason;
        }
      }

      const selectedPick = bestValue || bestSurprise;
      const finalPick = selectedPick &&
        selectedPick.modelProbability == null &&
        selectedPick.marketProbability != null
        ? {
            ...selectedPick,
            probabilitySource: selectedPick.probabilitySource || "Oranlardan türetilen olasılık"
          }
        : selectedPick;

      const decisionMarketKey = String(rows[0].market_key || rows[0].source_market_key || "");
      const marketRule = /^model[_-]/i.test(decisionMarketKey)
        ? null
        : (betRules?.identifyMarket({
            key: decisionMarketKey,
            name: rows[0].name || rows[0].marketName
          }) || null);
      const matchContext = options?.match || null;
      const explainSelection = selection => marketRule && selection
        ? betRules.explainMarket({ key: marketRule.key, name: rows[0].name || marketRule.name }, selection, matchContext)
        : null;
      const pickMeaning = explainSelection(finalPick?.selection);
      const preferredMeaning = explainSelection(bestPreference?.selection);
      const invalidPickMeaning = Boolean(marketRule && finalPick && !pickMeaning?.selection);
      const invalidPreferredMeaning = Boolean(marketRule && bestPreference && !preferredMeaning?.selection);
      const unrecognizedOddsMarket = rows.some(row => row.marketOddsFallback === true) && !marketRule;
      const safePick = invalidPickMeaning || unrecognizedOddsMarket ? null : (finalPick
        ? (marketRule ? {
            ...finalPick,
            marketRule: marketRule.key,
            selectionKey: pickMeaning.selection,
            selectionMeaning: pickMeaning.meaning
          } : finalPick)
        : null);
      const safePreferred = invalidPreferredMeaning || unrecognizedOddsMarket ? null : (bestPreference
        ? (marketRule ? {
            ...bestPreference,
            marketRule: marketRule.key,
            selectionKey: preferredMeaning.selection,
            selectionMeaning: preferredMeaning.meaning
          } : bestPreference)
        : null);

      return {
        key,
        category: rows[0].category || "Diğer",
        market: rows[0].name || "Bahis pazarı",
        market_key: rows[0].market_key || null,
        source_market_key: rows[0].source_market_key || null,
        marketRule: marketRule?.key || null,
        marketMeaning: marketRule?.meaning || null,
        semanticRecognized: Boolean(marketRule),
        sourceProvider: rows[0].sourceProvider || null,
        bookmaker: rows[0].bookmaker || null,
        description: rows[0].description || null,
        point: rows[0].point ?? null,
        pick: safePick,
        preferred: safePreferred,
        valueQualified: Boolean(bestValue && !invalidPickMeaning && !unrecognizedOddsMarket),
        surpriseCandidate: Boolean(!bestValue && bestSurprise && !invalidPreferredMeaning && !unrecognizedOddsMarket),
        reason: unrecognizedOddsMarket
          ? "Sağlayıcı pazarı sözlükte tanımlı değil; otomatik seçim engellendi."
          : invalidPickMeaning || invalidPreferredMeaning
            ? "Seçim, doğrulanmış bahis anlamıyla eşleşmedi; otomatik tercih engellendi."
            : reason,
        samples
      };
    });

    // İY/MS kombinasyonlarının zorunlu kıldığı KG sonucuyla çelişen KG seçimini engelle.
    // 1/X, 1/2, 2/X ve 2/1 sonuçlarında iki takım da maç içinde gol atmış olmak zorundadır.
    const htft = decisions.find(item =>
      item.market_key === "halftime_fulltime" ||
      item.key.includes("|halftime_fulltime|")
    );
    const htftSelection = betRules?.normalizeSelection(
      htft?.pick?.selection || htft?.preferred?.selection,
      "combo"
    );
    const impliesBttsYes = ["1x", "12", "2x", "21"].includes(htftSelection);
    if (impliesBttsYes) {
      for (const item of decisions) {
        if (item.market_key === "btts" || item.key.includes("|btts|")) {
          const pickSelection = betRules?.normalizeSelection(item.pick?.selection, "binary");
          const preferredSelection = betRules?.normalizeSelection(item.preferred?.selection, "binary");
          if (pickSelection === "no" || preferredSelection === "no") {
            if (pickSelection === "no") item.pick = null;
            if (preferredSelection === "no") item.preferred = null;
            item.valueQualified = false;
            item.reason = "İY/MS tahminiyle çelişiyor: bu İY/MS sonucu KG Var gerektirir.";
          }
        }
      }
    }
    return decisions;
  }

  return {
    analyzeMarkets,
    evaluateMarket,
    joinModelAndOdds,
    defaults: { ...DEFAULTS }
  };
});
