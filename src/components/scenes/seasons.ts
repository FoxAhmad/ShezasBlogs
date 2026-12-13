// Seasons for the willow scene. Kept free of any browser code so the server
// can use it too (to pick the starting season).

export type Season = "summer" | "autumn" | "winter";

export const SEASONS: readonly Season[] = ["summer", "autumn", "winter"];

export function isSeason(value: unknown): value is Season {
  return value === "summer" || value === "autumn" || value === "winter";
}

// By the calendar (northern hemisphere): Mar-Aug summer, Sep-Nov autumn, Dec-Feb winter.
export function seasonForDate(d: Date = new Date()): Season {
  const m = d.getMonth(); // 0 = January
  if (m >= 2 && m <= 7) return "summer";
  if (m >= 8 && m <= 10) return "autumn";
  return "winter";
}
