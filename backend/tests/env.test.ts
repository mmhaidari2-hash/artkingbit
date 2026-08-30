import { envList, optionalEnv, requireEnv, trustProxyHops } from '../src/config/env';

describe('env helpers', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  it('requireEnv returns a set value', () => {
    process.env.SAMPLE_KEY = 'present';
    expect(requireEnv('SAMPLE_KEY')).toBe('present');
  });

  it('requireEnv throws when missing', () => {
    delete process.env.SAMPLE_KEY;
    expect(() => requireEnv('SAMPLE_KEY', 'hint')).toThrow(/SAMPLE_KEY is not set/);
  });

  it('optionalEnv uses the fallback', () => {
    delete process.env.SAMPLE_KEY;
    expect(optionalEnv('SAMPLE_KEY', 'fallback')).toBe('fallback');
  });

  it('envList splits and trims comma-separated values', () => {
    process.env.CORS_ORIGINS = 'https://a.com, https://b.com,, ';
    expect(envList('CORS_ORIGINS')).toEqual(['https://a.com', 'https://b.com']);
  });

  it('trustProxyHops reads a hop count', () => {
    process.env.TRUST_PROXY_HOPS = '2';
    expect(trustProxyHops()).toBe(2);
  });

  it('trustProxyHops rejects a negative or non-integer value', () => {
    process.env.TRUST_PROXY_HOPS = '-1';
    expect(() => trustProxyHops()).toThrow(/non-negative integer/);
    process.env.TRUST_PROXY_HOPS = '1.5';
    expect(() => trustProxyHops()).toThrow(/non-negative integer/);
  });
});
