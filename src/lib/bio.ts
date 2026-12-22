import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { contrast, isHex } from "./color.ts";
import { cleanWords, from64, to64, unpackLogo, type Pixels } from "./game/link.ts";
import type { FontKey } from "./kit.ts";

/**
 * /link: a link-in-bio page drawn from a brand kit. The whole page travels after the # (browsers never send that part to
 * a server), the way /play carries a game: words, links and kit colors as deflated JSON, the logo as /play's small picture.
 * A link can come from anyone, so every address is checked again when it is opened, not only when it is typed.
 */
export const LAYOUTS = ["stack", "card", "poster"] as const;
export type Layout = (typeof LAYOUTS)[number];
export const LAYOUT_LABEL: Record<Layout, string> = { stack: "Stack", card: "Card", poster: "Poster" };
export const PATTERNS = ["none", "tile", "giant"] as const;
export type Pattern = (typeof PATTERNS)[number];
export const PATTERN_LABEL: Record<Pattern, string> = { none: "None", tile: "Logo tile", giant: "Giant logo" };

export type Kind = "x" | "telegram" | "discord" | "github" | "docs" | "site";
export type BioLink = { label: string; url: string };
/** colors: ground, accent, text. */
export type Bio = { name: string; bio: string; colors: [string, string, string]; display: FontKey; body: FontKey; layout: Layout; pattern: Pattern; qr: boolean; links: BioLink[] };
export type SharedBio = { bio: Bio; logo: Pixels };

export const LIMITS = { name: 40, bio: 140, label: 32, url: 300, links: 8 } as const;
/** A smaller logo budget than /play's, so the page's own address still fits a QR code people can scan. */
export const LOGO_BUDGET = [900, 1600] as const;
/** With a QR code on the page the logo shrinks further: every byte of the link is a module a phone has to read. */
export const QR_LOGO_BUDGET = [420, 700] as const;
const FONTS: FontKey[] = ["display", "text", "mono"], PREFIX = "b1.", MAX_LINK = 7000;

// Pages that sell or chart a coin. A Lumeo page is for owning and guarding a brand, so these never become a button on it.
const TRADE_HOSTS = ["dexscreener.com", "dextools.io", "pump.fun", "birdeye.so", "jup.ag", "uniswap.org", "raydium.io", "gmgn.ai", "photon-sol.tinyastro.io", "bullx.io", "axiom.trade", "coingecko.com", "coinmarketcap.com", "geckoterminal.com", "defined.fi", "sushi.com", "pancakeswap.finance", "1inch.io", "matcha.xyz"];
export const isTradeHost = (host: string) => TRADE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));

/**
 * A link as it may stand on a page, or "" when it can't: http or https only (so never javascript:, data: or file:), no
 * user name or password in it, a real host name, no trade or chart page. What a person types may leave out https://, and
 * an @handle becomes the X or Telegram address when that is the kind asked for.
 */
export function cleanLink(v: unknown, handle: "x" | "telegram" | null = null): string {
  let s = typeof v === "string" ? v.trim() : "";
  if (!s || s.length > LIMITS.url || /[\s\p{Cc}\p{Cf}\\<>"'`]/u.test(s)) return "";
  if (handle && /^@[\w]{1,32}$/.test(s)) s = handle === "x" ? `https://x.com/${s.slice(1)}` : `https://t.me/${s.slice(1)}`;
  const scheme = /^([a-z][a-z\d+.-]*):/i.exec(s);
  // "site.com:8080/x" reads like a scheme but is a host and port.
  if (scheme && !/^[\w.-]+:\d/.test(s) && !/^https?$/i.test(scheme[1])) return "";
  try {
    const u = new URL(scheme && !/^[\w.-]+:\d/.test(s) ? s : `https://${s}`);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || !/^[^.].*\.[a-z][a-z\d-]*$/i.test(u.hostname) || isTradeHost(u.hostname) || u.href.length > LIMITS.url) return "";
    return u.href;
  } catch { return ""; }
}

/** Why a typed link can't be used, in words for the person who typed it; "" when it can. */
export function linkProblem(v: string): string {
  const s = v.trim();
  if (!s || cleanLink(s, "x")) return "";
  if (/^[a-z][a-z\d+.-]*:/i.test(s) && !/^https?:/i.test(s) && !/^[\w.-]+:\d/.test(s)) return "Only web addresses (http or https) can go on the page.";
  try { if (isTradeHost(new URL(/^https?:/i.test(s) ? s : `https://${s}`).hostname)) return "Trade and chart pages are left off Lumeo pages."; } catch { /* falls through */ }
  return "This doesn't look like a web address yet.";
}

export function kindOf(url: string): Kind {
  let u: URL;
  try { u = new URL(url); } catch { return "site"; }
  const h = u.hostname.replace(/^www\./, "");
  if (h === "x.com" || h === "twitter.com") return "x";
  if (h === "t.me" || h === "telegram.me") return "telegram";
  if (h === "discord.gg" || h === "discord.com") return "discord";
  if (h === "github.com") return "github";
  if (/^docs?\./.test(h) || /^\/docs?(\/|$)/.test(u.pathname) || h.endsWith("gitbook.io")) return "docs";
  return "site";
}

/** The words on a button when none were typed. */
export function defaultLabel(url: string): string {
  const k = kindOf(url);
  if (k !== "site") return { x: "X", telegram: "Telegram", discord: "Discord", github: "GitHub", docs: "Docs" }[k];
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return "Website"; }
}

/** Text that reads on the ground, and a label color that reads on the accent: the kit's own when they pass, else black or white. */
export function inks([ground, accent, text]: readonly string[]): { ground: string; accent: string; text: string; onAccent: string } {
  const best = (on: string, ...tries: string[]) => tries.find((t) => contrast(t, on) >= 4.5) ?? (contrast("#000000", on) > contrast("#FFFFFF", on) ? "#000000" : "#FFFFFF");
  return { ground, accent, text: best(ground, text), onAccent: best(accent, ground, text) };
}

export function cleanBio(v: Partial<Record<keyof Bio, unknown>>): Bio | null {
  if (!Array.isArray(v.colors) || v.colors.length !== 3 || !v.colors.every(isHex)) return null;
  const font = (f: unknown, other: FontKey) => (FONTS.includes(f as FontKey) ? (f as FontKey) : other);
  const links = (Array.isArray(v.links) ? v.links : []).slice(0, LIMITS.links).flatMap((l: unknown) => {
    const { label, url } = (l ?? {}) as Record<string, unknown>, clean = cleanLink(url);
    return clean ? [{ label: cleanWords(label, LIMITS.label), url: clean }] : [];
  });
  return {
    name: cleanWords(v.name, LIMITS.name) || "This brand", bio: cleanWords(v.bio, LIMITS.bio),
    colors: v.colors.map((c: string) => c.toUpperCase()) as Bio["colors"], display: font(v.display, "display"), body: font(v.body, "text"),
    layout: LAYOUTS.includes(v.layout as Layout) ? (v.layout as Layout) : "stack", pattern: PATTERNS.includes(v.pattern as Pattern) ? (v.pattern as Pattern) : "none",
    qr: v.qr === true, links,
  };
}

export function encodeBio(b: Bio, logo: Uint8Array): string {
  const words = JSON.stringify([b.name, b.bio, b.colors.map((c) => c.slice(1)).join(""), FONTS.indexOf(b.display), FONTS.indexOf(b.body), LAYOUTS.indexOf(b.layout), PATTERNS.indexOf(b.pattern), b.qr ? 1 : 0, b.links.map((l) => [l.label === defaultLabel(l.url) ? "" : l.label, l.url])]);
  return `${PREFIX}${to64(deflateSync(strToU8(words), { level: 9 }))}.${to64(logo)}`;
}

/** A page from the part after the #, or null when anything about it is off. */
export function decodeBio(fragment: string): SharedBio | null {
  const s = fragment.replace(/^#/, "");
  if (s.length > MAX_LINK || !/^b1\.[\w-]+\.[\w-]+$/.test(s)) return null;
  try {
    const [, words, picture] = s.split("."), v: unknown = JSON.parse(strFromU8(inflateSync(from64(words), { out: new Uint8Array(8192) })));
    if (!Array.isArray(v) || typeof v[2] !== "string" || !/^([\dA-F]{6}){3}$/i.test(v[2]) || !Array.isArray(v[8])) return null;
    const bio = cleanBio({
      name: v[0], bio: v[1], colors: v[2].match(/.{6}/g)!.map((c) => `#${c}`), display: FONTS[v[3]], body: FONTS[v[4]], layout: LAYOUTS[v[5]], pattern: PATTERNS[v[6]], qr: v[7] === 1,
      links: v[8].map((l: unknown) => (Array.isArray(l) ? { label: l[0], url: l[1] } : null)),
    }), logo = unpackLogo(from64(picture));
    return bio && logo ? { bio, logo } : null;
  } catch { return null; }
}

export const bioLink = (origin: string, b: Bio, logo: Uint8Array) => `${origin}/link#${encodeBio(b, logo)}`;
