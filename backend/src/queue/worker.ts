/**
 * Dedicated worker process (npm run worker).
 * Consumes the 'ai-jobs' queue and advances the matching ai_jobs row.
 */

import 'dotenv/config';
import { Worker, Job } from 'bullmq';
import {
  runValuation,
  runQualityAssessment,
  AiJobType,
  AiJobPayload
} from '../ai/valuation';
import { supabaseAdmin } from '../config/supabase';
import { createRedisConnection, redisErrorLogger } from '../config/redis';

type AiJobData = {
  jobId: string;
  type: AiJobType;
  payload: AiJobPayload;
};

const HANDLERS: Record<AiJobType, (jobId: string, payload: AiJobPayload) => Promise<unknown>> = {
  valuation: runValuation,
  quality_assessment: runQualityAssessment
};

/**
 * Unlike the API, this process is useless without Redis, so it gives up rather
 * than reconnecting forever (which BullMQ's internal connections log noisily).
 * Compose restarts it, and depends_on waits for Redis to be healthy first.
 */
const MAX_CONNECT_ATTEMPTS = 10;

const connection = createRedisConnection('worker', {
  retryStrategy: (attempt) =>
    attempt > MAX_CONNECT_ATTEMPTS ? null : Math.min(attempt * 250, 5_000)
});

connection.on('end', () => {
  console.error(
    `[redis:worker] could not reach Redis after ${MAX_CONNECT_ATTEMPTS} attempts; exiting for a restart`
  );
  process.exit(1);
});

async function markFailed(jobId: string, message: string) {
  const { error } = await supabaseAdmin
    .from('ai_jobs')
    .update({ status: 'failed', result: { error: message } })
    .eq('id', jobId);

  if (error) console.error('Could not mark job failed', jobId, error.message);
}

const worker = new Worker<AiJobData>(
  'ai-jobs',
  async (job: Job<AiJobData>) => {
    const { jobId, type, payload } = job.data;
    const handler = HANDLERS[type];

    if (!handler) {
      // Retrying an unrecognised type can never succeed, so fail it permanently.
      await markFailed(jobId, `Unknown job type: ${type}`);
      return;
    }

    await supabaseAdmin.from('ai_jobs').update({ status: 'processing' }).eq('id', jobId);

    try {
      const result = await handler(jobId, payload);
      console.log(`Job ${jobId} (${type}) completed`);
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await markFailed(jobId, message);
      // Rethrow so BullMQ applies the retry/backoff policy set by the producer.
      throw err;
    }
  },
  {
    connection,
    concurrency: Number(process.env.AI_WORKER_CONCURRENCY) || 2
  }
);

worker.on('failed', (job, err) => {
  console.error(`Queue job ${job?.id} failed:`, err.message);
});

// BullMQ emits separately from the underlying ioredis client; without this a
// missing Redis prints a stack trace on every reconnect attempt.
worker.on('error', redisErrorLogger('worker'));

console.log('AI worker started, listening to ai-jobs queue');

// Containers stop with SIGTERM; finish in-flight jobs instead of dropping them.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, async () => {
    console.log(`Received ${signal}, shutting down worker...`);
    try {
      await worker.close();
      await connection.quit();
    } catch (err) {
      console.error('Error during shutdown', err);
    }
    process.exit(0);
  });
}
