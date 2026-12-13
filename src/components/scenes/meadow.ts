import { createEffects, type FxPal, type Weather } from "./effects";
import { placeHeroes, type HeroSheet, type Slot } from "./hero";
import { disc, hash, hexToRgb, mulberry32, noise2, pick, rect } from "./palette";
import type { PixelSceneInstance } from "./riverSunset";
import { createDissolver, type Layer } from "./seasonDissolve";
import type { Season } from "./seasons";
import { stand, type Atlas, type Look } from "./sprites";

// Sprites from the karsiori CC0 packs (see sprites.ts), chosen per season.
const LOOK: Record<Season, Look> = { summer: "none", autumn: "none", winter: "frost" };
// small trees only: they sit on the far hills, so the sky stays open
const TREES: Record<Season, string[]> = {
  summer: ["tp-tree-5-green", "tp-tree-7-green", "tp-tree-11-green", "tp-tree-3-green", "tp-tree-7-green", "tp-tree-5-green"],
  autumn: ["tp-tree-5-sandy-green", "tp-tree-3-sandy-green", "tp-tree-5-sandy-green", "tp-tree-3-sandy-green", "tp-tree-5-sandy-green", "tp-tree-3-sandy-green"],
  winter: ["tp-tree-5-green", "tp-tree-7-green", "tp-tree-11-green", "tp-tree-3-green", "tp-tree-7-green", "tp-tree-5-green"],
};
const BUSHES: Record<Season, string[]> = {
  summer: ["bp-bush-14-green", "bp-bush-2-green", "fp-bush-1-green", "bp-bush-4-green", "bp-bush-3-green", "fp-bush-1-warm-green", "bp-bush-7-green", "fp-bush-2-orange"],
  autumn: ["bp-bush-14-red", "bp-bush-2-red", "fp-bush-1-red", "bp-bush-4-red", "bp-bush-3-red", "fp-bush-1-warm-green", "bp-bush-7-red", "fp-bush-2-orange"],
  winter: ["bp-bush-14-green", "bp-bush-2-green", "bp-bush-1-green", "bp-bush-4-green", "bp-bush-3-green", "bp-bush-14-green", "bp-bush-7-green", "bp-bush-2-green"],
};
const SMALL: Record<Season, string[]> = {
  summer: ["fp-flower-11-pink", "fp-flower-11-yellow", "fp-flower-12-pink", "fp-flower-12-yellow", "fp-flower-3-blue", "fp-flower-3-pink", "fp-flower-4-blue", "fp-flower-4-pink"],
  autumn: ["fp-flower-11-yellow", "fp-flower-12-yellow", "fp-flower-11-pink", "fp-flower-3-red", "fp-flower-12-pink", "fp-flower-3-red"],
  winter: ["fp-flower-11-pink", "fp-flower-12-yellow", "fp-flower-3-blue", "fp-flower-4-blue"],
};
const MID: Record<Season, string[]> = {
  summer: ["fp-flower-1-blue", "fp-flower-1-yellow", "fp-flower-1-red", "fp-flower-1-colorful", "fp-flower-10-pink", "fp-flower-10-purple", "fp-flower-10-red"],
  autumn: ["fp-flower-1-yellow", "fp-flower-1-red", "fp-flower-10-red", "fp-flower-1-yellow", "fp-flower-10-red"],
  winter: [],
};
const NEAR: Record<Season, string[]> = {
  summer: ["fp-flower-5-blue", "fp-flower-5-pink", "fp-flower-6-pink", "fp-flower-6-blue", "fp-flower-7-purple", "fp-flower-8-yellow", "fp-flower-8-pink", "fp-flower-9-yellow", "fp-flower-9-purple"],
  autumn: ["fp-flower-5-orange", "fp-flower-6-orange", "fp-flower-7-orange", "fp-flower-8-orange", "fp-flower-8-yellow", "fp-flower-9-orange", "fp-flower-9-red", "fp-flower-9-yellow"],
  winter: [],
};

// A quiet picnic in a flower meadow: a gingham blanket with a basket, a book,
// a cup of tea and a sleeping-ish cat, with hills and little trees behind.
// Original composition and palette. Summer is lush, autumn is golden, winter
// is a frosted meadow. Same engine as the willow scene.

interface Pal {
  sky: string[]; // top to horizon
  hillFar: string[];
  hillNear: string[];
  tree: string[]; // dark, light
  grass: string[]; // dark to light
  flower: string[]; // three colours
  blanket: [string, string, string]; // stripe, crossing, plain
  ink: string;
  rain: string[]; // [splash, -, streak, ...] used by the weather effects
}

const PALS: Record<Season, Pal> = {
  summer: {
    sky: ["#8fd0ee", "#a9dff0", "#c8ecee", "#f2f6dc"],
    hillFar: ["#8fc08a", "#6fa874"],
    hillNear: ["#5f9f58", "#4a8a4e"],
    tree: ["#2f6b34", "#68a94a"],
    grass: ["#2f6b34", "#46893f", "#68a94a", "#8fc85c", "#b9e07a"],
    flower: ["#ffffff", "#ff9ec0", "#ffd45e"],
    blanket: ["#d94f5c", "#eb8a93", "#fff1dc"],
    ink: "#2a3a2a",
    rain: ["#e8f6ff", "#bfe0f0", "#6f9fbf", "#4f7fa0", "#3a5f80"],
  },
  autumn: {
    sky: ["#e8a77a", "#f0bf8c", "#f6d6a0", "#fbe9c0"],
    hillFar: ["#c99a62", "#a87a4a"],
    hillNear: ["#a8782f", "#8c6226"],
    tree: ["#b05a22", "#e89a3a"],
    grass: ["#6a4a1f", "#8f6a2a", "#b98d3a", "#d9b055", "#efd283"],
    flower: ["#f08a3c", "#d9532a", "#f6c55a"],
    blanket: ["#c8602a", "#e0955a", "#f6e3c0"],
    ink: "#3a2a1a",
    rain: ["#fbe9c0", "#e8c8a0", "#8a8aa8", "#6a6a88", "#505070"],
  },
  winter: {
    sky: ["#aab7e0", "#c3cdea", "#dbe2f3", "#f0f3fb"],
    hillFar: ["#c7d3ea", "#aebcdb"],
    hillNear: ["#dfe7f6", "#c9d6ee"],
    tree: ["#8fa3c8", "#ebf1fc"],
    grass: ["#9db0d4", "#bccaea", "#d6e1f6", "#ebf1fc", "#ffffff"],
    flower: ["#ffffff", "#d6e2f7", "#b5c8ea"],
    blanket: ["#4f78b8", "#8fabd8", "#f0f4ff"],
    ink: "#2a3050",
    rain: ["#e8f6ff", "#bfe0f0", "#6f9fbf", "#4f7fa0", "#3a5f80"],
  },
};

const rgbs = (a: readonly string[]) => a.map(hexToRgb);

// The cat, 14 x 12 art pixels. o body, l belly, d dark, p nose. Eyes are drawn
// separately so it can blink.
const CAT = [
  ".do...od......",
  ".ooooooo......",
  ".ooooooo......",
  ".oooppoo......",
  ".ooooooo.oooo.",
  ".oooooooooooo.",
  "oooooooooooooo",
  "ooollllooooood",
  "ooollllooooodd",
  ".ooooooooooodd",
  ".oooooooooo.dd",
  ".dd..dd...dddd",
];
const CAT_COL: Record<string, string> = { o: "#e8913a", l: "#f6c987", d: "#a85a22", p: "#f2a0a8" };
const EYE = "#2a1a14";

export function createMeadow(W: number, H: number, initial: Season, atlas: Atlas | null = null): PixelSceneInstance {
  const u = H / 135;
  const sc = Math.max(1, Math.round(u)); // whole-number scale for small sprites
  const hz = Math.round(H * 0.4);
  const tw = W * (W / H > 1.45 ? 0.72 : 1);
  const cx = Math.round(tw * 0.3); // blanket centre
  const cy = Math.round(H * 0.8);
  const catX = Math.round(cx + 10 * u);
  const catY = Math.round(cy + 3 * u - 12 * sc);
  const cupX = Math.round(cx + 2 * u);
  const cupY = Math.round(cy - 3 * u);

  const build = (S: Season): Layer => {
    const P = PALS[S];
    const SKY = rgbs(P.sky);
    const GRA = rgbs(P.grass);
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const c = canvas.getContext("2d")!;
    const img = c.createImageData(W, H);
    const D = img.data;
    const sunX = Math.round(W * 0.8);
    const sunY = Math.round(H * 0.13);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const vx = x / W - 0.5;
        const vy = y / H - 0.5;
        const vg = vx * vx * 1.1 + vy * vy * 0.7;
        let rgb: [number, number, number];
        if (y < hz) {
          const d2 = (x - sunX) ** 2 + (y - sunY) ** 2;
          const glow = Math.exp(-d2 / (60 * u * u * 3));
          const v = (y / hz) * (SKY.length - 1) + glow * 1.8 - vg * 0.8;
          rgb = SKY[pick(SKY.length, v, x, y)];
        } else {
          const depth = (y - hz) / (H - hz);
          const s = 1 + depth * 2.2; // tufts get bigger toward the viewer
          const n = noise2(x / (5 * u * s), y / (3 * u * s));
          // patches of sunlight falling through the leaves, brighter than the grass round them
          const sun = noise2(x / (15 * u), y / (9 * u) + 9) > 0.63 && depth > 0.08 ? 1 : 0;
          const v = 1.2 + n * 2.2 + Math.pow(1 - depth, 3) * 1.5 - vg * 1.2 + sun;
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

    // sun
    disc(c, sunX, sunY, Math.round(6 * u), "#fff6c8", hz);

    // two rows of hills, with a few small round trees on the far ones
    for (let x = 0; x < W; x++) {
      const far = Math.round(hz - u * (4 + 3 * Math.sin(x / (20 * u) + 1) + 2 * Math.sin(x / (7 * u) + 2)));
      rect(c, x, far, 1, hz - far, P.hillFar[0]);
      rect(c, x, far, 1, 1, P.hillFar[1]);
      const near = Math.round(hz - u * (1.5 + 2 * Math.sin(x / (14 * u) + 4)));
      rect(c, x, near, 1, hz - near, P.hillNear[0]);
      rect(c, x, near, 1, 1, P.hillNear[1]);
    }
    const rand = mulberry32(0x3ead0);
    const farAt = (x: number) => Math.round(hz - u * (4 + 3 * Math.sin(x / (20 * u) + 1) + 2 * Math.sin(x / (7 * u) + 2)));
    const trees = atlas ? TREES[S] : [];
    for (let i = 0; i < 9; i++) {
      const x = Math.round(W * (0.05 + 0.1 * i + rand() * 0.04));
      const far = farAt(x);
      const r = Math.round(u * (4 + rand() * 4));
      const sp = atlas && trees.length ? atlas.get(trees[i % trees.length], LOOK[S]) : null;
      if (sp && sp.width < W * 0.3) stand(c, sp, x, far + 3);
      else if (!atlas) {
        disc(c, x + 1, far - r + 2, r, P.tree[1]);
        disc(c, x, far - r + 2, r, P.tree[0]);
      }
    }

    // flowers: bigger and denser toward the viewer
    const bx0 = cx - 34 * u;
    const bx1 = cx + 40 * u;
    for (let y = hz + 2; y < H - 1; y++) {
      const depth = (y - hz) / (H - hz);
      const thr = 0.985 - depth * 0.02;
      for (let x = 1; x < W - 1; x++) {
        if (hash(x * 1.7, y * 2.3) < thr) continue;
        if (y > cy - 14 * u && y < cy + 14 * u && x > bx0 && x < bx1) continue;
        const col = P.flower[Math.floor(hash(x, y) * 3) % 3];
        if (depth < 0.35) {
          rect(c, x, y, 1, 1, col);
        } else if (depth < 0.7) {
          rect(c, x, y, 2, 2, col);
        } else {
          rect(c, x - 1, y, 3, 1, col);
          rect(c, x, y - 1, 1, 3, col);
          rect(c, x, y, 1, 1, P.flower[2]);
        }
      }
    }

    // sprite flowers, bushes and framing trees, drawn back to front
    if (atlas) {
      const sr = mulberry32(0x5ca77); // same seed every season, so things stay put when the season changes
      const items: { y: number; cv: HTMLCanvasElement; x: number }[] = [];
      const winter = S === "winter";
      const clear = (x: number, y: number, w: number) =>
        !(y > cy - 20 * u && y < cy + 17 * u && x > bx0 - w / 2 && x < bx1 + w / 2);
      const add = (keys: string[], n: number, d0: number, d1: number, edge = 0) => {
        if (!keys.length) return;
        for (let i = 0; i < n; i++) {
          const dx = sr();
          const dd = sr();
          const pick2 = sr();
          const depth = d0 + dd * (d1 - d0);
          const y = Math.round(hz + 4 + depth * (H - hz - 6));
          // edge > 0 pushes things towards the left and right sides of the picture
          const x = Math.round(edge ? (dx < 0.5 ? dx * 2 * W * edge : W - (dx - 0.5) * 2 * W * edge) : dx * W);
          const cv = atlas.get(keys[Math.floor(pick2 * keys.length)], LOOK[S]);
          if (!cv || cv.width > W * 0.34 || !clear(x, y, cv.width)) continue;
          items.push({ y, cv, x });
        }
      };
      const area = (W * H) / 61200; // 1 at 340 x 180
      const k = winter ? 0.55 : 1;
      add(BUSHES[S], 5, 0.02, 0.25);
      add(SMALL[S], Math.round(48 * area * k), 0.22, 0.75);
      add(MID[S], Math.round(18 * area * k), 0.42, 0.9);
      add(NEAR[S], Math.round(9 * area), 0.72, 1);
      add(BUSHES[S], 4, 0.6, 0.98, 0.2); // big bushes framing the bottom corners
      items.sort((a, b) => a.y - b.y).forEach((it) => stand(c, it.cv, it.x, it.y));
    }

    // the blanket: gingham, with a soft shadow under it
    const half = 30 * u;
    const top = Math.round(cy - 10 * u);
    const bottom = Math.round(cy + 10 * u);
    const cell = Math.max(2, Math.round(3 * u));
    for (let y = top; y <= bottom; y++) {
      const t = (y - top) / (bottom - top);
      const xl = Math.round(cx - half + (1 - t) * 8 * u);
      for (let x = xl; x < xl + half * 2; x++) {
        const a = Math.floor((x - xl) / cell) & 1;
        const b = Math.floor((y - top) / cell) & 1;
        rect(c, x, y, 1, 1, a && b ? P.blanket[0] : a || b ? P.blanket[1] : P.blanket[2]);
      }
      rect(c, xl + half * 2, y, 1, 1, P.grass[0]);
    }
    for (let x = cx - half; x < cx + half * 2; x++) rect(c, x, bottom + 1, 1, 1, P.grass[0]);

    // basket
    const bw = 12 * sc;
    const bh = 7 * sc;
    const bx = Math.round(cx - 24 * u);
    const by = Math.round(cy - 9 * u);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) rect(c, bx + x, by + y, 1, 1, (x + y) % 2 ? "#8a5a34" : "#b98350");
    }
    for (let k = 0; k < bw; k++) {
      const arc = Math.round(Math.sin((k / (bw - 1)) * Math.PI) * 4 * sc);
      rect(c, bx + k, by - arc, 1, 1, "#8a5a34");
    }
    rect(c, bx + 2 * sc, by - 1, 1, 1, P.flower[1]);
    rect(c, bx + 5 * sc, by - 2, 1, 1, P.flower[0]);
    rect(c, bx + 8 * sc, by - 1, 1, 1, P.flower[2]);

    // an open book
    const kx = Math.round(cx - 10 * u);
    const ky = Math.round(cy - 3 * u);
    rect(c, kx - 1, ky - 1, 10 * sc + 2, 5 * sc + 2, "#b84a5a");
    rect(c, kx, ky, 5 * sc, 5 * sc, "#fff8ea");
    rect(c, kx + 5 * sc, ky, 5 * sc, 5 * sc, "#f3ead6");
    rect(c, kx + 5 * sc - 1, ky, 1, 5 * sc, "#c9b99a");
    for (let k = 1; k < 4; k++) {
      rect(c, kx + 1, ky + k * sc + 1, 3 * sc, 1, "#c9b99a");
      rect(c, kx + 5 * sc + 2, ky + k * sc + 1, 3 * sc, 1, "#c9b99a");
    }

    // a cup of tea on a saucer
    rect(c, cupX - 1, cupY + 3 * sc, 6 * sc, 1, "#e6d8bc");
    rect(c, cupX, cupY, 4 * sc, 3 * sc, "#fff1dc");
    rect(c, cupX, cupY, 4 * sc, 1, "#c9a27a");
    rect(c, cupX + 4 * sc, cupY + 1, 1, sc + 1, "#fff1dc");

    // the cat (eyes are added each frame)
    CAT.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        const ch = row[rx];
        if (ch !== ".") rect(c, catX + rx * sc, catY + ry * sc, sc, sc, CAT_COL[ch]);
      }
    });

    return { canvas, data: c.getImageData(0, 0, W, H) };
  };

  const dissolve = createDissolver(W, H, initial, build);

  // moving parts
  const rand = mulberry32(0x9aa11);
  const clouds = Array.from({ length: 4 }, (_, i) => ({
    y: Math.round(H * (0.07 + i * 0.07 + rand() * 0.02)),
    w: Math.round(u * (22 + rand() * 22)),
    sp: 1 + rand() * 1.5,
    x0: rand() * W,
  }));
  const stems = Array.from({ length: 26 }, () => {
    let x = Math.round(rand() * W);
    if (Math.abs(x - cx) < 36 * u) x = (x + Math.round(80 * u)) % W;
    return { x, y: Math.round(H * (0.86 + rand() * 0.12)), h: Math.round(u * (5 + rand() * 5)), ph: rand() * 6.28, c: Math.floor(rand() * 3) };
  });
  const bees = Array.from({ length: 3 }, (_, i) => ({ ph: i * 2.1, x: W * (0.3 + 0.18 * i), y: H * (0.58 + 0.06 * i) }));
  const bits = Array.from({ length: 30 }, () => ({ x: rand() * W, y: rand() * H, s: rand(), ph: rand() * 6.28 }));
  const glints = Array.from({ length: 24 }, () => ({ x: Math.floor(rand() * W), y: hz + 4 + Math.floor(rand() * (H - hz - 8)), ph: rand() * 6.28 }));

  const fx = createEffects(W, H, hz, () => hz); // no lake: fish and splashes stay out
  let weather: Weather = { rain: false };
  let heroes: readonly HeroSheet[] = [];
  // spots: the first lies back on the blanket; the others stand in the flowers
  const spots: Slot[] = [
    { x: Math.round(cx + 20 * u), y: Math.round(cy + 4 * u), pose: "lie" },
    { x: Math.round(W * 0.62), y: Math.round(H * 0.9), pose: "front" },
    { x: Math.round(W * 0.82), y: Math.round(H * 0.86), pose: "back" },
    { x: Math.round(W * 0.46), y: Math.round(H * 0.95), pose: "front" },
  ];

  const fxPal = (P: Pal): FxPal => ({
    far: P.hillFar,
    leaf: [P.ink, P.tree[0], P.tree[1], P.tree[1]],
    leafRim: P.flower[0],
    water: P.rain,
    speck: [P.flower[1], P.flower[2]],
  });

  return {
    W,
    H,
    setSeason: (s, instant) => dissolve.set(s, instant),
    setWeather(next) {
      weather = next;
    },
    setHeroes(sheets) {
      heroes = sheets;
    },
    draw(ctx, t) {
      const S = dissolve.paint(ctx, t);
      const P = PALS[S];

      // clouds, drifting
      clouds.forEach((cl) => {
        const x = Math.round(((cl.x0 + t * cl.sp) % (W + cl.w * 2)) - cl.w);
        const h = Math.max(2, Math.round(u * 2));
        rect(ctx, x, cl.y, cl.w, h, "#ffffff");
        rect(ctx, x + Math.round(cl.w * 0.2), cl.y - 1, Math.round(cl.w * 0.4), 1, "#ffffff");
        rect(ctx, x + 2, cl.y + h, cl.w - 4, 1, P.sky[2]);
      });

      // frost glints on a winter meadow
      if (S === "winter") {
        glints.forEach((g) => {
          if (Math.sin(t * 1.6 + g.ph) > 0.85) rect(ctx, g.x, g.y, 1, 1, "#ffffff");
        });
      }

      // swaying flowers in the foreground
      stems.forEach((s) => {
        const sway = Math.sin(t * 1.3 + s.ph) * 1.4;
        let hx = s.x;
        for (let k = 0; k <= s.h; k++) {
          hx = s.x + Math.round(sway * Math.pow(k / s.h, 2));
          rect(ctx, hx, s.y - k, 1, 1, P.grass[1]);
        }
        const col = P.flower[s.c];
        rect(ctx, hx - 1, s.y - s.h - 1, 3, 1, col);
        rect(ctx, hx, s.y - s.h - 2, 1, 3, col);
        rect(ctx, hx, s.y - s.h - 1, 1, 1, P.flower[2]);
      });

      // steam over the tea
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.7 + i / 3) % 1;
        const x = cupX + 2 * sc + Math.round(Math.sin(t * 2 + i * 2) * 1.5);
        rect(ctx, x, cupY - 2 - k * 7 * u, 1, 1, "#ffffff");
      }

      // the cat blinks and flicks its tail
      const blink = (t % 4.3) > 4.15;
      if (!blink) {
        rect(ctx, catX + 2 * sc, catY + 2 * sc, sc, sc, EYE);
        rect(ctx, catX + 6 * sc, catY + 2 * sc, sc, sc, EYE);
      }
      const flick = Math.round(Math.sin(t * 2.2) * 1.2);
      rect(ctx, catX + 14 * sc, catY + (9 + flick) * sc, sc, sc, CAT_COL.d);

      // you lie back on the blanket, dozing; anyone else here stands among the flowers
      placeHeroes(ctx, heroes, spots, t);

      // bees (not in winter)
      if (S !== "winter") {
        bees.forEach((b) => {
          const x = Math.round(b.x + Math.sin(t * 0.6 + b.ph) * W * 0.1 + Math.sin(t * 3 + b.ph) * 2);
          const y = Math.round(b.y + Math.cos(t * 0.7 + b.ph) * H * 0.05 + Math.sin(t * 5 + b.ph));
          rect(ctx, x, y, 1, 1, "#ffd45e");
          rect(ctx, x + 1, y, 1, 1, EYE);
          if (Math.floor(t * 20 + b.ph) % 2 === 0) rect(ctx, x, y - 1, 1, 1, "#ffffff");
        });
      }

      // petals, leaves or snow drifting by
      bits.forEach((b, i) => {
        if (S === "winter") {
          const y = ((b.y + t * (6 + b.s * 8)) % (H + 4)) - 2;
          rect(ctx, b.x + Math.sin(t * 0.7 + b.ph) * 3 * u, y, b.s > 0.85 ? 2 : 1, b.s > 0.85 ? 2 : 1, "#ffffff");
        } else {
          const speed = S === "autumn" ? 5 + b.s * 5 : 2 + b.s * 3;
          const y = ((b.y + t * speed) % (H + 6)) - 3;
          const x = (b.x + t * (S === "autumn" ? 2 : 4)) % W;
          const col = S === "autumn" ? P.tree[i % 2] : P.flower[1 + (i % 2)];
          rect(ctx, x + Math.sin(t * 0.9 + b.ph) * 4 * u, y, 2, 1, col);
        }
      });

      fx.front(ctx, t, S, fxPal(P), weather);
    },
  };
}
