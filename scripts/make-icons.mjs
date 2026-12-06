// Draws the app icons (web/icons/*.png) with no image libraries: a blue gradient with
// three stacked white bars, a "VStack" motif. Run once: node scripts/make-icons.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const outDir = fileURLToPath(new URL("../web/icons/", import.meta.url));
mkdirSync(outDir, { recursive: true });

// ---- minimal PNG encoder (8-bit RGBA) ----
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- drawing: shapes in unit coordinates (0..1), 4x4 supersampling for smooth edges ----
const bars = [ // x, y, width, height, corner radius
  [0.24, 0.27, 0.52, 0.12, 0.06],
  [0.24, 0.44, 0.38, 0.12, 0.06],
  [0.24, 0.61, 0.46, 0.12, 0.06],
];
function inRoundRect(px, py, [x, y, w, h, r]) {
  if (px < x || px > x + w || py < y || py > y + h) return false;
  const cx = Math.min(Math.max(px, x + r), x + w - r);
  const cy = Math.min(Math.max(py, y + r), y + h - r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}
function draw(size, scale = 1) {
  const rgba = Buffer.alloc(size * size * 4);
  const S = 4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let cover = 0;
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        // scale < 1 shrinks the motif toward the centre (maskable safe zone)
        const u = ((x + (sx + 0.5) / S) / size - 0.5) / scale + 0.5;
        const v = ((y + (sy + 0.5) / S) / size - 0.5) / scale + 0.5;
        if (bars.some((b) => inRoundRect(u, v, b))) cover++;
      }
      const a = cover / (S * S);
      const t = (x + y) / (2 * size); // diagonal gradient #0a84ff -> #5e5ce6
      const bg = [10 + (94 - 10) * t, 132 + (92 - 132) * t, 255 + (230 - 255) * t];
      const i = (y * size + x) * 4;
      rgba[i] = Math.round(bg[0] * (1 - a) + 255 * a);
      rgba[i + 1] = Math.round(bg[1] * (1 - a) + 255 * a);
      rgba[i + 2] = Math.round(bg[2] * (1 - a) + 255 * a);
      rgba[i + 3] = 255;
    }
  }
  return png(size, rgba);
}

const files = {
  "apple-touch-icon.png": draw(180),
  "icon-192.png": draw(192),
  "icon-512.png": draw(512),
  "icon-maskable-512.png": draw(512, 0.8),
};
for (const [name, data] of Object.entries(files)) {
  writeFileSync(outDir + name, data);
  console.log(`web/icons/${name}  ${data.length} bytes`);
}
