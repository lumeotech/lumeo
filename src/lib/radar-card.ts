/**
 * What the browser extension shows for one X account: the radar's call on the newest launch that lists it, in the same
 * words as the /radar page (its row and panel). Pure; the lookup is in src/app/api/radar/widget/.
 */
import { CALL_LABEL, type Call, type Checked, type Launch } from "./radar.ts";

export const SITE = "https://lumeo.technology";
export type Original = { label: string; logo: string | null };
export type WidgetCard =
  | { found: false; handle: string }
  | {
    found: true; handle: string; call: Call; label: string; reason: string; text: string; name: string; symbol: string; token: string; at: string;
    logo: string | null; original: Original | null; radarUrl: string; reportUrl: string | null;
  };

/** The picture of one launch as the extension may load it; the extension turns it into a data address, which X's page policy allows. */
export const logoUrl = (l: Launch | undefined) => (l?.logo ? `${SITE}/api/radar/widget/logo?t=${l.token}` : null);

// shortcut: originalOf and reasonOf repeat src/app/radar/page.tsx word for word; make the page import them once it is free to edit.
/** What a flagged launch copied: an earlier launch (by its ticker), a Hub brand (by name) or an X account. */
export function originalOf(l: Checked, twins: Map<string, Launch>): Original | null {
  const v = l.verdict;
  if (!v || (v.call !== "copycat" && v.call !== "lifted")) return null;
  const twin = v.twin ? twins.get(v.twin) : undefined;
  if (twin) return { label: `$${twin.symbol}`, logo: logoUrl(twin) };
  if (v.brand) return { label: v.brand.name, logo: null };
  if (v.handle) return { label: `@${v.handle}`, logo: null };
  return null;
}
/** The verdict in a few words, for one line. */
export function reasonOf(l: Checked, o: Original | null): string {
  const v = l.verdict!;
  if (v.call === "official") return v.handle ? `@${v.handle} posts this contract` : "Its site shows this contract";
  if (v.call === "lifted") return `Logo is ${o?.label ?? "an X account"}'s picture`;
  if (v.call === "copycat") return v.brand ? `Uses ${v.brand.name}'s name` : `Same logo as ${o?.label ?? "an earlier launch"}`;
  return v.text;
}

/** `launch`: the newest checked launch listing this account, or null when the radar has none: then it says so, nothing more. */
export function cardOf(handle: string, launch: Checked | null, twins: Map<string, Launch> = new Map()): WidgetCard {
  if (!launch?.verdict) return { found: false, handle };
  const v = launch.verdict, original = originalOf(launch, twins);
  return {
    found: true, handle, call: v.call, label: CALL_LABEL[v.call], reason: reasonOf(launch, original), text: v.text, name: launch.name, symbol: launch.symbol,
    token: launch.token, at: launch.at, logo: logoUrl(launch), original,
    radarUrl: `${SITE}/radar?t=${launch.token}`,
    // Like the page: a report is offered on flagged launches only.
    reportUrl: v.call === "copycat" || v.call === "lifted" ? `${SITE}/watch` : null,
  };
}

// ---- the logo the extension loads -----------------------------------------------------------------------------------

export const LOGO_MAX = 200_000;
/** A fetched picture: its content type and size in bytes. */
export type Fetched = { type: string | null; size: number };
/** Images a page can show without running anything: SVG is left out, since it may carry script. */
const SAFE = /^image\/(png|jpeg|jpg|gif|webp|avif)$/i;
export const usableLogo = (f: Fetched | null): f is { type: string; size: number } => !!f && !!f.type && SAFE.test(f.type.split(";")[0].trim()) && f.size > 0 && f.size <= LOGO_MAX;
/**
 * Which picture to serve: the resized one when it came back as a usable image, else the logo as the launch listed it
 * (the image proxy fails on some IPFS gateways), else none. Pure, so the choice is tested without the network.
 */
export const pickLogo = (resized: Fetched | null, original: Fetched | null): "resized" | "original" | null => (usableLogo(resized) ? "resized" : usableLogo(original) ? "original" : null);

// ---- what a flagged launch copied, as data (for the bot API) -------------------------------------------------------

/** A launch's own record, a Hub brand, or an X account: whatever the call names as the original. */
export type Origin = { kind: "launch" | "hub_brand" | "x_account"; token: string | null; name: string | null; ticker: string | null; x: string | null; site: string | null };
/** Same precedence as `originalOf` above (an earlier launch, then a Hub brand, then an X account); null for a call that names none. */
export function originOf(l: Checked, twins: Map<string, Launch>): Origin | null {
  const v = l.verdict;
  if (!v || (v.call !== "copycat" && v.call !== "lifted")) return null;
  if (v.twin) {
    const t = twins.get(v.twin);
    return { kind: "launch", token: v.twin, name: t?.name || null, ticker: t?.symbol || null, x: t?.x ?? null, site: t?.site ?? null };
  }
  if (v.brand) return { kind: "hub_brand", token: v.brand.token, name: v.brand.name, ticker: null, x: null, site: null };
  if (v.handle) return { kind: "x_account", token: null, name: null, ticker: null, x: v.handle, site: null };
  return null;
}
