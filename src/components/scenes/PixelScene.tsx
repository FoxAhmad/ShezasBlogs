"use client";

import { useEffect, useRef } from "react";
import { SKY } from "./palette";
import { createForestPond } from "./forestPond";
import type { HeroSheet } from "./hero";
import { createMeadow } from "./meadow";
import { createRiverSunset, type PixelSceneInstance } from "./riverSunset";
import type { Season } from "./seasons";
import { loadAtlas, type Atlas } from "./sprites";
import { createWillow } from "./willowSeasons";

const NO_HEROES: readonly HeroSheet[] = [];
const STILL_T = 3.2; // the moment drawn for visitors who prefer reduced motion

export type SceneName = "river-sunset" | "willow" | "meadow" | "forest";

// Colours shown for the instant before the first frame is drawn.
const FALLBACK: Record<SceneName, string> = {
  "river-sunset": `linear-gradient(to bottom, ${SKY[1]}, ${SKY[5]} 45%, ${SKY[9]} 58%, ${SKY[4]} 60%, ${SKY[2]})`,
  willow: "linear-gradient(to bottom, #123524, #235c3a 50%, #1d6485 52%, #143f66 78%, #1f5a30 80%)",
  forest: "linear-gradient(to bottom, #2b6a8f, #d8efd0 40%, #2c6a52 41%, #245a30 70%, #1f5f3d)",
  meadow: "linear-gradient(to bottom, #8fd0ee, #f2f6dc 40%, #6fa874 41%, #68a94a 70%, #46893f)",
};

// How many art pixels tall each scene is. The scenes that use the packed
// flower, bush and tree sprites run finer so those sprites stay small.
const ROWS: Record<SceneName, number> = { "river-sunset": 140, willow: 140, meadow: 180, forest: 180 };
const USES_SPRITES = (s: SceneName) => s === "meadow" || s === "forest";

function makeScene(scene: SceneName, W: number, H: number, season: Season, atlas: Atlas | null): PixelSceneInstance {
  if (scene === "willow") return createWillow(W, H, season);
  if (scene === "meadow") return createMeadow(W, H, season, atlas);
  if (scene === "forest") return createForestPond(W, H, season, atlas);
  return createRiverSunset(W, H);
}

// A decorative, animated pixel-art scene that fills its parent.
//
// - The canvas is drawn at a small size and scaled by a whole number of
//   *device* pixels, so every art pixel is the same size on screen at any zoom
//   or screen density.
// - It stops drawing when it is off-screen or the tab is hidden, and shows a
//   single still frame when the visitor prefers reduced motion.
export function PixelScene({
  scene = "river-sunset",
  season = "summer",
  rain = false,
  dim = 0,
  fps = 18,
  heroes = NO_HEROES,
}: {
  scene?: SceneName;
  season?: Season;
  rain?: boolean;
  dim?: number;
  fps?: number;
  heroes?: readonly HeroSheet[]; // you first, then anyone else in the scene
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const cvs = useRef<HTMLCanvasElement>(null);
  const inst = useRef<PixelSceneInstance | null>(null);
  const seasonRef = useRef<Season>(season);
  const rainRef = useRef(rain);
  const heroRef = useRef<readonly HeroSheet[]>(heroes);
  const reducedRef = useRef(false);

  useEffect(() => {
    const el = wrap.current;
    const canvas = cvs.current;
    const ctx = canvas?.getContext("2d");
    if (!el || !canvas || !ctx) return;

    let raf = 0;
    let dead = false;
    let atlas: Atlas | null = null;
    let ready = !USES_SPRITES(scene); // sprite scenes wait for their art
    let last = 0;
    let visible = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedRef.current = reduced.matches;

    const paint = (now: number) => {
      inst.current?.draw(ctx, reduced.matches ? STILL_T : now / 1000);
    };

    const build = () => {
      const dpr = window.devicePixelRatio || 1;
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      if (!vw || !vh || !ready) return;
      // whole device pixels per art pixel; about ROWS art pixels tall, 110 wide at least
      const ds = Math.max(2, Math.round(Math.min((vh * dpr) / ROWS[scene], (vw * dpr) / 110)));
      const W = Math.ceil((vw * dpr) / ds);
      const H = Math.ceil((vh * dpr) / ds);
      canvas.width = W;
      canvas.height = H;
      canvas.style.width = `${(W * ds) / dpr}px`;
      canvas.style.height = `${(H * ds) / dpr}px`;
      ctx.imageSmoothingEnabled = false;
      inst.current = makeScene(scene, W, H, seasonRef.current, atlas);
      inst.current.setWeather?.({ rain: rainRef.current });
      inst.current.setHeroes?.(heroRef.current);
      paint(performance.now());
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || !visible) return;
      if (reduced.matches) return; // a still frame is enough
      if (now - last < 1000 / fps) return;
      last = now;
      paint(now);
    };

    const ro = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(build, 120);
    });
    ro.observe(el);
    const io = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
    });
    io.observe(el);
    const onMotion = () => {
      reducedRef.current = reduced.matches;
      paint(performance.now());
    };
    reduced.addEventListener("change", onMotion);

    if (ready) {
      build();
    } else {
      // if the art cannot load, the scene still draws (without the sprites)
      loadAtlas()
        .catch(() => null)
        .then((a) => {
          if (dead) return;
          atlas = a;
          ready = true;
          build();
        });
    }
    raf = requestAnimationFrame(loop);

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      ro.disconnect();
      io.disconnect();
      reduced.removeEventListener("change", onMotion);
      inst.current = null;
    };
  }, [scene, fps]);

  // A new season dissolves in (or switches at once when motion is reduced).
  useEffect(() => {
    seasonRef.current = season;
    inst.current?.setSeason?.(season, reducedRef.current);
    if (reducedRef.current) inst.current?.draw(cvs.current!.getContext("2d")!, STILL_T);
  }, [season]);

  // Rain switches on and off at once (the scene repaints itself on the next frame).
  useEffect(() => {
    rainRef.current = rain;
    inst.current?.setWeather?.({ rain });
    if (reducedRef.current) inst.current?.draw(cvs.current!.getContext("2d")!, STILL_T);
  }, [rain]);

  // Characters arrive in (or leave) the scene.
  useEffect(() => {
    heroRef.current = heroes;
    inst.current?.setHeroes?.(heroes);
    if (reducedRef.current) inst.current?.draw(cvs.current!.getContext("2d")!, STILL_T);
  }, [heroes]);

  return (
    <div
      ref={wrap}
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: FALLBACK[scene],
      }}
    >
      <canvas ref={cvs} style={{ display: "block", imageRendering: "pixelated" }} />
      {dim > 0 && (
        <div style={{ position: "absolute", inset: 0, background: `rgba(14, 12, 30, ${dim})` }} />
      )}
    </div>
  );
}
