import { describe, expect, it } from "vitest";
import { previewBsdArchiveStatistics } from "../src/domain/engines/bsd-archive-statistics-preview.js";
import type { ExpertDataObservation, MeaningVerifiedSelection } from "../src/domain/engines/bot-contracts.js";

function observations(): ExpertDataObservation[] {
  const rows: ExpertDataObservation[] = [];
  for (let match = 0; match < 10; match += 1) {
    for (const side of ["home", "away"] as const) {
      rows.push({
        observationId: `bsd:${match}:corners:${side}`,
        matchId: `bsd:event:${match + 1}`,
        subjectId: side === "home" ? "new-home" : "new-away",
        teamSide: side,
        metricDefinitionId: "bsd-corner-kicks-count-v2",
        metric: "corners", value: side === "home" ? 6 : 4,
        unit: "count", period: "full_time", authority: "primary_provider",
        completeness: "complete", sourceId: "bsd-archive",
        evidenceId: `bsd:${match}:corners:${side}`,
        observedAt: `2026-11-${String(match + 1).padStart(2, "0")}T12:00:00Z`,
      });
    }
  }
  return rows;
}

const selection: MeaningVerifiedSelection = {
  marketId: "total-corners-over-under", selectionId: "over:8.5",
  marketLabelTr: "Toplam korner 8,5 üst", selectionLabelTr: "Üst",
  semanticVersion: "1", period: "full_time",
};

describe("BSD archive statistics diagnostic preview", () => {
  it("interprets ten prior samples per team with primary BSD authority and experimental calibration", () => {
    const result = previewBsdArchiveStatistics({
      matchId: "upcoming", homeTeamId: "new-home", awayTeamId: "new-away", kickoffAt: "2026-12-10T18:00:00Z",
    }, [selection], observations());
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      status: "interpreted", probability: 1, sampleSize: 100,
      authority: "primary_provider", calibrationStatus: "experimental",
      sourceId: "bsd-archive",
    });
    expect(result[0]!.evidenceIds).toHaveLength(20);
  });
});
