// Loads the packed sprite atlas (trees, bushes and flowers by karsiori, CC0)
// and hands out small canvases, plus seasonal looks made from the same art:
//   "frost": a cool blue-white wash and a cap of snow on every top edge
//   "warm":  a gentle autumn orange wash
// Credits are in /public/scenes/CREDITS.txt.

export type Look = "none" | "frost" | "warm";

export interface Atlas {
  /** One sprite by key (see public/scenes/art.json), or null if it is missing. */
  get(key: string, look?: Look): HTMLCanvasElement | null;
}

function tintWash(src: HTMLCanvasElement, rgba: string): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = src.width;
  cv.height = src.height;
  const c = cv.getContext("2d")!;
  c.drawImage(src, 0, 0);
  c.globalCompositeOperation = "source-atop";
  c.fillStyle = rgba;
  c.fillRect(0, 0, cv.width, cv.height);
  return cv;
}

function frost(src: HTMLCanvasElement): HTMLCanvasElement {
  const cv = tintWash(src, "rgba(205, 222, 248, 0.46)");
  const c = cv.getContext("2d")!;
  const img = c.getImageData(0, 0, cv.width, cv.height);
  const d = img.data;
  const w = cv.width;
  const h = cv.height;
  const opaque = (x: number, y: number) => y >= 0 && y < h && d[(y * w + x) * 4 + 3] > 128;
  const set = (x: number, y: number, r: number, g: number, b: number) => {
    const o = (y * w + x) * 4;
    d[o] = r;
    d[o + 1] = g;
    d[o + 2] = b;
  };
  const caps: [number, number][] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (opaque(x, y) && !opaque(x, y - 1)) caps.push([x, y]);
    }
  }
  for (const [x, y] of caps) {
    set(x, y, 246, 250, 255);
    // a second, softer layer of snow under it, broken up so it is not a flat stripe
    if (opaque(x, y + 1) && (x * 7 + y * 13) % 3 !== 0) set(x, y + 1, 214, 228, 247);
  }
  c.putImageData(img, 0, 0);
  return cv;
}

let pending: Promise<Atlas> | null = null;

export function loadAtlas(): Promise<Atlas> {
  if (pending) return pending;
  pending = (async () => {
    const [map, img] = await Promise.all([
      fetch("/scenes/art.json").then((r) => r.json() as Promise<Record<string, number[]>>),
      new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error("could not load the scene sprites"));
        i.src = "/scenes/art.png";
      }),
    ]);
    const cache = new Map<string, HTMLCanvasElement>();
    const atlas: Atlas = {
      get(key, look = "none") {
        const ck = `${key}|${look}`;
        const hit = cache.get(ck);
        if (hit) return hit;
        const r = map[key];
        if (!r) return null;
        let cv: HTMLCanvasElement;
        if (look === "none") {
          cv = document.createElement("canvas");
          cv.width = r[2];
          cv.height = r[3];
          cv.getContext("2d")!.drawImage(img, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
        } else {
          const base = atlas.get(key, "none")!;
          cv = look === "frost" ? frost(base) : tintWash(base, "rgba(232, 140, 44, 0.3)");
        }
        cache.set(ck, cv);
        return cv;
      },
    };
    return atlas;
  })();
  pending.catch(() => {
    pending = null; // try again next time
  });
  return pending;
}

/** Draws a sprite standing on (x, y), centred, at its own size. */
export function stand(c: CanvasRenderingContext2D, cv: HTMLCanvasElement, x: number, y: number) {
  c.drawImage(cv, Math.round(x - cv.width / 2), Math.round(y - cv.height));
}
