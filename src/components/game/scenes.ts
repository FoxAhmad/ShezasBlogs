// Where a player can be: outside in the town, or in one of the palace rooms.
// "home" is the Great Hall (the room you walk into from the castle door).
export type RoomId = "home" | "kitchen" | "living" | "bedroom" | "study" | "ballroom" | "gallery";
export type Scene = "out" | RoomId;

// Numbers sent over the network (0 = outside).
export const SCENE_ORDER: Scene[] = ["out", "home", "kitchen", "living", "bedroom", "study", "ballroom", "gallery"];
export const sceneCode = (s: Scene) => Math.max(0, SCENE_ORDER.indexOf(s));
export const sceneFromCode = (n: unknown): Scene =>
  typeof n === "number" && SCENE_ORDER[n] ? SCENE_ORDER[n] : "out";

// The pixel-art scenes you step into from the trail arches. Players who are in
// the same one see each other there. Number sent over the network (0 = not in one).
export const PORTAL_ORDER = ["willow", "meadow", "forest"] as const;
export type PortalId = (typeof PORTAL_ORDER)[number];
export const portalCode = (p: PortalId | null) => (p ? PORTAL_ORDER.indexOf(p) + 1 : 0);
export const portalFromCode = (n: unknown): number =>
  typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= PORTAL_ORDER.length ? n : 0;
