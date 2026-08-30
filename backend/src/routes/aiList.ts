import express from 'express';
import { authMiddleware, AuthRequest, resolveRole } from '../middleware/auth';
import { supabaseAdmin } from '../config/supabase';
import { validate } from '../middleware/validate';
import { pageOf, paginationQuery } from '../validation/schemas';

const router = express.Router();

// GET /ai/list - recent jobs for the caller; admins see everyone's
router.get('/list', authMiddleware, validate({ query: paginationQuery }), async (req: AuthRequest, res) => {
  const { limit, offset } = pageOf(req.query);

  try {
    let query = supabaseAdmin
      .from('ai_jobs')
      .select('*')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (resolveRole(req.user) !== 'admin') {
      query = query.eq('requester_id', req.user?.id);
    }

    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ jobs: data });
  } catch (err) {
    console.error('List AI jobs error', err);
    return res.status(500).json({ error: 'Failed to fetch jobs' });
  }
});

export default router;
