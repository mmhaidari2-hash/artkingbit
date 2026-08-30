import express from 'express';
import Stripe from 'stripe';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { supabaseAdmin } from '../config/supabase';
import { validate } from '../middleware/validate';
import { paymentIntentBody } from '../validation/schemas';

const router = express.Router();

const STRIPE_SECRET = process.env.STRIPE_SECRET || '';
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';

if (!STRIPE_SECRET) {
  console.warn('STRIPE_SECRET is not set — /payments endpoints will respond 503');
}

// Pinned so a Stripe-side default change cannot alter response shapes underneath us.
const stripe = STRIPE_SECRET
  ? new Stripe(STRIPE_SECRET, { apiVersion: '2022-11-15' })
  : null;

// Currencies Stripe expects without a minor unit (¥1000 is sent as 1000, not 100000).
const ZERO_DECIMAL_CURRENCIES = new Set([
  'bif', 'clp', 'djf', 'gnf', 'jpy', 'kmf', 'krw', 'mga',
  'pyg', 'rwf', 'ugx', 'vnd', 'vuv', 'xaf', 'xof', 'xpf'
]);

function toMinorUnits(amount: number, currency: string): number {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toLowerCase())
    ? Math.round(amount)
    : Math.round(amount * 100);
}

/**
 * POST /payments/create-intent
 * Body: { amount, currency?, artwork_id?, box_id? }
 * Creates a pending transaction plus a Stripe PaymentIntent and returns its client secret.
 */
router.post('/create-intent', authMiddleware, validate({ body: paymentIntentBody }), async (req: AuthRequest, res) => {
  if (!stripe) return res.status(503).json({ error: 'Payments are not configured' });

  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const { artwork_id = null, box_id = null, currency = 'usd', amount } = req.body;

  try {
    const { data: transaction, error } = await supabaseAdmin
      .from('transactions')
      .insert([{
        user_id: userId,
        artwork_id,
        box_id,
        amount,
        currency: String(currency).toUpperCase(),
        status: 'pending'
      }])
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });

    const intent = await stripe.paymentIntents.create({
      amount: toMinorUnits(amount, currency),
      currency: String(currency).toLowerCase(),
      // The webhook relies on this to reconcile the payment back to our row.
      metadata: { transaction_id: transaction.id, user_id: userId },
      automatic_payment_methods: { enabled: true }
    });

    // Stored in its own column (uniquely indexed) so the webhook can reconcile
    // without depending on Stripe metadata, and without clobbering metadata.
    await supabaseAdmin
      .from('transactions')
      .update({ stripe_payment_intent_id: intent.id })
      .eq('id', transaction.id);

    return res.status(201).json({
      transaction_id: transaction.id,
      client_secret: intent.client_secret
    });
  } catch (err) {
    console.error('Create payment intent error', err);
    return res.status(500).json({ error: 'Failed to create payment intent' });
  }
});

/**
 * GET /payments/:transactionId
 * Returns the caller's transaction so a client can poll for the settled status.
 */
router.get('/:transactionId', authMiddleware, async (req: AuthRequest, res) => {
  const userId = req.user?.id;

  try {
    const { data, error } = await supabaseAdmin
      .from('transactions')
      .select('*')
      .eq('id', req.params.transactionId)
      .eq('user_id', userId)
      .single();

    if (error || !data) return res.status(404).json({ error: 'Transaction not found' });
    return res.json({ transaction: data });
  } catch (err) {
    console.error('Get transaction error', err);
    return res.status(500).json({ error: 'Failed to fetch transaction' });
  }
});

const TRANSACTION_STATUS_BY_EVENT: Record<string, string> = {
  'payment_intent.succeeded': 'completed',
  'payment_intent.payment_failed': 'failed',
  'payment_intent.canceled': 'canceled'
};

/**
 * POST /payments/webhook
 * Requires the raw request body, so index.ts mounts express.raw() for this path
 * before the global JSON parser.
 */
router.post('/webhook', async (req, res) => {
  if (!stripe) return res.status(503).json({ error: 'Payments are not configured' });
  if (!STRIPE_WEBHOOK_SECRET) {
    console.error('STRIPE_WEBHOOK_SECRET is not set — refusing to trust webhook');
    return res.status(503).json({ error: 'Webhooks are not configured' });
  }

  const signature = req.headers['stripe-signature'];
  if (typeof signature !== 'string') {
    return res.status(400).json({ error: 'Missing stripe-signature header' });
  }
  if (!Buffer.isBuffer(req.body)) {
    console.error('Webhook body was parsed before reaching the handler; raw body required');
    return res.status(500).json({ error: 'Webhook misconfigured' });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body, signature, STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.warn('Webhook signature verification failed', err);
    return res.status(400).json({ error: 'Invalid signature' });
  }

  const status = TRANSACTION_STATUS_BY_EVENT[event.type];
  if (status) {
    const intent = event.data.object as Stripe.PaymentIntent;

    // Matching on the intent id makes replays idempotent: re-applying the same
    // status is a no-op, so Stripe's retries are harmless.
    const { error } = await supabaseAdmin
      .from('transactions')
      .update({ status })
      .eq('stripe_payment_intent_id', intent.id);

    if (error) {
      // Returning non-2xx tells Stripe to retry, which is what we want here.
      console.error('Failed to apply webhook status for intent', intent.id, error.message);
      return res.status(500).json({ error: 'Failed to update transaction' });
    }
  }

  return res.json({ received: true });
});

export default router;
