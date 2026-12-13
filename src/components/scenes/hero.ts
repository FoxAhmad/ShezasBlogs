// Poses for the visitor's own character inside the pixel scenes. The sheet is
// the same walking sheet the trail uses: 8 columns x 3 rows of 16x32 frames.
// Column 4 faces the viewer, column 0 faces away, row 1 is the standing pose.

export type HeroSheet = CanvasImageSource;

const FW = 16;
const FH = 32;

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
  ctx.fillStyle = "rgba(20, 18, 40, 0.28)";
  ctx.fillRect(Math.round(x - w / 2), Math.round(y), w, 2);
  ctx.fillRect(Math.round(x - w / 2 + 2), Math.round(y + 2), w - 4, 1);
}

/** Stands (or sits) with the feet on (x, y). */
export function standing(ctx: CanvasRenderingContext2D, sheet: HeroSheet, x: number, y: number, col = 4, row = 1) {
  ctx.drawImage(sheet, col * FW, row * FH, FW, FH, Math.round(x - FW / 2), Math.round(y - FH), FW, FH);
}

/** Stands on the ground with a little shadow underneath. */
export function standingOnGround(ctx: CanvasRenderingContext2D, sheet: HeroSheet, x: number, y: number, col = 4, row = 1) {
  shadow(ctx, x, y - 2, 12);
  standing(ctx, sheet, x, y, col, row);
}

/** Lies on their back, head to the left, centred on (x, y). The turn is a whole quarter, so no pixel is blurred. */
export function lying(ctx: CanvasRenderingContext2D, sheet: HeroSheet, x: number, y: number) {
  shadow(ctx, x, y + 6, 28);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(-Math.PI / 2);
  ctx.drawImage(sheet, 4 * FW, 1 * FH, FW, FH, -FW / 2, -FH / 2, FW, FH);
  ctx.restore();
}

export type Slot = { x: number; y: number; pose: "front" | "back" | "lie" };

/** Puts each character on its own spot (the first spot for the first character, and so on). Nearer ones draw on top. */
export function placeHeroes(ctx: CanvasRenderingContext2D, heroes: readonly HeroSheet[], slots: readonly Slot[], t: number) {
  const n = Math.min(heroes.length, slots.length);
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => slots[a].y - slots[b].y);
  for (const i of order) {
    const s = slots[i];
    if (s.pose === "lie") {
      lying(ctx, heroes[i], s.x, s.y);
      zzz(ctx, s.x - 14, s.y - 8, t);
    } else standingOnGround(ctx, heroes[i], s.x, s.y, s.pose === "back" ? 0 : 4, 1);
  }
}

/** Little floating Zs, drifting up from (x, y). */
export function zzz(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.35 + i / 3) % 1;
    const s = i === 2 ? 3 : 2;
    const zx = Math.round(x - 2 + p * 7 + i * 2);
    const zy = Math.round(y - p * 16);
    ctx.globalAlpha = Math.sin(p * Math.PI);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(zx, zy, s + 1, 1);
    ctx.fillRect(zx + s - 1, zy + 1, 1, 1);
    if (s === 3) ctx.fillRect(zx + 1, zy + 2, 1, 1);
    ctx.fillRect(zx, zy + s, s + 1, 1);
  }
  ctx.globalAlpha = 1;
}
