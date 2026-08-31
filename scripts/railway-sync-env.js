'use strict';

/**
 * Sets Railway service variables from backend/.env without printing secrets.
 * Missing optional keys are skipped. JWT is generated if absent or too short.
 */
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const railway = process.env.RAILWAY_BIN || 'npx';
const railwayArgs = railway === 'npx' ? ['--yes', '@railway/cli@latest'] : [];

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

function setVar(service, key, value, skipDeploys = true) {
  const args = [
    ...railwayArgs,
    'variable',
    'set',
    key,
    '--stdin',
    '--service',
    service,
    '--json'
  ];
  if (skipDeploys) args.push('--skip-deploys');
  const result = spawnSync(railway, args, {
    input: value,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: process.platform === 'win32'
  });
  if (result.status !== 0) {
    throw new Error(`Failed to set ${key} on ${service}: ${result.stderr || result.stdout || result.status}`);
  }
  console.log(`SET  ${service}.${key}`);
}

const local = parseEnvFile(path.join(__dirname, '..', 'backend', '.env'));
const jwt =
  local.JWT_SECRET && local.JWT_SECRET.length >= 32 && !/change-me|changeme|^secret$/i.test(local.JWT_SECRET)
    ? local.JWT_SECRET
    : crypto.randomBytes(32).toString('hex');

const shared = {
  NODE_ENV: 'production',
  TRUST_PROXY_HOPS: '1',
  REDIS_URL: '${{Redis.REDIS_URL}}',
  JWT_SECRET: jwt
};

for (const key of ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']) {
  if (local[key]) shared[key] = local[key];
}
for (const key of ['OPENAI_API_KEY', 'STRIPE_SECRET', 'STRIPE_WEBHOOK_SECRET']) {
  if (local[key]) shared[key] = local[key];
}

for (const [key, value] of Object.entries(shared)) {
  setVar('api', key, value);
  setVar('worker', key, value);
}

setVar('worker', 'PROCESS_ROLE', 'worker');
setVar('worker', 'AI_WORKER_CONCURRENCY', local.AI_WORKER_CONCURRENCY || '2');

console.log('RESULT  railway env synced (values not printed)');
