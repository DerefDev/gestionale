// Script una tantum per generare public/../src/app/favicon.ico: un'icona
// ICO valida (formato BMP a 32bpp con alpha, nessuna compressione, quindi
// nessuna dipendenza da librerie di immagini) con un quadrato arrotondato
// blu (colore brand #0EA5E9) e una "G" bianca, coerente con le icone SVG
// PWA gia' presenti in public/icons/. Eseguito una sola volta con:
//   node scripts/generate-favicon.js
const fs = require('fs');
const path = require('path');

const SIZE = 32;
const BRAND = [0x0e, 0xa5, 0xe9]; // R,G,B
const WHITE = [0xff, 0xff, 0xff];

// Bitmap 5x7 della lettera "G", scalato a mano su una griglia 32x32.
const GLYPH = [
  '01111',
  '10000',
  '10000',
  '10011',
  '10001',
  '10001',
  '01111',
];

function isRoundedCorner(x, y) {
  const r = 6;
  const corners = [
    [r, r],
    [SIZE - 1 - r, r],
    [r, SIZE - 1 - r],
    [SIZE - 1 - r, SIZE - 1 - r],
  ];
  if (x >= r && x <= SIZE - 1 - r) return false;
  if (y >= r && y <= SIZE - 1 - r) return false;
  const [cx, cy] = x < r ? (y < r ? corners[0] : corners[2]) : y < r ? corners[1] : corners[3];
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy > r * r;
}

function isGlyphPixel(x, y) {
  const glyphW = GLYPH[0].length;
  const glyphH = GLYPH.length;
  const scale = 3;
  const totalW = glyphW * scale;
  const totalH = glyphH * scale;
  const offsetX = Math.floor((SIZE - totalW) / 2);
  const offsetY = Math.floor((SIZE - totalH) / 2);
  const gx = Math.floor((x - offsetX) / scale);
  const gy = Math.floor((y - offsetY) / scale);
  if (gx < 0 || gy < 0 || gx >= glyphW || gy >= glyphH) return false;
  return GLYPH[gy][gx] === '1';
}

// --- Costruzione pixel XOR (BGRA, top-down per semplicita' concettuale,poi
// invertito riga per riga perche' il formato BMP-in-ICO e' bottom-up) ---
const rows = [];
for (let y = 0; y < SIZE; y++) {
  const row = Buffer.alloc(SIZE * 4);
  for (let x = 0; x < SIZE; x++) {
    const outside = isRoundedCorner(x, y);
    const [r, g, b, a] = outside
      ? [0, 0, 0, 0]
      : isGlyphPixel(x, y)
        ? [...WHITE, 255]
        : [...BRAND, 255];
    const o = x * 4;
    row[o] = b;
    row[o + 1] = g;
    row[o + 2] = r;
    row[o + 3] = a;
  }
  rows.push(row);
}
rows.reverse(); // BMP-in-ICO: bottom-up
const xorData = Buffer.concat(rows);

// AND mask: con alpha channel a 32bpp i visualizzatori moderni la ignorano,
// ma il formato richiede comunque che sia presente. Tutta a 0 (nessun pixel
// forzato trasparente dalla maschera).
const andRowBytes = Math.ceil(SIZE / 8 / 4) * 4; // arrotondato a 4 byte
const andData = Buffer.alloc(andRowBytes * SIZE, 0);

const BITMAPINFOHEADER_SIZE = 40;
const header = Buffer.alloc(BITMAPINFOHEADER_SIZE);
header.writeUInt32LE(BITMAPINFOHEADER_SIZE, 0); // biSize
header.writeInt32LE(SIZE, 4); // biWidth
header.writeInt32LE(SIZE * 2, 8); // biHeight (XOR + AND, convenzione ICO)
header.writeUInt16LE(1, 12); // biPlanes
header.writeUInt16LE(32, 14); // biBitCount
header.writeUInt32LE(0, 16); // biCompression = BI_RGB
header.writeUInt32LE(xorData.length + andData.length, 20); // biSizeImage
header.writeInt32LE(0, 24); // biXPelsPerMeter
header.writeInt32LE(0, 28); // biYPelsPerMeter
header.writeUInt32LE(0, 32); // biClrUsed
header.writeUInt32LE(0, 36); // biClrImportant

const imageData = Buffer.concat([header, xorData, andData]);

const ICONDIR_SIZE = 6;
const ICONDIRENTRY_SIZE = 16;
const iconDir = Buffer.alloc(ICONDIR_SIZE);
iconDir.writeUInt16LE(0, 0); // reserved
iconDir.writeUInt16LE(1, 2); // type = icon
iconDir.writeUInt16LE(1, 4); // count = 1 image

const entry = Buffer.alloc(ICONDIRENTRY_SIZE);
entry.writeUInt8(SIZE, 0); // width
entry.writeUInt8(SIZE, 1); // height
entry.writeUInt8(0, 2); // color count (0 = >=256)
entry.writeUInt8(0, 3); // reserved
entry.writeUInt16LE(1, 4); // planes
entry.writeUInt16LE(32, 6); // bit count
entry.writeUInt32LE(imageData.length, 8); // bytes in resource
entry.writeUInt32LE(ICONDIR_SIZE + ICONDIRENTRY_SIZE, 12); // offset

const ico = Buffer.concat([iconDir, entry, imageData]);

const outPath = path.join(__dirname, '..', 'src', 'app', 'favicon.ico');
fs.writeFileSync(outPath, ico);
console.log(`favicon.ico generato (${ico.length} byte) in ${outPath}`);
