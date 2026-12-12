/**
 * Hub (update 27): a project's official brand page at /b/<slug>: its locked kit with logo files, its proof-checked
 * posts, the Verified by Lumeo badge and its official links.
 *
 * Who owns a Hub: whoever controls the project's domain. The owner's browser makes a secret owner key; the domain
 * publishes its SHA-256 (a DNS TXT record at _lumeo.<domain>, or a meta tag on https://<domain>/). Lumeo publishes the
 * Hub only when that record names the slug and the key, and afterwards accepts edits only with the key itself. A fake
 * Hub would need the real project's DNS or homepage. Lost key: publish a new record and verify again; the domain
 * decides. (A wallet signature was considered: checking one costs about 5 ms of CPU, too much next to Workers Free's
 * 10 ms; a SHA-256 is nearly free.)
 *
 * Pure: no network, no storage (src/server/hub.ts does those), so all of it is tested.
 */
import { figuresOk, displayFigure, isAddress, isTxHash } from "./agent.ts";
import { isHex } from "./color.ts";
import { formatById, type FormatId } from "./formats.ts";
import type { FontKey } from "./kit.ts";
import { SITE } from "./proof.ts";

export const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/;
const RESERVED = new Set(["new", "admin", "api", "app", "lumeo", "official", "support", "help", "hub", "hubs", "www", "mail", "team", "staff", "security", "verify", "settings", "login", "edit", "remix"]);
export const MAX_POSTS = 12;
export const MAX_LINKS = 6;
export const MAX_LOGO = 300_000;
export const MAX_BODY = 450_000;
const FONTS: FontKey[] = ["display", "text", "mono"];

export type HubKit = { name: string; colors: string[]; useExtra: boolean; display: FontKey; body: FontKey; logo: { src: string; aspect: number; name: string } };
export type HubLink = { label: string; url: string };
/** `added`: when Lumeo first checked the post onto the Hub (ISO, set by the server; update 35). Older posts have none. */
export type HubPost = { tx: string; text: string; format: FormatId; figure: string; added?: string };
/** What the owner edits. */
/**
 * The Build Record's sources (update 27): public GitHub repos (owner/name), the deployer address the domain's owner
 * record names, an optional link to the project's HEY Research page, and whether new ships become drafts (Autopilot).
 */
export type HubRecord = { repos: string[]; deployer: string | null; hey: string | null; autopilot: boolean };
export const NO_RECORD: HubRecord = { repos: [], deployer: null, hey: null, autopilot: false };
export const MAX_REPOS = 4;
/** remix (update 28): the community may send posts and memes made with this kit, for the owner to approve. */
export type HubContent = { name: string; tagline: string; kit: HubKit; links: HubLink[]; posts: HubPost[]; remix: boolean; record: HubRecord };
/** What anyone can read. */
export type Hub = HubContent & { slug: string; domain: string; verifiedAt: string; updatedAt: string };

export const hubPath = (slug: string) => `/b/${slug}`;
export const hubUrl = (slug: string) => `${SITE}${hubPath(slug)}`;

export function slugProblem(slug: string): string | null {
  if (!SLUG.test(slug)) return "3 to 32 characters: lowercase letters, digits and dashes, starting and ending with a letter or digit";
  if (RESERVED.has(slug)) return "that name is reserved";
  return null;
}

/** "https://www.Orbit.xyz/about" → "orbit.xyz". Null for anything that is not a public hostname. */
export function cleanDomain(input: string): string | null {
  let h = input.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].replace(/:\d+$/, "").replace(/\.$/, "");
  if (h.startsWith("www.")) h = h.slice(4);
  if (h.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(h)) return null;
  if (/^\d+(\.\d+)*$/.test(h) || /(^|\.)(localhost|local|internal|test|example|invalid)$/.test(h)) return null;
  return h;
}

/** Second-level labels under a country code that are sold like a TLD ("orbit.co.uk"). */
const CC_SECOND = new Set(["co", "com", "net", "org", "gov", "edu", "ac", "or", "ne", "go", "gob", "mil", "nic", "biz", "web", "id", "my", "sch"]);
/** Hosting suffixes where every subdomain belongs to someone else (from the public suffix list's private section). */
const SHARED_HOSTS = new Set([
  "vercel.app", "netlify.app", "pages.dev", "workers.dev", "github.io", "gitlab.io", "web.app", "firebaseapp.com", "herokuapp.com",
  "onrender.com", "fly.dev", "replit.app", "repl.co", "glitch.me", "webflow.io", "framer.website", "framer.app", "carrd.co", "notion.site",
  "gitbook.io", "substack.com", "mirror.xyz", "eth.limo", "eth.link", "azurewebsites.net", "cloudfront.net", "appspot.com", "blogspot.com",
  "wordpress.com", "wixsite.com", "squarespace.com", "myshopify.com", "surge.sh", "deno.dev", "railway.app", "up.railway.app", "ngrok.io", "ngrok-free.app",
]);

/**
 * The registrable domain a hostname belongs to ("app.orbit.xyz" → "orbit.xyz", "orbit.co.uk" stays, "orbit.vercel.app"
 * stays): one Hub per registrable domain, so one domain's subdomains cannot each hold a Hub. An approximation of the
 * public suffix list: country-code second levels and the common shared hosting suffixes.
 */
export function siteOf(domain: string): string {
  const labels = domain.split(".");
  for (let n = 2; n < labels.length; n++) if (SHARED_HOSTS.has(labels.slice(-n).join("."))) return labels.slice(-n - 1).join(".");
  const tld = labels[labels.length - 1];
  const keep = labels.length >= 3 && tld.length === 2 && CC_SECOND.has(labels[labels.length - 2]) ? 3 : 2;
  return labels.slice(-keep).join(".");
}

/** Whether a hostname is the site or one of its subdomains. */
export const underSite = (domain: string, site: string) => domain === site || domain.endsWith(`.${site}`);

/**
 * The page title and description of a Hub. They name the domain that was verified, not only the name the owner typed:
 * the name is free text, the domain is what Lumeo checked.
 */
export function hubMeta(hub: { name: string; domain: string }) {
  return {
    title: `${hub.name} · Hub verified by ${hub.domain} · Lumeo`,
    description: `Brand kit, checked posts and links published by ${hub.domain}, verified by that domain's DNS or homepage.`,
  };
}

/** A suggested slug from a domain: its first label ("orbit.xyz" → "orbit"). */
export const slugFromDomain = (domain: string) => domain.split(".")[0].replace(/[^a-z0-9-]/g, "").slice(0, 32);

/** The DNS name the owner puts the TXT record on. */
export const txtName = (domain: string) => `_lumeo.${domain}`;
/** The record (TXT value or meta content): the slug and the SHA-256 of the owner key, never the key itself. */
/** The record names the deployer too when the Hub shows contracts: only the domain's owner can tie an address to it. */
export const ownerRecord = (slug: string, keyHash: string, deployer: string | null = null) => `lumeo-hub=${slug};key=${keyHash}${deployer ? `;deployer=${deployer.toLowerCase()}` : ""}`;
export const metaTag = (slug: string, keyHash: string, deployer: string | null = null) => `<meta name="lumeo-hub" content="${ownerRecord(slug, keyHash, deployer)}">`;

/** Does any TXT string name this slug and key? (Long TXT values arrive split into quoted chunks; the caller joins them.) */
export function txtMatches(records: string[], slug: string, keyHash: string, deployer: string | null = null): boolean {
  return txtHas(records, ownerRecord(slug, keyHash, deployer));
}
/** Does any TXT string equal `want`, once its quoted chunks are joined? */
export function txtHas(records: string[], want: string): boolean {
  return records.some((r) => r.replace(/^"|"$/g, "").replace(/"\s*"/g, "").trim() === want);
}

/** Does the homepage carry <meta name="lumeo-hub" content="lumeo-hub=<slug>;key=<hash>"> (attributes in either order)? */
export function metaMatches(html: string, slug: string, keyHash: string, deployer: string | null = null): boolean {
  return metaHas(html, "lumeo-hub", ownerRecord(slug, keyHash, deployer));
}
/** Does the page carry <meta name="<metaName>" content="<want>"> (attributes in either order)? */
export function metaHas(html: string, metaName: string, want: string): boolean {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const name = tag.match(/\bname\s*=\s*["']([^"']*)["']/i)?.[1];
    const content = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i)?.[1];
    if (name?.toLowerCase() === metaName && content?.trim() === want) return true;
  }
  return false;
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
/** SHA-256 of the owner key, as 64 hex characters (WebCrypto: browser, Node and Workers). */
export async function hashKey(key: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
}
/** A new owner key: 32 random bytes, base64url, made in the owner's browser. */
export function newOwnerKey(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return "lh_" + btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export const OWNER_KEY = /^lh_[A-Za-z0-9_-]{43}$/;

/** A logo that is safe to show and to hand out as a file: a PNG, or an SVG with no script, handlers or embedded pages. */
export function logoProblem(src: string): string | null {
  if (src.length > MAX_LOGO) return `the logo is too large (at most ${Math.round(MAX_LOGO / 1000)} kB as stored; use an SVG or a smaller PNG)`;
  const m = src.match(/^data:image\/(svg\+xml|png);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return "the logo must be an SVG or PNG";
  if (m[1] === "png") return null;
  let svg: string;
  try { svg = atob(m[2]); } catch { return "the logo could not be read"; }
  if (/<script|javascript:|\bon[a-z]+\s*=|<foreignobject|<iframe|<embed|<object|<!entity|<!doctype|xlink:href\s*=\s*["']\s*(?!#)|\bhref\s*=\s*["']\s*(?!#|data:image\/)/i.test(svg)) return "the SVG has scripts, handlers or outside links: export a plain SVG";
  return null;
}

/** Only https links, short labels. */
export function linkProblem(l: HubLink): string | null {
  if (!l.label.trim() || l.label.length > 24) return "a link label is empty or longer than 24 characters";
  let u: URL;
  try { u = new URL(l.url); } catch { return `not a link: ${l.url.slice(0, 40)}`; }
  if (u.protocol !== "https:" || u.username || u.password) return `links must start with https:// (${l.url.slice(0, 40)})`;
  return null;
}

type Raw = Record<string, unknown>;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Checks what the owner sends. Returns the clean content or the first problem, in words. */
export function cleanContent(raw: unknown): HubContent | string {
  const r = (raw ?? {}) as Raw;
  const name = str(r.name, 40);
  if (!name) return "the project needs a name";
  const tagline = str(r.tagline, 120);
  const k = (r.kit ?? {}) as Raw;
  const colors = Array.isArray(k.colors) ? k.colors : [];
  if (colors.length < 3 || colors.length > 4 || !colors.every((c) => typeof c === "string" && isHex(c))) return "the kit needs three or four colors";
  const logo = (k.logo ?? {}) as Raw;
  if (typeof logo.src !== "string") return "the kit needs a logo";
  const lp = logoProblem(logo.src);
  if (lp) return lp;
  const aspect = Number(logo.aspect);
  if (!(aspect > 0.05 && aspect < 20)) return "the logo's size could not be read";
  const kit: HubKit = {
    name: str(k.name, 40) || name,
    colors: (colors as string[]).map((c) => c.toUpperCase()),
    useExtra: k.useExtra === true && colors.length === 4,
    display: FONTS.includes(k.display as FontKey) ? (k.display as FontKey) : "display",
    body: FONTS.includes(k.body as FontKey) ? (k.body as FontKey) : "text",
    logo: { src: logo.src, aspect, name: str(logo.name, 80) || "logo" },
  };
  const rawLinks = Array.isArray(r.links) ? r.links : [];
  if (rawLinks.length > MAX_LINKS) return `at most ${MAX_LINKS} links`;
  const links: HubLink[] = [];
  for (const x of rawLinks as Raw[]) {
    const l = { label: str(x?.label, 40), url: str(x?.url, 300) };
    const p = linkProblem(l);
    if (p) return p;
    links.push(l);
  }
  const rawPosts = Array.isArray(r.posts) ? r.posts : [];
  if (rawPosts.length > MAX_POSTS) return `at most ${MAX_POSTS} posts`;
  const posts: HubPost[] = [];
  for (const x of rawPosts as Raw[]) {
    const tx = String(x?.tx ?? "").toLowerCase();
    if (!isTxHash(tx)) return "a post needs its Robinhood Chain transaction hash";
    if (posts.some((p) => p.tx === tx)) return "the same transaction is listed twice";
    const text = str(x?.text, 160);
    const format = String(x?.format ?? "") as FormatId;
    if (!formatById(format) || !formatById(format)!.text) return "a post needs a format with words";
    if (!text) return "a post needs its words";
    posts.push({ tx, text, format, figure: str(x?.figure, 40) });
  }
  const record = cleanRecord(r.record);
  if (typeof record === "string") return record;
  return { name, tagline, kit, links, posts, remix: r.remix === true, record };
}

/** "owner/name" from a repo name or a github.com link, or null. */
export function repoName(v: string): string | null {
  const m = /^(?:https?:\/\/(?:www\.)?github\.com\/)?([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?$/.exec(v.trim());
  return m && m[2] !== "." && m[2] !== ".." ? `${m[1]}/${m[2]}` : null;
}

/** The project's HEY Research page: a plain https link on heyresearch.xyz, nothing read from it. */
export function heyProblem(url: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return "the HEY Research link is not a link"; }
  if (u.protocol !== "https:" || !/(^|\.)heyresearch\.xyz$/.test(u.hostname) || u.username || u.password) return "the HEY Research link must be an https://heyresearch.xyz page";
  return null;
}

export function cleanRecord(raw: unknown): HubRecord | string {
  if (raw == null) return { ...NO_RECORD };
  const r = raw as Raw;
  const list = Array.isArray(r.repos) ? r.repos : [];
  if (list.length > MAX_REPOS) return `at most ${MAX_REPOS} GitHub repos`;
  const repos: string[] = [];
  for (const x of list) {
    const n = typeof x === "string" ? repoName(x) : null;
    if (!n) return `not a GitHub repo: ${String(x).slice(0, 60)} (use owner/name)`;
    if (!repos.some((p) => p.toLowerCase() === n.toLowerCase())) repos.push(n);
  }
  let deployer: string | null = null;
  if (r.deployer != null && r.deployer !== "") {
    if (!isAddress(r.deployer)) return "the deployer must be a 0x address of 42 characters";
    deployer = (r.deployer as string).toLowerCase();
  }
  let hey: string | null = null;
  if (typeof r.hey === "string" && r.hey.trim()) {
    const p = heyProblem(r.hey.trim());
    if (p) return p;
    hey = r.hey.trim();
  }
  return { repos, deployer, hey, autopilot: r.autopilot === true };
}

/**
 * A post is shown only if its words carry the transaction's own figure: some event of the transaction, cut the way
 * Lumeo prints it, is the one and only figure in the text. Returns that figure, or null.
 */
export function postFigure(text: string, events: { exact: string }[]): string | null {
  for (const e of events) {
    const f = displayFigure(e.exact);
    if (figuresOk(text, f)) return f;
  }
  return null;
}

/** Strips what only the server keeps. */
export const publicHub = (h: Hub & { keyHash?: string }): Hub => {
  const { keyHash: _drop, ...rest } = h;
  return rest;
};
