/**
 * Copies sql.js WASM into public/ so the PWA can load SQLite without a CDN.
 */
const fs = require('fs');
const path = require('path');

const src = path.resolve(__dirname, '../node_modules/sql.js/dist/sql-wasm.wasm');
const destDir = path.resolve(__dirname, '../public');
const dest = path.join(destDir, 'sql-wasm.wasm');

if (!fs.existsSync(src)) {
  console.warn('sql.js wasm not found; skip copy (run npm install in dashboard/)');
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });
fs.copyFileSync(src, dest);
console.log(`wrote ${dest}`);
