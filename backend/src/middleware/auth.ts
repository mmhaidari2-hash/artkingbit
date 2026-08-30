import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { verifySession } from '../security/jwt';

export interface AuthRequest extends Request {
  user?: any;
}

/** Role can arrive from our own SIWE JWT or from either Supabase metadata bag. */
export function resolveRole(user: AuthRequest['user']): string | undefined {
  return user?.role || user?.user_metadata?.role || user?.app_metadata?.role;
}

export async function authMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'Missing Authorization header' });

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return res.status(401).json({ error: 'Invalid Authorization format' });
  }

  const token = parts[1];

  // 1) Supabase-issued access token (email/password users).
  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (!error && data?.user) {
      req.user = data.user;
      return next();
    }
  } catch {
    // Not a Supabase token, or Supabase is unreachable; try our own below.
  }

  // 2) Session token we issued after a SIWE login.
  try {
    const claims = verifySession(token);
    req.user = { id: claims.sub, address: claims.address, role: claims.role };
    return next();
  } catch {
    // Not a valid session token either.
  }

  return res.status(401).json({ error: 'Invalid or expired token' });
}
