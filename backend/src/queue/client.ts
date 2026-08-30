import { Queue } from 'bullmq';
import { createRedisConnection, redisErrorLogger } from '../config/redis';

let aiQueue: Queue | null = null;

/**
 * Built on first use so the API boots and serves non-queue routes even when
 * Redis is down. commandTimeout keeps a request from hanging on an unreachable
 * Redis; it is safe here because producers issue no blocking commands.
 */
export function getAiQueue(): Queue {
  if (!aiQueue) {
    aiQueue = new Queue('ai-jobs', {
      connection: createRedisConnection('queue', { commandTimeout: 5_000 })
    });
    // BullMQ emits separately from the underlying ioredis client.
    aiQueue.on('error', redisErrorLogger('queue'));
  }
  return aiQueue;
}
