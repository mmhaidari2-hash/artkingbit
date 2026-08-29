import express from 'express';
import { supabase } from '../config/supabase';
import { authMiddleware } from '../middleware/auth';

const router = express.Router();

// GET /artworks - list artworks
router.get('/', async (req, res) => {
  try {
    const { data, error } = await supabase.from('artworks').select('*').order('created_at', { ascending: false });
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ artworks: data });
  } catch (err: any) {
    console.error('List artworks error', err);
    return res.status(500).json({ error: 'Failed to fetch artworks' });
  }
});

// POST /artworks - create artwork (requires auth)
router.post('/', authMiddleware, async (req: any, res) => {
  const { title, description, metadata } = req.body;
  if (!title) return res.status(400).json({ error: 'title required' });

  try {
    const creator_id = req.user?.id || null;
    const { data, error } = await supabase.from('artworks').insert([{ title, description, metadata, creator_id }]).select();
    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json({ artwork: data?.[0] });
  } catch (err: any) {
    console.error('Create artwork error', err);
    return res.status(500).json({ error: 'Failed to create artwork' });
  }
});

export default router;
