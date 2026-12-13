import {
  disc,
  frac,
  hash,
  hexToRgb,
  INK,
  line,
  mulberry32,
  pick,
  rect,
  SKY,
  smooth,
} from "./palette";
import type { Weather } from "./effects";
import type { HeroSheet } from "./hero";
import type { Season } from "./seasons";

// A river at sunset: a willow on the left bank with a swing, a low sun
// sinking between hills, glints on the water, drifting clouds, birds,
// fireflies and a few falling leaves.
//
// The scene is drawn for any pixel size (W x H). The still parts are painted
// once onto an off-screen layer; each frame only the moving parts are drawn on
// top, so it stays cheap on phones.

export interface PixelSceneInstance {
  W: number;
  H: number;
  draw(ctx: CanvasRenderingContext2D, t: number): void;
  // Scenes that have seasons switch with a dithered dissolve (or at once).
  setSeason?(season: Season, instant?: boolean): void;
  // Weather drawn over the scene (rain for now).
  setWeather?(weather: Weather): void;
  // The characters standing in some scenes: you first, then anyone else who is
  // in the same scene (an empty list = nobody there).
  setHeroes?(sheets: readonly HeroSheet[]): void;
}

// Water reuses sky colours (it reflects them), darker with depth.
const WATER = [10, 8, 6, 4, 3, 2, 1].map((i) => SKY[i]);

const C = {
  ink: INK,
  night: SKY[1],
  hillMid: SKY[2],
  hillFar: SKY[3],
  haze: SKY[4],
  rim: SKY[5],
  hot: SKY[8],
  core: SKY[11],
  edge: SKY[10],
  star2: "#d8c8ff",
};

const SKY_RGB = SKY.map(hexToRgb);
const WATER_RGB = WATER.map(hexToRgb);

type P = [number, number];
const bez = (a: P, b: P, c: P, t: number): P => {
  const m = 1 - t;
  return [m * m * a[0] + 2 * m * t * b[0] + t * t * c[0], m * m * a[1] + 2 * m * t * b[1] + t * t * c[1]];
};

export function createRiverSunset(W: number, H: number): PixelSceneInstance {
  const u = H / 135;
  const hz = Math.round(H * 0.58);
  const sx = Math.round(W * 0.68);
  const sr = Math.max(6, Math.round(11 * u));
  const sy = hz - Math.round(4 * u);
  // On wide screens the entry card sits in the middle, so the tree and swing
  // move left to stay in view.
  const tw = W * (W / H > 1.45 ? 0.72 : 1);
  const bankW = tw * 0.44;
  const bankTop = (x: number) =>
    x >= bankW ? Infinity : Math.round(H * 0.79 + H * 0.28 * Math.pow(x / bankW, 2.6));
  const nS = SKY.length;
  const nW = WATER.length;
  const rand = mulberry32(0x5eed1);

  const layer = document.createElement("canvas");
  layer.width = W;
  layer.height = H;
  const c = layer.getContext("2d")!;

  // ---- sky and water: dithered ramps, written straight into pixels ----
  const img = c.createImageData(W, H);
  const D = img.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const vx = x / W - 0.5;
      const vy = y / H - 0.5;
      const vg = vx * vx * 1.3 + vy * vy * 0.9;
      let rgb: [number, number, number];
      if (y < hz) {
        const d2 = (x - sx) ** 2 + ((y - sy) * 1.15) ** 2;
        const glow = Math.exp(-d2 / (sr * sr * 16));
        const v = Math.pow(y / hz, 1.2) * (nS - 1) + glow * 3.4 - vg * 1.4;
        rgb = SKY_RGB[pick(nS, v, x, y)];
      } else {
        const depth = (y - hz) / (H - hz);
        const w = sr * (1.1 + depth * 2.4);
        const gx = Math.exp(-((x - sx) ** 2) / (w * w));
        const v = Math.pow(depth, 0.75) * (nW - 1) * 0.95 - gx * 3.4 * (1 - depth * 0.55) + vg * 1.2;
        rgb = WATER_RGB[pick(nW, v, x, y)];
      }
      const o = (y * W + x) * 4;
      D[o] = rgb[0];
      D[o + 1] = rgb[1];
      D[o + 2] = rgb[2];
      D[o + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);

  // ---- sun, above the horizon only ----
  disc(c, sx, sy, sr + 1, C.edge, hz);
  disc(c, sx, sy, sr, C.core, hz);

  // ---- hills: a valley around the sun so it stays visible ----
  const valley = (x: number) => smooth(0, 1, Math.abs(x - sx) / (sr * 2.8));
  const farTop = (x: number) =>
    Math.round(hz - u * (5 + 4 * Math.sin(x / (15 * u) + 1) + 2.5 * Math.sin(x / (6 * u) + 2)) * (0.3 + 0.7 * valley(x)) - u * 2);
  const midTop = (x: number) =>
    Math.round(hz - u * (2.5 + 3 * Math.sin(x / (9 * u) + 3) + 1.8 * Math.sin(x / (3.7 * u))) * (0.45 + 0.55 * valley(x)));
  for (let x = 0; x < W; x++) {
    const ft = farTop(x);
    rect(c, x, ft, 1, hz - ft, C.hillFar);
    rect(c, x, hz - 1, 1, 1, C.haze);
    if (((x + hz) & 1) === 0) rect(c, x, hz - 2, 1, 1, C.haze);
    if (((x + ft) & 1) === 0) rect(c, x, ft, 1, 1, C.haze);
    const mt = midTop(x);
    if (mt < hz) rect(c, x, mt, 1, hz - mt, C.hillMid);
  }
  // pines along the far bank
  for (let x = 2; x < W; x += Math.round(u * (2.4 + rand() * 2.4))) {
    if (Math.abs(x - sx) < sr * 1.7) continue;
    const th = Math.round(u * (3 + rand() * 4));
    for (let k = 0; k < th; k++) {
      const half = Math.round(k * 0.34);
      rect(c, x - half, hz - th + k, half * 2 + 1, 1, C.night);
    }
  }

  // ---- foreground: left bank, right reed bed ----
  for (let x = 0; x < bankW; x++) {
    const top = bankTop(x);
    if (top >= H) continue;
    rect(c, x, top, 1, H - top, C.ink);
    if (hash(x, 3) > 0.55) rect(c, x, top, 1, 1, x > bankW * 0.45 ? C.rim : C.night);
    if (hash(x, 5) > 0.8) rect(c, x, top - 1 - Math.floor(hash(x, 6) * 3), 1, 2, C.ink);
  }
  for (let x = Math.floor(W * 0.66); x < W; x++) {
    const top = H - Math.round(u * (3 + 2 * Math.sin(x / (5 * u))));
    rect(c, x, top, 1, H - top, C.ink);
  }

  // ---- the willow: trunk, branches, canopy ----
  const yB = Math.round(H * 0.95);
  const yT = Math.round(H * 0.18);
  for (let y = yT; y <= yB; y++) {
    const t = (yB - y) / (yB - yT);
    const cx = tw * 0.15 + (tw * 0.205 - tw * 0.15) * t + Math.sin(t * 3.2) * 1.4 * u;
    const flare = t < 0.1 ? (0.1 - t) * 14 * u : 0;
    const hw = Math.round(7 * u * (1 - t) + 3.2 * u * t + flare);
    rect(c, cx - hw, y, hw * 2 + 1, 1, C.ink);
    rect(c, cx + hw, y, 1, 1, y % 3 === 0 ? C.hot : C.rim);
    for (let x = Math.round(cx - hw); x < cx + hw; x++) {
      if (hash(x, y) > 0.93) rect(c, x, y, 1, 1, C.night);
    }
  }
  const limb = (a: P, b: P, e: P, t0: number, t1: number) => {
    for (const pass of [0, 1]) {
      for (let t = 0; t <= 1; t += 0.01) {
        const p = bez(a, b, e, t);
        const r = Math.max(1, Math.round((u * (t0 * (1 - t) + t1 * t)) / 2));
        if (pass === 0) disc(c, p[0], p[1] - 1, r, C.rim);
        else disc(c, p[0], p[1], r, C.ink);
      }
    }
  };
  const L0: P = [tw * 0.2, H * 0.3];
  const L1: P = [tw * 0.3, H * 0.15];
  const L2: P = [tw * 0.44, H * 0.23];
  limb(L0, L1, L2, 3.4, 1.4);
  limb([tw * 0.19, H * 0.4], [tw * 0.1, H * 0.3], [tw * 0.04, H * 0.34], 2.6, 1.2);
  limb([tw * 0.21, H * 0.22], [tw * 0.28, H * 0.08], [tw * 0.38, H * 0.07], 2.4, 1.1);
  const anchor = bez(L0, L1, L2, 0.58);

  const clusters: P[] = [
    [0.1, 0.2], [0.19, 0.1], [0.28, 0.12], [0.05, 0.33], [0.15, 0.27],
    [0.36, 0.08], [0.44, 0.17], [0.47, 0.22], [0.3, 0.24], [0.02, 0.12],
  ];
  const radii = [17, 18, 14, 11, 12, 9, 7, 5, 6, 13];
  const blobs = clusters.map((p, i) => ({ x: Math.round(p[0] * tw), y: Math.round(p[1] * H), r: Math.max(3, Math.round(radii[i] * u)) }));
  blobs.forEach((b) => disc(c, b.x + 1, b.y - 1, b.r, C.rim));
  blobs.forEach((b) => disc(c, b.x, b.y, b.r, C.ink));
  blobs.forEach((b) => {
    for (let dy = -b.r; dy <= b.r; dy++) {
      for (let dx = -b.r; dx <= b.r; dx++) {
        if (dx * dx + dy * dy > (b.r - 1) * (b.r - 1)) continue;
        const h = hash(b.x + dx, b.y + dy);
        const lit = dx - dy * 0.5 > b.r * 0.35;
        if (lit && h > 0.8) rect(c, b.x + dx, b.y + dy, 1, 1, dx > b.r * 0.6 && h > 0.9 ? C.hot : C.rim);
        else if (h > 0.93) rect(c, b.x + dx, b.y + dy, 1, 1, C.night);
      }
    }
  });

  // willow strands hang from the canopy and the swing branch
  const strands: { x: number; y: number; len: number; ph: number }[] = [];
  blobs.forEach((b) => {
    const n = Math.round(b.r * 0.9);
    for (let i = 0; i < n; i++) {
      const x = b.x + Math.round((rand() * 2 - 1) * b.r * 0.85);
      const y = b.y + Math.round(Math.sqrt(Math.max(0, b.r * b.r - (x - b.x) ** 2)) * 0.8);
      strands.push({ x, y, len: Math.round(u * (8 + rand() * 22)), ph: rand() * 6.28 });
    }
  });
  for (let t = 0.1; t < 1; t += 0.035) {
    const p = bez(L0, L1, L2, t);
    if (Math.abs(p[0] - anchor[0]) < 5 * u) continue;
    strands.push({ x: Math.round(p[0]), y: Math.round(p[1]), len: Math.round(u * (6 + rand() * 14)), ph: rand() * 6.28 });
  }

  // ---- things that move ----
  const stars = Array.from({ length: 24 }, () => ({
    x: Math.floor(rand() * W),
    y: Math.floor(rand() * hz * 0.36),
    p: rand() * 6.28,
  }));
  const clouds = Array.from({ length: 5 }, (_, i) => ({
    y: Math.round(hz * (0.14 + i * 0.1 + rand() * 0.04)),
    w: Math.round(u * (22 + rand() * 24)),
    sp: 1.2 + rand() * 1.6,
    x0: rand() * W,
  }));
  const flies = Array.from({ length: 16 }, () => ({
    x: W * (0.22 + 0.7 * rand()),
    y: H * (0.42 + 0.48 * rand()),
    p: rand() * 6.28,
  }));
  const reeds: { x: number; h: number }[] = [];
  for (let x = Math.floor(W * 0.7); x < W * 0.99; x += Math.max(2, Math.round(u * 3.2))) {
    reeds.push({ x, h: Math.round(u * (9 + 8 * hash(x, 2))) });
  }
  const swingLen = Math.round(H * 0.3);

  const waterColour = (y: number) => {
    const depth = (y - hz) / (H - hz);
    const i = Math.round(Math.pow(depth, 0.75) * (nW - 1) * 0.95);
    return WATER[Math.max(0, i - 1)];
  };

  return {
    W,
    H,
    draw(ctx, t) {
      ctx.drawImage(layer, 0, 0);

      // stars, only where the sky is dark
      stars.forEach((s, i) => {
        if (Math.sin(t * 2 + s.p) > -0.25) rect(ctx, s.x, s.y, 1, 1, i % 4 === 0 ? C.star2 : C.edge);
      });

      // clouds: dark on top, lit from below by the low sun
      clouds.forEach((cl) => {
        const x = Math.round(((cl.x0 + t * cl.sp) % (W + cl.w * 2)) - cl.w);
        const local = Math.pow(cl.y / hz, 1.2) * (nS - 1);
        const body = SKY[Math.max(0, Math.round(local) - 2)];
        const lit = SKY[Math.min(nS - 1, Math.round(local) + 3)];
        const h = Math.max(2, Math.round(u * 2));
        rect(ctx, x, cl.y, cl.w, h, body);
        rect(ctx, x + Math.round(cl.w * 0.25), cl.y - 1, Math.round(cl.w * 0.35), 1, body);
        rect(ctx, x - 3, cl.y + 1, 3, 1, body);
        rect(ctx, x + cl.w, cl.y + 1, 3, 1, body);
        rect(ctx, x + 2, cl.y + h, cl.w - 4, 1, lit);
      });

      // two or three birds
      for (let i = 0; i < 3; i++) {
        const bx = Math.round(((t * 7 + i * 70) % (W + 30)) - 15);
        const by = Math.round(hz * 0.3 + i * 6 * u + Math.sin(t * 2 + i) * 1.5);
        const up = Math.sin(t * 9 + i * 2) > 0;
        const pts = up
          ? [[-2, -1], [-1, 0], [0, 0], [1, 0], [2, -1]]
          : [[-2, 1], [-1, 0], [0, 0], [1, 0], [2, 1]];
        pts.forEach((p) => rect(ctx, bx + p[0], by + p[1], 1, 1, C.ink));
      }

      // sun glints
      for (let y = hz + 1; y < H; y += 2) {
        const depth = (y - hz) / (H - hz);
        const w = sr * (1.1 + depth * 2.2);
        const x0 = Math.max(0, Math.floor(sx - w));
        const x1 = Math.min(W - 1, Math.ceil(sx + w));
        for (let x = x0; x <= x1; x++) {
          if (y >= bankTop(x)) continue;
          const v =
            Math.sin(x * 0.22 + y * 3.1 + t * 1.6) +
            0.6 * Math.sin(y * 5.3 - t * 2.1) +
            (1 - Math.abs(x - sx) / w) * 0.9;
          if (v > 1.9) rect(ctx, x, y, 1, 1, SKY[11]);
          else if (v > 1.45) rect(ctx, x, y, 1, 1, SKY[9]);
        }
      }
      // soft ripples across the whole river
      for (let y = hz + 3; y < H; y += 3) {
        const col = waterColour(y);
        for (let x = 0; x < W; x++) {
          if (y >= bankTop(x)) continue;
          if (Math.sin(x * 0.17 - t * 0.8 + y * 7.3) > 0.965) rect(ctx, x, y, 2, 1, col);
        }
      }

      // reeds
      const base = H - Math.round(u * 2);
      reeds.forEach((r) => {
        const sway = Math.sin(t * 1.3 + r.x * 0.4) * 1.4;
        let tipX = r.x;
        for (let k = 0; k <= r.h; k++) {
          tipX = r.x + Math.round(sway * Math.pow(k / r.h, 2));
          rect(ctx, tipX, base - k, 1, 1, C.ink);
        }
        rect(ctx, tipX, base - r.h - 2, 1, 3, C.night);
        rect(ctx, tipX, base - r.h - 2, 1, 1, C.rim);
      });

      // willow strands
      strands.forEach((s) => {
        for (let k = 0; k < s.len; k++) {
          const off = Math.round(Math.sin(t * 1.1 + s.ph + k * 0.12) * (k / s.len) * 2.2 * u);
          rect(ctx, s.x + off, s.y + k, 1, 1, k % 6 === 5 ? C.night : C.ink);
        }
      });

      // the swing
      const th = 0.36 * Math.sin(t * 1.2);
      const dx = Math.sin(th);
      const dy = Math.cos(th);
      const px = Math.cos(th);
      const py = -Math.sin(th);
      const sxw = anchor[0] + swingLen * dx;
      const syw = anchor[1] + swingLen * dy;
      const half = 3.5 * u;
      const e1: P = [sxw - half * px, syw - half * py];
      const e2: P = [sxw + half * px, syw + half * py];
      // ropes are lit warm so they read against both the dark willow and the bright sky
      line(ctx, anchor[0] - 2 * u + 1, anchor[1] + 1, e1[0] + 1, e1[1], C.ink);
      line(ctx, anchor[0] + 2 * u + 1, anchor[1] + 1, e2[0] + 1, e2[1], C.ink);
      line(ctx, anchor[0] - 2 * u, anchor[1] + 1, e1[0], e1[1], C.hot);
      line(ctx, anchor[0] + 2 * u, anchor[1] + 1, e2[0], e2[1], C.hot);
      line(ctx, e1[0], e1[1] + 1, e2[0], e2[1] + 1, C.ink);
      line(ctx, e1[0], e1[1], e2[0], e2[1], C.edge);
      line(ctx, e1[0], e1[1] - 1, e2[0], e2[1] - 1, C.core);

      // fireflies
      flies.forEach((f) => {
        const a = Math.sin(t * 2.2 + f.p * 3);
        if (a <= 0) return;
        const x = Math.round(f.x + Math.sin(t * 0.5 + f.p) * 4 * u);
        const y = Math.round(f.y + Math.cos(t * 0.4 + f.p * 2) * 3 * u);
        if (y >= bankTop(x) || y < hz + 2) return;
        rect(ctx, x, y, 1, 1, C.edge);
        if (a > 0.8) {
          rect(ctx, x - 1, y, 1, 1, SKY[9]);
          rect(ctx, x + 1, y, 1, 1, SKY[9]);
        }
      });

      // a few leaves drifting down from the willow
      for (let i = 0; i < 7; i++) {
        const p = frac(t * 0.07 + i / 7);
        const x = tw * 0.1 + i * tw * 0.04 + Math.sin(t * 0.9 + i) * 5 * u + p * tw * 0.1;
        const y = H * 0.25 + p * H * 0.65;
        rect(ctx, x, y, 2, 1, i % 2 ? SKY[6] : SKY[8]);
      }
    },
  };
}
