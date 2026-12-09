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
import { previewBsdArchiveStatistics } from "./bsd-archive-statistics-preview.js";

/**
 * Read-only BSD-backed entry point for all three specialist bots.
 * Player markets are routed only when their runtime-issued meaning is verified;
 * the archive loader attaches history only for the explicitly selected player IDs.
 * BSD observations retain secondary authority and cannot be promoted to official
 * lineup or settlement evidence by this pipeline. Goal and statistic previews
 * are diagnostic-only and remain separate from the central production decision.
 */
export async function runBsdBackedExpertPredictionPipeline(params: {
  executor: Pick<BsdPostgresExecutor, "query">;
  input: SharedExpertBotInput;
  predictionOptions: ExpertPredictionPipelineOptions;
  archiveOptions?: BsdArchiveMatchLoadOptions;
}) {
  const classification = classifyMeaningVerifiedMarkets(params.input.selections);
  const botSelections = [
    ...classification.accepted.goals_and_result,
    ...classification.accepted.match_statistics,
    ...classification.accepted.player_performance,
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
  const statisticsPreview = previewBsdArchiveStatistics(
    archive.input.match,
    classification.accepted.match_statistics,
    archive.input.observations,
  );
  return { archive, classification, goalsPreview, statisticsPreview, decision };
}
