import type { BsdPostgresExecutor } from "../bets/bsd-postgres-archive-persistence.js";
import {
  attachBsdArchiveObservations,
  type BsdArchiveMatchLoadOptions,
} from "../bets/bsd-archive-match-observation-loader.js";
import {
  runExpertPredictionPipeline,
  type ExpertPredictionPipelineOptions,
} from "./central-decision-engine.js";
import type { SharedExpertBotInput } from "./bot-contracts.js";
import { classifyMeaningVerifiedMarkets } from "../bets/expert-market-routing.js";
import { previewBsdArchiveGoals } from "./bsd-archive-goals-preview.js";

/**
 * Read-only BSD-backed entry point for the existing expert pipeline.
 * BSD observations are attached with their original secondary authority;
 * specialist production gates therefore continue to reject them as official
 * evidence until a separately approved source-authority policy exists.
 */
export async function runBsdBackedExpertPredictionPipeline(params: {
  executor: Pick<BsdPostgresExecutor, "query">;
  input: SharedExpertBotInput;
  predictionOptions: ExpertPredictionPipelineOptions;
  archiveOptions?: BsdArchiveMatchLoadOptions;
}) {
  const archive = await attachBsdArchiveObservations(
    params.executor,
    params.input,
    {
      pageSize: params.archiveOptions?.pageSize ?? 1000,
      maxPages: params.archiveOptions?.maxPages ?? 25,
      ...(params.archiveOptions?.checkedAt ? { checkedAt: params.archiveOptions.checkedAt } : {}),
      includePriorSeasons: params.archiveOptions?.includePriorSeasons ?? true,
    },
  );
  const classification = classifyMeaningVerifiedMarkets(archive.input.selections);
  // Player markets are intentionally out of the active product scope.
  // Keep their classification visible for audit, but never send them to the
  // production prediction/coupon decision path.
  const botSelections = [
    ...classification.accepted.goals_and_result,
    ...classification.accepted.match_statistics,
  ];
  const routedInput = { ...archive.input, selections: botSelections };
  const decision = runExpertPredictionPipeline(
    routedInput,
    params.predictionOptions,
  );
  const goalsPreview = previewBsdArchiveGoals(
    archive.input.match,
    classification.accepted.goals_and_result,
    archive.input.observations,
  );
  return { archive, classification, goalsPreview, decision };
}
