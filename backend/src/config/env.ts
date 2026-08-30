/**
 * Centralised environment access.
 *
 * Everything that must exist is read through requireEnv so a misconfigured
 * deployment fails at boot with an actionable message, rather than much later
 * with a confusing error from deep inside a library.
 */

export const NODE_ENV = process.env.NODE_ENV || 'development';
export const IS_PRODUCTION = NODE_ENV === 'production';

const SETUP_HINT = 'Copy backend/.env.example to backend/.env and fill it in.';

export function requireEnv(name: string, hint: string = SETUP_HINT): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. ${hint}`);
  return value;
}

export function optionalEnv(name: string, fallback = ''): string {
  return process.env[name] || fallback;
}

/** Comma-separated values, e.g. CORS_ORIGINS="https://a.com, https://b.com". */
export function envList(name: string): string[] {
  return optionalEnv(name)
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/**
 * Number of reverse proxies in front of the app.
 *
 * Rate limiting keys on the client IP, so behind a proxy this must be set or
 * every visitor collapses into one bucket. A hop count is used rather than
 * `true` because trusting every hop lets a client spoof X-Forwarded-For.
 */
export function trustProxyHops(): number {
  const raw = optionalEnv('TRUST_PROXY_HOPS', '0');
  const hops = Number(raw);

  if (!Number.isInteger(hops) || hops < 0) {
    throw new Error(`TRUST_PROXY_HOPS must be a non-negative integer, got "${raw}"`);
  }
  return hops;
}
