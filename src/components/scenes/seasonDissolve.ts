import { BAYER } from "./palette";
import type { Season } from "./seasons";

// Keeps one painted still layer per season and dissolves between them through
// a Bayer dither, so every colour on screen stays inside the palette.

export interface Layer {
  canvas: HTMLCanvasElement;
  data: ImageData;
}

const DURATION = 1.8; // seconds

export function createDissolver(W: number, H: number, initial: Season, build: (s: Season) => Layer) {
  const layers: Partial<Record<Season, Layer>> = {};
  const get = (s: Season) => (layers[s] ??= build(s));
  let cur: Season = initial;
  let trans: { from: Season; to: Season; t0: number | null } | null = null;
  get(cur);

  const mix = document.createElement("canvas");
  mix.width = W;
  mix.height = H;
  const mixCtx = mix.getContext("2d")!;
  const mixImg = mixCtx.createImageData(W, H);

  return {
    get,
    set(next: Season, instant?: boolean) {
      const target = trans ? trans.to : cur;
      if (next === target) return;
      get(next);
      if (instant) {
        cur = next;
        trans = null;
      } else {
        trans = { from: trans ? trans.to : cur, to: next, t0: null };
      }
    },
    // Draws the base picture and returns the season whose palette the moving
    // parts should use right now.
    paint(ctx: CanvasRenderingContext2D, t: number): Season {
      if (!trans) {
        ctx.drawImage(get(cur).canvas, 0, 0);
        return cur;
      }
      if (trans.t0 === null) trans.t0 = t;
      const p = Math.min(1, (t - trans.t0) / DURATION);
      if (p >= 1) {
        cur = trans.to;
        trans = null;
        ctx.drawImage(get(cur).canvas, 0, 0);
        return cur;
      }
      const A = get(trans.from).data.data;
      const B = get(trans.to).data.data;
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
      return p < 0.5 ? trans.from : trans.to;
    },
  };
}
