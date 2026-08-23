/**
 * Draws the app icons with no dependencies: a small software rasteriser plus a
 * hand-rolled PNG encoder (node:zlib does the compression).
 *
 *   node tools/gen-icons.mjs
 */

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/* ---------- PNG encoding ---------- */

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;                                   // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;    // bit depth
  ihdr[9] = 6;    // colour type: RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/* ---------- tiny rasteriser (3x supersampled) ---------- */

const SS = 3;

function hslToRgb(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = n => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/** Distance from point p to segment ab. */
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

/**
 * Colour of the icon at unit coordinates (x, y in 0..1).
 * Returns [r, g, b, a] or null for transparent.
 */
function sample(x, y, { inset, rounded }) {
  const size = 1;
  const cx = 0.5, cy = 0.5;

  // Background plate.
  if (rounded) {
    const pad = 0.06, r = 0.22;
    const qx = Math.max(pad + r - x, x - (size - pad - r), 0);
    const qy = Math.max(pad + r - y, y - (size - pad - r), 0);
    if (Math.hypot(qx, qy) > r) return null;
  }

  const dist = Math.hypot(x - cx, y - cy);
  // Vertical gradient, matching the app background.
  const top = [24, 34, 56], bottom = [15, 22, 38];
  let rgb = top.map((v, i) => v + (bottom[i] - top[i]) * y);

  // Ring of dots.
  const ringR = 0.5 * inset * 0.78;
  const dotR = 0.5 * inset * 0.085;
  const count = 24;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    const dx = cx + Math.cos(angle) * ringR;
    const dy = cy + Math.sin(angle) * ringR;
    if (Math.hypot(x - dx, y - dy) <= dotR) {
      return [...hslToRgb((i / count) * 360, 0.88, 0.62), 255];
    }
  }

  // Clock face and hands.
  const faceR = 0.5 * inset * 0.55;
  if (dist <= faceR) {
    const hourEnd = [cx + Math.cos(-Math.PI / 2 + 1.1) * faceR * 0.5, cy + Math.sin(-Math.PI / 2 + 1.1) * faceR * 0.5];
    const minEnd = [cx, cy - faceR * 0.72];
    const stroke = faceR * 0.14;
    const onHand =
      distToSegment(x, y, cx, cy, hourEnd[0], hourEnd[1]) <= stroke ||
      distToSegment(x, y, cx, cy, minEnd[0], minEnd[1]) <= stroke;
    if (onHand) return [255, 255, 255, 255];
    rgb = rgb.map(v => v * 0.72);
  }

  return [...rgb, 255];
}

function render(size, opts) {
  const rgba = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (px + (sx + 0.5) / SS) / size;
          const y = (py + (sy + 0.5) / SS) / size;
          const s = sample(x, y, opts);
          if (s) { r += s[0]; g += s[1]; b += s[2]; a += s[3]; }
        }
      }
      const n = SS * SS;
      const i = (py * size + px) * 4;
      rgba[i] = Math.round(r / n);
      rgba[i + 1] = Math.round(g / n);
      rgba[i + 2] = Math.round(b / n);
      rgba[i + 3] = Math.round(a / n);
    }
  }
  return encodePng(size, size, rgba);
}

mkdirSync(resolve(ROOT, 'icons'), { recursive: true });

const targets = [
  ['icons/icon-192.png', 192, { inset: 0.82, rounded: true }],
  ['icons/icon-512.png', 512, { inset: 0.82, rounded: true }],
  ['icons/icon-180.png', 180, { inset: 0.82, rounded: true }],
  // Maskable: full bleed, artwork kept inside the 80% safe zone.
  ['icons/icon-maskable-512.png', 512, { inset: 0.62, rounded: false }]
];

for (const [file, size, opts] of targets) {
  writeFileSync(resolve(ROOT, file), render(size, opts));
  console.log('wrote', file, `${size}x${size}`);
}
