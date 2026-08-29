import { Queue } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379');

export const aiQueue = new Queue('ai-jobs', { connection });

export default {
  aiQueue,
  connection
};
