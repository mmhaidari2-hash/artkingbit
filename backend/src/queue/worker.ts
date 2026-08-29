/**
 * Dedicated worker process to be run separately (npm run worker)
 * It will process jobs off the 'ai-jobs' queue and update the ai_jobs DB table.
 */

import 'dotenv/config';
import { Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import { runValuation, runQualityAssessment } from '../ai/valuation';
import { supabaseAdmin } from '../config/supabase';

const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const connection = new IORedis(redisUrl);

const worker = new Worker(
  'ai-jobs',
  async (job: Job) => {
    console.log('Worker processing job', job.id, job.name, job.data);
    const { jobId, type, payload } = job.data;

    try {
      // mark DB job processing
      await supabaseAdmin.from('ai_jobs').update({ status: 'processing', updated_at: new Date().toISOString() }).eq('id', jobId);

      if (type === 'valuation') {
        const result = await runValuation(jobId, payload);
        console.log('Valuation completed', jobId, result);
      } else if (type === 'quality_assessment') {
        const result = await runQualityAssessment(jobId, payload);
        console.log('Quality assessment completed', jobId, result);
      } else {
        console.warn('Unknown job type', type);
        await supabaseAdmin.from('ai_jobs').update({ status: 'failed', result: { error: 'unknown type' } }).eq('id', jobId);
      }
    } catch (err) {
      console.error('Error processing job', job.id, err);
      await supabaseAdmin.from('ai_jobs').update({ status: 'failed', result: { error: String(err) }, updated_at: new Date().toISOString() }).eq('id', jobId);
      throw err;
    }
  },
  { connection }
);

worker.on('completed', (job) => {
  console.log(`Job ${job.id} completed`);
});

worker.on('failed', (job, err) => {
  console.error(`Job ${job?.id} failed:`, err);
});

console.log('AI worker started, listening to ai-jobs queue');
