import type { ExpertDataObservation, ExpertMatchIdentity, MeaningVerifiedSelection } from "./bot-contracts.js";
import { createExperimentalStatisticsModel } from "./experimental-statistics-model.js";
import { isRuntimeIssuedMeaningSelection } from "./meaning-verified-selection.js";

export interface BsdArchiveStatisticsPreview {
  marketId: string;
  selectionId: string;
  status: "interpreted" | "insufficient_data";
  probability?: number;
  confidence?: "low";
  sampleSize: number;
  sourceId: "bsd-archive";
  authority: "secondary";
  calibrationStatus: "experimental";
  evidenceIds: readonly string[];
}

/**
 * Diagnostic-only interpretation of secondary BSD archive observations.
 * This deliberately does not create ExpertBotOutput or production-ready forecasts.
 */
export function previewBsdArchiveStatistics(
  match: Pick<ExpertMatchIdentity, "matchId" | "homeTeamId" | "awayTeamId">,
  selections: readonly MeaningVerifiedSelection[],
  observations: readonly ExpertDataObservation[],
): BsdArchiveStatisticsPreview[] {
  const model = createExperimentalStatisticsModel();
  const archiveObservations = observations.filter(row => row.sourceId === "bsd-archive" && row.authority === "secondary");
  return selections.filter(selection => isRuntimeIssuedMeaningSelection(selection) && model.supportedMarketIds.includes(selection.marketId))
    .map(selection => {
      const prediction = model.predict({ match: match as ExpertMatchIdentity, selection, observations: archiveObservations });
      if (!prediction) {
        return {
          marketId: selection.marketId, selectionId: selection.selectionId,
          status: "insufficient_data", sampleSize: 0, sourceId: "bsd-archive",
          authority: "secondary", calibrationStatus: "experimental", evidenceIds: [],
        };
      }
      const sampleCode = prediction.rationaleCodes.find(code => code.startsWith("sample_size_"));
      return {
        marketId: selection.marketId, selectionId: selection.selectionId,
        status: "interpreted", probability: prediction.probability,
        confidence: "low", sampleSize: sampleCode ? Number(sampleCode.slice("sample_size_".length)) : 0,
        sourceId: "bsd-archive", authority: "secondary",
        calibrationStatus: "experimental", evidenceIds: prediction.evidenceIds,
      };
    });
}
