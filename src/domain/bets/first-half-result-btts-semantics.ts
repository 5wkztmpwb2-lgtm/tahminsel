export type FirstHalfResultBttsSelectionId = "1-yes" | "1-no" | "X-yes" | "X-no" | "2-yes" | "2-no";

export interface FirstHalfResultBttsMeaning {
  selectionId: FirstHalfResultBttsSelectionId;
  /** Canonical display uses 0 for draw; input feeds may use either 0 or X. */
  displayLabel: string;
  resultMeaning: string;
  bttsMeaning: string;
  fullMeaning: string;
  exampleHalfTimeScores: readonly string[];
}

/**
 * Converts a parsed first-half result + first-half BTTS selection into its
 * exact football meaning. This is descriptive only: it does not authorize a
 * bookmaker mapping or imply that a selection exists in a live feed.
 */
export function describeFirstHalfResultAndBttsSelection(
  selectionId: string
): FirstHalfResultBttsMeaning | null {
  if (typeof selectionId !== "string") return null;
  // Provider feeds may encode the draw as either 0 or X. Normalize both to
  // the same canonical internal selection; the Turkish display remains 0.
  const canonicalId = selectionId.replace(/^0(?=-)/, "X");
  const meanings: Record<FirstHalfResultBttsSelectionId, FirstHalfResultBttsMeaning> = {
    "1-yes": {
      selectionId: "1-yes",
      displayLabel: "1 ve Var",
      resultMeaning: "Ev sahibi ilk yarıyı önde bitirir",
      bttsMeaning: "İlk yarıda iki takım da gol atar",
      fullMeaning: "Ev sahibi ilk yarıyı önde bitirir ve iki takım da ilk yarıda gol atar",
      exampleHalfTimeScores: ["2-1", "3-1"]
    },
    "1-no": {
      selectionId: "1-no",
      displayLabel: "1 ve Yok",
      resultMeaning: "Ev sahibi ilk yarıyı önde bitirir",
      bttsMeaning: "İlk yarıda iki takım birden gol atmaz",
      fullMeaning: "Ev sahibi ilk yarıyı önde bitirir; deplasman takımı ilk yarıda gol atmaz",
      exampleHalfTimeScores: ["1-0", "2-0"]
    },
    "X-yes": {
      selectionId: "X-yes",
      displayLabel: "0 ve Var",
      resultMeaning: "İlk yarı berabere biter",
      bttsMeaning: "İlk yarıda iki takım da gol atar",
      fullMeaning: "İlk yarı berabere biter ve iki takım da ilk yarıda gol atar",
      exampleHalfTimeScores: ["1-1", "2-2"]
    },
    "X-no": {
      selectionId: "X-no",
      displayLabel: "0 ve Yok",
      resultMeaning: "İlk yarı berabere biter",
      bttsMeaning: "İlk yarıda iki takım birden gol atmaz",
      fullMeaning: "İlk yarı 0-0 berabere biter",
      exampleHalfTimeScores: ["0-0"]
    },
    "2-yes": {
      selectionId: "2-yes",
      displayLabel: "2 ve Var",
      resultMeaning: "Deplasman ilk yarıyı önde bitirir",
      bttsMeaning: "İlk yarıda iki takım da gol atar",
      fullMeaning: "Deplasman ilk yarıyı önde bitirir ve iki takım da ilk yarıda gol atar",
      exampleHalfTimeScores: ["1-2", "1-3"]
    },
    "2-no": {
      selectionId: "2-no",
      displayLabel: "2 ve Yok",
      resultMeaning: "Deplasman ilk yarıyı önde bitirir",
      bttsMeaning: "İlk yarıda iki takım birden gol atmaz",
      fullMeaning: "Deplasman ilk yarıyı önde bitirir; ev sahibi ilk yarıda gol atmaz",
      exampleHalfTimeScores: ["0-1", "0-2"]
    }
  };
  return Object.prototype.hasOwnProperty.call(meanings, canonicalId)
    ? meanings[canonicalId as FirstHalfResultBttsSelectionId]
    : null;
}

/**
 * Derives the canonical outcome from the actual half-time score. The result
 * describes the mathematical market condition only; provider settlement and
 * conflicted source selections remain separately registry/evidence gated.
 */
export function classifyFirstHalfResultAndBttsScore(
  homeGoals: number,
  awayGoals: number
): FirstHalfResultBttsSelectionId | null {
  if (!Number.isSafeInteger(homeGoals) || !Number.isSafeInteger(awayGoals) || homeGoals < 0 || awayGoals < 0) {
    return null;
  }
  const result = homeGoals > awayGoals ? "1" : homeGoals < awayGoals ? "2" : "X";
  const btts = homeGoals > 0 && awayGoals > 0 ? "yes" : "no";
  return (result + "-" + btts) as FirstHalfResultBttsSelectionId;
}
