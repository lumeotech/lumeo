/**
 * /ar: the kit's logo as a glossy object in the room, seen through the phone's camera. What can be worked out without a
 * camera lives here: the link a desktop hands to a phone, the finishes, how a turned phone moves the logo, and which clip
 * format the browser records. The camera picture never leaves the device; nothing here sends anything anywhere.
 */

export const FINISHES = ["chrome", "liquid", "holo"] as const;
export type Finish = (typeof FINISHES)[number];

/** How big the logo may be, as a multiple of where it starts. */
export const SIZE = { min: 0.35, max: 2.5 } as const;
export const clampSize = (s: number) => Math.min(SIZE.max, Math.max(SIZE.min, Number.isFinite(s) ? s : 1));
/** Turned from -1 (its right side towards you) to 1 (its left); it never shows its back, where a letter would read mirrored. */
export const clampTurn = (t: number) => Math.min(1, Math.max(-1, Number.isFinite(t) ? t : 0));

/** The longest clip, in seconds. */
export const CLIP_SECONDS = 10;
/** The logo's height in the room at size 1, in metres: about a mug. */
export const ROOM_METRES = 0.2;
/** Bytes the logo may take in the phone link, so the QR code stays easy to scan from a screen. */
export const PHONE_LOGO_BYTES = [800, 1000];

/** The page for a phone: a ready-made or own kit by its id when the phone has it too, or the whole kit packed after the #. */
export function arLink(origin: string, look: Finish, kit: { id: string } | { packed: string }): string {
  return "id" in kit ? `${origin}/ar?look=${look}&kit=${encodeURIComponent(kit.id)}` : `${origin}/ar?look=${look}#${kit.packed}`;
}

/** What an /ar address asks for. Anything unknown falls back to chrome and the page's own kit. */
export function readArLink(search: string, hash: string): { look: Finish; kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), look = q.get("look") as Finish, packed = hash.replace(/^#/, "");
  return { look: FINISHES.includes(look) ? look : "chrome", kit: q.get("kit") || null, packed: packed.length > 1 ? packed : null };
}

export type Tilt = { alpha: number; beta: number; gamma: number };
const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/**
 * Where the floating logo goes when the phone turns from `from` to `now`: it stays put in the room, so on the screen it
 * slides the other way, and it turns a little to show its side. `angle`: the screen's orientation (0, 90, -90 or 180).
 * shortcut: compass and tilt only (no position, no gyro fusion), good for a phone held upright; WebXR does the real thing on Android.
 */
export function drift(from: Tilt, now: Tilt, angle: number, pxPerDegree: number): { x: number; y: number; turn: number } {
  const yaw = wrap(now.alpha - from.alpha);
  const pitch = angle === 90 ? -(now.gamma - from.gamma) : angle === -90 || angle === 270 ? now.gamma - from.gamma : angle === 180 ? -(now.beta - from.beta) : now.beta - from.beta;
  return { x: yaw * pxPerDegree, y: pitch * pxPerDegree, turn: clampTurn(-yaw / 45) };
}

/** A slow sway on top of the person's own turn, so a still logo still catches the light. None for reduced motion. */
export const swayAt = (seconds: number, turn: number, calm: boolean) => clampTurn(turn + (calm ? 0 : 0.28 * Math.sin(seconds * 0.8)));

/** The first clip format this browser records: MP4 where it can (Safari, recent Chrome), else WebM. */
export function clipType(supported: (type: string) => boolean): { type: string; ext: "mp4" | "webm" } | null {
  const type = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(supported);
  return type ? { type, ext: type.startsWith("video/mp4") ? "mp4" : "webm" } : null;
}
