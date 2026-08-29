import express from 'express';
import { enqueueDbJob } from '../ai/valuation';
import { authMiddleware } from '../middleware/auth';
import { aiQueue } from '../queue/client';

const router = express.Router();

// POST /ai/valuate - enqueue artwork valuation (requires auth)
router.post('/valuate', authMiddleware, async (req: any, res) => {
  const payload = { artwork: req.body.artwork, requester: req.user?.id, model: req.body.model };
  try {
    const dbJob = await enqueueDbJob('valuation', payload);
    // Push to Redis queue for worker to pick up
    await aiQueue.add('ai-job', { jobId: dbJob.id, type: 'valuation', payload }, { attempts: 3, backoff: { type: 'exponential', delay: 1000 } });
    return res.status(202).json({ job: dbJob });
  } catch (err: any) {
    console.error('Enqueue valuation error', err);
    return res.status(500).json({ error: 'Failed to enqueue valuation' });
  }
});

// POST /ai/assess-quality - enqueue quality assessment (requires auth)
router.post('/assess-quality', authMiddleware, async (req: any, res) => {
  const payload = { artwork: req.body.artwork, requester: req.user?.id, model: req.body.model };
  try {
    const dbJob = await enqueueDbJob('quality_assessment', payload);
    await aiQueue.add('ai-job', { jobId: dbJob.id, type: 'quality_assessment', payload }, { attempts: 3, backoff: { type: 'exponential', delay: 1000 } });
    return res.status(202).json({ job: dbJob });
  } catch (err: any) {
    console.error('Enqueue quality error', err);
    return res.status(500).json({ error: 'Failed to enqueue quality assessment' });
  }
});

// GET /ai/jobs/:id - get job status/result
router.get('/jobs/:id', authMiddleware, async (req, res) => {
  const id = req.params.id;
  try {
    const { data, error } = await (await import('../config/supabase')).supabaseAdmin.from('ai_jobs').select('*').eq('id', id).single();
    if (error) return res.status(404).json({ error: 'Job not found' });
    return res.json({ job: data });
  } catch (err: any) {
    console.error('Get job error', err);
    return res.status(500).json({ error: 'Failed to fetch job' });
  }
});

export default router;
