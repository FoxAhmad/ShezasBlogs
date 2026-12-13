"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { SEASONS, seasonForDate, type Season } from "@/components/scenes/seasons";

const PixelScene = dynamic(() => import("@/components/scenes/PixelScene").then((m) => m.PixelScene), { ssr: false });

export type PortalScene = "willow" | "meadow" | "forest";

const TITLE: Record<PortalScene, string> = {
  willow: "Willow Lake",
  meadow: "Flower Meadow",
  forest: "Forest Pond",
};
const ICON: Record<Season, string> = { summer: "☀️", autumn: "🍂", winter: "❄️" };

const chip: React.CSSProperties = {
  background: "rgba(20, 16, 40, 0.62)",
  border: "2px solid rgba(255, 255, 255, 0.3)",
  borderRadius: 10,
  color: "#fff",
  font: "inherit",
};

// The pixel-art scene you step into from a stone portal on the trail:
// full screen, with the season switch, rain, and a way back to the trail.
export function ScenePortal({
  scene,
  onClose,
  heroes,
  others = 0,
}: {
  scene: PortalScene;
  onClose: () => void;
  heroes?: readonly CanvasImageSource[]; // walking sheets of everyone here, you first
  others?: number; // how many other people are in the scene
}) {
  const [season, setSeason] = useState<Season>(() => seasonForDate());
  const [rain, setRain] = useState(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [onClose]);

  const btn = (on: boolean): React.CSSProperties => ({
    width: 32,
    height: 32,
    fontSize: 17,
    lineHeight: 1,
    cursor: "pointer",
    borderRadius: 7,
    border: "none",
    background: on ? "rgba(255, 255, 255, 0.3)" : "transparent",
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={TITLE[scene]}
      style={{ position: "fixed", inset: 0, zIndex: 80, background: "#10141c", animation: "scenein 0.5s ease-out" }}
    >
      <style>{"@keyframes scenein{from{opacity:0}to{opacity:1}}"}</style>
      <div style={{ position: "absolute", inset: 0 }}>
        <PixelScene scene={scene} season={season} rain={rain && season !== "winter"} fps={18} heroes={heroes} />
      </div>

      <div style={{ ...chip, position: "absolute", top: 14, left: 14, padding: "6px 12px", fontSize: 15 }}>
        {TITLE[scene]}
        {others > 0 && <span style={{ opacity: 0.8 }}>{` · ${others} other${others > 1 ? "s" : ""} here`}</span>}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Back to the trail"
        style={{ ...chip, position: "absolute", top: 14, right: 14, padding: "6px 12px", fontSize: 15, cursor: "pointer" }}
      >
        ✕ Back to the trail
      </button>

      <div
        role="group"
        aria-label="Scene season"
        style={{ ...chip, position: "absolute", left: 14, bottom: 14, display: "flex", gap: 4, padding: 4 }}
      >
        {SEASONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSeason(s)}
            aria-pressed={season === s}
            aria-label={`${s} scene`}
            title={s}
            style={btn(season === s)}
          >
            {ICON[s]}
          </button>
        ))}
        {season !== "winter" && (
          <button
            type="button"
            onClick={() => setRain((r) => !r)}
            aria-pressed={rain}
            aria-label="Rain"
            title="rain"
            style={btn(rain)}
          >
            🌧️
          </button>
        )}
      </div>
    </div>
  );
}
