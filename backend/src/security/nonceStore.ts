import { randomBytes } from 'crypto';
import { Redis } from 'ioredis';
import { getSharedRedis, isRedisConfigured, isRedisReachable, markRedisUnreachable } from '../config/redis';
import { IS_PRODUCTION } from '../config/env';

/**
 * Single-use nonces for SIWE logins.
 *
 * The previous implementation generated a nonce with Math.random() and never
 * stored it, so nothing tied a signature to a nonce this server had issued —
 * any captured signature could be replayed forever. A nonce is now
 * unguessable, short-lived, and consumed atomically on first use.
 */

const NONCE_TTL_SECONDS = 300;
const KEY_PREFIX = 'siwe:nonce:';

export interface NonceStore {
  issue(): Promise<string>;
  /** Resolves true only the first time a nonce this server issued is presented. */
  consume(nonce: string): Promise<boolean>;
}

function generateNonce(): string {
  // SIWE requires at least 8 alphanumeric characters; 32 hex chars far exceeds it.
  return randomBytes(16).toString('hex');
}

export class RedisNonceStore implements NonceStore {
  constructor(private readonly client: Redis) {}

  async issue(): Promise<string> {
    const nonce = generateNonce();
    await this.client.set(KEY_PREFIX + nonce, '1', 'EX', NONCE_TTL_SECONDS);
    return nonce;
  }

  async consume(nonce: string): Promise<boolean> {
    // GETDEL is atomic, so two concurrent replays cannot both win.
    const found = await this.client.getdel(KEY_PREFIX + nonce);
    return found !== null;
  }
}

/**
 * Fallback for a single process. Not safe across replicas: a nonce issued by
 * one instance is unknown to the others.
 */
export class MemoryNonceStore implements NonceStore {
  private readonly expiresAt = new Map<string, number>();

  constructor() {
    const sweep = setInterval(() => this.evictExpired(), NONCE_TTL_SECONDS * 1000);
    // Do not hold the event loop open just for housekeeping.
    sweep.unref();
  }

  async issue(): Promise<string> {
    const nonce = generateNonce();
    this.expiresAt.set(nonce, Date.now() + NONCE_TTL_SECONDS * 1000);
    return nonce;
  }

  async consume(nonce: string): Promise<boolean> {
    const expiry = this.expiresAt.get(nonce);
    // Delete regardless, so an expired entry cannot linger.
    this.expiresAt.delete(nonce);
    return expiry !== undefined && expiry > Date.now();
  }

  private evictExpired() {
    const now = Date.now();
    for (const [nonce, expiry] of this.expiresAt) {
      if (expiry <= now) this.expiresAt.delete(nonce);
    }
  }
}

/**
 * Prefers Redis, then memory, so a down broker cannot take login offline.
 * Consume checks both stores: a nonce issued just before Redis died still works.
 */
export class FailoverNonceStore implements NonceStore {
  constructor(
    private readonly primary: NonceStore,
    private readonly fallback: NonceStore
  ) {}

  async issue(): Promise<string> {
    if (await isRedisReachable()) {
      try {
        return await this.primary.issue();
      } catch {
        markRedisUnreachable();
      }
    }
    return this.fallback.issue();
  }

  async consume(nonce: string): Promise<boolean> {
    if (await isRedisReachable()) {
      try {
        if (await this.primary.consume(nonce)) return true;
      } catch {
        markRedisUnreachable();
      }
    }
    return this.fallback.consume(nonce);
  }
}

export function createNonceStore(): NonceStore {
  if (isRedisConfigured()) {
    return new FailoverNonceStore(new RedisNonceStore(getSharedRedis()), new MemoryNonceStore());
  }

  if (IS_PRODUCTION) {
    throw new Error(
      'REDIS_URL must be set in production: SIWE nonces need a store shared by all instances.'
    );
  }

  console.warn('[security] REDIS_URL not set — using an in-memory SIWE nonce store (development only)');
  return new MemoryNonceStore();
}
