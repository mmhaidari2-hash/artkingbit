import express from 'express';
import { supabase } from '../config/supabase';
import { authMiddleware } from '../middleware/auth';

const router = express.Router();

// GET /mystery-boxes - list boxes
router.get('/', async (req, res) => {
  try {
    const { data, error } = await supabase.from('mystery_boxes').select('*').order('created_at', { ascending: false });
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ boxes: data });
  } catch (err: any) {
    console.error('List boxes error', err);
    return res.status(500).json({ error: 'Failed to fetch boxes' });
  }
});

// POST /mystery-boxes - create box (requires auth)
router.post('/', authMiddleware, async (req: any, res) => {
  const { name, description, price, items } = req.body;
  if (!name) return res.status(400).json({ error: 'name required' });

  try {
    const { data, error } = await supabase.from('mystery_boxes').insert([{ name, description, price, items }]).select();
    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json({ box: data?.[0] });
  } catch (err: any) {
    console.error('Create box error', err);
    return res.status(500).json({ error: 'Failed to create box' });
  }
});

export default router;
