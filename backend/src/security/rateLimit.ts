import { Request } from 'express';
import rateLimit, { MemoryStore, Options, RateLimitRequestHandler, Store } from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import { getSharedRedis, isRedisConfigured, isRedisReachable, markRedisUnreachable } from '../config/redis';

/**
 * Rate limits.
 *
 * Counters live in Redis when it is reachable, so limits hold across replicas.
 * If Redis is down or times out, the same limiter keeps working from memory
 * instead of failing the request.
 */

const MINUTE = 60 * 1000;

/** Mirrors rate-limit-redis' own reply union, which it does not export. */
type RedisReply = string | number | boolean | (string | number | boolean)[];

type IncrementInfo = Awaited<ReturnType<Store['increment']>>;

/**
 * Tries Redis first; on any failure, marks the broker down and uses MemoryStore.
 * express-rate-limit calls init() after construction, so both stores receive it.
 */
export class FallbackRateLimitStore implements Store {
  localKeys = false;
  private options: Options | undefined;
  private primaryReady = false;

  constructor(
    private readonly primary: Store,
    private readonly fallback: MemoryStore
  ) {}

  init(options: Options) {
    this.options = options;
    // Only the memory store is initialised here. RedisStore.init talks to
    // Redis; doing that at boot would block every request if the broker is down.
    this.fallback.init(options);
  }

  private async ensurePrimary() {
    if (this.primaryReady || !this.options) return;
    await this.primary.init?.(this.options);
    this.primaryReady = true;
  }

  async get(key: string) {
    return this.withFallback((store) => store.get?.(key), undefined);
  }

  async increment(key: string): Promise<IncrementInfo> {
    return this.withFallback((store) => store.increment(key));
  }

  async decrement(key: string) {
    await this.withFallback((store) => store.decrement?.(key), undefined);
  }

  async resetKey(key: string) {
    await this.withFallback((store) => store.resetKey?.(key), undefined);
  }

  private async withFallback<T>(
    op: (store: Store) => T | Promise<T | undefined> | undefined,
    whenMissing?: T
  ): Promise<T> {
    if (await isRedisReachable()) {
      try {
        await this.ensurePrimary();
        const result = await op(this.primary);
        return (result === undefined ? whenMissing : result) as T;
      } catch {
        this.primaryReady = false;
        markRedisUnreachable();
      }
    }

    const result = await op(this.fallback);
    return (result === undefined ? whenMissing : result) as T;
  }
}

function createStore(prefix: string): Store | undefined {
  if (!isRedisConfigured()) return undefined;

  const client = getSharedRedis();
  const redis = new RedisStore({
    prefix,
    sendCommand: (command: string, ...args: string[]) =>
      client.call(command, ...args) as Promise<RedisReply>
  });

  return new FallbackRateLimitStore(redis, new MemoryStore());
}

function build(prefix: string, options: Partial<Options>): RateLimitRequestHandler {
  return rateLimit({
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    store: createStore(prefix),
    // Last resort if a store still throws: never turn a Redis blip into a 500.
    passOnStoreError: true,
    message: { error: 'Too many requests, please retry later' },
    ...options
  });
}

/** Stripe retries failed webhook deliveries; throttling them would drop payments. */
function isStripeWebhook(req: Request): boolean {
  return req.path === '/payments/webhook';
}

/** Broad backstop against scraping and accidental request storms. */
export const generalLimiter = build('rl:general:', {
  windowMs: 15 * MINUTE,
  limit: 300,
  skip: isStripeWebhook
});

/**
 * Credential endpoints. Only failures count, so a legitimate user is never
 * locked out by their own successful logins.
 */
export const authLimiter = build('rl:auth:', {
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
  message: { error: 'Too many authentication attempts, please retry later' }
});

/** AI jobs cost real money per call, so they get their own tighter budget. */
export const aiLimiter = build('rl:ai:', {
  windowMs: 60 * MINUTE,
  limit: 30,
  message: { error: 'AI request quota exceeded, please retry later' }
});
