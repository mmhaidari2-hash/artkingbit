import express from 'express';
import { supabase } from '../config/supabase';
import { authMiddleware } from '../middleware/auth';

const router = express.Router();

// GET /transactions - list latest transactions for authenticated user
router.get('/', authMiddleware, async (req: any, res) => {
  try {
    const user_id = req.user?.id;
    const { data, error } = await supabase.from('transactions').select('*').eq('user_id', user_id).order('created_at', { ascending: false });
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ transactions: data });
  } catch (err: any) {
    console.error('List transactions error', err);
    return res.status(500).json({ error: 'Failed to fetch transactions' });
  }
});

// POST /transactions - create a transaction for authenticated user
router.post('/', authMiddleware, async (req: any, res) => {
  const user_id = req.user?.id;
  const { artwork_id, box_id, amount, currency = 'USD', metadata } = req.body;
  if (!user_id) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const payload: any = { user_id, artwork_id: artwork_id || null, box_id: box_id || null, amount, currency, metadata };
    const { data, error } = await supabase.from('transactions').insert([payload]).select();
    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json({ transaction: data?.[0] });
  } catch (err: any) {
    console.error('Create transaction error', err);
    return res.status(500).json({ error: 'Failed to create transaction' });
  }
});

export default router;
