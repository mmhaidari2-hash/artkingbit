import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import jwt from 'jsonwebtoken';

export interface AuthRequest extends Request {
  user?: any;
}

export async function authMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'Missing Authorization header' });

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return res.status(401).json({ error: 'Invalid Authorization format' });

  const token = parts[1];

  // 1) Try Supabase token validation (preferred)
  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (!error && data?.user) {
      req.user = data.user;
      return next();
    }
  } catch (err) {
    // supabase validation failed, we'll try JWT below
  }

  // 2) Try server JWT (SIWE)
  try {
    const jwtSecret = process.env.JWT_SECRET || 'change-me';
    const decoded = jwt.verify(token, jwtSecret) as any;
    if (decoded) {
      req.user = { id: decoded.sub, address: decoded.address, role: decoded.role };
      return next();
    }
  } catch (err) {
    // JWT verification failed
  }

  return res.status(401).json({ error: 'Invalid or expired token' });
}
