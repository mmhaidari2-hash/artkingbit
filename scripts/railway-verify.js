'use strict';

const checks = [
  {
    name: 'API /health',
    url: 'https://api-production-9e55.up.railway.app/health',
    ok: (res, body) => res.status === 200 && body && body.status === 'ok'
  },
  {
    name: 'API /docs',
    url: 'https://api-production-9e55.up.railway.app/docs/',
    ok: (res) => res.status === 200 || res.status === 301
  },
  {
    name: 'Dashboard shell',
    url: 'https://dashboard-production-de09.up.railway.app/',
    ok: (res, _body, text) => res.status === 200 && /ArtKingBit|root/i.test(text)
  },
  {
    name: 'Dashboard manifest',
    url: 'https://dashboard-production-de09.up.railway.app/manifest.webmanifest',
    ok: (res, body) =>
      res.status === 200 &&
      body &&
      body.display === 'standalone' &&
      Array.isArray(body.icons) &&
      body.icons.length > 0
  },
  {
    name: 'Dashboard service worker',
    url: 'https://dashboard-production-de09.up.railway.app/sw.js',
    ok: (res, _body, text) => res.status === 200 && /workbox|precache/i.test(text)
  },
  {
    name: 'CORS allow dashboard origin',
    url: 'https://api-production-9e55.up.railway.app/health',
    headers: { Origin: 'https://dashboard-production-de09.up.railway.app' },
    ok: (res) =>
      res.headers.get('access-control-allow-origin') ===
      'https://dashboard-production-de09.up.railway.app'
  }
];

async function runPass(label) {
  let failed = 0;
  console.log(`\n=== ${label} ===`);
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
  return failed;
}

(async () => {
  const pass1 = await runPass('PASS 1');
  const pass2 = await runPass('PASS 2');
  const total = checks.length * 2;
  const failed = pass1 + pass2;
  console.log('');
  console.log(
    failed === 0
      ? `RESULT  production ready  ${total}/${total}`
      : `RESULT  production not ready  ${total - failed}/${total}`
  );
  process.exit(failed === 0 ? 0 : 1);
})();
