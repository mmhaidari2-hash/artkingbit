import express from 'express';
// Service role: row level security closes these tables to the public anon key,
// and authMiddleware has already established who the caller is.
import { supabaseAdmin } from '../config/supabase';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { artworkCreateBody, pageOf, paginationQuery } from '../validation/schemas';

const router = express.Router();

// GET /artworks - list artworks, newest first
router.get('/', validate({ query: paginationQuery }), async (req, res) => {
  const { limit, offset } = pageOf(req.query);

  try {
    const { data, error } = await supabaseAdmin
      .from('artworks')
      .select('*')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) return res.status(500).json({ error: error.message });
    return res.json({ artworks: data });
  } catch (err) {
    console.error('List artworks error', err);
    return res.status(500).json({ error: 'Failed to fetch artworks' });
  }
});

// POST /artworks - create artwork (requires auth)
router.post('/', authMiddleware, validate({ body: artworkCreateBody }), async (req: AuthRequest, res) => {
  const { title, description, metadata } = req.body;

  try {
    const { data, error } = await supabaseAdmin
      .from('artworks')
      .insert([{ title, description, metadata, creator_id: req.user?.id ?? null }])
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json({ artwork: data });
  } catch (err) {
    console.error('Create artwork error', err);
    return res.status(500).json({ error: 'Failed to create artwork' });
  }
});

export default router;
