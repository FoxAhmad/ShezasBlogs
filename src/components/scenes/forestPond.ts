import { createEffects, type FxPal, type Weather } from "./effects";
import { BAYER, disc, hexToRgb, mulberry32, noise2, pick, rect } from "./palette";
import type { PixelSceneInstance } from "./riverSunset";
import { createDissolver, type Layer } from "./seasonDissolve";
import type { Season } from "./seasons";

// A still forest pond ringed by pines. Summer is green with lily pads and
// fireflies, autumn is amber with drifting leaves, and winter turns the same
// trees white and freezes the pond: the snow is the same picture recoloured
// (snow caps on every pine tier, ice on the water), not new art.
// Original composition and palettes.

interface Pal {
  sky: string[];
  pine: [string, string, string]; // shadow, body, lit
  snow: string; // colour of the cap on each pine tier ("" = none)
  far: [string, string]; // distant tree band
  ground: string[];
  water: string[]; // dark to light
  rim: string; // pond edge highlight
  pad: [string, string];
  part: string;
  ink: string;
}

const PALS: Record<Season, Pal> = {
  summer: {
    sky: ["#2b6a8f", "#4f9ab5", "#8fcbc6", "#d8efd0"],
    pine: ["#143f2e", "#1f5f3d", "#3f8a4c"],
    snow: "",
    far: ["#2c6a52", "#3c8465"],
    ground: ["#245a30", "#33793a", "#4f9a45", "#7ab957"],
    water: ["#12405a", "#1d6a80", "#3a98a0", "#8fd0c0"],
    rim: "#a8dc8a",
    pad: ["#3f9a48", "#7ad06a"],
    part: "#f6ee8a",
    ink: "#0e2a20",
  },
  autumn: {
    sky: ["#6a4a78", "#c27a6a", "#eea36a", "#fbd9a0"],
    pine: ["#2a3a24", "#4a5a2c", "#7a8a3a"],
    snow: "",
    far: ["#7a4a34", "#a86a3a"],
    ground: ["#5a3a1e", "#7e5426", "#a8782e", "#d09a44"],
    water: ["#2a2a50", "#4a4a78", "#8a7a98", "#e6a880"],
    rim: "#f0b860",
    pad: ["#a85a2a", "#e0903a"],
    part: "#e8832e",
    ink: "#2a1a18",
  },
  winter: {
    sky: ["#2a3566", "#5f6fa8", "#a3b3dc", "#e6edfa"],
    pine: ["#1f3a46", "#35606a", "#5a8f96"],
    snow: "#f4f8ff",
    far: ["#6a7fa8", "#8fa3c8"],
    ground: ["#9aaed4", "#b8c8e6", "#d4e0f4", "#f0f5fd"],
    water: ["#7aa0c8", "#a3c3e0", "#cfe3f2", "#f2f9ff"],
    rim: "#ffffff",
    pad: ["#cfe3f2", "#ffffff"],
    part: "#ffffff",
    ink: "#1a2440",
  },
};

const rgbs = (a: readonly string[]) => a.map(hexToRgb);

export function createForestPond(W: number, H: number, initial: Season): PixelSceneInstance {
  const u = H / 135;
  const hz = Math.round(H * 0.4);
  // keep the pond clear of the left edge on wide screens, where the gate/page card sits
  const px = Math.round(W * 0.5);
  const py = Math.round(H * 0.87);
  const rx = Math.round(Math.min(W * 0.42, 130 * u));
  const ry = Math.round(H * 0.095);

  const inPond = (x: number, y: number) => ((x - px) / rx) ** 2 + ((y - py) / ry) ** 2;

  const pine = (c: CanvasRenderingContext2D, P: Pal, x: number, baseY: number, h: number, w: number) => {
    const n = Math.max(4, Math.round(h / (9 * u)));
    for (let r = 0; r < h; r++) {
      const t = r / h;
      const tier = Math.floor(t * n);
      const local = (t * n) % 1;
      const half = Math.round((w / 2) * ((tier + 0.3 + local * 0.7) / n));
      const y = Math.round(baseY - h + r);
      for (let dx = -half; dx <= half; dx++) {
        const edge = Math.abs(dx) === half;
        let col = dx < -half * 0.2 ? P.pine[2] : dx > half * 0.35 ? P.pine[0] : P.pine[1];
        if (edge) col = P.pine[0];
        // snow sits on the upper part of each tier
        if (P.snow && local < 0.42 && !edge && Math.abs(dx) < half * 0.92) col = P.snow;
        rect(c, x + dx, y, 1, 1, col);
      }
    }
    rect(c, x - 1, baseY, 3, Math.max(2, Math.round(3 * u)), P.ink);
  };

  const build = (S: Season): Layer => {
    const P = PALS[S];
    const SKY = rgbs(P.sky);
    const GR = rgbs(P.ground);
    const WA = rgbs(P.water);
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
        const vg = vx * vx * 1.2 + vy * vy * 0.6;
        let rgb: [number, number, number];
        const e = inPond(x, y);
        if (y < hz) {
          rgb = SKY[pick(SKY.length, (y / hz) * (SKY.length - 1) - vg * 0.7, x, y)];
        } else if (e < 1) {
          // water: darker in the middle, bright rim, vertical sky reflection bands
          const depth = 1 - e;
          let v = 0.6 + depth * 1.4 + (y > py ? 0.5 : 0) - vg * 0.8;
          if (S === "winter") v = 2 + noise2(x / (9 * u), y / (2 * u)) * 2 - e * 1.2;
          else v += noise2(x / (6 * u), y / (1.5 * u)) * 1.2;
          rgb = WA[pick(WA.length, v, x, y)];
        } else {
          const n = noise2(x / (6 * u), y / (4 * u));
          const v = 1 + n * 2 + Math.pow(1 - (y - hz) / (H - hz), 2) - vg * 1.6;
          rgb = GR[pick(GR.length, v, x, y)];
        }
        const o = (y * W + x) * 4;
        D[o] = rgb[0];
        D[o + 1] = rgb[1];
        D[o + 2] = rgb[2];
        D[o + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);

    // far tree band: a ragged ridge of tiny pines
    const rand = mulberry32(0xf0e57);
    for (let x = 0; x < W; x += 2) {
      const h = Math.round(u * (6 + rand() * 7));
      for (let r = 0; r < h; r++) {
        const half = Math.round((r / h) * 2.5);
        for (let dx = -half; dx <= half; dx++) {
          const snowy = P.snow && r < h * 0.4;
          rect(c, x + dx, hz - h + r + 2, 1, 1, snowy ? P.snow : dx < 0 ? P.far[1] : P.far[0]);
        }
      }
    }
    rect(c, 0, hz + 2, W, 1, P.far[0]);

    // pond rim: a ring of light on the near edge, shadow on the far edge
    for (let a = 0; a < 720; a++) {
      const ang = (a / 720) * Math.PI * 2;
      const x = Math.round(px + Math.cos(ang) * rx);
      const y = Math.round(py + Math.sin(ang) * ry);
      if (Math.sin(ang) > 0) rect(c, x, y + 1, 1, 1, P.rim);
      else rect(c, x, y - 1, 1, 1, P.ink);
    }

    // pond details: lily pads in warm seasons, cracks in the ice
    if (S === "winter") {
      const r2 = mulberry32(0xc7ac);
      for (let k = 0; k < 7; k++) {
        let x = px + (r2() - 0.5) * rx * 1.4;
        let y = py + (r2() - 0.5) * ry * 1.2;
        for (let s = 0; s < 14; s++) {
          x += (r2() - 0.3) * 4 * u;
          y += (r2() - 0.5) * 2 * u;
          if (inPond(x, y) < 0.9) rect(c, Math.round(x), Math.round(y), 1, 1, P.water[0]);
        }
      }
    } else {
      const r2 = mulberry32(0x11ba);
      for (let k = 0; k < 9; k++) {
        const x = Math.round(px + (r2() - 0.5) * rx * 1.5);
        const y = Math.round(py + (r2() - 0.5) * ry * 1.4);
        if (inPond(x, y) > 0.75) continue;
        const w = Math.round(u * (3 + r2() * 2));
        rect(c, x - w, y, w * 2, Math.max(1, Math.round(u)), P.pad[0]);
        rect(c, x - w + 1, y, w, 1, P.pad[1]);
        if (k % 3 === 0) rect(c, x, y - 1, 1, 1, "#ffd0e0");
      }
    }

    // trees: a back pair, then big pines framing both sides, then a few near the water
    const trees: [number, number, number, number][] = [
      [0.1, 0.5, 52, 22],
      [0.9, 0.52, 56, 24],
      [0.3, 0.46, 40, 16],
      [0.72, 0.46, 42, 17],
      [0.04, 0.88, 92, 40],
      [0.96, 0.9, 98, 42],
      [0.18, 0.7, 68, 28],
      [0.84, 0.72, 70, 29],
    ];
    trees.forEach(([fx, fy, h, w]) => pine(c, P, Math.round(W * fx), Math.round(H * fy), Math.round(h * u), Math.round(w * u)));

    // reflections: faint dark columns where the near pines would mirror
    if (S !== "winter") {
      for (let x = px - rx; x < px + rx; x++) {
        for (let y = py - ry; y < py + ry; y++) {
          if (inPond(x, y) < 0.9 && noise2(x / (3 * u), y / (0.8 * u)) > 0.78 && BAYER[y & 7][x & 7] < 0.5) {
            rect(c, x, y, 1, 1, P.water[0]);
          }
        }
      }
    }

    return { canvas, data: c.getImageData(0, 0, W, H) };
  };

  const dissolve = createDissolver(W, H, initial, build);

  const rand = mulberry32(0x5eed1);
  const flies = Array.from({ length: 12 }, () => ({ x: rand() * W, y: H * (0.45 + rand() * 0.45), ph: rand() * 6.28, sp: 0.3 + rand() * 0.5 }));
  const bits = Array.from({ length: 70 }, () => ({ x: rand() * W, y: rand() * H, s: rand(), ph: rand() * 6.28 }));
  const rings = Array.from({ length: 4 }, (_, i) => ({ ph: i * 1.7, x: px + (rand() - 0.5) * rx, y: py + (rand() - 0.5) * ry * 0.8 }));
  const wisps = Array.from({ length: 6 }, (_, i) => ({ y: py - ry * 0.4 + i * 3 * u, sp: 1 + rand() * 1.5, x0: rand() * W, w: 20 * u + rand() * 20 * u }));

  const fx = createEffects(W, H, hz, () => H);
  let weather: Weather = { rain: false };

  const fxPal = (P: Pal): FxPal => ({
    far: P.far,
    leaf: [P.pine[0], P.pine[0], P.pine[1], P.pine[2]],
    leafRim: P.rim,
    water: [P.water[3], P.water[2], P.water[3], P.water[1]],
    speck: [P.part, P.rim],
  });

  return {
    W,
    H,
    setSeason: (s, instant) => dissolve.set(s, instant),
    setWeather(next) {
      weather = next;
    },
    draw(ctx, t) {
      const S = dissolve.paint(ctx, t);
      const P = PALS[S];

      // mist hanging low over the water
      wisps.forEach((m) => {
        const x = Math.round(((m.x0 + t * m.sp) % (W + m.w * 2)) - m.w);
        for (let k = 0; k < m.w; k += 2) {
          if (inPond(x + k, m.y) < 1) rect(ctx, x + k, Math.round(m.y), 1, 1, P.water[3]);
        }
      });

      // ripples on open water; ice glints when frozen
      if (S === "winter") {
        rings.forEach((r) => {
          if (Math.sin(t * 1.4 + r.ph) > 0.9) rect(ctx, Math.round(r.x), Math.round(r.y), 1, 1, "#ffffff");
        });
      } else {
        rings.forEach((r) => {
          const k = ((t * 0.35 + r.ph) % 3) / 3;
          const rad = k * 7 * u;
          const col = P.water[3];
          for (let a = 0; a < 10; a++) {
            const ang = (a / 10) * Math.PI * 2;
            const x = Math.round(r.x + Math.cos(ang) * rad * 1.7);
            const y = Math.round(r.y + Math.sin(ang) * rad * 0.55);
            if (k < 0.85 && inPond(x, y) < 0.95) rect(ctx, x, y, 1, 1, col);
          }
        });
      }

      // fireflies by the water (summer and autumn dusk)
      if (S !== "winter") {
        flies.forEach((f) => {
          const x = Math.round(f.x + Math.sin(t * f.sp + f.ph) * 10 * u);
          const y = Math.round(f.y + Math.cos(t * f.sp * 1.3 + f.ph) * 4 * u);
          const on = Math.sin(t * 2.4 + f.ph * 3) > -0.2;
          if (on) {
            rect(ctx, x, y, 1, 1, P.part);
            if (Math.sin(t * 2.4 + f.ph * 3) > 0.7) disc(ctx, x, y, 1, P.part);
          }
        });
      }

      // leaves, snow
      bits.forEach((b, i) => {
        if (S === "winter") {
          const y = ((b.y + t * (7 + b.s * 9)) % (H + 4)) - 2;
          const x = b.x + Math.sin(t * 0.6 + b.ph) * 3 * u;
          const big = b.s > 0.82;
          rect(ctx, x, y, big ? 2 : 1, big ? 2 : 1, "#ffffff");
        } else if (S === "autumn") {
          const y = ((b.y + t * (6 + b.s * 5)) % (H + 6)) - 3;
          const x = (b.x + t * 3 + Math.sin(t + b.ph) * 4 * u) % W;
          rect(ctx, x, y, 2, 1, i % 2 ? PALS.autumn.part : PALS.autumn.rim);
        }
      });

      fx.front(ctx, t, S, fxPal(P), weather);
    },
  };
}
