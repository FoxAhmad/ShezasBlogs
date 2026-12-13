"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { isSeason, SEASONS, type Season } from "./seasons";

// Client-only, so it never slows the first paint of a page.
const PixelScene = dynamic(() => import("./PixelScene").then((m) => m.PixelScene), { ssr: false });

const KEY = "scene-season";
const RAIN_KEY = "scene-rain";
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
const read = () => readKey(KEY);
const readRain = () => readKey(RAIN_KEY);
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
  listeners.forEach((f) => f());
}

const ICON: Record<Season, string> = { summer: "☀️", autumn: "🍂", winter: "❄️" };

// The seasonal willow as the page background, with a small season switch.
// The start season comes from the calendar; a visitor's pick is remembered.
export function PagePixel({
  defaultSeason,
  scene = "willow",
}: {
  defaultSeason: Season;
  scene?: "willow" | "meadow" | "forest";
}) {
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const season = isSeason(stored) ? stored : defaultSeason;
  // Rain is a visitor's choice and starts off; winter has snow instead.
  const rainStored = useSyncExternalStore(subscribe, readRain, () => null) === "1";
  const rain = rainStored && season !== "winter";

  return (
    <>
      <div className="page-bg" aria-hidden="true">
        <PixelScene scene={scene} season={season} rain={rain} dim={0.3} fps={14} />
      </div>
      <div
        role="group"
        aria-label="Background season"
        style={{
          position: "fixed",
          left: 12,
          bottom: 12,
          zIndex: 30,
          display: "flex",
          gap: 4,
          padding: 4,
          borderRadius: 10,
          background: "rgba(20, 16, 40, 0.6)",
          border: "2px solid rgba(255, 255, 255, 0.28)",
        }}
      >
        {SEASONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => write(KEY, s)}
            aria-pressed={season === s}
            aria-label={`${s} background`}
            title={s}
            style={{
              width: 30,
              height: 30,
              fontSize: 16,
              lineHeight: 1,
              cursor: "pointer",
              borderRadius: 7,
              border: "none",
              background: season === s ? "rgba(255, 255, 255, 0.28)" : "transparent",
            }}
          >
            {ICON[s]}
          </button>
        ))}
        {season !== "winter" && (
          <button
            type="button"
            onClick={() => write(RAIN_KEY, rain ? "0" : "1")}
            aria-pressed={rain}
            aria-label="Rain"
            title="rain"
            style={{
              width: 30,
              height: 30,
              fontSize: 16,
              lineHeight: 1,
              cursor: "pointer",
              borderRadius: 7,
              border: "none",
              background: rain ? "rgba(255, 255, 255, 0.28)" : "transparent",
            }}
          >
            🌧️
          </button>
        )}
      </div>
    </>
  );
}
