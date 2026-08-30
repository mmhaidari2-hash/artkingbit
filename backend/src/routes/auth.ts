import express from 'express';
import { supabase } from '../config/supabase';
import { authMiddleware } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { authLimiter } from '../security/rateLimit';
import { credentialsBody } from '../validation/schemas';

const router = express.Router();

// POST /auth/signup
router.post('/signup', authLimiter, validate({ body: credentialsBody }), async (req, res) => {
  const { email, password } = req.body;

  try {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return res.status(400).json({ error: error.message });
    return res.json(data);
  } catch (err: any) {
    console.error('Signup error', err);
    return res.status(500).json({ error: 'Signup failed' });
  }
});

// POST /auth/login
router.post('/login', authLimiter, validate({ body: credentialsBody }), async (req, res) => {
  const { email, password } = req.body;

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return res.status(400).json({ error: error.message });
    return res.json(data);
  } catch (err: any) {
    console.error('Login error', err);
    return res.status(500).json({ error: 'Login failed' });
  }
});

// GET /auth/me
router.get('/me', authMiddleware, async (req: any, res) => {
  // authMiddleware attaches user to req.user
  return res.json({ user: req.user });
});

export default router;
