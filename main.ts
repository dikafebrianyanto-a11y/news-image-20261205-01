// THE WORLD — Saturday, 5 December 2026. Front page drawn entirely in code.
// Runs on Node 22+, stdlib only, no network, no external assets. Deterministic.
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';

// ---------------------------------------------------------------- canvas
const W = 1024;
const H = 1024;
const SS = 2; // supersample factor
const DW = W * SS;
const DH = H * SS;
const buf = new Uint8Array(DW * DH * 3);

type RGB = [number, number, number];
const CREAM: RGB = [247, 241, 222];
const INK: RGB = [26, 26, 26];
const RED: RGB = [176, 30, 36];
const GREY: RGB = [90, 84, 74];
const PANEL: RGB = [241, 233, 210];
const SEA: RGB = [58, 124, 165];
const LAND1: RGB = [201, 168, 106]; // Iran
const LAND2: RGB = [184, 154, 106]; // Arabian Peninsula
const SUN: RGB = [242, 217, 140];
const SMOKE: RGB = [120, 116, 108];

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= DW || y >= DH) return;
  const i = (y * DW + x) * 3;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.round(x * SS));
  const y0 = Math.max(0, Math.round(y * SS));
  const x1 = Math.min(DW, Math.round((x + w) * SS));
  const y1 = Math.min(DH, Math.round((y + h) * SS));
  for (let yy = y0; yy < y1; yy++) {
    let i = (yy * DW + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
      i += 3;
    }
  }
}

// Even-odd scanline polygon fill. Points in logical (1024) coords.
function fillPolygon(pts: number[][], c: RGB): void {
  const d = pts.map((p) => [p[0] * SS, p[1] * SS]);
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of d) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(DH - 1, Math.ceil(maxY));
  for (let y = y0; y <= y1; y++) {
    const xs: number[] = [];
    for (let i = 0; i < d.length; i++) {
      const a = d[i];
      const b = d[(i + 1) % d.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        const t = (y - a[1]) / (b[1] - a[1]);
        xs.push(a[0] + t * (b[0] - a[0]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const x0 = Math.max(0, Math.ceil(xs[i]));
      const x1 = Math.min(DW - 1, Math.floor(xs[i + 1]));
      for (let x = x0; x <= x1; x++) setPx(x, y, c);
    }
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  const dx = cx * SS;
  const dy = cy * SS;
  const rr = r * SS;
  const x0 = Math.max(0, Math.floor(dx - rr));
  const x1 = Math.min(DW - 1, Math.ceil(dx + rr));
  const y0 = Math.max(0, Math.floor(dy - rr));
  const y1 = Math.min(DH - 1, Math.ceil(dy + rr));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const ddx = x - dx;
      const ddy = y - dy;
      if (ddx * ddx + ddy * ddy <= rr * rr) setPx(x, y, c);
    }
  }
}

// Thick line as a rotated rectangle with round caps.
function thickLine(x1: number, y1: number, x2: number, y2: number, w: number, c: RGB): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) { fillCircle(x1, y1, w / 2, c); return; }
  const nx = (-dy / len) * (w / 2);
  const ny = (dx / len) * (w / 2);
  fillPolygon(
    [[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]],
    c,
  );
  fillCircle(x1, y1, w / 2, c);
  fillCircle(x2, y2, w / 2, c);
}

function rectStroke(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}

// ---------------------------------------------------------------- PNG
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}

function encodePNG(rgb: Uint8Array, w: number, h: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0; // filter 0
    raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (1 + w * 3) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- stroke font
// Glyphs as polylines on a grid: x 0..8, y 0..14, baseline y=14.
// Capitals span y 0..14, x-height y 5..14, descenders to y=18.
// Each stroke is a space-separated list of "x,y" points.
type Glyph = { w: number; s: string[] };
const FONT: Record<string, Glyph> = {
  A: { w: 9, s: ['0,14 4,0 8,14', '2,9 6,9'] },
  B: { w: 9, s: ['1,0 1,14', '1,0 5,0 7,2 7,5 5,7 1,7', '1,7 5,7 7,9 7,12 5,14 1,14'] },
  C: { w: 9, s: ['7,3 5,0 3,0 1,2 1,12 3,14 5,14 7,11'] },
  D: { w: 9, s: ['1,0 1,14', '1,0 5,0 7,2 7,12 5,14 1,14'] },
  E: { w: 9, s: ['7,0 1,0 1,14 7,14', '1,7 5,7'] },
  F: { w: 9, s: ['7,0 1,0 1,14', '1,7 5,7'] },
  G: { w: 9, s: ['7,3 5,0 3,0 1,2 1,12 3,14 5,14 7,11 7,7 5,7'] },
  H: { w: 9, s: ['1,0 1,14', '7,0 7,14', '1,7 7,7'] },
  I: { w: 6, s: ['3,0 3,14', '1,0 5,0', '1,14 5,14'] },
  J: { w: 8, s: ['6,0 6,11 4,14 2,14 1,12'] },
  K: { w: 9, s: ['1,0 1,14', '7,0 1,7 7,14'] },
  L: { w: 8, s: ['1,0 1,14 7,14'] },
  M: { w: 9, s: ['0.5,14 0.5,0 4,8 7.5,0 7.5,14'] },
  N: { w: 9, s: ['1,14 1,0 7,14 7,0'] },
  O: { w: 9, s: ['2,0 6,0 7,3 7,11 6,14 2,14 1,11 1,3 2,0'] },
  P: { w: 9, s: ['1,14 1,0 5,0 7,2 7,5 5,7 1,7'] },
  Q: { w: 9, s: ['2,0 6,0 7,3 7,11 6,14 2,14 1,11 1,3 2,0', '5,10 8,14'] },
  R: { w: 9, s: ['1,14 1,0 5,0 7,2 7,5 5,7 1,7', '4,7 7,14'] },
  S: { w: 9, s: ['7,3 5,0 3,0 1,2 1,5 3,7 5,7 7,9 7,12 5,14 3,14 1,11'] },
  T: { w: 9, s: ['0,0 8,0', '4,0 4,14'] },
  U: { w: 9, s: ['1,0 1,11 3,14 5,14 7,11 7,0'] },
  V: { w: 9, s: ['0,0 4,14 8,0'] },
  W: { w: 10, s: ['0,0 2,14 4,7 6,14 8,0'] },
  X: { w: 9, s: ['0,0 8,14', '8,0 0,14'] },
  Y: { w: 9, s: ['0,0 4,7 8,0', '4,7 4,14'] },
  Z: { w: 9, s: ['1,0 7,0 1,14 7,14'] },
  '0': { w: 9, s: ['2,0 6,0 7,3 7,11 6,14 2,14 1,11 1,3 2,0'] },
  '1': { w: 6, s: ['3,0 3,14', '1,3 3,0', '1,14 5,14'] },
  '2': { w: 9, s: ['1.5,3 3,0 5,0 7,2 7,5 5,8 1,14 7,14'] },
  '3': { w: 9, s: ['1.5,2 3,0 6,0 7,2 7,5 5,7 3,7', '5,7 7,9 7,12 5,14 3,14 1.5,12'] },
  '4': { w: 9, s: ['5,0 5,14', '0,10 6,10', '5,0 0,10'] },
  '5': { w: 9, s: ['7,0 1,0 1,7 5,7 7,9 7,12 5,14 2,14 1,12'] },
  '6': { w: 9, s: ['6,2 4,0 2,0 1,3 1,11 2,14 5,14 7,12 7,9 5,7 2,7 1,9'] },
  '7': { w: 8, s: ['1,0 7,0 4,14'] },
  '8': { w: 9, s: ['2,0 6,0 7,2 7,5 5,7 3,7 1,5 1,2 2,0', '3,7 6,7 7,9 7,12 5,14 2,14 1,12 1,9 3,7'] },
  '9': { w: 9, s: ['1,12 1,5 2,2 5,0 7,2 7,11 5,14 2,14', '1,12 1,9 3,7 7,7'] },
};

Object.assign(FONT, {
  a: { w: 9, s: ['7,5 7,14', '7,5 4,5 1,7 1,11 4,14 7,14'] },
  b: { w: 9, s: ['1,0 1,14', '1,7 4,5 6,7 6,11 4,14 1,14'] },
  c: { w: 8, s: ['6,7 4,5 2,5 1,7 1,12 2,14 4,14 6,12'] },
  d: { w: 9, s: ['7,0 7,14', '7,7 4,5 2,7 2,11 4,14 7,14'] },
  e: { w: 9, s: ['1,9 6,9', '6,9 6,7 4,5 2,5 1,7 1,11 2,14 4,14 6,12'] },
  f: { w: 6.5, s: ['5,1 3,0 2,2 2,14', '1,6 6,6'] },
  g: { w: 9, s: ['7,5 7,12 5,14 2,14 1,12 1,7 2,5 5,5 7,7', '7,12 7,17 5,18 2,18 1,16'] },
  h: { w: 8, s: ['1,0 1,14', '1,7 4,5 6,7 6,14'] },
  i: { w: 4.5, s: ['2,5 2,14', '2,1 2,2.5'] },
  j: { w: 5, s: ['3,5 3,17 2,18 1,18 0.5,17', '3,1 3,2.5'] },
  k: { w: 8, s: ['1,0 1,14', '6,5 1,9 6,14'] },
  l: { w: 4.5, s: ['2,0 2,14'] },
  m: { w: 10, s: ['1,14 1,5 3,5 4,8 4,14', '4,8 6,5 7,7 7,14'] },
  n: { w: 8, s: ['1,14 1,5 4,5 6,7 6,14'] },
  o: { w: 9, s: ['2,5 6,5 7,7 7,12 6,14 2,14 1,12 1,7 2,5'] },
  p: { w: 9, s: ['1,5 1,18', '1,7 4,5 6,7 6,11 4,14 1,14'] },
  q: { w: 9, s: ['7,5 7,18', '7,7 4,5 2,7 2,11 4,14 7,14'] },
  r: { w: 6, s: ['1,14 1,5', '1,7 3,5 5,6 6,8'] },
  s: { w: 8, s: ['6,6 4,5 2,5 1,7 1,9 3,11 5,11 7,13 5,14 2,14 1,12'] },
  t: { w: 6, s: ['3,0 3,14', '1,6 5,6', '3,14 5,14'] },
  u: { w: 9, s: ['1,5 1,12 2,14 5,14 6,12 6,5', '6,5 6,14'] },
  v: { w: 9, s: ['0,5 4,14 8,5'] },
  w: { w: 11, s: ['0,5 2,14 4,9 6,14 8,5'] },
  x: { w: 9, s: ['0,5 8,14', '8,5 0,14'] },
  y: { w: 9, s: ['0,5 4,14 8,5', '4,14 4,17 3,18 1,17'] },
  z: { w: 8, s: ['1,5 7,5 1,14 7,14'] },
  ' ': { w: 4.5, s: [] },
  '.': { w: 4.5, s: ['2,13 2,14'] },
  ',': { w: 4.5, s: ['2,13 2,15 0.5,18'] },
  ':': { w: 4.5, s: ['2,4 2,5', '2,12 2,13'] },
  ';': { w: 4.5, s: ['2,4 2,5', '2,12 2,14 0.5,17'] },
  "'": { w: 4, s: ['2,0 1,4'] },
  '"': { w: 6, s: ['1.5,0 0.5,4', '4.5,0 3.5,4'] },
  '!': { w: 4.5, s: ['2,0 2,10', '2,13 2,14'] },
  '?': { w: 8.5, s: ['1.5,3 3,0 6,0 7,2 7,5 5,7 4,8 4,10', '4,13 4,14'] },
  '-': { w: 6, s: ['1,8 5,8'] },
  '–': { w: 9, s: ['0,8 8,8'] },
  '—': { w: 10, s: ['0,8 8,8'] },
  '−': { w: 9, s: ['0,8 8,8'] },
  '(': { w: 5.5, s: ['4,0 2,2 1,7 2,12 4,14'] },
  ')': { w: 5.5, s: ['1,0 3,2 4,7 3,12 1,14'] },
  '%': { w: 10, s: ['0.5,0 7.5,14', '1.5,1 3.5,1 4.5,2.5 3.5,4 1.5,4 0.5,2.5 1.5,1', '5.5,10 7.5,10 8.5,11.5 7.5,13 5.5,13 4.5,11.5 5.5,10'] },
  '$': { w: 9, s: ['4,0 4,14', '6,3 4,0 2,0 1,2 1,5 2,7 6,7 7,9 7,12 5,14 2,14 1,11'] },
  '/': { w: 6, s: ['5,0 1,14'] },
  '&': { w: 9, s: ['6,2 4,0 2,0 1,2 1,5 2,7 5,7 7,9 7,12 5,14 2,14 1,12', '5,7 2,11 1,14'] },
  '’': { w: 4, s: ['2,0 1,4'] },
  '‘': { w: 4, s: ['1,4 2,0'] },
  '“': { w: 6, s: ['1.5,0 0.5,4', '4.5,0 3.5,4'] },
  '”': { w: 6, s: ['1.5,0 0.5,4', '4.5,0 3.5,4'] },
  '…': { w: 10, s: ['1,13 1,14', '4,13 4,14', '7,13 7,14'] },
});

// Parse stroke strings into point arrays once.
const GLYPHS = new Map<string, { w: number; strokes: number[][][] }>();
for (const [ch, g] of Object.entries(FONT)) {
  GLYPHS.set(ch, {
    w: g.w,
    strokes: g.s.map((st) =>
      st.split(' ').map((pt) => {
        const [x, y] = pt.split(',');
        return [parseFloat(x), parseFloat(y)];
      }),
    ),
  });
}

function glyphOf(ch: string): { w: number; strokes: number[][][] } {
  return GLYPHS.get(ch) ?? GLYPHS.get('?')!;
}

interface TextOpts {
  size: number; // cap height in px (grid y 0..14)
  color: RGB;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  ls?: number; // extra letter spacing in px
}

function measureText(text: string, size: number, ls = 0): number {
  const sc = size / 14;
  let w = 0;
  for (const ch of text) {
    if (ch === '•') { w += 6 * sc + ls; continue; }
    w += glyphOf(ch).w * sc + ls;
  }
  return w - ls;
}

function drawChar(ch: string, x: number, yTop: number, size: number, color: RGB, bold: boolean): void {
  const sc = size / 14;
  const sw = size * (bold ? 0.16 : 0.11);
  if (ch === '•') {
    fillCircle(x + 3 * sc, yTop + 9 * sc, 1.9 * sc, color);
    return;
  }
  for (const stroke of glyphOf(ch).strokes) {
    for (let i = 0; i + 1 < stroke.length; i++) {
      thickLine(
        x + stroke[i][0] * sc, yTop + stroke[i][1] * sc,
        x + stroke[i + 1][0] * sc, yTop + stroke[i + 1][1] * sc,
        sw, color,
      );
    }
  }
}

// Draw text; x is the anchor per align; yTop is the cap-top line.
function drawText(text: string, x: number, yTop: number, o: TextOpts): number {
  const ls = o.ls ?? 0;
  const w = measureText(text, o.size, ls);
  let cx = x;
  if (o.align === 'center') cx = x - w / 2;
  else if (o.align === 'right') cx = x - w;
  for (const ch of text) {
    drawChar(ch, cx, yTop, o.size, o.color, !!o.bold);
    cx += (ch === '•' ? 6 : glyphOf(ch).w) * (o.size / 14) + ls;
  }
  return w;
}

// Greedy word wrap, no hyphenation.
function wrapText(text: string, size: number, maxW: number, ls = 0): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const trial = cur ? cur + ' ' + word : word;
    if (measureText(trial, size, ls) <= maxW || !cur) {
      cur = trial;
    } else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawPara(lines: string[], x: number, yTop: number, size: number, lh: number, color: RGB, bold = false): void {
  lines.forEach((ln, i) => drawText(ln, x, yTop + i * lh, { size, color, bold }));
}


// ---------------------------------------------------------------- page layout
const MX = 48; // side margin
const CW = 293; // column width
const COLX = [48, 365, 682];

function rule(y: number, t: number): void {
  fillRect(MX, y, W - 2 * MX, t, INK);
}

function drawMasthead(): void {
  drawText('THE WORLD', W / 2, 24, { size: 84, color: INK, bold: true, align: 'center' });
  fillRect(MX, 118, W - 2 * MX, 4, INK);
  fillRect(MX, 126, W - 2 * MX, 1, INK);
  drawText('SATURDAY, 5 DECEMBER 2026  •  THE DAY IN ONE IMAGE', W / 2, 136, {
    size: 20, color: INK, bold: true, align: 'center',
  });
}

function drawLead(): void {
  // Left text column x 48..636
  drawText('LEAD  •  WAR IN THE GULF', MX, 172, { size: 18, color: RED, bold: true });
  const head = wrapText('F-16 down near Hormuz; pilot rescued by drone boat', 42, 588);
  drawPara(head, MX, 196, 42, 50, INK, true);
  const stand = wrapText(
    'A US Air Force F-16 went down near the Strait of Hormuz on Friday and its pilot was picked up — first by an uncrewed drone boat, then by a combat search-and-rescue team. US officials said initial signs pointed to Iranian fire; Tehran has not confirmed a cause.',
    19, 588,
  );
  drawPara(stand, MX, 356, 19, 23, INK);
  console.log('lead headline lines:', head.length, 'standfirst lines:', stand.length);

  // Strait of Hormuz map, x 656..976, y 172..440
  const x0 = 656;
  const y0 = 172;
  const x1 = 976;
  const y1 = 440;
  fillRect(x0, y0, x1 - x0, y1 - y0, SEA);
  // Iran (top land)
  fillPolygon([
    [x0, y0], [x1, y0], [x1, 250], [915, 262], [865, 285], [835, 318],
    [805, 300], [760, 282], [705, 265], [x0, 248],
  ], LAND1);
  // Arabian Peninsula (bottom land)
  fillPolygon([
    [x0, y1], [x1, y1], [x1, 365], [925, 375], [875, 392], [845, 378],
    [815, 382], [770, 392], [720, 405], [680, 415], [x0, 400],
  ], LAND2);
  rectStroke(x0, y0, x1 - x0, y1 - y0, 2, INK);
  // Pale sun
  fillCircle(930, 205, 16, SUN);
  fillCircle(930, 205, 16, SUN);
  // Diving jet silhouette (dark), nose pointing down-right
  fillPolygon([[788, 306], [818, 336], [812, 342], [782, 312]], INK);
  fillPolygon([[794, 322], [808, 314], [818, 326], [804, 334]], INK);
  fillPolygon([[786, 310], [780, 300], [790, 302]], INK);
  thickLine(772, 292, 786, 306, 2, [220, 230, 235]);
  // Drone boat on the water
  fillPolygon([[824, 366], [848, 366], [844, 374], [828, 374]], INK);
  thickLine(836, 366, 836, 356, 2, INK);
  fillPolygon([[836, 356], [844, 360], [836, 360]], RED);
  thickLine(812, 374, 822, 374, 2, [220, 230, 235]);
  thickLine(850, 374, 862, 374, 2, [220, 230, 235]);
  // Labels
  drawText('IRAN', 692, 202, { size: 16, color: INK, bold: true });
  drawText('STRAIT OF HORMUZ', 668, 350, { size: 13, color: [240, 244, 246], bold: true });
  drawText('GULF OF OMAN', 862, 296, { size: 13, color: [240, 244, 246], bold: true });
  drawText('ARABIAN PENINSULA', 716, 416, { size: 12, color: INK, bold: true });
  // Caption bar (two lines — the strip is only 320px wide)
  fillRect(x0, 444, x1 - x0, 46, INK);
  drawText('The strait carries a fifth of', (x0 + x1) / 2, 449, {
    size: 13, color: CREAM, align: 'center',
  });
  drawText("the world's seaborne oil.", (x0 + x1) / 2, 467, {
    size: 13, color: CREAM, align: 'center',
  });
}


// Small column illustrations, drawn in a 293x40 strip at (x, 765).
function drawMapNewGuinea(x: number, y: number): void {
  // Simple outline of New Guinea, ink outline, light fill.
  const pts = [
    [x + 8, y + 14], [x + 40, y + 6], [x + 90, y + 10], [x + 150, y + 4],
    [x + 200, y + 8], [x + 255, y + 12], [x + 285, y + 8], [x + 268, y + 24],
    [x + 200, y + 30], [x + 120, y + 36], [x + 60, y + 30], [x + 12, y + 26],
  ];
  fillPolygon(pts, [232, 222, 196]);
  // Outline: stroke the polygon edges.
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    thickLine(a[0], a[1], b[0], b[1], 1.5, INK);
  }
  // Red dots: Wamena (west highlands) and Kendari (far east). Labels sit
  // inside the land fill, below the dots.
  fillCircle(x + 95, y + 11, 4, RED);
  fillCircle(x + 245, y + 10, 4, RED);
  drawText('Wamena', x + 70, y + 19, { size: 9, color: INK, bold: true });
  drawText('Kendari', x + 222, y + 19, { size: 9, color: INK, bold: true });
}

function drawSkyline(x: number, y: number): void {
  // City skyline silhouette with two smoke plumes.
  const base = y + 40;
  const tops = [18, 10, 24, 14, 20, 8, 26, 12, 18];
  const bw = 293 / tops.length;
  for (let i = 0; i < tops.length; i++) {
    fillRect(x + i * bw + 2, base - tops[i], bw - 4, tops[i], INK);
  }
  // Smoke plumes: rising grey circles from two rooftops (kept short so they
  // stay clear of the body text above the strip).
  const plume = (sx: number, sy: number) => {
    fillCircle(sx, sy - 3, 4, SMOKE);
    fillCircle(sx + 4, sy - 9, 5, SMOKE);
    fillCircle(sx - 2, sy - 15, 5, SMOKE);
    fillCircle(sx + 3, sy - 20, 4, SMOKE);
  };
  plume(x + 60, base - 24);
  plume(x + 200, base - 26);
}

function drawFacility(x: number, y: number): void {
  // Facility silhouette with an abstract blast starburst and a check note.
  const base = y + 40;
  fillRect(x + 10, base - 16, 70, 16, INK);
  fillRect(x + 95, base - 26, 50, 26, INK);
  fillRect(x + 160, base - 12, 60, 12, INK);
  // Blast starburst above the middle block.
  const cx = x + 120;
  const cy = base - 30;
  const star: number[][] = [];
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const r = i % 2 === 0 ? 9 : 4;
    star.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]);
  }
  fillPolygon(star, RED);
  fillCircle(cx, cy, 3, [255, 220, 120]);
  // Green check in a circle: the "no radiation" note.
  fillCircle(x + 252, y + 12, 10, [46, 125, 50]);
  thickLine(x + 246, y + 12, x + 250, y + 16, 2.5, CREAM);
  thickLine(x + 250, y + 16, x + 259, y + 6, 2.5, CREAM);
}

function drawColumns(): void {
  rule(508, 1);
  const cols = [
    {
      kicker: 'INDONESIA  •  PAPUA',
      head: 'Papua unrest toll rises to 62',
      body: 'At least 62 people have died and 69 were hurt in days of unrest across Papua, police said, after protests marking the 1 December anniversary and an arson attack on a dormitory in Kendari. 39 of the dead were in Wamena; 11,111 were displaced.',
      art: drawMapNewGuinea,
    },
    {
      kicker: 'UKRAINE  •  WAR',
      head: 'Kyiv hit for fourth day as Putin issues Donbas ultimatum',
      body: 'Strikes hit Kyiv for a fourth straight day, including near the German embassy, as Ukraine struck a chemical plant in Stavropol. Putin said Russia would take Donbas by force unless Ukrainian troops withdraw; Kyiv rejected the demand.',
      art: drawSkyline,
    },
    {
      kicker: 'RUSSIA  •  SAROV',
      head: 'Blast at nuclear arms centre kills five',
      body: 'Five people were killed when a gunpowder charge detonated during experiments at the Sarov nuclear-weapons centre, about 350 km east of Moscow. Officials said the blast was in a non-nuclear area and radiation levels were normal.',
      art: drawFacility,
    },
  ];
  cols.forEach((c, i) => {
    const x = COLX[i];
    drawText(c.kicker, x, 520, { size: 16, color: RED, bold: true });
    const hl = wrapText(c.head, 23, CW);
    drawPara(hl, x, 540, 23, 29, INK, true);
    const bl = wrapText(c.body, 15, CW);
    drawPara(bl, x, 633, 15, 17, INK);
    console.log(`col ${i + 1}: headline ${hl.length} lines, body ${bl.length} lines`);
    c.art(x, 765);
  });
}

function drawMarkets(): void {
  fillRect(MX, 812, W - 2 * MX, 82, PANEL);
  rectStroke(MX, 812, W - 2 * MX, 82, 1, INK);
  drawText('MARKETS — Stocks slide; Bitcoin below $50,000', 64, 820, {
    size: 21, color: INK, bold: true,
  });
  const tl = wrapText(
    'Wall Street fell, led by chipmakers, after the NSA warned AI advances could threaten current encryption.',
    16, 610,
  );
  drawPara(tl, 64, 846, 16, 20, INK);
  console.log('markets text lines:', tl.length);
  // Chart, right side.
  drawText('S&P −1.5%  •  Nasdaq −2.4%', 700, 818, { size: 12, color: RED, bold: true });
  drawText('Bitcoin <$50,000', 700, 834, { size: 12, color: RED, bold: true });
  const pts: number[][] = [[720, 850], [775, 858], [830, 866], [885, 874], [945, 882]];
  thickLine(712, 848, 712, 888, 1.5, INK);
  thickLine(712, 888, 962, 888, 1.5, INK);
  for (let i = 0; i + 1 < pts.length; i++) {
    thickLine(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 3, RED);
  }
  for (const p of pts) fillCircle(p[0], p[1], 3.5, RED);
}

function drawAlsoToday(): void {
  drawText('ALSO TODAY', MX, 902, { size: 16, color: RED, bold: true });
  const items = [
    'Bolton jailed six months for mishandling classified notes',
    "Trump breaks ground on TSMC's fifth Arizona chip plant",
    'US shed 6,000 jobs in November; unemployment 4.0%',
    'Lagarde elected next chair of the World Economic Forum',
    'India raises its repo rate to 6% as inflation tops target',
  ];
  items.forEach((it, i) => {
    const y = 920 + i * 17;
    fillCircle(MX + 6, y + 7, 3, RED);
    drawText(it, MX + 18, y, { size: 13.5, color: INK });
  });
  drawText('Saturday, 5 December 2026  •  THE WORLD — the day in one image.', W / 2, 1009, {
    size: 11, color: GREY, align: 'center',
  });
}

// ---------------------------------------------------------------- main
function main(): void {
  fillRect(0, 0, W, H, CREAM);
  drawMasthead();
  drawLead();
  drawColumns();
  drawMarkets();
  drawAlsoToday();

  // Downsample 2x2 box average to 1024x1024.
  const out = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      for (let c = 0; c < 3; c++) {
        const s =
          buf[((2 * y) * DW + 2 * x) * 3 + c] +
          buf[((2 * y) * DW + 2 * x + 1) * 3 + c] +
          buf[((2 * y + 1) * DW + 2 * x) * 3 + c] +
          buf[((2 * y + 1) * DW + 2 * x + 1) * 3 + c];
        out[(y * W + x) * 3 + c] = Math.round(s / 4);
      }
    }
  }

  const png = encodePNG(out, W, H);
  const dir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'entry.png');
  fs.writeFileSync(file, png);
  console.log('wrote', file, png.length, 'bytes');
}

main();
