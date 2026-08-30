'use strict';

/**
 * Loopback bridge CLI: verifies the localhost path used by the PWA,
 * API proxy, and extension companion before Sync records.
 *
 *   npm run loopback
 */

const checks = [
  {
    name: 'API loopback /health',
    url: 'http://127.0.0.1:4000/health',
    ok: (res, body) => res.status === 200 && body && body.status === 'ok'
  },
  {
    name: 'PWA preview shell',
    url: 'http://localhost:4173/',
    ok: (res, _body, text) => res.status === 200 && /ArtKingBit|root/i.test(text)
  },
  {
    name: 'PWA manifest',
    url: 'http://localhost:4173/manifest.webmanifest',
    ok: (res, body) =>
      res.status === 200 &&
      body &&
      body.display === 'standalone' &&
      Array.isArray(body.icons) &&
      body.icons.some((icon) => icon.sizes === '192x192') &&
      body.icons.some((icon) => icon.sizes === '512x512')
  },
  {
    name: 'PWA service worker',
    url: 'http://localhost:4173/sw.js',
    ok: (res, _body, text) => res.status === 200 && /workbox|precache|NetworkOnly/i.test(text)
  },
  {
    name: 'loopback /api/health via PWA origin',
    url: 'http://localhost:4173/api/health',
    ok: (res, body) => res.status === 200 && body && body.status === 'ok'
  },
  {
    name: 'CORS allow PWA origin',
    url: 'http://127.0.0.1:4000/health',
    headers: { Origin: 'http://localhost:4173' },
    ok: (res) => res.headers.get('access-control-allow-origin') === 'http://localhost:4173'
  }
];

async function run() {
  let failed = 0;
  for (const check of checks) {
    try {
      const res = await fetch(check.url, { headers: check.headers, redirect: 'manual' });
      const text = await res.text();
      let body;
      try {
        body = text ? JSON.parse(text) : undefined;
      } catch {
        body = undefined;
      }
      if (check.ok(res, body, text)) {
        console.log(`PASS  ${check.name}`);
      } else {
        failed += 1;
        console.log(`FAIL  ${check.name}  status=${res.status}`);
      }
    } catch (err) {
      failed += 1;
      console.log(`FAIL  ${check.name}  ${err.message}`);
    }
  }

  const fs = require('fs');
  const path = require('path');
  const bridge = path.join(__dirname, '..', 'extension', 'dist', 'content', 'bridge.js');
  if (fs.existsSync(bridge)) {
    console.log('PASS  extension loopback content/bridge.js');
  } else {
    failed += 1;
    console.log('FAIL  extension loopback content/bridge.js  run npm run build:extension');
  }

  console.log('');
  console.log('Bridge handshake (Chrome tab http://localhost:4173):');
  console.log("  page  →  { source: 'artkingbit-dashboard', type: 'AKB_PING' }");
  console.log("  ext   ←  { source: 'artkingbit-extension', type: 'AKB_PONG' }");
  console.log("  page  →  { source: 'artkingbit-dashboard', type: 'AKB_SYNC_RECORDS', records }");
  console.log("  ext   ←  { source: 'artkingbit-extension', type: 'AKB_SYNC_RESULT', ok: true }");
  console.log('');
  console.log(
    failed === 0
      ? `RESULT  loopback ready  ${checks.length + 1}/${checks.length + 1}`
      : `RESULT  loopback not ready  ${checks.length + 1 - failed}/${checks.length + 1}`
  );
  process.exit(failed === 0 ? 0 : 1);
}

run();
