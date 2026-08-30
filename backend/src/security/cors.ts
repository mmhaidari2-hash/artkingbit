import { CorsOptions } from 'cors';
import { envList, IS_PRODUCTION } from '../config/env';

/**
 * CORS allow-list.
 *
 * The API previously used a bare cors(), which reflects any origin — meaning
 * any website could call it with a victim's credentials. Origins must now be
 * named explicitly via CORS_ORIGINS.
 */

const DEV_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173'
];

export function allowedOrigins(): string[] {
  const configured = envList('CORS_ORIGINS');
  if (configured.length > 0) return configured;

  if (IS_PRODUCTION) {
    console.warn('[security] CORS_ORIGINS is not set — all cross-origin browser requests will be refused');
    return [];
  }

  return DEV_ORIGINS;
}

export function buildCorsOptions(): CorsOptions {
  const allowList = allowedOrigins();

  return {
    origin(origin, callback) {
      // No Origin header means a non-browser caller (Stripe webhooks, curl,
      // server-to-server). CORS is not what guards those; auth is.
      if (!origin) return callback(null, true);

      // Refuse by omitting the header rather than erroring, so a disallowed
      // origin gets a clean browser-side block instead of a 500.
      callback(null, allowList.includes(origin));
    },
    // Tokens travel in the Authorization header, not cookies.
    credentials: false,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400
  };
}
