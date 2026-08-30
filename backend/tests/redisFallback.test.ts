import { MemoryStore } from 'express-rate-limit';
import { forceRedisHealthForTests, resetRedisState } from '../src/config/redis';
import { FailoverNonceStore, MemoryNonceStore, NonceStore } from '../src/security/nonceStore';
import { FallbackRateLimitStore } from '../src/security/rateLimit';

function throwingNonceStore(): NonceStore {
  return {
    issue: async () => {
      throw new Error('redis down');
    },
    consume: async () => {
      throw new Error('redis down');
    }
  };
}

describe('FailoverNonceStore', () => {
  afterEach(async () => {
    process.env.REDIS_URL = '';
    await resetRedisState();
  });

  it('issues and consumes from memory when Redis throws', async () => {
    process.env.REDIS_URL = 'redis://127.0.0.1:1';
    forceRedisHealthForTests(true);

    const store = new FailoverNonceStore(throwingNonceStore(), new MemoryNonceStore());
    const nonce = await store.issue();

    expect(nonce).toMatch(/^[0-9a-f]{32}$/);
    await expect(store.consume(nonce)).resolves.toBe(true);
    await expect(store.consume(nonce)).resolves.toBe(false);
  });
});

describe('FallbackRateLimitStore', () => {
  afterEach(async () => {
    process.env.REDIS_URL = '';
    await resetRedisState();
  });

  it('increments in memory when Redis throws', async () => {
    process.env.REDIS_URL = 'redis://127.0.0.1:1';
    forceRedisHealthForTests(true);
    const primary = {
      init: () => undefined,
      increment: async () => {
        throw new Error('redis down');
      }
    };
    const memory = new MemoryStore();
    const store = new FallbackRateLimitStore(primary as never, memory);
    store.init({ windowMs: 60_000 } as never);

    await expect(store.increment('10.0.0.1')).resolves.toEqual(
      expect.objectContaining({ totalHits: expect.any(Number) })
    );
  });
});
