import { allowedOrigins, buildCorsOptions } from '../src/security/cors';

function decide(origin?: string): Promise<boolean> {
  const options = buildCorsOptions();
  const check = options.origin as (
    origin: string | undefined,
    callback: (err: Error | null, allow?: boolean) => void
  ) => void;

  return new Promise((resolve, reject) => {
    check(origin, (err, allow) => {
      if (err) reject(err);
      else resolve(Boolean(allow));
    });
  });
}

describe('CORS allow-list', () => {
  const original = process.env.CORS_ORIGINS;

  afterEach(() => {
    if (original === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = original;
  });

  it('uses CORS_ORIGINS when set', () => {
    process.env.CORS_ORIGINS = 'https://app.example, https://admin.example';
    expect(allowedOrigins()).toEqual(['https://app.example', 'https://admin.example']);
  });

  it('allows a listed origin and refuses a foreign one', async () => {
    process.env.CORS_ORIGINS = 'http://localhost:5173';
    await expect(decide('http://localhost:5173')).resolves.toBe(true);
    await expect(decide('https://evil.example')).resolves.toBe(false);
  });

  it('allows a request with no Origin (non-browser callers)', async () => {
    await expect(decide(undefined)).resolves.toBe(true);
  });
});
