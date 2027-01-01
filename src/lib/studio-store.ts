import { isHex } from "./color.ts";
import { formatById, type FormatId } from "./formats.ts";
import type { FontKey, LogoInk, OwnRules } from "./kit.ts";
import { BG_STYLES, type BgStyle } from "./layout.ts";
import { cleanOwnRules } from "./own-rules.ts";
import { parseShader } from "./shader-scene.ts";
import { countedChain } from "./token-link.ts";

/**
 * What the studio remembers in the browser: a list of brand kits (logo, colors, typefaces) and the working document
 * (sentence, format, background style). Also the two ways state leaves the browser by the person's own choice: a kit
 * file (JSON, logo included) and a share link (no logo: only colors, typefaces, sentence and format).
 */

export type StoredLogo = { src: string; aspect: number; name: string; ink?: LogoInk };
/**
 * `rules`: the team's own rules (update 40), `scene`: the kit's own scene, and `chain`: the chain of the contract address
 * the kit was read from (robinhood, base, bsc, solana or other). Each is left out when there is none.
 */
export type StoredKit = { id: string; name: string; colors: string[]; useExtra: boolean; logo: StoredLogo; display: FontKey; body: FontKey; rules?: OwnRules; scene?: string; chain?: string };
export type Doc = { text: string; formatId: FormatId; style: BgStyle };
export type Store = { kits: StoredKit[]; activeId: string; doc: Doc };

const FONTS: FontKey[] = ["display", "text", "mono"];
const isFont = (v: unknown): v is FontKey => FONTS.includes(v as FontKey);
/** How many kits the library keeps (one per client for an agency). The size guard in kit-library.ts also applies. */
export const MAX_KITS = 40;
export const newId = () => `kit_${Math.random().toString(36).slice(2, 10)}`;

/** A logo is a small data: URL (SVG or PNG) or a path under the site's own /public. Anything else is refused. */
export function validLogo(v: unknown): v is StoredLogo {
  const l = v as StoredLogo;
  return !!l && typeof l.src === "string" && l.src.length < 1_500_000 && (/^data:image\/(svg\+xml|png);base64,/.test(l.src) || /^\/[\w./-]+\.(svg|png)$/.test(l.src))
    && typeof l.aspect === "number" && l.aspect > 0.05 && l.aspect < 20 && typeof l.name === "string";
}

/** The logo's colors from storage or a file, or undefined when they are missing or malformed (the studio reads them again). */
const cleanInk = (v: unknown): LogoInk | undefined =>
  Array.isArray(v) && v.length <= 5 && v.every((c) => isHex(c?.hex) && typeof c.share === "number" && c.share > 0 && c.share <= 1) ? v.map((c) => ({ hex: c.hex.toUpperCase(), share: c.share })) : undefined;

/** Checks and normalises a kit from storage or from an imported file. Returns null when it cannot be trusted. */
export function cleanKit(v: unknown, fallbackLogo: StoredLogo): StoredKit | null {
  const k = v as Partial<StoredKit>;
  if (!k || typeof k !== "object") return null;
  if (!Array.isArray(k.colors) || k.colors.length < 3 || k.colors.length > 4 || !k.colors.every(isHex)) return null;
  const rules = cleanOwnRules(k.rules), ink = cleanInk(k.logo?.ink);
  return {
    id: typeof k.id === "string" && /^[\w-]{1,40}$/.test(k.id) ? k.id : newId(),
    name: typeof k.name === "string" && k.name.trim() ? k.name.trim().slice(0, 40) : "Untitled kit",
    colors: [...k.colors.map((c) => c.toUpperCase()), ...(k.colors.length === 3 ? ["#7B3FE4"] : [])],
    useExtra: k.useExtra === true,
    logo: validLogo(k.logo) ? { src: k.logo.src, aspect: k.logo.aspect, name: k.logo.name.slice(0, 80), ...(ink ? { ink } : {}) } : fallbackLogo,
    display: isFont(k.display) ? k.display : "display",
    body: isFont(k.body) ? k.body : "text",
    ...(rules ? { rules } : {}),
    ...(typeof k.scene === "string" && parseShader(k.scene) ? { scene: k.scene } : {}),
    ...(typeof k.chain === "string" && k.chain ? { chain: countedChain(k.chain) } : {}),
  };
}

export function cleanDoc(v: unknown, fallback: Doc): Doc {
  const d = (v ?? {}) as Partial<Doc>;
  return {
    text: typeof d.text === "string" ? d.text.slice(0, 160) : fallback.text,
    formatId: typeof d.formatId === "string" && formatById(d.formatId) ? d.formatId : fallback.formatId,
    style: BG_STYLES.includes(d.style as BgStyle) ? (d.style as BgStyle) : fallback.style,
  };
}

/** Reads the store, moving a version-1 single kit into the list. Never throws. */
export function readStore(raw: string | null, legacy: string | null, defaults: { kit: StoredKit; doc: Doc }): Store {
  try {
    if (raw) {
      const s = JSON.parse(raw) as Partial<Store>;
      const kits = (Array.isArray(s.kits) ? s.kits : []).map((k) => cleanKit(k, defaults.kit.logo)).filter((k): k is StoredKit => !!k).slice(0, MAX_KITS);
      if (kits.length) return { kits, activeId: kits.some((k) => k.id === s.activeId) ? (s.activeId as string) : kits[0].id, doc: cleanDoc(s.doc, defaults.doc) };
    }
    if (legacy) {
      const o = JSON.parse(legacy) as Record<string, unknown>;
      const kit = cleanKit({ ...o, id: "kit_first", name: "My brand" }, defaults.kit.logo);
      if (kit) return { kits: [kit], activeId: kit.id, doc: cleanDoc(o, defaults.doc) };
    }
  } catch { /* fall through to defaults */ }
  return { kits: [defaults.kit], activeId: defaults.kit.id, doc: defaults.doc };
}

/** An open Studio takes the kits an account just wrote. The sample kit is never in an account, so it stays, and the open post keeps its kit. */
export function takeKits(open: Store, written: Store, sampleId: string): Store {
  const sample = written.kits.some((k) => k.id === sampleId) || written.kits.length >= MAX_KITS ? undefined : open.kits.find((k) => k.id === sampleId);
  const kits = sample ? [sample, ...written.kits] : written.kits;
  return { kits, activeId: kits.some((k) => k.id === open.activeId) ? open.activeId : written.activeId, doc: open.doc };
}

/** The library with this ready-made kit active: the copy already there when it is unchanged, else a new one. Full library: unchanged. */
export function openStarter(s: Store, k: Pick<StoredKit, "name" | "colors" | "logo" | "display" | "body">): Store {
  const have = s.kits.find((x) => x.name === k.name && x.logo.src === k.logo.src && x.display === k.display && x.body === k.body && !x.rules && !x.scene && x.useExtra && x.colors.join() === k.colors.join());
  if (have) return { ...s, activeId: have.id };
  if (s.kits.length >= MAX_KITS) return s;
  const kit: StoredKit = { id: newId(), name: k.name, colors: [...k.colors], useExtra: true, logo: { ...k.logo }, display: k.display, body: k.body };
  return { ...s, kits: [...s.kits, kit], activeId: kit.id };
}

/** A kit as a file the person can keep or hand to a teammate. */
export const kitFile = (k: StoredKit) => JSON.stringify({ lumeoKit: 1, name: k.name, colors: k.colors, useExtra: k.useExtra, logo: k.logo, display: k.display, body: k.body, ...(k.rules ? { rules: k.rules } : {}), ...(k.scene ? { scene: k.scene } : {}), ...(k.chain ? { chain: k.chain } : {}) }, null, 2);

export function parseKitFile(text: string, fallbackLogo: StoredLogo): StoredKit | null {
  try {
    const o = JSON.parse(text) as Record<string, unknown>;
    if (o.lumeoKit !== 1) return null;
    return cleanKit({ ...o, id: newId() }, fallbackLogo);
  } catch {
    return null;
  }
}

/* ---------- share link ---------- */

export type Shared = { colors: string[]; useExtra: boolean; display: FontKey; body: FontKey; text: string; formatId: FormatId; style: BgStyle; seed: number };

const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));

/** The fragment of a share link. It never contains the logo. */
export function encodeShare(s: Shared) {
  return b64url(JSON.stringify({ v: 1, c: s.colors.slice(0, 4), x: s.useExtra ? 1 : 0, d: s.display, b: s.body, t: s.text, f: s.formatId, s: s.style, n: s.seed }));
}

export function decodeShare(fragment: string): Shared | null {
  try {
    const o = JSON.parse(unb64url(fragment)) as Record<string, unknown>;
    if (o.v !== 1 || !Array.isArray(o.c) || o.c.length < 3 || o.c.length > 4 || !o.c.every(isHex)) return null;
    if (!isFont(o.d) || !isFont(o.b) || typeof o.t !== "string" || typeof o.f !== "string" || !formatById(o.f)) return null;
    return {
      colors: (o.c as string[]).map((c) => c.toUpperCase()), useExtra: o.x === 1, display: o.d, body: o.b, text: o.t.slice(0, 160), formatId: o.f as FormatId,
      style: BG_STYLES.includes(o.s as BgStyle) ? (o.s as BgStyle) : "glow", seed: typeof o.n === "number" && o.n > 0 && o.n < 1e6 ? Math.floor(o.n) : 1,
    };
  } catch {
    return null;
  }
}
