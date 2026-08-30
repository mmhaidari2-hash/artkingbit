import express from 'express';
import { SiweMessage } from 'siwe';
import { ethers } from 'ethers';
import { supabaseAdmin } from '../config/supabase';
import { optionalEnv, IS_PRODUCTION } from '../config/env';
import { validate } from '../middleware/validate';
import { createNonceStore } from '../security/nonceStore';
import { signSession } from '../security/jwt';
import { authLimiter } from '../security/rateLimit';
import { siweVerifyBody, verifySignatureBody } from '../validation/schemas';

const router = express.Router();
const nonceStore = createNonceStore();

/**
 * The domain the signed message must name. Without it a signature obtained by
 * a phishing site for its own domain would be accepted here.
 */
const APP_DOMAIN = optionalEnv('APP_DOMAIN');

if (!APP_DOMAIN) {
  const message = 'APP_DOMAIN is not set — SIWE messages will not be checked against a domain';
  if (IS_PRODUCTION) throw new Error(`${message}. Set it to the host serving the dashboard.`);
  console.warn(`[security] ${message}`);
}

/**
 * GET /web3/nonce
 * Issues a single-use nonce for the client to embed in its SIWE message.
 */
router.get('/nonce', authLimiter, async (_req, res) => {
  try {
    const nonce = await nonceStore.issue();
    // Nonces are single-use secrets; never let a cache hand out the same one twice.
    res.set('Cache-Control', 'no-store');
    return res.json({ nonce });
  } catch (err) {
    console.error('Issue nonce error', err);
    return res.status(503).json({ error: 'Could not issue a nonce, please retry' });
  }
});

/**
 * POST /web3/siwe-verify
 * Body: { message, signature }
 */
router.post('/siwe-verify', authLimiter, validate({ body: siweVerifyBody }), async (req, res) => {
  const { message, signature } = req.body;

  let siweMessage: SiweMessage;
  try {
    siweMessage = new SiweMessage(message);
  } catch {
    return res.status(400).json({ error: 'Malformed SIWE message' });
  }

  // Consume before verifying: this is what makes a replayed signature fail, and
  // it must happen exactly once even under concurrent requests.
  let nonceWasValid: boolean;
  try {
    nonceWasValid = await nonceStore.consume(siweMessage.nonce);
  } catch (err) {
    console.error('Nonce store error', err);
    return res.status(503).json({ error: 'Could not verify the nonce, please retry' });
  }

  if (!nonceWasValid) {
    return res.status(401).json({ error: 'Unknown, expired, or already used nonce' });
  }

  try {
    const { success, error, data } = await siweMessage.verify(
      {
        signature,
        nonce: siweMessage.nonce,
        ...(APP_DOMAIN ? { domain: APP_DOMAIN } : {})
      },
      { suppressExceptions: true }
    );

    if (!success) {
      console.warn('SIWE verification rejected:', error?.type);
      return res.status(401).json({ error: 'SIWE verification failed' });
    }

    const address = data.address;
    const userId = `eth:${address.toLowerCase()}`;
    const role = 'user';

    const { error: upsertError } = await supabaseAdmin
      .from('users')
      .upsert([{ id: userId, email: null, metadata: { role } }]);

    if (upsertError) {
      console.error('User upsert error', upsertError.message);
      return res.status(500).json({ error: 'Could not persist the session' });
    }

    return res.json({
      token: signSession({ sub: userId, address, role }),
      user: { id: userId, address, role }
    });
  } catch (err) {
    console.error('SIWE verify error', err);
    return res.status(401).json({ error: 'SIWE verification failed' });
  }
});

/**
 * POST /web3/verify-signature
 * Stateless signature check. Does not authenticate anyone: there is no nonce,
 * so the result must never be treated as a login.
 */
router.post('/verify-signature', authLimiter, validate({ body: verifySignatureBody }), async (req, res) => {
  const { address, message, signature } = req.body;

  try {
    const recovered = ethers.verifyMessage(message, signature);
    return res.json({
      verified: recovered.toLowerCase() === String(address).toLowerCase(),
      recovered
    });
  } catch (err) {
    console.error('Web3 verify signature error', err);
    return res.status(400).json({ error: 'Could not recover a signer from that signature' });
  }
});

export default router;
