import express from 'express';
import { enqueueDbJob, AiJobType, AiJobPayload } from '../ai/valuation';
import { authMiddleware, AuthRequest, resolveRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { getAiQueue } from '../queue/client';
import { supabaseAdmin } from '../config/supabase';
import { aiSubmitBody } from '../validation/schemas';

const router = express.Router();

const QUEUE_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential' as const, delay: 1000 },
  removeOnComplete: 100,
  removeOnFail: 500
};

/**
 * Creates the ai_jobs row first, then queues it. If queueing fails the row is
 * marked failed so it cannot sit at 'pending' forever with no worker coming.
 */
async function submit(req: AuthRequest, res: express.Response, type: AiJobType) {
  const requesterId = req.user?.id;
  const payload: AiJobPayload = {
    artwork: req.body.artwork,
    model: req.body.model
  };

  let dbJob;
  try {
    dbJob = await enqueueDbJob(type, payload, requesterId);
  } catch (err) {
    console.error(`Create ${type} job row failed`, err);
    return res.status(500).json({ error: `Failed to create ${type} job` });
  }

  try {
    await getAiQueue().add('ai-job', { jobId: dbJob.id, type, payload }, QUEUE_JOB_OPTIONS);
  } catch (err) {
    console.error(`Enqueue ${type} failed`, err);
    await supabaseAdmin
      .from('ai_jobs')
      .update({ status: 'failed', result: { error: 'Could not reach the job queue' } })
      .eq('id', dbJob.id);
    return res.status(503).json({ error: 'Job queue unavailable' });
  }

  return res.status(202).json({ job: dbJob });
}

// POST /ai/valuate - queue an artwork valuation
router.post('/valuate', authMiddleware, validate({ body: aiSubmitBody }), (req: AuthRequest, res) =>
  submit(req, res, 'valuation')
);

// POST /ai/assess-quality - queue a quality assessment
router.post('/assess-quality', authMiddleware, validate({ body: aiSubmitBody }), (req: AuthRequest, res) =>
  submit(req, res, 'quality_assessment')
);

// GET /ai/jobs/:id - job status/result, restricted to its requester
router.get('/jobs/:id', authMiddleware, async (req: AuthRequest, res) => {
  const isAdmin = resolveRole(req.user) === 'admin';

  try {
    let query = supabaseAdmin.from('ai_jobs').select('*').eq('id', req.params.id);
    if (!isAdmin) query = query.eq('requester_id', req.user?.id);

    const { data, error } = await query.single();
    if (error || !data) return res.status(404).json({ error: 'Job not found' });
    return res.json({ job: data });
  } catch (err) {
    console.error('Get job error', err);
    return res.status(500).json({ error: 'Failed to fetch job' });
  }
});

export default router;
