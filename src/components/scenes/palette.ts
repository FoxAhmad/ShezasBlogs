// Shared palette tools for the pixel scenes.
//
// Every colour a scene draws comes from a small fixed palette. Gradients are
// not blended: two neighbouring ramp colours are mixed with an ordered (Bayer)
// dither, which is what gives the hazy, hand-made pixel-art look.

// Sunset ramp, darkest (zenith) to brightest (horizon). Hue-shifted: the dark
// end leans blue-violet, the light end leans warm gold.
export const SKY = [
  "#1b1340",
  "#2d1b5a",
  "#4a2670",
  "#6e2f7e",
  "#953a80",
  "#bd4a7c",
  "#e0607a",
  "#f5806f",
  "#ff9f6b",
  "#ffbf78",
  "#ffdc96",
  "#fff0bf",
] as const;

// Silhouette ink: darker than the sky ramp, never pure black.
export const INK = "#170c33";

function bayer(n: number): number[][] {
  let m = [[0]];
  for (let s = 1; s < n; s *= 2) {
    const next: number[][] = [];
    for (let y = 0; y < s * 2; y++) {
      const row: number[] = [];
      for (let x = 0; x < s * 2; x++) {
        const quad = (y >= s ? 2 : 0) + (x >= s ? 1 : 0);
        row.push(m[y % s][x % s] * 4 + [0, 2, 3, 1][quad]);
      }
      next.push(row);
    }
    m = next;
  }
  return m;
}

const B8 = bayer(8);
// Thresholds in [0, 1).
export const BAYER: number[][] = B8.map((r) => r.map((v) => (v + 0.5) / 64));

// Pick a ramp index for a continuous position v along a ramp of n colours.
// The fractional part decides, per pixel, between index i and i + 1.
export function pick(n: number, v: number, x: number, y: number): number {
  if (v <= 0) return 0;
  if (v >= n - 1) return n - 1;
  const i = Math.floor(v);
  return v - i > BAYER[y & 7][x & 7] ? i + 1 : i;
}

export function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

// Small deterministic helpers so a scene looks the same every time.
export const frac = (n: number) => n - Math.floor(n);
export const hash = (x: number, y: number) => frac(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453);
// Smooth value noise in [0, 1].
export function noise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export function mulberry32(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tiny drawing helpers; everything lands on whole pixels.
export function rect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string) {
  g.fillStyle = col;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}

export function disc(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  col: string,
  clipY = 1e9,
) {
  g.fillStyle = col;
  const x0 = Math.round(cx);
  const y0 = Math.round(cy);
  for (let dy = -r; dy <= r; dy++) {
    const y = y0 + dy;
    if (y >= clipY) break;
    const w = Math.floor(Math.sqrt(r * r - dy * dy + 0.5));
    g.fillRect(x0 - w, y, 2 * w + 1, 1);
  }
}

export function line(
  g: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  col: string,
) {
  let x0 = Math.round(ax);
  let y0 = Math.round(ay);
  const x1 = Math.round(bx);
  const y1 = Math.round(by);
  g.fillStyle = col;
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  for (;;) {
    g.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * e;
    if (e2 >= dy) {
      e += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      e += dx;
      y0 += sy;
    }
  }
}
