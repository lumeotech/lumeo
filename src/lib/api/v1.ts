import { isHex } from "../color.ts";
import { FORMATS, formatById, type Format } from "../formats.ts";
import { MAX_COLORS, type ColorRole, type FontKey, type Kit } from "../kit.ts";
import { BG_STYLES, planLayouts, type BgStyle, type Layout } from "../layout.ts";
import { parseAnnouncement, type Parsed } from "../parse.ts";
import { planPoster } from "../poster.ts";
import { STARTER_KITS } from "../starter-kits.ts";
import { layoutToSvg } from "../svg.ts";

const SITE_ORIGIN = "https://lumeo.technology";

/**
 * Lumeo API v1: the studio's layout engine over HTTP. Pure request handling (no framework), so it is tested directly
 * and the route only adds auth, rate limits and headers. Nothing is stored: the kit and the words live for the length
 * of one request.
 */

export const API_VERSION = "2026-12-01";
const ROLES: ColorRole[] = ["ground", "accent", "text", "extra"];
const FONTS: FontKey[] = ["display", "text", "mono"];
/** Logos travel inline (data URL) or by https link; inline ones are capped so one request stays small. */
const MAX_LOGO_CHARS = 200_000;

export type LayoutsRequest = {
  /** A ready-made kit id; fills colors, fonts and logo unless they are sent too. */
  kit?: string;
  /** A Robinhood Chain tx hash instead of text: its burn or mint becomes the sentence (the route resolves it). */
  tx?: string;
  /** With tx: print the proof line ("Checked on Robinhood Chain: lumeo.technology/p/…") on the visual. Default true. */
  proofLine?: boolean;
  /** With tx: draw the QR code that opens the proof page (/p/<tx>) on the visual. Default true. */
  proofQr?: boolean;
  /** Set by the route (not by clients): the proof line to print. */
  proofText?: string | null;
  /** Set by the route (not by clients): the proof URL to encode in the QR. */
  proofQrUrl?: string | null;
  text?: string;
  format: string;
  colors: string[];
  fonts?: { headline?: FontKey; body?: FontKey };
  logo?: { url: string; aspect?: number };
  style?: BgStyle;
  /** "poster": the kit's logo on a coin over a field of the accent, with the same six checks. Left out: the studio's layouts. */
  look?: "poster";
  seed?: number;
  include?: ("svg" | "plan")[];
};

export type LayoutsResponse = {
  version: string;
  format: { id: Format["id"]; name: string; width: number; height: number };
  parsed: Parsed | null;
  layouts: { id: string; variant: string; pass: boolean; checks: { name: string; pass: boolean; detail: string }[]; svg?: string; plan?: Layout }[];
};

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

function cleanLogo(v: unknown): { url: string; aspect: number } | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== "object") throw new ApiError("logo: an object like {\"url\": \"https://…/logo.svg\", \"aspect\": 1}");
  const { url, aspect } = v as { url?: unknown; aspect?: unknown };
  if (typeof url !== "string") throw new ApiError("logo.url: an https link or a data:image/svg+xml or data:image/png URL");
  const ok = /^https:\/\/[^\s"<>]+$/i.test(url) || /^data:image\/(svg\+xml|png);base64,[A-Za-z0-9+/=]+$/.test(url);
  if (!ok) throw new ApiError("logo.url: an https link or a base64 data:image/svg+xml or data:image/png URL");
  if (url.length > MAX_LOGO_CHARS) throw new ApiError(`logo.url: at most ${MAX_LOGO_CHARS} characters; link to a larger file instead`);
  const a = aspect === undefined ? 1 : Number(aspect);
  if (!Number.isFinite(a) || a < 0.2 || a > 5) throw new ApiError("logo.aspect: width ÷ height, between 0.2 and 5");
  return { url, aspect: a };
}

/**
 * "kit": the id of a ready-made kit fills in colors, fonts and logo (its mark on lumeo.technology). Fields sent
 * alongside it win, so a request can start from a kit and change one color.
 */
function withStarterKit(b: Record<string, unknown>): Record<string, unknown> {
  if (b.kit === undefined) return b;
  const s = STARTER_KITS.find((k) => k.id === b.kit);
  if (!s) throw new ApiError(`kit: one of ${STARTER_KITS.map((k) => k.id).join(", ")}`);
  return {
    ...b,
    colors: b.colors ?? s.colors,
    fonts: { headline: s.display, body: s.body, ...((b.fonts ?? {}) as object) },
    logo: b.logo ?? { url: `${SITE_ORIGIN}${s.logo.src}`, aspect: s.logo.aspect },
  };
}

/** Validates a request body. Throws ApiError with a message that says what to send instead. */
export function parseRequest(body: unknown): LayoutsRequest & { formatObj: Format; logoObj: { url: string; aspect: number } | null } {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError("body: a JSON object");
  const b = withStarterKit(body as Record<string, unknown>);
  const formatObj = formatById(String(b.format ?? ""));
  if (!formatObj) throw new ApiError(`format: one of ${FORMATS.map((f) => f.id).join(", ")}`);
  if (!Array.isArray(b.colors) || b.colors.length < 2 || b.colors.length > MAX_COLORS || !b.colors.every(isHex)) {
    throw new ApiError(`colors: 2 to ${MAX_COLORS} hex values in role order (ground, accent, text, extra), like ["#0E1B3D", "#3DDC97", "#F2F5FA"]`);
  }
  const fonts = (b.fonts ?? {}) as Record<string, unknown>;
  for (const k of ["headline", "body"]) if (fonts[k] !== undefined && !FONTS.includes(fonts[k] as FontKey)) throw new ApiError(`fonts.${k}: one of ${FONTS.join(", ")}`);
  const style = (b.style ?? "glow") as BgStyle;
  if (!BG_STYLES.includes(style)) throw new ApiError(`style: one of ${BG_STYLES.join(", ")}`);
  if (b.look !== undefined && b.look !== "poster") throw new ApiError('look: "poster", or leave it out');
  if (b.look && !formatObj.text) throw new ApiError(`look: the poster needs a format with text, not ${formatObj.id}`);
  if (b.look && b.tx !== undefined) throw new ApiError("look: the poster takes text, not tx (it has no place for the proof line and code)");
  const seed = b.seed === undefined ? 3 : Number(b.seed);
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) throw new ApiError("seed: a whole number from 0 to 4294967295");
  const include = (b.include ?? ["svg"]) as unknown;
  if (!Array.isArray(include) || !include.every((x) => x === "svg" || x === "plan")) throw new ApiError('include: a list of "svg" and/or "plan"');
  if (formatObj.text && typeof b.text !== "string") throw new ApiError("text: the announcement, one sentence");
  if (b.proofLine !== undefined && typeof b.proofLine !== "boolean") throw new ApiError("proofLine: true or false");
  if (b.proofQr !== undefined && typeof b.proofQr !== "boolean") throw new ApiError("proofQr: true or false");
  return {
    text: typeof b.text === "string" ? b.text : undefined,
    format: formatObj.id, formatObj,
    colors: (b.colors as string[]).map((c) => c.toUpperCase()),
    fonts: { headline: fonts.headline as FontKey | undefined, body: fonts.body as FontKey | undefined },
    logo: undefined, logoObj: cleanLogo(b.logo),
    style, look: b.look as "poster" | undefined, seed, include: include as ("svg" | "plan")[],
    proofLine: b.proofLine as boolean | undefined, proofText: null, proofQr: b.proofQr as boolean | undefined, proofQrUrl: null,
  };
}

/** Plans every layout for the request, best first, each with its six checks and (by default) a standalone SVG. */
export function planRequest(r: ReturnType<typeof parseRequest>): LayoutsResponse {
  let parsed: Parsed | null = null;
  if (r.formatObj.text) {
    try { parsed = parseAnnouncement(r.text ?? ""); } catch (e) { throw new ApiError((e as Error).message); }
  }
  const kit: Kit = {
    version: 1, name: "api", ticker: "",
    logo: { src: r.logoObj?.url ?? "", aspect: r.logoObj?.aspect ?? 1 },
    colors: r.colors.map((value, i) => ({ role: ROLES[i], value })),
    type: { display: r.fonts?.headline ?? "display", text: r.fonts?.body ?? "text" },
    rules: { logoClearSpace: 0.5, minTextContrast: 4.5 },
  };
  const seed = r.seed ?? 3, poster = r.look && parsed ? planPoster(kit, r.formatObj, parsed, seed) : null;
  const layouts = (r.look ? (poster ? [poster] : []) : planLayouts(kit, r.formatObj, parsed, seed, { proof: r.proofText ?? null, qr: r.proofQrUrl ?? null })).sort((a, b) => Number(b.pass) - Number(a.pass));
  return {
    version: API_VERSION,
    format: { id: r.formatObj.id, name: r.formatObj.name, width: r.formatObj.width, height: r.formatObj.height },
    parsed,
    layouts: layouts.map((l) => ({
      id: l.id, variant: l.variant, pass: l.pass,
      checks: l.checks.map((c) => ({ name: c.name, pass: c.pass, detail: c.detail })),
      ...(r.include?.includes("svg") ? { svg: layoutToSvg(l, { palette: r.colors, style: r.style, seed: r.seed, logoHref: r.logoObj?.url ?? null }) } : {}),
      ...(r.include?.includes("plan") ? { plan: l } : {}),
    })),
  };
}

/** True when the client asked for the image itself (Accept: image/svg+xml) rather than JSON. */
export const wantsSvg = (accept: string | null) => /\bimage\/svg\+xml\b/i.test(accept ?? "");

/** The best layout that passes every check, as a standalone SVG; null when none passes. */
export function bestSvg(r: ReturnType<typeof parseRequest>): { id: string; svg: string } | null {
  const best = planRequest({ ...r, include: ["svg"] }).layouts.find((l) => l.pass && l.svg);
  return best ? { id: best.id, svg: best.svg! } : null;
}

/** SHA-256 of an API key as hex, so only hashes are kept in configuration. */
export async function keyHash(key: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** True when the bearer key's hash is in the comma-separated list (LUMEO_API_KEYS). */
export async function keyAllowed(key: string | null, hashes: string | undefined) {
  if (!key || !hashes) return false;
  const h = await keyHash(key);
  return hashes.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean).includes(h);
}

/** The event a tx request was drafted from, echoed in the answer (and as x-lumeo-event on SVG answers). */
export type TxEvent = { kind: "burn" | "mint"; figure: string; exact: string; token: { address: string; name: string; symbol: string }; tx: string; block: number; link: string; proof: string };

/**
 * "tx": a transaction hash instead of text. The route reads the transaction's burns and mints (only those of "token",
 * if sent) and passes the first one's draft here; the agent's figure guard has already run on it. Text and tx
 * together are refused, so a request never mixes typed words with on-chain figures.
 */
export function txRequest(body: unknown): { tx: string; token?: string } | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  if (b.tx === undefined) return null;
  if (typeof b.tx !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(b.tx)) throw new ApiError("tx: a Robinhood Chain transaction hash, 0x and 64 hex characters");
  if (b.text !== undefined) throw new ApiError("send text or tx, not both");
  if (b.token !== undefined && (typeof b.token !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(b.token))) throw new ApiError("token: a contract address, 0x and 40 hex characters");
  return { tx: b.tx, token: b.token as string | undefined };
}
