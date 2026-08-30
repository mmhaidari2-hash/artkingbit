import { MemoryNonceStore } from '../src/security/nonceStore';

describe('MemoryNonceStore', () => {
  it('issues an unguessable nonce and consumes it once', async () => {
    const store = new MemoryNonceStore();
    const nonce = await store.issue();

    expect(nonce).toMatch(/^[0-9a-f]{32}$/);
    await expect(store.consume(nonce)).resolves.toBe(true);
    await expect(store.consume(nonce)).resolves.toBe(false);
  });

  it('rejects a nonce this process never issued', async () => {
    const store = new MemoryNonceStore();
    await expect(store.consume('deadbeefdeadbeefdeadbeefdeadbeef')).resolves.toBe(false);
  });
});
