import IORedis, { Redis, RedisOptions } from 'ioredis';
import { optionalEnv } from './env';

const DEFAULT_REDIS_URL = 'redis://127.0.0.1:6379';

/** An unreachable Redis retries forever; log at most this often instead of per attempt. */
const ERROR_LOG_INTERVAL_MS = 30_000;

/** How long a reachability verdict is reused before the next ping. */
const HEALTH_TTL_MS = 5_000;

/** HTTP-path commands must fail fast so the in-memory fallback can take over. */
const HTTP_COMMAND_TIMEOUT_MS = 750;

/**
 * Whether Redis was explicitly configured.
 *
 * Used to decide between the shared (Redis) and single-process (in-memory)
 * implementations of the nonce store and the rate limiter.
 */
export function isRedisConfigured(): boolean {
  return Boolean(process.env.REDIS_URL);
}

export function redisUrl(): string {
  return optionalEnv('REDIS_URL', DEFAULT_REDIS_URL);
}

const loggers = new Map<string, (err: Error) => void>();

/**
 * Throttled, one-line error logger shared by every emitter of a given role.
 *
 * Both ioredis and BullMQ re-emit a connection error on every retry. Left
 * unhandled they print a full stack trace several times a second, which buries
 * every other log line; sharing one throttle keeps it to a single line.
 */
export function redisErrorLogger(role: string): (err: Error) => void {
  const existing = loggers.get(role);
  if (existing) return existing;

  let lastLoggedAt = 0;
  const log = (err: Error) => {
    const now = Date.now();
    if (now - lastLoggedAt < ERROR_LOG_INTERVAL_MS) return;
    lastLoggedAt = now;
    console.error(`[redis:${role}] ${err.message} — retrying in the background (check REDIS_URL)`);
  };

  loggers.set(role, log);
  return log;
}

/**
 * Creates a Redis connection.
 *
 * maxRetriesPerRequest must be null for BullMQ: it owns retry behaviour, and
 * the ioredis default aborts the blocking commands workers depend on. Callers
 * serving HTTP requests should pass a commandTimeout so a request cannot hang
 * on an unreachable Redis.
 */
export function createRedisConnection(role: string, options: RedisOptions = {}): Redis {
  const connection = new IORedis(redisUrl(), {
    maxRetriesPerRequest: null,
    lazyConnect: true,
    retryStrategy: (attempt) => Math.min(attempt * 250, 5_000),
    ...options
  });

  connection.on('error', redisErrorLogger(role));
  return connection;
}

let sharedClient: Redis | null = null;

/**
 * Connection shared by request-path consumers (nonce store, rate limiter).
 * Built on first use so the API still boots when Redis is down.
 */
export function getSharedRedis(): Redis {
  if (!sharedClient) {
    sharedClient = createRedisConnection('shared', {
      commandTimeout: HTTP_COMMAND_TIMEOUT_MS,
      connectTimeout: HTTP_COMMAND_TIMEOUT_MS
    });
  }
  return sharedClient;
}

type RedisHealth = { ok: boolean; checkedAt: number };

let health: RedisHealth = { ok: false, checkedAt: 0 };
let fallbackWarned = false;

function remember(ok: boolean) {
  health = { ok, checkedAt: Date.now() };
  if (!ok && !fallbackWarned) {
    fallbackWarned = true;
    console.warn(
      '[redis] unreachable — nonce and rate-limit stores are using in-process memory until Redis responds'
    );
  }
}

export function markRedisUnreachable(): void {
  remember(false);
}

/**
 * Cheap, cached ping used by HTTP-path stores.
 *
 * A miss does not throw: callers switch to memory. Verdicts are reused briefly
 * so a down Redis cannot add a timeout to every request.
 */
export async function isRedisReachable(): Promise<boolean> {
  if (!isRedisConfigured()) return false;

  const now = Date.now();
  if (now - health.checkedAt < HEALTH_TTL_MS) return health.ok;

  const client = getSharedRedis();
  try {
    if (client.status === 'wait') {
      await Promise.race([
        client.connect(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('connect timeout')), HTTP_COMMAND_TIMEOUT_MS)
        )
      ]);
    }

    const pong = await Promise.race([
      client.ping(),
      new Promise<string>((_, reject) =>
        setTimeout(() => reject(new Error('probe timeout')), HTTP_COMMAND_TIMEOUT_MS)
      )
    ]);

    remember(pong === 'PONG');
  } catch {
    remember(false);
  }

  return health.ok;
}

/** Test helper: drop the cached client and health verdict. */
export async function resetRedisState(): Promise<void> {
  if (sharedClient) {
    sharedClient.disconnect();
    sharedClient = null;
  }
  health = { ok: false, checkedAt: 0 };
  fallbackWarned = false;
}

/** Test helper: pin the cached reachability verdict. */
export function forceRedisHealthForTests(ok: boolean): void {
  health = { ok, checkedAt: Date.now() };
}
