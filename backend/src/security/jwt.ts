import jwt from 'jsonwebtoken';
import { requireEnv } from '../config/env';

/**
 * Session tokens issued after a successful SIWE login.
 *
 * Previously the secret fell back to the literal 'change-me', which meant an
 * unconfigured deployment accepted tokens anyone could forge — including ones
 * claiming role 'admin'. It is now required at boot.
 */

const GENERATE_HINT =
  'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"';

const MIN_SECRET_LENGTH = 32;

const PLACEHOLDERS = new Set([
  'change-me',
  'changeme',
  'secret',
  'replace-this-with-a-secure-random-string'
]);

function loadSecret(): string {
  const secret = requireEnv('JWT_SECRET', GENERATE_HINT);

  if (PLACEHOLDERS.has(secret.toLowerCase())) {
    throw new Error(`JWT_SECRET is still a placeholder value. ${GENERATE_HINT}`);
  }
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters. ${GENERATE_HINT}`
    );
  }
  return secret;
}

const JWT_SECRET = loadSecret();

/** Pinned so a token cannot arrive claiming a different (weaker) algorithm. */
const ALGORITHM = 'HS256' as const;
const TOKEN_TTL = '1h';

export type SessionClaims = {
  sub: string;
  address: string;
  role: string;
};

export function signSession(claims: SessionClaims): string {
  return jwt.sign(claims, JWT_SECRET, { algorithm: ALGORITHM, expiresIn: TOKEN_TTL });
}

export function verifySession(token: string): SessionClaims {
  return jwt.verify(token, JWT_SECRET, { algorithms: [ALGORITHM] }) as SessionClaims;
}
