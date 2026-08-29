import express from 'express';
import { SiweMessage } from 'siwe';
import jwt from 'jsonwebtoken';
import { supabaseAdmin } from '../config/supabase';
import { ethers } from 'ethers';

const router = express.Router();

/**
 * GET /web3/nonce
 * Returns a random nonce for the client to include in the SIWE message
 */
router.get('/nonce', (_req, res) => {
  const nonce = Math.random().toString(36).slice(2, 10);
  res.json({ nonce });
});

/**
 * POST /web3/siwe-verify
 * Body: { message, signature }
 */
router.post('/siwe-verify', async (req, res) => {
  const { message, signature } = req.body;
  if (!message || !signature) return res.status(400).json({ error: 'message and signature required' });

  try {
    const siweMessage = new SiweMessage(message);
    const fields = await siweMessage.validate(signature);

    const address = fields.address;

    const userId = `eth:${address.toLowerCase()}`;
    const role = 'user';

    await supabaseAdmin.from('users').upsert([{ id: userId, email: null, metadata: { role } }]);

    const jwtSecret = process.env.JWT_SECRET || 'change-me';
    const token = jwt.sign({ sub: userId, address, role }, jwtSecret, { expiresIn: '1h' });

    return res.json({ token, user: { id: userId, address, role } });
  } catch (err: any) {
    console.error('SIWE verify error', err);
    return res.status(401).json({ error: 'SIWE verification failed' });
  }
});

/**
 * POST /web3/verify-signature - legacy eth signature verification
 */
router.post('/verify-signature', async (req, res) => {
  const { address, message, signature } = req.body;
  if (!address || !message || !signature) return res.status(400).json({ error: 'address, message and signature required' });

  try {
    const recovered = ethers.verifyMessage(message, signature);
    const verified = recovered.toLowerCase() === address.toLowerCase();
    return res.json({ verified, recovered });
  } catch (err: any) {
    console.error('Web3 verify signature error', err);
    return res.status(500).json({ error: 'Verification failed' });
  }
});

export default router;
