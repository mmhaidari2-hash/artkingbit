/**
 * Writes PWA PNG icons (192, 512) plus the 180px Apple touch icon.
 * Same purple tile + "A" mark as the Chrome extension icons.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const PURPLE = [124, 58, 237, 255];
const WHITE = [255, 255, 255, 255];
const SIZES = [
  { size: 180, name: 'apple-touch-icon.png' },
  { size: 192, name: 'icon192.png' },
  { size: 512, name: 'icon512.png' }
];
const OUT_DIR = path.resolve(__dirname, '../public/icons');

function crc32(buf) {
  let crc = ~0;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (~crc) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}

function encodePng(size, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0;
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function setPixel(pixels, size, x, y, color) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= size || iy >= size) return;
  const i = (iy * size + ix) * 4;
  pixels[i] = color[0];
  pixels[i + 1] = color[1];
  pixels[i + 2] = color[2];
  pixels[i + 3] = color[3];
}

function fillRoundedRect(pixels, size, radius) {
  const r2 = radius * radius;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const inX = x >= radius && x < size - radius;
      const inY = y >= radius && y < size - radius;
      const dx = x < radius ? radius - x : x >= size - radius ? x - (size - 1 - radius) : 0;
      const dy = y < radius ? radius - y : y >= size - radius ? y - (size - 1 - radius) : 0;
      if (inX || inY || dx * dx + dy * dy <= r2) {
        setPixel(pixels, size, x, y, PURPLE);
      }
    }
  }
}

function fillThickLine(pixels, size, x0, y0, x1, y1, thickness, color) {
  const steps = Math.max(size * 4, Math.hypot(x1 - x0, y1 - y0) * 4);
  for (let s = 0; s <= steps; s += 1) {
    const t = s / steps;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t;
    const radius = thickness / 2;
    for (let y = -radius; y <= radius; y += 1) {
      for (let x = -radius; x <= radius; x += 1) {
        if (x * x + y * y <= radius * radius) {
          setPixel(pixels, size, cx + x, cy + y, color);
        }
      }
    }
  }
}

function drawA(pixels, size) {
  const pad = size * 0.22;
  const thickness = Math.max(2, size * 0.14);
  const topX = size / 2;
  const topY = pad;
  const leftX = pad * 1.05;
  const rightX = size - pad * 1.05;
  const bottomY = size - pad;
  const barY = size * 0.62;
  const barInset = size * 0.28;

  fillThickLine(pixels, size, topX, topY, leftX, bottomY, thickness, WHITE);
  fillThickLine(pixels, size, topX, topY, rightX, bottomY, thickness, WHITE);
  fillThickLine(pixels, size, barInset, barY, size - barInset, barY, thickness * 0.85, WHITE);
}

function generate(size) {
  const pixels = Buffer.alloc(size * size * 4);
  fillRoundedRect(pixels, size, Math.max(2, Math.round(size * 0.16)));
  drawA(pixels, size);
  return encodePng(size, pixels);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const { size, name } of SIZES) {
  const file = path.join(OUT_DIR, name);
  fs.writeFileSync(file, generate(size));
  console.log(`wrote ${file}`);
}
