/**
 * Copycat radar: every new launch on Robinhood Chain, checked as it comes in. A launch is "official" when the X account
 * or the website it lists shows its contract; "lifted" when its logo is the picture of an X account that shows no such
 * contract; "copycat" when it uses the name of a Hub brand whose own contract is live elsewhere; otherwise "unclear".
 *
 * Pure: reading a launch, the logo's fingerprint and the call. The network is in src/server/radar/.
 */
import { unzlibSync } from "fflate";
import { short } from "./brand-check.ts";
import { isSharedSite } from "./chain-hub.ts";
import { cleanDomain } from "./hub.ts";

export type Launch = { token: string; name: string; symbol: string; logo: string | null; x: string | null; site: string | null; deployer: string | null; at: string; via: "pons" };
export type Call = "official" | "lifted" | "copycat" | "unclear";
export type Verdict = { call: Call; text: string; handle?: string; brand?: { token: string; name: string }; twin?: string; logo?: string | null };
export type Checked = Launch & { verdict: Verdict | null; checkedAt: string | null };

const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
/** "x.com/name", "x.com/name/status/1", "@name" → "name"; null for anything else. */
export function handleOf(v: unknown): string | null {
  const t = s(v, 200);
  const m = /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})(?:[/?#].*)?$/i.exec(t) ?? /^@([A-Za-z0-9_]{1,15})$/.exec(t);
  return m && !/^(home|explore|search|i|intent|share|hashtag)$/i.test(m[1]) ? m[1].toLowerCase() : null;
}
/**
 * The logo as an https address: IPFS (also a public gateway's /ipfs/ link, which the image proxy often fails on)
 * through the gateway Pons itself serves its launch pictures from.
 */
export function logoUrl(artwork: unknown): string | null {
  const a = s(artwork, 300);
  const cid = /^(?:ipfs:\/\/|https:\/\/[^/\s]+\/ipfs\/)([A-Za-z0-9]{40,100})$/.exec(a)?.[1];
  if (cid) return `https://dbk-vercel.vercel.app/api/ipfs/content/${cid}?variant=compact`;
  return /^https:\/\/[^\s"'<>]+$/.test(a) ? a : null;
}

/** One item of ponsfamily.com/api/launches; null when it is not a token. */
export function readPonsLaunch(item: unknown): Launch | null {
  const i = item as Record<string, unknown> | null;
  const token = s(i?.address, 42).toLowerCase(), at = Number(i?.createdAt);
  if (!/^0x[0-9a-f]{40}$/.test(token) || !Number.isFinite(at)) return null;
  const so = (i?.socials ?? {}) as Record<string, unknown>, site = s(so.website, 200), deployer = s(i?.deployer, 42).toLowerCase();
  return {
    token, name: s(i?.name, 80), symbol: s(i?.symbol, 30), logo: logoUrl(i?.artwork), x: handleOf(so.twitter),
    site: /^https?:\/\//.test(site) && !isSharedSite(site) ? site : null, deployer: /^0x[0-9a-f]{40}$/.test(deployer) ? deployer : null, at: new Date(at * 1000).toISOString(), via: "pons",
  };
}

// ---- the logo's fingerprint: a 64-bit difference hash of a 9 x 8 picture ----------------------------------------

/** The gray levels of a small 8-bit PNG (any color type but palette), or null. */
export function grayOfPng(b: Uint8Array): { w: number; h: number; gray: Uint8Array } | null {
  if (b.length < 33 || b[1] !== 0x50 || b[2] !== 0x4e || b[3] !== 0x47) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), idat: Uint8Array[] = [];
  let w = 0, h = 0, type = -1;
  for (let o = 8; o + 8 <= b.length;) {
    const len = v.getUint32(o), kind = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]), data = b.subarray(o + 8, o + 8 + len);
    if (kind === "IHDR") { w = v.getUint32(o + 8); h = v.getUint32(o + 12); if (b[o + 16] !== 8) return null; type = b[o + 17]; }
    else if (kind === "IDAT") idat.push(data);
    else if (kind === "IEND") break;
    o += 12 + len;
  }
  const ch = ({ 0: 1, 2: 3, 4: 2, 6: 4 } as Record<number, number>)[type];
  if (!ch || !w || !h || w * h > 4096) return null;
  let raw: Uint8Array;
  try { raw = unzlibSync(idat.length === 1 ? idat[0] : Uint8Array.from(idat.flatMap((d) => [...d]))); } catch { return null; }
  const row = w * ch, px = new Uint8Array(row * h), gray = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)], src = raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1));
    for (let x = 0; x < row; x++) {
      const a = x >= ch ? px[y * row + x - ch] : 0, up = y ? px[(y - 1) * row + x] : 0, ul = y && x >= ch ? px[(y - 1) * row + x - ch] : 0;
      const p = a + up - ul, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - ul);
      const pred = f === 1 ? a : f === 2 ? up : f === 3 ? (a + up) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? up : ul) : 0;
      px[y * row + x] = (src[x] + pred) & 255;
    }
  }
  for (let i = 0; i < w * h; i++) {
    const p = px.subarray(i * ch, i * ch + ch), alpha = ch === 2 ? p[1] : ch === 4 ? p[3] : 255;
    const g = ch < 3 ? p[0] : 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2];
    gray[i] = Math.round((g * alpha + 255 * (255 - alpha)) / 255); // a clear pixel reads as white
  }
  return { w, h, gray };
}
/** Each pixel brighter than its right neighbour, row by row: 64 bits as 16 hex digits. */
export function dhash({ w, h, gray }: { w: number; h: number; gray: Uint8Array }): string | null {
  if (w !== 9 || h !== 8) return null;
  let bits = "";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += gray[y * 9 + x] > gray[y * 9 + x + 1] ? "1" : "0";
  // A flat picture (one color) says nothing about whose it is.
  if (!bits.includes("1") || !bits.includes("0")) return null;
  return [...Array(16)].map((_, i) => parseInt(bits.slice(i * 4, i * 4 + 4), 2).toString(16)).join("");
}
export function distance(a: string, b: string): number {
  let n = 0;
  for (let i = 0; i < 16; i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { n += x & 1; x >>= 1; } }
  return n;
}
/**
 * Measured on re-saved and resized copies of the same picture: they stay within this many bits. Different logos on a
 * dark ground often do too (Hunter and brainstack: 8 bits), so a match here is only a shortlist for `samePicture`.
 */
export const SAME_LOGO = 8;
/**
 * The second look at a shortlisted pair: two 16 x 16 gray pictures are the same logo when they differ by at most
 * `levels` a pixel on average (0-255) and their light and dark parts line up (correlation at least `match`). Measured
 * on 2,074 Pons logos (2026-12-18): copies differ by 0-9.6 with correlation 0.93 and up; different logos that pass one
 * test fail the other (a wordmark on black: 9.2 but 0.66; another icon on the same dark ground: 0.91 but 10.7).
 */
export const SAME_PICTURE = { levels: 10, match: 0.9 };
export function samePicture(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== 256 || b.length !== 256) return false;
  let ma = 0, mb = 0, d = 0;
  for (let i = 0; i < 256; i++) { ma += a[i]; mb += b[i]; d += Math.abs(a[i] - b[i]); }
  if (d / 256 > SAME_PICTURE.levels) return false;
  ma /= 256; mb /= 256;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < 256; i++) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y; }
  return aa > 0 && bb > 0 && ab / Math.sqrt(aa * bb) >= SAME_PICTURE.match;
}

// ---- the call -----------------------------------------------------------------------------------------------------

/** What was found for one launch. `shows`: the page lists this contract; null when it did not answer. */
export type Evidence = {
  logo: string | null;
  /** `other`: it names a contract, and not this one. */
  linked: { handle: string; avatar: string | null; shows: boolean | null; other?: boolean } | null;
  site: { host: string; shows: boolean | null; other?: boolean } | null;
  /** X accounts of Hub brands, with their picture's fingerprint. */
  marks: { handle: string; hash: string }[];
  /** A Hub brand whose name it uses, and where that brand's own contract is live. */
  brand: { token: string; name: string; liveOn: string } | null;
  /** The first earlier launch with the same logo, and whether the same wallet made it. */
  twin: { token: string; symbol: string; sameDeployer: boolean } | null;
};

export function verdictOf(l: Launch, e: Evidence): Verdict {
  const v = verdictOnly(l, e);
  return { ...v, logo: e.logo, ...(e.twin ? { twin: e.twin.token } : {}) };
}
function verdictOnly(l: Launch, e: Evidence): Verdict {
  if (e.linked?.shows) return { call: "official", text: `@${e.linked.handle} shows this contract.`, handle: e.linked.handle };
  if (e.site?.shows) return { call: "official", text: `${e.site.host} shows this contract.` };
  const like = (h: string | null) => !!e.logo && !!h && distance(e.logo, h) <= SAME_LOGO;
  // A Hub brand's picture on a launch the brand never posted.
  const mark = e.marks.find((m) => like(m.hash));
  if (mark) return { call: "lifted", text: `Its logo is @${mark.handle}'s profile picture. @${mark.handle} is a Hub brand and has not posted this contract.`, handle: mark.handle };
  // The account it lists names another contract: that one is the account's own.
  const own = like(e.linked?.avatar ?? null);
  if (own && (e.linked!.other || e.site?.other)) return { call: "lifted", text: `Its logo is @${e.linked!.handle}'s profile picture, but ${e.linked!.other ? `@${e.linked!.handle}` : e.site!.host} shows a different contract.`, handle: e.linked!.handle };
  if (e.twin && !e.twin.sameDeployer) return { call: "copycat", text: `Same logo as $${e.twin.symbol} (${short(e.twin.token)}), launched earlier by another wallet.` };
  if (e.brand) return { call: "copycat", text: `Uses ${e.brand.name}'s name. ${e.brand.name}'s own contract, ${short(e.brand.token)}, is live on ${e.brand.liveOn}.`, brand: { token: e.brand.token, name: e.brand.name } };
  const again = e.twin ? ` A relaunch: the same wallet made $${e.twin.symbol} with this logo before.` : "";
  // Most teams use their own picture and post the contract later, so a matching picture alone settles nothing.
  if (own) return { call: "unclear", text: `Its logo is @${e.linked!.handle}'s profile picture, and @${e.linked!.handle} has not posted this contract yet: the team's own launch, or a copy.${again}`, handle: e.linked!.handle };
  if (e.linked) return { call: "unclear", text: (e.linked.shows === null ? `@${e.linked.handle} did not answer.` : `@${e.linked.handle} has not posted this contract.`) + again, handle: e.linked.handle };
  return { call: "unclear", text: (e.site ? `${e.site.host} does not show this contract.` : "It lists no X account and no website.") + again };
}
/** One line for a chat: the radar's verdict on a launch, by contract. */
export const radarLine = (l: Checked) => `Copycat radar: ${CALL_LABEL[l.verdict!.call]}. ${l.verdict!.text}`;

/** A brand others copied: by name (a Hub brand's contract) or by its X profile picture (a handle). */
export type Copied = { name: string; token: string | null; handle: string | null; copies: number; last: string };
/** The brands most copied since `since` (ISO), most copies first: copycats of a Hub brand's name and borrowed logos. */
export function mostCopied(rows: Checked[], since: string, n = 5): Copied[] {
  const by = new Map<string, Copied>();
  for (const l of rows) {
    const v = l.verdict;
    if (!v || l.at < since || (v.call !== "copycat" && v.call !== "lifted")) continue;
    const hit = v.brand ? { key: v.brand.token, name: v.brand.name, token: v.brand.token, handle: null } : v.call === "lifted" && v.handle ? { key: "@" + v.handle, name: "@" + v.handle, token: null, handle: v.handle } : null;
    if (!hit) continue; // a copy of an earlier launch's logo names no brand
    const c = by.get(hit.key) ?? { name: hit.name, token: hit.token, handle: hit.handle, copies: 0, last: l.at };
    c.copies++;
    if (l.at > c.last) c.last = l.at;
    by.set(hit.key, c);
  }
  return [...by.values()].sort((a, b) => b.copies - a.copies || b.last.localeCompare(a.last)).slice(0, n);
}
export const CALL_LABEL: Record<Call, string> = { official: "Official", lifted: "Borrowed logo", copycat: "Copycat", unclear: "Not confirmed" };
export const hostOf = (site: string | null) => (site ? cleanDomain(new URL(site).hostname) ?? new URL(site).hostname : null);
/** Where a question asked on the radar goes: a contract, name or ticker is looked up in the radar; an X account, a site or a post goes to the brand check. */
export function radarAsk(q: string): "radar" | "check" {
  const t = q.trim();
  return /^0x[0-9a-f]{40}$/i.test(t) || !/^@|[./]/.test(t) ? "radar" : "check";
}
