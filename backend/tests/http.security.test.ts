import request from 'supertest';
import app from '../src/index';

describe('HTTP security middleware', () => {
  it('serves a liveness probe', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('serves Swagger UI from the OpenAPI spec', async () => {
    const res = await request(app).get('/docs/');
    expect([200, 301]).toContain(res.status);
  });

  it('sets Helmet headers on every response', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['content-security-policy']).toBeTruthy();
  });

  it('reflects an allow-listed Origin and omits a foreign one', async () => {
    const allowed = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    const denied = await request(app).get('/health').set('Origin', 'https://evil.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('issues a single-use SIWE nonce', async () => {
    const first = await request(app).get('/web3/nonce');
    expect(first.status).toBe(200);
    expect(first.headers['cache-control']).toMatch(/no-store/);
    expect(first.body.nonce).toMatch(/^[0-9a-f]{32}$/);

    const second = await request(app).get('/web3/nonce');
    expect(second.body.nonce).not.toBe(first.body.nonce);
  });

  it('rejects a replayed or unknown SIWE nonce', async () => {
    const res = await request(app)
      .post('/web3/siwe-verify')
      .send({
        message: [
          'localhost:5173 wants you to sign in with your Ethereum account:',
          '0x0000000000000000000000000000000000000001',
          '',
          'Sign in to ArtKingBit Dashboard',
          '',
          'URI: http://localhost:5173',
          'Version: 1',
          'Chain ID: 1',
          'Nonce: deadbeefdeadbeefdeadbeefdeadbeef',
          'Issued At: 2026-01-01T00:00:00.000Z'
        ].join('\n'),
        signature: `0x${'ab'.repeat(65)}`
      });

    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/nonce/i);
  });

  it('returns field-level details for an invalid login body', async () => {
    const res = await request(app).post('/auth/login').send({ email: 'not-an-email', password: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid request');
    expect(Array.isArray(res.body.details)).toBe(true);
  });
});
