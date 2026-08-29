import express from 'express';
import { authMiddleware } from '../middleware/auth';
import { supabaseAdmin } from '../config/supabase';

const router = express.Router();

// GET /ai/list - return recent jobs for user (admin gets all)
router.get('/list', authMiddleware, async (req: any, res) => {
  const user = req.user;
  try {
    // if admin, return last 50 jobs
    const role = user?.role || user?.user_metadata?.role || user?.app_metadata?.role;
    let query: any;
    if (role === 'admin') {
      query = supabaseAdmin.from('ai_jobs').select('*').order('created_at', { ascending: false }).limit(50);
    } else {
      // filter by requester only
      query = supabaseAdmin.from('ai_jobs').select('*').eq('payload->>requester', user.id).order('created_at', { ascending: false }).limit(50);
    }
    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ jobs: data });
  } catch (err: any) {
    console.error('List AI jobs error', err);
    return res.status(500).json({ error: 'Failed to fetch jobs' });
  }
});

export default router;
