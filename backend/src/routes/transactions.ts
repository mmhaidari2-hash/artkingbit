import express from 'express';
// Service role: row level security closes these tables to the public anon key,
// and authMiddleware has already established who the caller is.
import { supabaseAdmin } from '../config/supabase';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { pageOf, paginationQuery, transactionCreateBody } from '../validation/schemas';

const router = express.Router();

// GET /transactions - the authenticated user's transactions, newest first
router.get('/', authMiddleware, validate({ query: paginationQuery }), async (req: AuthRequest, res) => {
  const { limit, offset } = pageOf(req.query);

  try {
    const { data, error } = await supabaseAdmin
      .from('transactions')
      .select('*')
      .eq('user_id', req.user?.id)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) return res.status(500).json({ error: error.message });
    return res.json({ transactions: data });
  } catch (err) {
    console.error('List transactions error', err);
    return res.status(500).json({ error: 'Failed to fetch transactions' });
  }
});

// POST /transactions - record a transaction for the authenticated user
router.post('/', authMiddleware, validate({ body: transactionCreateBody }), async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const { artwork_id = null, box_id = null, currency = 'USD', metadata, amount } = req.body;

  try {
    const { data, error } = await supabaseAdmin
      .from('transactions')
      .insert([{
        user_id: userId,
        artwork_id,
        box_id,
        amount,
        currency: String(currency).toUpperCase(),
        metadata
      }])
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json({ transaction: data });
  } catch (err) {
    console.error('Create transaction error', err);
    return res.status(500).json({ error: 'Failed to create transaction' });
  }
});

export default router;
