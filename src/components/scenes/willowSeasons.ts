import { createEffects, type Weather } from "./effects";
import { placeHeroes, standing, type HeroSheet, type Slot } from "./hero";
import { BAYER, disc, hash, hexToRgb, line, mulberry32, noise2, pick, rect } from "./palette";
import type { PixelSceneInstance } from "./riverSunset";
import type { Season } from "./seasons";

// A willow by a lake with a swing, in three seasons. Each season is a separate
// still layer (painted once, then cached); a season change dissolves from one
// layer to the next through a dither pattern, so colours stay inside the
// palette the whole time. Only the swing, willow strands, water sparkle and
// particles move each frame.

interface Pal {
  far: string[]; // distant forest, dark to light
  leaf: string[]; // canopy, dark to light
  leafRim: string;
  water: string[]; // light (near the far shore) to dark
  grass: string[]; // dark to light
  rayA: number; // strength of the light shafts
  trunk: [string, string];
  speck: [string, string]; // flowers, fallen leaves or snow glints on the ground
  part: string;
  leafAmt: number; // 1 = full canopy, 0 = bare
  rope: string;
  seat: string;
  seatTop: string;
}

const PALS: Record<Season, Pal> = {
  summer: {
    far: ["#17402f", "#235c3a", "#357f45", "#5fa653"],
    leaf: ["#0f2e1f", "#1d5a33", "#37873e", "#86c04e"],
    leafRim: "#d5eb8a",
    water: ["#a9e6d6", "#5fc7bb", "#2f93a6", "#1d6485", "#143f66"],
    grass: ["#1f5a30", "#33803a", "#5fae48", "#9fd35c"],
    rayA: 1,
    trunk: ["#24150f", "#4a3022"],
    speck: ["#fff6e0", "#f4a6c2"],
    part: "#ffe58a",
    leafAmt: 1,
    rope: "#d9b27a",
    seat: "#8a5a34",
    seatTop: "#c98f55",
  },
  autumn: {
    far: ["#4a2416", "#7a3d1b", "#b8661f", "#e3a03a"],
    leaf: ["#3a140c", "#7a2812", "#c8501b", "#f0a02e"],
    leafRim: "#ffd887",
    water: ["#f2cf94", "#dba468", "#8a8497", "#52607f", "#2b3b5e"],
    grass: ["#5e3f19", "#8f6a25", "#c4953a", "#e6c46a"],
    rayA: 0.9,
    trunk: ["#1f1216", "#44261f"],
    speck: ["#f0a02e", "#c8501b"],
    part: "#f0a02e",
    leafAmt: 0.7,
    rope: "#e0b88a",
    seat: "#7a4a2a",
    seatTop: "#c98a52",
  },
  winter: {
    far: ["#303a5e", "#4d5c8c", "#7788b4", "#b2c0dd"],
    leaf: ["#262846", "#3b3d66", "#6b6e9c", "#c7d2ee"],
    leafRim: "#f4f7ff",
    water: ["#e4eefa", "#bdd2ea", "#90afd6", "#6586b8", "#3f5a8d"],
    grass: ["#8ea3cc", "#b7c8e8", "#dde7f8", "#ffffff"],
    rayA: 0.4,
    trunk: ["#1d1c33", "#3a3758"],
    speck: ["#ffffff", "#d6e2f7"],
    part: "#ffffff",
    leafAmt: 0,
    rope: "#c9d2ea",
    seat: "#6b4f4a",
    seatTop: "#b79a8a",
  },
};

type P2 = [number, number];
const bez = (a: P2, b: P2, c: P2, t: number): P2 => {
  const m = 1 - t;
  return [m * m * a[0] + 2 * m * t * b[0] + t * t * c[0], m * m * a[1] + 2 * m * t * b[1] + t * t * c[1]];
};
const rgbs = (a: readonly string[]) => a.map(hexToRgb);

interface Layer {
  canvas: HTMLCanvasElement;
  data: ImageData;
}
interface Strand {
  x: number;
  y: number;
  len: number;
  ph: number;
}

export function createWillow(W: number, H: number, initial: Season): PixelSceneInstance {
  const u = H / 135;
  const hz = Math.round(H * 0.5);
  // on wide screens the tree sits further left so it frames the page instead of sitting behind the text
  const tw = W * (W / H > 1.45 ? 0.72 : 1);
  const bankEdge = W * 0.55;
  const bankTop = (x: number) =>
    x < bankEdge
      ? Math.round(H * 0.8 - H * 0.16 * Math.pow(1 - x / bankEdge, 2))
      : Math.round(H * 0.8 + H * 0.02 * noise2(x / (12 * u), 3));

  const L0: P2 = [tw * 0.2, H * 0.3];
  const L1: P2 = [tw * 0.3, H * 0.15];
  const L2: P2 = [tw * 0.44, H * 0.23];
  const anchor = bez(L0, L1, L2, 0.58);
  const swingLen = Math.round(H * 0.42);

  const layers: Partial<Record<Season, Layer>> = {};
  const strandsBy: Partial<Record<Season, Strand[]>> = {};

  const build = (S: Season): Layer => {
    const P = PALS[S];
    const FAR = rgbs(P.far);
    const WAT = rgbs(P.water);
    const GRA = rgbs(P.grass);
    const rand = mulberry32(0x71110);
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const c = canvas.getContext("2d")!;
    const img = c.createImageData(W, H);
    const D = img.data;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const vx = x / W - 0.5;
        const vy = y / H - 0.5;
        const vg = vx * vx * 1.2 + vy * vy * 0.8;
        const ray =
          Math.pow(Math.max(0, Math.sin((x + y * 0.6) / (6 * u) + 1.3)), 3) * Math.max(0, 1 - y / (H * 0.95)) * P.rayA;
        const top = bankTop(x);
        let rgb: [number, number, number];
        if (y < hz) {
          const n = noise2(x / (8 * u), y / (5 * u)) * 0.6 + noise2(x / (2.6 * u), y / (2 * u)) * 0.4;
          const v = n * 1.8 + 0.9 * (y / hz) - 0.3 + ray * 1.1 - Math.max(0, 0.45 - y / hz) * 1.8 - vg * 1.2;
          rgb = FAR[pick(FAR.length, v, x, y)];
        } else if (y < top) {
          const depth = (y - hz) / (H * 0.3);
          const rip = noise2(x / (10 * u), y / (1.5 * u)) * 0.5;
          const v = depth * 3.6 + rip - ray * 1.4 + vg;
          rgb = WAT[pick(WAT.length, v, x, y)];
        } else {
          const n = noise2(x / (4 * u), y / (3 * u));
          const v = 0.6 + n * 1.9 + ray * 1.3 - (y / H - 0.8) * 2 - vg * 1.5;
          rgb = GRA[pick(GRA.length, v, x, y)];
        }
        const o = (y * W + x) * 4;
        D[o] = rgb[0];
        D[o + 1] = rgb[1];
        D[o + 2] = rgb[2];
        D[o + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);

    // shore line and ground details (flowers, fallen leaves, snow glints)
    for (let x = 0; x < W; x++) {
      rect(c, x, bankTop(x) - 1, 1, 1, P.grass[0]);
      for (let y = bankTop(x); y < H; y++) {
        const h = hash(x * 3.1, y * 7.7);
        if (h > 0.985) rect(c, x, y, S === "autumn" ? 2 : 1, 1, P.speck[h > 0.993 ? 1 : 0]);
      }
    }

    // trunk
    const yB = Math.round(H * 0.97);
    const yT = Math.round(H * 0.18);
    for (let y = yT; y <= yB; y++) {
      const t = (yB - y) / (yB - yT);
      const cx = tw * 0.14 + (tw * 0.205 - tw * 0.14) * t + Math.sin(t * 3.2) * 1.4 * u;
      const flare = t < 0.1 ? (0.1 - t) * 14 * u : 0;
      const hw = Math.round(7 * u * (1 - t) + 3.2 * u * t + flare);
      rect(c, cx - hw, y, hw * 2 + 1, 1, P.trunk[0]);
      rect(c, cx + hw, y, 1, 1, y % 3 === 0 ? P.leafRim : P.trunk[1]);
      for (let x = Math.round(cx - hw); x < cx + hw; x++) {
        if (hash(x, y) > 0.92) rect(c, x, y, 1, 1, P.trunk[1]);
      }
    }
    // limbs, with a lit top edge (snow in winter)
    const limb = (a: P2, b: P2, e: P2, t0: number, t1: number) => {
      for (let t = 0; t <= 1; t += 0.01) {
        const p = bez(a, b, e, t);
        const r = Math.max(1, Math.round((u * (t0 * (1 - t) + t1 * t)) / 2));
        disc(c, p[0], p[1], r, P.trunk[0]);
        rect(c, p[0], p[1] - r, 1, 1, P.leafAmt === 0 ? P.leafRim : P.trunk[1]);
      }
    };
    limb(L0, L1, L2, 3.4, 1.4);
    limb([tw * 0.19, H * 0.4], [tw * 0.1, H * 0.3], [tw * 0.04, H * 0.34], 2.6, 1.2);
    limb([tw * 0.21, H * 0.22], [tw * 0.28, H * 0.08], [tw * 0.38, H * 0.07], 2.4, 1.1);

    // canopy: each leaf cluster is shaded from lit (top right) to dark
    const centres: P2[] = [
      [0.1, 0.2], [0.19, 0.1], [0.28, 0.12], [0.05, 0.33], [0.15, 0.27],
      [0.36, 0.08], [0.44, 0.17], [0.47, 0.22], [0.3, 0.24], [0.02, 0.12],
    ];
    const radii = [17, 18, 14, 11, 12, 9, 7, 5, 6, 13];
    const count = Math.round(centres.length * P.leafAmt);
    const k = S === "autumn" ? 0.85 : 1;
    const blobs = centres.slice(0, count).map((p, i) => ({
      x: Math.round(p[0] * tw),
      y: Math.round(p[1] * H),
      r: Math.max(3, Math.round(radii[i] * u * k)),
    }));
    const LEAF = rgbs(P.leaf);
    blobs.forEach((b) => {
      for (let dy = -b.r; dy <= b.r; dy++) {
        for (let dx = -b.r; dx <= b.r; dx++) {
          const d2 = dx * dx + dy * dy;
          if (d2 > b.r * b.r) continue;
          const px = b.x + dx;
          const py = b.y + dy;
          const lit = (dx - dy * 0.6) / b.r;
          const v = 0.6 + lit * 1.1 + (noise2(px / (2.2 * u), py / (2.2 * u)) - 0.5) * 1.6;
          if (d2 > (b.r - 1.2) * (b.r - 1.2) && lit > 0.3) {
            rect(c, px, py, 1, 1, P.leafRim);
          } else {
            const col = LEAF[pick(LEAF.length, v, px, py)];
            c.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
            c.fillRect(px, py, 1, 1);
          }
        }
      }
    });

    // hanging strands: from the canopy and along the swing branch
    const strands: Strand[] = [];
    blobs.forEach((b) => {
      const n = Math.round(b.r * 0.9);
      for (let i = 0; i < n; i++) {
        const sx = b.x + Math.round((rand() * 2 - 1) * b.r * 0.85);
        const sy = b.y + Math.round(Math.sqrt(Math.max(0, b.r * b.r - (sx - b.x) ** 2)) * 0.8);
        strands.push({ x: sx, y: sy, len: Math.round(u * (8 + rand() * 22)), ph: rand() * 6.28 });
      }
    });
    for (let t = 0.1; t < 1; t += P.leafAmt > 0 ? 0.035 : 0.08) {
      const p = bez(L0, L1, L2, t);
      if (Math.abs(p[0] - anchor[0]) < 5 * u) continue;
      strands.push({ x: Math.round(p[0]), y: Math.round(p[1]), len: Math.round(u * (6 + rand() * 14)), ph: rand() * 6.28 });
    }
    strandsBy[S] = strands;

    return { canvas, data: c.getImageData(0, 0, W, H) };
  };

  const getLayer = (S: Season) => (layers[S] ??= build(S));

  // sparkles on the water and falling things; positions are fixed, motion comes from t
  const rand = mulberry32(0x5eed2);
  const sparkles = Array.from({ length: 50 }, () => ({
    x: Math.floor(rand() * W),
    y: hz + 2 + Math.floor(rand() * (H * 0.28)),
    ph: rand() * 6.28,
  }));
  const bits = Array.from({ length: 70 }, () => ({
    x: rand() * W,
    y: rand() * H,
    s: rand(),
    ph: rand() * 6.28,
  }));

  const fx = createEffects(W, H, hz, bankTop);
  let weather: Weather = { rain: false };
  let heroes: readonly HeroSheet[] = [];
  // the first character takes the swing; the others stand on the bank, looking at the lake
  const bank: Slot[] = [
    { x: Math.round(W * 0.66), y: Math.round(H * 0.93), pose: "back" },
    { x: Math.round(W * 0.8), y: Math.round(H * 0.96), pose: "back" },
    { x: Math.round(W * 0.54), y: Math.round(H * 0.97), pose: "back" },
  ];

  let cur: Season = initial;
  let trans: { from: Season; to: Season; t0: number | null } | null = null;
  getLayer(cur);
  const mix = document.createElement("canvas");
  mix.width = W;
  mix.height = H;
  const mixCtx = mix.getContext("2d")!;
  const mixImg = mixCtx.createImageData(W, H);
  const DURATION = 1.8;

  return {
    W,
    H,
    setWeather(next) {
      weather = next;
    },
    setHeroes(sheets) {
      heroes = sheets;
    },
    setSeason(next, instant) {
      const target = trans ? trans.to : cur;
      if (next === target) return;
      getLayer(next);
      if (instant) {
        cur = next;
        trans = null;
      } else {
        trans = { from: trans ? trans.to : cur, to: next, t0: null };
      }
    },
    draw(ctx, t) {
      let S = cur;
      if (trans) {
        if (trans.t0 === null) trans.t0 = t;
        const p = Math.min(1, (t - trans.t0) / DURATION);
        if (p >= 1) {
          cur = trans.to;
          S = cur;
          trans = null;
          ctx.drawImage(getLayer(S).canvas, 0, 0);
        } else {
          const A = getLayer(trans.from).data.data;
          const B = getLayer(trans.to).data.data;
          const out = mixImg.data;
          const e = p * p * (3 - 2 * p);
          for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
              const o = (y * W + x) * 4;
              const src = BAYER[y & 7][x & 7] < e ? B : A;
              out[o] = src[o];
              out[o + 1] = src[o + 1];
              out[o + 2] = src[o + 2];
              out[o + 3] = 255;
            }
          }
          mixCtx.putImageData(mixImg, 0, 0);
          ctx.drawImage(mix, 0, 0);
          S = p < 0.5 ? trans.from : trans.to;
        }
      } else {
        ctx.drawImage(getLayer(S).canvas, 0, 0);
      }
      const P = PALS[S];
      const WAT = P.water;
      const strands = strandsBy[S] ?? [];

      // sparkles and soft ripples on the lake
      sparkles.forEach((s) => {
        if (s.y >= bankTop(s.x)) return;
        if (Math.sin(t * 1.5 + s.ph) > 0.82) rect(ctx, s.x, s.y, 2, 1, WAT[0]);
      });
      for (let y = hz + 3; y < H; y += 3) {
        const depth = Math.min(1, (y - hz) / (H * 0.3));
        const col = WAT[Math.max(0, Math.round(depth * 3.6) - 1)];
        for (let x = 0; x < W; x++) {
          if (y >= bankTop(x)) continue;
          if (Math.sin(x * 0.17 - t * 0.7 + y * 7.3) > 0.97) rect(ctx, x, y, 2, 1, col);
        }
      }

      fx.back(ctx, t, S, P);

      // willow strands swaying
      const strandCol = P.leafAmt > 0 ? P.leaf[1] : P.trunk[1];
      strands.forEach((s) => {
        for (let k = 0; k < s.len; k++) {
          const off = Math.round(Math.sin(t * 1.1 + s.ph + k * 0.12) * (k / s.len) * 2.2 * u);
          rect(ctx, s.x + off, s.y + k, 1, 1, k % 6 === 5 ? P.leaf[0] : strandCol);
        }
      });

      // the swing
      const th = 0.34 * Math.sin(t * 1.1);
      const dx = Math.sin(th);
      const dy = Math.cos(th);
      const px = Math.cos(th);
      const py = -Math.sin(th);
      const sxw = anchor[0] + swingLen * dx;
      const syw = anchor[1] + swingLen * dy;
      const half = 3.5 * u;
      const e1: P2 = [sxw - half * px, syw - half * py];
      const e2: P2 = [sxw + half * px, syw + half * py];
      // the visitor sits on the swing (drawn first, so the ropes and seat sit in front of them)
      if (heroes[0]) standing(ctx, heroes[0], sxw, syw + 8, 4, 1);
      line(ctx, anchor[0] - 2 * u, anchor[1] + 1, e1[0], e1[1], P.rope);
      line(ctx, anchor[0] + 2 * u, anchor[1] + 1, e2[0], e2[1], P.rope);
      line(ctx, e1[0], e1[1] + 1, e2[0], e2[1] + 1, P.trunk[0]);
      line(ctx, e1[0], e1[1], e2[0], e2[1], P.seat);
      line(ctx, e1[0], e1[1] - 1, e2[0], e2[1] - 1, P.seatTop);

      // anyone else in the scene stands on the bank
      if (heroes.length > 1) placeHeroes(ctx, heroes.slice(1), bank, t);

      // particles by season: fireflies, falling leaves, snow
      if (S === "summer") {
        for (let i = 0; i < 14; i++) {
          const b = bits[i];
          const a = Math.sin(t * 2.2 + b.ph * 3);
          if (a <= 0) continue;
          const x = Math.round(b.x + Math.sin(t * 0.5 + b.ph) * 4 * u);
          const y = Math.round(hz * 0.9 + (b.y / H) * (H * 0.45) + Math.cos(t * 0.4 + b.ph * 2) * 3 * u);
          if (y >= bankTop(x) + 6) continue;
          rect(ctx, x, y, 1, 1, P.part);
          if (a > 0.8) {
            rect(ctx, x - 1, y, 1, 1, P.leafRim);
            rect(ctx, x + 1, y, 1, 1, P.leafRim);
          }
        }
      } else if (S === "autumn") {
        for (let i = 0; i < 22; i++) {
          const b = bits[i];
          const y = ((b.y + t * (4 + b.s * 5)) % (H + 6)) - 3;
          const x = b.x + Math.sin(t * 0.8 + b.ph) * 6 * u;
          rect(ctx, x, y, 2, 1, i % 2 ? P.leaf[2] : P.leaf[3]);
        }
      } else {
        for (let i = 0; i < bits.length; i++) {
          const b = bits[i];
          const y = ((b.y + t * (6 + b.s * 8)) % (H + 4)) - 2;
          const x = b.x + Math.sin(t * 0.7 + b.ph) * 3 * u;
          rect(ctx, x, y, b.s > 0.85 ? 2 : 1, b.s > 0.85 ? 2 : 1, P.part);
        }
      }

      fx.front(ctx, t, S, P, weather);
    },
  };
}
