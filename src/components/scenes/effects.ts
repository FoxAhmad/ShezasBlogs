import { BAYER, hash, noise2, pick, rect } from "./palette";
import type { Season } from "./seasons";

// Weather and wildlife drawn over a scene: birds, butterflies, a jumping fish,
// rain with splashes, and the northern lights in winter.
//
// Written from scratch for this site (no third-party code). Every colour comes
// from the active season's palette, except the aurora's own small ramp.

export interface FxPal {
  far: string[];
  leaf: string[];
  leafRim: string;
  water: string[];
  speck: [string, string];
}

export interface Weather {
  rain: boolean;
}

const AURORA = ["#2a6b6b", "#3fa58a", "#7fe0a8", "#d2ffe0"];

export function createEffects(W: number, H: number, hz: number, bankTop: (x: number) => number) {
  const u = H / 135;

  // ---- rain ----
  const drops = Array.from({ length: Math.max(30, Math.round(W * 0.55)) }, (_, i) => {
    const x = hash(i, 1) * W;
    return {
      x,
      y0: hash(i, 2) * H,
      speed: (60 + hash(i, 3) * 40) * u,
      land: hz + (H - hz) * (0.12 + 0.8 * hash(i, 5)),
    };
  });
  // A faint dithered darkening for rainy weather, painted once per colour.
  const gloomCache = new Map<string, HTMLCanvasElement>();
  const gloom = (col: string) => {
    let g = gloomCache.get(col);
    if (!g) {
      g = document.createElement("canvas");
      g.width = W;
      g.height = H;
      const c = g.getContext("2d")!;
      c.fillStyle = col;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (BAYER[y & 7][x & 7] < 0.08) c.fillRect(x, y, 1, 1);
        }
      }
      gloomCache.set(col, g);
    }
    return g;
  };

  const ring = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, col: string) => {
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      rect(ctx, cx + Math.cos(ang) * r * 1.6, cy + Math.sin(ang) * r * 0.6, 1, 1, col);
    }
  };

  return {
    // fish jump from the water behind the swing, so draw before the foreground
    back(ctx: CanvasRenderingContext2D, t: number, S: Season, P: FxPal) {
      if (S === "winter") return;
      const period = 6;
      const slot = Math.floor(t / period);
      const p = (t % period) / period;
      const x = Math.round(W * (0.35 + 0.5 * hash(slot, 7)));
      const top = bankTop(x);
      if (top - hz < 8 * u) return;
      const y = Math.round(hz + (top - hz) * (0.35 + 0.5 * hash(slot, 8)));
      const dir = hash(slot, 9) > 0.5 ? 1 : -1;
      if (p < 0.2) {
        const s = p / 0.2;
        const fx = Math.round(x + (s - 0.5) * 8 * u * dir);
        const fy = Math.round(y - Math.sin(s * Math.PI) * 6 * u);
        rect(ctx, fx - dir, fy, 1, 1, P.water[1]);
        rect(ctx, fx, fy, 1, 1, P.leafRim);
        rect(ctx, fx + dir, fy, 1, 1, P.water[0]);
        rect(ctx, fx - 2 * dir, fy - 1, 1, 1, P.water[1]); // tail
        rect(ctx, fx - 2 * dir, fy + 1, 1, 1, P.water[1]);
      } else if (p < 0.55) {
        const r = ((p - 0.2) / 0.35) * 5 * u;
        ring(ctx, x + 4 * u * dir, y, r, P.water[0]);
      }
    },

    front(ctx: CanvasRenderingContext2D, t: number, S: Season, P: FxPal, weather: Weather) {
      const raining = weather.rain && S !== "winter";

      // northern lights: a ribbon of dithered dots in the winter sky
      if (S === "winter") {
        const reach = Math.round(H * 0.34);
        for (let x = 0; x < W; x++) {
          const centre = H * 0.13 + Math.sin(x / (18 * u) + t * 0.4) * 6 * u + Math.sin(x / (7 * u) - t * 0.7) * 2 * u;
          const strength = noise2(x / (14 * u), t * 0.25);
          const h = 14 * u;
          for (let k = 0; k < h; k++) {
            const y = Math.round(centre + k - h * 0.25);
            if (y < 0 || y > reach) continue;
            // brightest at the lower edge, fading upward
            const inten = Math.pow(k / h, 1.4) * (1 - k / h) * 3.2 * strength;
            if (BAYER[y & 7][x & 7] < inten * 0.8) {
              rect(ctx, x, y, 1, 1, AURORA[pick(AURORA.length, inten * 3.2, x, y)]);
            }
          }
        }
      }

      // birds in the daytime sky
      if (S !== "winter" && !raining) {
        for (let i = 0; i < 3; i++) {
          const bx = Math.round(((t * 9 + i * 80) % (W + 30)) - 15);
          const by = Math.round(hz * (0.3 + i * 0.12) + Math.sin(t * 2 + i) * 1.5);
          const up = Math.sin(t * 9 + i * 2) > 0;
          const pts = up
            ? [[-2, -1], [-1, 0], [0, 0], [1, 0], [2, -1]]
            : [[-2, 1], [-1, 0], [0, 0], [1, 0], [2, 1]];
          pts.forEach((q) => rect(ctx, bx + q[0], by + q[1], 1, 1, P.leaf[0]));
        }
      }

      // butterflies on summer days
      if (S === "summer" && !raining) {
        for (let i = 0; i < 4; i++) {
          const ph = i * 1.9;
          const x = Math.round(W * (0.4 + 0.12 * i) + Math.sin(t * 0.35 + ph) * W * 0.1 + Math.sin(t * 0.9 + ph * 2) * 3 * u);
          const y = Math.round(H * (0.62 + 0.04 * (i % 2)) + Math.cos(t * 0.5 + ph) * H * 0.05 + Math.sin(t * 1.3 + ph) * 2 * u);
          const wing = P.speck[i % 2];
          if (Math.floor(t * 6 + ph) % 2 === 0) {
            rect(ctx, x - 1, y - 1, 1, 1, wing);
            rect(ctx, x + 1, y - 1, 1, 1, wing);
            rect(ctx, x - 1, y, 1, 1, wing);
            rect(ctx, x + 1, y, 1, 1, wing);
          } else {
            rect(ctx, x, y - 1, 1, 1, wing);
          }
          rect(ctx, x, y, 1, 1, P.leaf[0]);
        }
      }

      // rain: slanted streaks, splashes where they land, a faint grey-out
      if (raining) {
        ctx.drawImage(gloom(P.leaf[0]), 0, 0);
        const streak = P.water[2];
        drops.forEach((d) => {
          const cycle = d.land + 6 * u;
          const pos = (t * d.speed + d.y0) % cycle;
          if (pos < d.land) {
            const x = Math.round(d.x + pos * 0.22);
            rect(ctx, x, pos, 1, 3, streak);
          } else if (d.land < bankTop(Math.round(d.x))) {
            const r = ((pos - d.land) / (6 * u)) * 2.5;
            ring(ctx, Math.round(d.x + d.land * 0.22), Math.round(d.land), r, P.water[0]);
          }
        });
      }
    },
  };
}
