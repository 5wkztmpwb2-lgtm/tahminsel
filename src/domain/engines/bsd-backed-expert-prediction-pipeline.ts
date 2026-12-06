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
    params.archiveOptions,
  );
  const decision = runExpertPredictionPipeline(
    archive.input,
    params.predictionOptions,
  );
  return { archive, decision };
}
