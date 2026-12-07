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
  const classification = classifyMeaningVerifiedMarkets(params.input.selections);
  // Player markets are intentionally outside the active product scope.
  // Filter before archive loading so the read-only loader does not fetch
  // player-specific history for selections that production will not price.
  const botSelections = [
    ...classification.accepted.goals_and_result,
    ...classification.accepted.match_statistics,
  ];
  const routedInput = { ...params.input, selections: botSelections };
  const archive = await attachBsdArchiveObservations(
    params.executor,
    routedInput,
    {
      pageSize: params.archiveOptions?.pageSize ?? 1000,
      maxPages: params.archiveOptions?.maxPages ?? 25,
      ...(params.archiveOptions?.checkedAt ? { checkedAt: params.archiveOptions.checkedAt } : {}),
      includePriorSeasons: params.archiveOptions?.includePriorSeasons ?? true,
    },
  );
  const decision = runExpertPredictionPipeline(
    archive.input,
    params.predictionOptions,
  );
  const goalsPreview = previewBsdArchiveGoals(
    archive.input.match,
    classification.accepted.goals_and_result,
    archive.input.observations,
  );
  return { archive, classification, goalsPreview, decision };
}
