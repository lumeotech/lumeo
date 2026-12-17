import { hexToRgb, luminance } from "./color.ts";

/**
 * Pixel share: holders lend their browser's GPU to draw what a server request has no time for (a few
 * milliseconds of CPU a request): scenes, wallpapers and logo intros the Telegram bot sends to groups. A job is drawn
 * by the site's own code in the holder's browser; every CHECK_EVERY-th image is drawn again by another holder and the
 * two small thumbnails must agree, or both lose the points.
 */
export type PixelKind = "scene" | "desktop" | "phone" | "banner" | "post" | "intro";
/** `slug`: the Hub brand of a library job, whose picture is kept for that brand (src/server/pixels/library.ts). */
/** `intro`: which logo intro a kind "intro" job makes, the chrome one (default) or Gather (lib/intro-gather.ts). */
export type PixelInput = { kind: PixelKind; scene: string; colors: string[]; name: string; logo: string | null; slug?: string; intro?: "chrome" | "gather" };
export type PixelJob = { id: string; kind: PixelKind; input: PixelInput; check: boolean };
export const PIXEL_SIZE: Record<PixelKind, [number, number]> = { scene: [1080, 1080], desktop: [3840, 2160], phone: [1290, 2796], banner: [1500, 500], post: [1600, 900], intro: [1920, 1080] };
export const PIXEL_LABEL: Record<PixelKind, string> = { scene: "Scene, square", desktop: "Desktop wallpaper", phone: "Phone wallpaper", banner: "X header", post: "Post image", intro: "Logo intro" };
export const CHECK_EVERY = 4;
/** $LUMEO a wallet holds to draw, the same minimum the hourly reward asks (team wallets draw without it). */
export const PIXEL_MIN = 3_000_000;
/** A job nobody finished in this long goes back in the queue; one waiting longer than JOB_TTL is given up. */
export const LEASE_SECONDS = 90;
export const JOB_TTL_MINUTES = 4;
/** 8 x 8 pixels, RGB: what two renders of one job are compared by. */
export const THUMB = 8;
export const MAX_OUTPUT = 24 * 1024 * 1024;

/** Two thumbnails (THUMB*THUMB*3 bytes each) agree when their average difference is small: GPUs round a little differently. */
export function thumbsAgree(a: Uint8Array, b: Uint8Array, most = 14): boolean {
  if (a.length !== THUMB * THUMB * 3 || b.length !== a.length) return false;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length <= most;
}

export const readThumb = (s: string | null): Uint8Array | null => {
  if (!s || !/^[A-Za-z0-9_-]{256}$/.test(s)) return null;
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return bin.length === THUMB * THUMB * 3 ? Uint8Array.from(bin, (c) => c.charCodeAt(0)) : null;
};
export const writeThumb = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** A brand's own colors in a new order for a library job: its own ground, its darkest or its lightest as the ground, the rest shuffled into accent and extra. */
export function vary(colors: string[], random = Math.random): string[] {
  const light = [...colors].sort((a, b) => luminance(hexToRgb(a)) - luminance(hexToRgb(b))), grounds = [...new Set([colors[0], light[0], light[light.length - 1]])];
  const ground = grounds[Math.floor(random() * grounds.length)], rest = colors.filter((c) => c !== ground);
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  return [ground, ...rest];
}
