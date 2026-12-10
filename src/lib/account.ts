import { SLUG } from "./hub.ts";
import type { Layout } from "./layout.ts";
import { cleanTemplate, mergeTemplates, type MyTemplate } from "./my-templates.ts";
import { cleanKit, MAX_KITS, type StoredKit, type StoredLogo } from "./studio-store.ts";
import { mergeKits, STORE_BUDGET } from "./kit-library.ts";

/**
 * Accounts (update 37): an optional sign-in that keeps a team's kits, its templates, its recent exports and its Hub
 * links in one place, so they follow the person to another device. Everything Lumeo does works without one.
 *
 * Signing in is a message signed by the wallet in the browser (Sign-In with Ethereum, EIP-4361): never a
 * transaction, an approval or a token permission, and Lumeo never sees a private key. The server checks the signature,
 * the site, a single-use nonce and the time, then sets a short session cookie. Pure helpers here; the routes are in
 * src/app/api/auth and src/app/api/account, the store in src/server/account.
 */

export const SIGN_IN_STATEMENT = "Sign in to Lumeo. This only proves you hold this wallet: no transaction, no approval, no token permission.";
/** How long a signed message is good for, and how long a nonce lives. */
export const MESSAGE_TTL_MS = 10 * 60_000;
/** How long a session lasts (a short session: sign in again tomorrow). */
export const SESSION_TTL_MS = 24 * 3_600_000;
export const SESSION_COOKIE = "__Host-lumeo_session";
/** The most an account's data may weigh, in characters of JSON (about what browser storage holds). */
export const MAX_ACCOUNT_DATA = STORE_BUDGET;
export const MAX_RECENT = 30;
export const MAX_HUBS = 12;

/** What Lumeo made and the person downloaded: no image, only what is needed to recognise it. */
export type Recent = { at: number; kind: "post" | "card"; file: string; format: string; layout: string; kit: string; text: string; pass: boolean; sha256: string | null };
export type AccountData = { kits: StoredKit[]; templates: MyTemplate[]; recent: Recent[]; hubs: string[] };
export const EMPTY_DATA: AccountData = { kits: [], templates: [], recent: [], hubs: [] };

/** The words on a layout (its headline first), for a recent entry. */
export function layoutText(l: Layout): string {
  const texts = l.layers.flatMap((x) => (x.type === "text" && !x.hidden && x.block.role !== "proof" ? [x.block] : []));
  texts.sort((a, b) => (a.role === "headline" ? -1 : 0) - (b.role === "headline" ? -1 : 0));
  return texts.map((b) => b.lines.map((ln) => ln.text).join(" ")).join(" · ").replace(/\s+/g, " ").trim().slice(0, 160);
}

export function recentOf(l: Layout, o: { kind: Recent["kind"]; file: string; kit: string; sha256?: string | null }, now = Date.now()): Recent {
  return { at: now, kind: o.kind, file: o.file.slice(0, 120), format: l.format, layout: l.variant, kit: o.kit.slice(0, 40), text: layoutText(l), pass: l.pass, sha256: o.sha256 ?? null };
}

export const addRecent = (list: Recent[], r: Recent) => [r, ...list.filter((x) => !(x.file === r.file && x.sha256 === r.sha256))].slice(0, MAX_RECENT);

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
export function cleanRecent(v: unknown): Recent | null {
  const r = v as Partial<Recent>;
  if (!r || typeof r !== "object" || typeof r.at !== "number" || !Number.isFinite(r.at) || !str(r.file, 120)) return null;
  return {
    at: r.at, kind: r.kind === "card" ? "card" : "post", file: str(r.file, 120), format: str(r.format, 24), layout: str(r.layout, 24), kit: str(r.kit, 40), text: str(r.text, 160),
    pass: r.pass === true, sha256: typeof r.sha256 === "string" && /^[0-9a-f]{64}$/.test(r.sha256) ? r.sha256 : null,
  };
}

/** Account data from a request or the store, checked piece by piece; whatever cannot be trusted is dropped. */
export function cleanData(v: unknown, fallbackLogo: StoredLogo): AccountData {
  const o = (v ?? {}) as Partial<Record<keyof AccountData, unknown>>;
  const arr = (x: unknown) => (Array.isArray(x) ? x : []);
  return {
    kits: arr(o.kits).slice(0, MAX_KITS).map((k) => cleanKit(k, fallbackLogo)).filter((k): k is StoredKit => !!k),
    templates: arr(o.templates).map(cleanTemplate).filter((t): t is MyTemplate => !!t).slice(0, 24),
    recent: arr(o.recent).map(cleanRecent).filter((r): r is Recent => !!r).sort((a, b) => b.at - a.at).slice(0, MAX_RECENT),
    hubs: [...new Set(arr(o.hubs).filter((s): s is string => typeof s === "string" && SLUG.test(s)))].slice(0, MAX_HUBS),
  };
}

/**
 * This device and the account as one: kits without duplicates (same name, colors, logo and type), templates by id
 * (the newer copy), recent exports by time, Hub links once each. Used once when a device signs in; after that the
 * device's state is what it sends.
 */
export function mergeData(local: AccountData, remote: AccountData): AccountData {
  return {
    kits: mergeKits(remote.kits, local.kits).kits,
    templates: mergeTemplates(local.templates, remote.templates),
    recent: [...local.recent, ...remote.recent].sort((a, b) => b.at - a.at).filter((r, i, all) => all.findIndex((x) => x.at === r.at && x.file === r.file) === i).slice(0, MAX_RECENT),
    hubs: [...new Set([...remote.hubs, ...local.hubs])].slice(0, MAX_HUBS),
  };
}

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
