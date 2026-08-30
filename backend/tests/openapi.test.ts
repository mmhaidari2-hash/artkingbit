import fs from 'fs';
import path from 'path';
import YAML from 'yamljs';

const specPath = path.resolve(__dirname, '../docs/openapi.yaml');

describe('OpenAPI spec', () => {
  const spec = YAML.load(specPath);

  it('is present and OpenAPI 3', () => {
    expect(fs.existsSync(specPath)).toBe(true);
    expect(spec.openapi).toMatch(/^3\./);
    expect(spec.info.title).toBe('ArtKingBit API');
  });

  it('documents the routes the server actually mounts', () => {
    const paths = Object.keys(spec.paths);
    for (const route of [
      '/health',
      '/auth/login',
      '/web3/nonce',
      '/web3/siwe-verify',
      '/artworks',
      '/mystery-boxes',
      '/transactions',
      '/payments/create-intent',
      '/payments/webhook',
      '/ai/valuate',
      '/ai/list'
    ]) {
      expect(paths).toContain(route);
    }
  });
});
