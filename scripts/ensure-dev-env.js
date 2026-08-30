/**
 * Creates backend/.env when missing so `npm run dev:backend` can boot for
 * health / docs / preview-proxy checks. Real Supabase keys are still required
 * for login, SIWE persist, and job enqueue.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const envPath = path.resolve(__dirname, '../backend/.env');

if (fs.existsSync(envPath)) {
  console.log('backend/.env already present — leaving it untouched');
  process.exit(0);
}

const secret = crypto.randomBytes(32).toString('hex');

const body = [
  'SUPABASE_URL=https://dummy.supabase.co',
  'SUPABASE_ANON_KEY=dummy-anon-key',
  'SUPABASE_SERVICE_ROLE_KEY=dummy-service-role-key',
  `JWT_SECRET=${secret}`,
  'APP_DOMAIN=localhost:4173',
  'CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173',
  'TRUST_PROXY_HOPS=0',
  'PORT=4000',
  // 6379 is often taken by other stacks on this machine; 6380 is akb-sec-redis.
  'REDIS_URL=redis://127.0.0.1:6380',
  'AI_WORKER_CONCURRENCY=2',
  'STRIPE_SECRET=',
  'STRIPE_WEBHOOK_SECRET=',
  'OPENAI_API_KEY=',
  ''
].join('\n');

fs.writeFileSync(envPath, body, { encoding: 'utf8' });
console.log('Wrote backend/.env for local boot. Replace SUPABASE_* before testing login or SIWE.');
