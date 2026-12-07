import type { ExpertDataObservation, ExpertMatchIdentity, MeaningVerifiedSelection } from "./bot-contracts.js";
import { isRuntimeIssuedMeaningSelection } from "./meaning-verified-selection.js";
import { createExperimentalPoissonGoalsModel } from "./experimental-poisson-goals-model.js";

export interface BsdArchiveGoalsPreview {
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
 * Diagnostic-only goals interpretation from historical BSD scores.
 * Secondary archive observations are explicitly opted into here and can never
 * become production ExpertBotOutput or validated forecasts through this path.
 */
export function previewBsdArchiveGoals(
  match: Pick<ExpertMatchIdentity, "matchId" | "homeTeamId" | "awayTeamId" | "kickoffAt">,
  selections: readonly MeaningVerifiedSelection[],
  observations: readonly ExpertDataObservation[],
): BsdArchiveGoalsPreview[] {
  const model = createExperimentalPoissonGoalsModel({ allowedAuthorities: ["secondary"] });
  const archiveObservations = observations.filter(row => row.sourceId === "bsd-archive" && row.authority === "secondary");
  return selections
    .filter(selection => isRuntimeIssuedMeaningSelection(selection) &&
      model.supportedMarketIds.includes(selection.marketId))
    .map(selection => {
      const prediction = model.predict({
        match: match as ExpertMatchIdentity,
        observations: archiveObservations,
        marketId: selection.marketId,
        selectionId: selection.selectionId,
      });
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
