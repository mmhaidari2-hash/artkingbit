import express from 'express';
// Service role: row level security closes these tables to the public anon key,
// and authMiddleware has already established who the caller is.
import { supabaseAdmin } from '../config/supabase';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { boxCreateBody, pageOf, paginationQuery } from '../validation/schemas';

const router = express.Router();

// GET /mystery-boxes - list boxes, newest first
router.get('/', validate({ query: paginationQuery }), async (req, res) => {
  const { limit, offset } = pageOf(req.query);

  try {
    const { data, error } = await supabaseAdmin
      .from('mystery_boxes')
      .select('*')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) return res.status(500).json({ error: error.message });
    return res.json({ boxes: data });
  } catch (err) {
    console.error('List boxes error', err);
    return res.status(500).json({ error: 'Failed to fetch boxes' });
  }
});

// POST /mystery-boxes - create box (requires auth)
router.post('/', authMiddleware, validate({ body: boxCreateBody }), async (req: AuthRequest, res) => {
  const { name, description, price, items } = req.body;

  try {
    const { data, error } = await supabaseAdmin
      .from('mystery_boxes')
      .insert([{ name, description, price, items }])
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json({ box: data });
  } catch (err) {
    console.error('Create box error', err);
    return res.status(500).json({ error: 'Failed to create box' });
  }
});

export default router;
