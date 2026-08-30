'use strict';

const checks = [
  {
    name: 'API /health',
    url: 'http://127.0.0.1:4000/health',
    ok: (res, body) => res.status === 200 && body && body.status === 'ok'
  },
  {
    name: 'Swagger /docs',
    url: 'http://127.0.0.1:4000/docs/',
    ok: (res) => res.status === 200 || res.status === 301
  },
  {
    name: 'preview proxy /api/health',
    url: 'http://localhost:4173/api/health',
    ok: (res, body) => res.status === 200 && body && body.status === 'ok'
  },
  {
    name: 'preview page',
    url: 'http://localhost:4173/',
    ok: (res, _body, text) => res.status === 200 && /ArtKingBit|root/i.test(text)
  },
  {
    name: 'CORS allow preview origin',
    url: 'http://127.0.0.1:4000/health',
    headers: { Origin: 'http://localhost:4173' },
    ok: (res) => res.headers.get('access-control-allow-origin') === 'http://localhost:4173'
  },
  {
    name: 'CORS reject foreign origin',
    url: 'http://127.0.0.1:4000/health',
    headers: { Origin: 'https://evil.example' },
    ok: (res) => !res.headers.get('access-control-allow-origin')
  }
];

(async () => {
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
  console.log(failed === 0 ? `RESULT  ${checks.length}/${checks.length} ready` : `RESULT  ${checks.length - failed}/${checks.length} ready`);
  process.exit(failed === 0 ? 0 : 1);
})();
