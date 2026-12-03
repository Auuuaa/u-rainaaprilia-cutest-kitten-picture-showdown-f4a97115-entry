// Cutest Kitten Picture Showdown — "Teacup Kitten".
// A tiny ginger kitten peeking out of a pastel teacup, paws draped over
// the rim, a ball of red yarn beside it, warm morning light, soft hearts.
// Pure Node 22 stdlib: node:zlib + node:fs only. Every pixel is drawn by
// this program (own canvas, own PNG encoder). It writes exactly one file:
// /output/entry.png (1024 x 1024). Deterministic: no clock, no randomness,
// fixed compression level, so two runs are byte-identical.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const W = 1024;
const H = 1024;

type RGB = [number, number, number];

// ---- palette ------------------------------------------------------------
const CREAM_TOP: RGB = [255, 232, 205];
const CREAM_BOT: RGB = [255, 248, 236];
const GLOW: RGB = [255, 214, 140];
const FUR: RGB = [244, 176, 108];
const FUR_DARK: RGB = [224, 148, 78];
const FUR_LIGHT: RGB = [255, 226, 188];
const PINK_INNER: RGB = [250, 170, 175];
const NOSE: RGB = [238, 120, 132];
const IRIS: RGB = [230, 148, 38];
const PUPIL: RGB = [52, 32, 22];
const OUTLINE: RGB = [122, 82, 52];
const CUP: RGB = [168, 210, 232];
const CUP_DARK: RGB = [132, 182, 212];
const CUP_LIGHT: RGB = [216, 238, 248];
const TEA: RGB = [224, 192, 142];
const SAUCER: RGB = [226, 238, 246];
const SHADOW: RGB = [214, 178, 140];
const YARN: RGB = [226, 82, 92];
const YARN_DARK: RGB = [188, 52, 66];
const HEART: RGB = [250, 150, 168];
const BUTTERFLY: RGB = [196, 150, 224];
const WHITE: RGB = [255, 255, 255];

// ---- canvas -------------------------------------------------------------
const px = new Uint8Array(W * H * 3);

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

// Blend colour c over the pixel with opacity a (0..1).
function blendPixel(x: number, y: number, c: RGB, a: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  if (a >= 1) {
    setPixel(x, y, c);
    return;
  }
  const i = (y * W + x) * 3;
  px[i] = Math.round(px[i] * (1 - a) + c[0] * a);
  px[i + 1] = Math.round(px[i + 1] * (1 - a) + c[1] * a);
  px[i + 2] = Math.round(px[i + 2] * (1 - a) + c[2] * a);
}

function fillAll(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0];
    px[i * 3 + 1] = c[1];
    px[i * 3 + 2] = c[2];
  }
}

function hline(x0: number, x1: number, y: number, c: RGB): void {
  if (y < 0 || y >= H) return;
  const a = Math.max(0, Math.min(x0, x1));
  const b = Math.min(W - 1, Math.max(x0, x1));
  for (let x = a; x <= b; x++) setPixel(x, y, c);
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
  for (let y = Math.max(0, cy - ry); y <= Math.min(H - 1, cy + ry); y++) {
    const t = (y - cy) / ry;
    const dx = Math.floor(rx * Math.sqrt(Math.max(0, 1 - t * t)));
    hline(cx - dx, cx + dx, y, c);
  }
}

function fillEllipseAlpha(cx: number, cy: number, rx: number, ry: number, c: RGB, a: number): void {
  for (let y = Math.max(0, cy - ry); y <= Math.min(H - 1, cy + ry); y++) {
    const t = (y - cy) / ry;
    const dx = Math.floor(rx * Math.sqrt(Math.max(0, 1 - t * t)));
    for (let x = Math.max(0, cx - dx); x <= Math.min(W - 1, cx + dx); x++) {
      blendPixel(x, y, c, a);
    }
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  fillEllipse(cx, cy, r, r, c);
}

// Scanline fill for a simple polygon given as [x, y] points.
function fillPoly(pts: Array<[number, number]>, c: RGB): void {
  let minY = H - 1;
  let maxY = 0;
  for (const [, y] of pts) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  for (let y = Math.max(0, minY); y <= Math.min(H - 1, maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
        xs.push(Math.round(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0)));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) hline(xs[k], xs[k + 1], y, c);
  }
}

// A thick line drawn by stamping circles along its length.
function thickLine(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  const r = Math.max(1, Math.round(t / 2));
  for (let s = 0; s <= steps; s++) {
    const x = Math.round(x0 + ((x1 - x0) * s) / steps);
    const y = Math.round(y0 + ((y1 - y0) * s) / steps);
    fillCircle(x, y, r, c);
  }
}

function thickLineAlpha(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB, a: number): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  const r = Math.max(1, Math.round(t / 2));
  for (let s = 0; s <= steps; s++) {
    const x = Math.round(x0 + ((x1 - x0) * s) / steps);
    const y = Math.round(y0 + ((y1 - y0) * s) / steps);
    fillEllipseAlpha(x, y, r, r, c, a);
  }
}

// A smooth curve through points, drawn as short thick segments.
function curve(pts: Array<[number, number]>, t: number, c: RGB): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    thickLine(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], t, c);
  }
}

function roundRect(x: number, y: number, w: number, h: number, r: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      const cx = Math.min(Math.max(xx, x + r), x + w - r);
      const cy = Math.min(Math.max(yy, y + r), y + h - r);
      if ((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy) <= r * r) setPixel(xx, yy, c);
    }
  }
}

// ---- PNG encoder (from the PNG spec) ------------------------------------
const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table.push(c >>> 0);
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type 2 = RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- scene ---------------------------------------------------------------

// Warm cream background, lighter at the bottom, with a soft sun glow
// behind the kitten and a few dreamy pastel bokeh dots.
function drawBackground(): void {
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1);
    const c: RGB = [
      Math.round(CREAM_TOP[0] + (CREAM_BOT[0] - CREAM_TOP[0]) * t),
      Math.round(CREAM_TOP[1] + (CREAM_BOT[1] - CREAM_TOP[1]) * t),
      Math.round(CREAM_TOP[2] + (CREAM_BOT[2] - CREAM_TOP[2]) * t),
    ];
    for (let x = 0; x < W; x++) setPixel(x, y, c);
  }
  // Sun glow centred behind the kitten's head.
  for (let r = 420; r > 0; r -= 4) {
    fillEllipseAlpha(512, 400, r, r, GLOW, 0.05);
  }
  // Soft bokeh dots, fixed positions.
  const dots: Array<[number, number, number, RGB, number]> = [
    [140, 180, 26, [255, 190, 200], 0.35],
    [880, 150, 32, [190, 220, 250], 0.35],
    [920, 420, 20, [255, 205, 160], 0.3],
    [90, 520, 22, [210, 200, 245], 0.3],
    [820, 620, 16, [255, 190, 200], 0.3],
    [160, 760, 18, [190, 220, 250], 0.3],
  ];
  for (const [x, y, r, c, a] of dots) fillEllipseAlpha(x, y, r, r, c, a);
}

function drawHeart(cx: number, cy: number, s: number, c: RGB, a: number): void {
  fillEllipseAlpha(cx - Math.round(s * 0.45), cy - Math.round(s * 0.2), Math.round(s * 0.5), Math.round(s * 0.45), c, a);
  fillEllipseAlpha(cx + Math.round(s * 0.45), cy - Math.round(s * 0.2), Math.round(s * 0.5), Math.round(s * 0.45), c, a);
  fillPoly(
    [
      [cx - s, cy - Math.round(s * 0.1)],
      [cx + s, cy - Math.round(s * 0.1)],
      [cx, cy + s],
    ],
    c,
  );
}

// A tiny butterfly, wings tilted, top-left of the frame.
function drawButterfly(cx: number, cy: number): void {
  fillEllipse(cx - 26, cy - 12, 26, 15, BUTTERFLY);
  fillEllipse(cx + 26, cy - 12, 26, 15, BUTTERFLY);
  fillEllipse(cx - 20, cy + 14, 18, 11, [216, 176, 240]);
  fillEllipse(cx + 20, cy + 14, 18, 11, [216, 176, 240]);
  fillEllipse(cx - 26, cy - 12, 12, 7, [240, 210, 250]);
  fillEllipse(cx + 26, cy - 12, 12, 7, [240, 210, 250]);
  thickLine(cx, cy - 14, cx, cy + 18, 5, OUTLINE);
  curve(
    [
      [cx - 4, cy - 14],
      [cx - 16, cy - 30],
      [cx - 26, cy - 34],
    ],
    3,
    OUTLINE,
  );
  curve(
    [
      [cx + 4, cy - 14],
      [cx + 16, cy - 30],
      [cx + 26, cy - 34],
    ],
    3,
    OUTLINE,
  );
}

// ---- the teacup ----------------------------------------------------------

// Handle first (behind the body), then body, saucer and rim.
function drawCup(): void {
  // Handle: a ring stamped along its circumference on the right; the
  // body drawn next covers its left half. The ring's hole is never
  // painted, so the real background shows through it.
  for (let a = 0; a < 360; a += 3) {
    const rad = (a * Math.PI) / 180;
    fillCircle(
      Math.round(706 + 78 * Math.cos(rad)),
      Math.round(692 + 78 * Math.sin(rad)),
      14,
      CUP,
    );
  }
  // Saucer.
  fillEllipse(512, 862, 302, 56, SAUCER);
  fillEllipse(512, 856, 268, 44, [240, 247, 252]);
  // Soft floor shadow under the saucer.
  fillEllipseAlpha(512, 916, 330, 30, SHADOW, 0.35);
  // Body: trapezoid with a rounded bottom.
  fillPoly(
    [
      [300, 566],
      [724, 566],
      [662, 826],
      [362, 826],
    ],
    CUP,
  );
  fillEllipse(512, 826, 150, 42, CUP);
  // Shading: darker on the left, a bright stripe on the right.
  fillPoly(
    [
      [300, 566],
      [380, 566],
      [400, 826],
      [362, 826],
    ],
    CUP_DARK,
  );
  thickLine(648, 590, 606, 800, 18, CUP_LIGHT);
  // A little flower painted on the cup.
  fillCircle(512, 700, 12, [250, 150, 168]);
  fillCircle(492, 686, 10, [250, 170, 185]);
  fillCircle(532, 686, 10, [250, 170, 185]);
  fillCircle(492, 714, 10, [250, 170, 185]);
  fillCircle(532, 714, 10, [250, 170, 185]);
  fillCircle(512, 700, 7, [255, 220, 120]);
  // Rim: outer ring, then the warm tea surface inside.
  fillEllipse(512, 566, 214, 36, CUP_LIGHT);
  fillEllipse(512, 566, 186, 26, TEA);
  fillEllipse(512, 566, 150, 18, [234, 206, 158]);
}

// The kitten's tail curls out of the cup on the left, drawn before the
// cup body so the body hides its base.
function drawTail(): void {
  curve(
    [
      [330, 760],
      [280, 700],
      [252, 620],
      [262, 552],
      [292, 512],
    ],
    30,
    FUR,
  );
  curve(
    [
      [262, 552],
      [292, 512],
    ],
    30,
    FUR_DARK,
  );
  fillCircle(292, 512, 16, FUR_DARK);
}

// ---- the kitten ----------------------------------------------------------

function drawEye(cx: number, cy: number): void {
  // Big round amber eye with a dark rim, tall pupil and two highlights.
  fillEllipse(cx, cy, 34, 42, OUTLINE);
  fillEllipse(cx, cy, 30, 38, IRIS);
  fillEllipse(cx, cy + 4, 26, 32, [244, 176, 66]);
  fillEllipse(cx, cy, 13, 27, PUPIL);
  fillCircle(cx - 10, cy - 14, 9, WHITE);
  fillCircle(cx + 8, cy + 12, 4, WHITE);
}

function drawKitten(): void {
  // Ears (outer fur, then pink inner).
  fillPoly(
    [
      [392, 348],
      [420, 216],
      [486, 322],
    ],
    FUR,
  );
  fillPoly(
    [
      [408, 330],
      [424, 248],
      [464, 316],
    ],
    PINK_INNER,
  );
  fillPoly(
    [
      [632, 348],
      [604, 216],
      [538, 322],
    ],
    FUR,
  );
  fillPoly(
    [
      [616, 330],
      [600, 248],
      [560, 316],
    ],
    PINK_INNER,
  );
  // Head.
  fillEllipse(512, 440, 152, 138, FUR);
  // Forehead tabby stripes.
  roundRect(482, 306, 16, 44, 8, FUR_DARK);
  roundRect(512, 300, 16, 48, 8, FUR_DARK);
  roundRect(542, 306, 16, 44, 8, FUR_DARK);
  // Cheek tufts.
  fillEllipse(372, 470, 26, 18, FUR_LIGHT);
  fillEllipse(652, 470, 26, 18, FUR_LIGHT);
  // Cream muzzle.
  fillEllipse(478, 522, 46, 32, FUR_LIGHT);
  fillEllipse(546, 522, 46, 32, FUR_LIGHT);
  // Eyes.
  drawEye(448, 428);
  drawEye(576, 428);
  // Nose and little "w" mouth.
  fillPoly(
    [
      [498, 498],
      [526, 498],
      [512, 516],
    ],
    NOSE,
  );
  curve(
    [
      [512, 516],
      [500, 530],
      [488, 528],
    ],
    4,
    OUTLINE,
  );
  curve(
    [
      [512, 516],
      [524, 530],
      [536, 528],
    ],
    4,
    OUTLINE,
  );
  // Blush.
  fillEllipseAlpha(396, 502, 22, 14, [250, 140, 150], 0.55);
  fillEllipseAlpha(628, 502, 22, 14, [250, 140, 150], 0.55);
  // Whiskers.
  thickLineAlpha(392, 512, 316, 496, 3, OUTLINE, 0.7);
  thickLineAlpha(392, 524, 318, 524, 3, OUTLINE, 0.7);
  thickLineAlpha(392, 536, 320, 552, 3, OUTLINE, 0.7);
  thickLineAlpha(632, 512, 708, 496, 3, OUTLINE, 0.7);
  thickLineAlpha(632, 524, 706, 524, 3, OUTLINE, 0.7);
  thickLineAlpha(632, 536, 704, 552, 3, OUTLINE, 0.7);
  // Two little paws draped over the rim.
  fillEllipse(424, 560, 36, 24, FUR_LIGHT);
  fillEllipse(600, 560, 36, 24, FUR_LIGHT);
  thickLine(414, 548, 414, 566, 3, FUR_DARK);
  thickLine(434, 548, 434, 566, 3, FUR_DARK);
  thickLine(590, 548, 590, 566, 3, FUR_DARK);
  thickLine(610, 548, 610, 566, 3, FUR_DARK);
}

// ---- yarn ball -----------------------------------------------------------

function drawYarn(): void {
  // Loose strand curling from the ball toward the cup, drawn first.
  curve(
    [
      [232, 806],
      [300, 780],
      [360, 800],
      [420, 782],
      [452, 760],
    ],
    7,
    YARN,
  );
  // The ball.
  fillCircle(214, 872, 80, YARN);
  // Wound strands across the ball.
  curve(
    [
      [140, 830],
      [180, 860],
      [220, 872],
      [268, 852],
    ],
    5,
    YARN_DARK,
  );
  curve(
    [
      [138, 890],
      [190, 906],
      [250, 900],
      [292, 872],
    ],
    5,
    YARN_DARK,
  );
  curve(
    [
      [168, 806],
      [200, 850],
      [206, 906],
      [190, 946],
    ],
    5,
    YARN_DARK,
  );
  curve(
    [
      [252, 812],
      [228, 858],
      [230, 910],
      [256, 944],
    ],
    5,
    YARN_DARK,
  );
  // Highlight on the ball.
  fillEllipseAlpha(186, 838, 26, 18, WHITE, 0.35);
}

// ---- main ----------------------------------------------------------------

function draw(): void {
  drawBackground();
  drawButterfly(196, 196);
  drawHeart(846, 240, 26, HEART, 0.85);
  drawHeart(892, 360, 18, HEART, 0.7);
  drawHeart(150, 330, 16, HEART, 0.6);
  drawTail();
  drawCup();
  drawKitten();
  drawYarn();
}

const OUT_DIR = "/output";

draw();
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(`${OUT_DIR}/entry.png`, encodePng());
