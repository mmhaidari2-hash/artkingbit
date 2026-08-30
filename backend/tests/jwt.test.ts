import jwt from 'jsonwebtoken';
import { signSession, verifySession } from '../src/security/jwt';

describe('session JWT', () => {
  const claims = {
    sub: 'eth:0xabc',
    address: '0xABC',
    role: 'user'
  };

  it('round-trips a signed session', () => {
    const token = signSession(claims);
    expect(verifySession(token)).toEqual(expect.objectContaining(claims));
  });

  it('rejects a tampered payload', () => {
    const token = signSession(claims);
    const [header, payload, signature] = token.split('.');
    const tampered = Buffer.from(JSON.stringify({ ...claims, role: 'admin' })).toString('base64url');
    expect(() => verifySession(`${header}.${tampered}.${signature}`)).toThrow();
    expect(payload).toBeTruthy();
  });

  it('rejects a token that claims a different algorithm', () => {
    const noneToken = [
      Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url'),
      Buffer.from(JSON.stringify(claims)).toString('base64url'),
      ''
    ].join('.');

    expect(() => verifySession(noneToken)).toThrow();
  });

  it('rejects a token signed with another secret', () => {
    const foreign = jwt.sign(claims, 'a-different-secret-that-is-long-enough', {
      algorithm: 'HS256',
      expiresIn: '1h'
    });
    expect(() => verifySession(foreign)).toThrow();
  });
});
