/**
 * The radar's tick: read Pons's newest launches, take the picture fingerprints of a few Hub brands' X accounts, and check
 * the launches not checked yet: their logo, the X account and website they list, and the Hub brands' names.
 */
import { alike, type Brand } from "../../lib/brand-alarm.ts";
import { MAX_NAMED, pageNames } from "../../lib/brand-check.ts";
import type { Live } from "../../lib/brand-alarm.ts";
import { readXProfile } from "../../lib/link-kit.ts";
import { dhash, distance, grayOfPng, hostOf, logoUrl, SAME_LOGO, samePicture, readPonsLaunch, verdictOf, type Evidence, type Launch } from "../../lib/radar.ts";
import { safeFetch, type Resolve } from "../../lib/safe-fetch.ts";
import type { SlimProject, StoredProject } from "../chain-hub/service.ts";
import type { RadarStore } from "./store.ts";

export const PONS_LAUNCHES = "https://ponsfamily.com/api/launches?sort=newest";
/**
 * One call checks this many launches, oldest first: each costs about 9 subrequests (pages, DNS, logo fingerprints, the
 * database), up to LOOKS + 1 more when its logo is near an earlier one, and a Worker invocation may make 50. The cron
 * calls it three times every 5 minutes: 108 an hour, while Pons sees about 80 launches an hour.
 */
export const CHECKS = 3, MARKS = 1;
/** How many earlier logos a launch is compared with: about two days of Pons launches. */
const TWIN_WINDOW = 4000;
// shortcut: a public image proxy turns any logo (WebP, JPEG, PNG, GIF) into a 9 x 8 PNG, since the Worker has no image
// decoder; move to a Cloudflare Images binding if wsrv.nl goes away or rate-limits us.
const tiny = (u: string, w = 9, h = 8) => `https://wsrv.nl/?url=${encodeURIComponent(u)}&w=${w}&h=${h}&fit=fill&output=png`;
/** How many earlier logos one launch's picture is compared with at 16 x 16: each costs a subrequest. */
const LOOKS = 2;

export type RadarDeps = {
  store: RadarStore;
  chain: { brands(): Promise<(Brand & { removed: boolean })[]>; brandLive(token: string): Promise<Live | null>; saveProjects(ps: StoredProject[]): Promise<void>;
    projects(tokens: string[]): Promise<SlimProject[]>; saveFigures(ps: SlimProject[]): Promise<void> };
  fetch: typeof fetch;
  resolve?: Resolve;
  /** Tells a brand's own Telegram group (when it connected Brand alarm) that a launch uses its picture. */
  tell?: (brand: string, text: string) => Promise<void>;
  now?: () => Date;
};
const td = new TextDecoder();

/** A Hub page for an Official launch: below the activity bar (so not in the directory) until DEX Screener shows it clears it. */
const escHtml = (t: string) => t.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
export const liftedMessage = (brand: string, l: Launch) => [
  `<b>${escHtml(brand)}</b>: a new launch on Robinhood Chain uses your X profile picture as its logo.`,
  `${escHtml(l.name || l.symbol)} (${escHtml(l.symbol)}) <code>${l.token}</code>${l.x ? `, lists @${escHtml(l.x)}` : ""}`,
  `See it on the radar: https://lumeo.technology/radar?q=${l.token}`,
].join("\n");

export const hubPage = (l: Launch, now: Date): StoredProject => ({
  token: l.token, status: "below", name: l.name, symbol: l.symbol, market: null, links: { website: l.site, x: l.x }, launch: null,
  draft: null, claim: null, team: null, keyHash: null, belowSince: now.toISOString(), createdAt: now.toISOString(), updatedAt: now.toISOString(),
});

export async function radarTick(d: RadarDeps): Promise<{ added: number; marks: number; checked: number; opened: number; told: number }> {
  const now = d.now?.() ?? new Date(), seen = new Map<string, Promise<string[]>>();
  const page = (url: string) => safeFetch(url, { maxBytes: 1_500_000, timeoutMs: 8000, accept: "text/html,application/xhtml+xml", fetchImpl: d.fetch, resolve: d.resolve, seen })
    .then((r) => (r.status >= 200 && r.status < 300 ? td.decode(r.bytes) : r.status === 404 ? "" : null), () => null);
  const hashOf = async (u: string | null) => {
    if (!u) return null;
    const r = await d.fetch(tiny(u), { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    const g = r?.ok ? grayOfPng(new Uint8Array(await r.arrayBuffer())) : null;
    return g && dhash(g);
  };
  const grayOf = async (u: string) => {
    const r = await d.fetch(tiny(u, 16, 16), { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    return (r?.ok ? grayOfPng(new Uint8Array(await r.arrayBuffer()))?.gray : null) ?? null;
  };

  const r = await d.fetch(PONS_LAUNCHES, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Pons answered ${r.status}`);
  const items = ((await r.json()) as { items?: unknown[] }).items ?? [];
  const added = await d.store.add(items.map(readPonsLaunch).filter((l): l is Launch => !!l));

  const hub = await d.chain.brands(), brands = hub.filter((b) => !b.removed);
  const handles = [...new Set(brands.map((b) => b.links.x?.toLowerCase()).filter((h): h is string => !!h))];
  let marks = 0;
  for (const h of await d.store.marksDue(handles, MARKS)) {
    const html = await page(`https://x.com/${h}`);
    if (html === null) continue;
    await d.store.setMark(h, await hashOf(readXProfile(html)?.avatar ?? null), now);
    marks++;
  }

  const known = await d.store.marks();
  let checked = 0, told = 0;
  for (const l of await d.store.due(CHECKS)) {
    const host = hostOf(l.site);
    const [logo, xHtml, siteHtml] = await Promise.all([hashOf(l.logo), l.x ? page(`https://x.com/${l.x}`) : null, host ? page(`https://${host}/`) : null]);
    const profile = xHtml ? readXProfile(xHtml) : null;
    const siteNames = siteHtml ? pageNames(siteHtml).contracts : null, bio = pageNames(profile?.bio ?? "").contracts;
    // An earlier launch with this logo, the closest fingerprint first and then the oldest. The 64-bit hash only
    // shortlists: the same file needs no second look, any other picture is compared at 16 x 16 (up to LOOKS of them).
    const near = logo ? (await d.store.logos(l.at, TWIN_WINDOW)).filter((t) => t.token !== l.token && distance(t.hash, logo) <= SAME_LOGO).reverse()
      .sort((a, b) => distance(a.hash, logo) - distance(b.hash, logo)) : [];
    const looked = new Set<string>();
    let twin: (typeof near)[number] | undefined, mine: Uint8Array | null | undefined;
    for (const t of near) {
      const u = logoUrl(t.logo);
      if (u !== l.logo) {
        if (!u || !l.logo || looked.has(u) || looked.size >= LOOKS) continue;
        looked.add(u);
        if (mine === undefined) mine = await grayOf(l.logo);
        const theirs = mine && (await grayOf(u));
        if (!mine || !theirs || !samePicture(mine, theirs)) continue;
      }
      twin = t;
      break;
    }
    const e: Evidence = {
      logo, marks: known, brand: null, twin: twin ? { token: twin.token, symbol: twin.symbol, sameDeployer: !!l.deployer && twin.deployer === l.deployer } : null,
      linked: l.x ? { handle: l.x, avatar: await hashOf(profile?.avatar ?? null), shows: xHtml === null ? null : bio.includes(l.token), other: bio.some((c) => c !== l.token) && !bio.includes(l.token) } : null,
      // A page with every token on it (a launchpad, a tracker) is no evidence either way.
      site: host ? { host, shows: siteNames === null || siteNames.length > MAX_NAMED ? null : siteNames.includes(l.token), other: !!siteNames && siteNames.length <= MAX_NAMED && siteNames.length > 0 && !siteNames.includes(l.token) } : null,
    };
    for (const b of brands) {
      if (b.token === l.token) continue;
      const why = alike(b, { token: l.token, name: l.name, symbol: l.symbol, links: { website: l.site, x: l.x }, openedAt: l.at });
      if (!why?.some((w) => w === "name" || w === "looks" || w === "near")) continue;
      const live = await d.chain.brandLive(b.token);
      if (live?.on) { e.brand = { token: b.token, name: b.names[0] ?? b.symbol, liveOn: live.on }; break; }
    }
    const v = verdictOf(l, e);
    await d.store.checked(l.token, v, now);
    checked++;
    // A Hub brand's own picture on someone else's launch: its team hears it first.
    const owner = v.call === "lifted" && v.handle ? brands.find((b) => b.links.x?.toLowerCase() === v.handle!.toLowerCase()) : undefined;
    if (owner && d.tell) { await d.tell(owner.token, liftedMessage(owner.names[0] ?? owner.symbol, l)).catch(() => {}); told++; }
  }
  // The team showed its contract, so the page is theirs to claim on day one: this call's Official launches and any
  // earlier one still without a page. A page taken down is in the Hub as removed, so it stays down.
  const official = await d.store.recent(20, ["official"]);
  const missing = official.filter((l) => !hub.some((b) => b.token === l.token));
  if (missing.length) await d.chain.saveProjects(missing.map((l) => hubPage(l, now)));
  // A page whose links a DEX Screener refresh wiped gets back the X account and site the launch lists.
  const bare = new Map(official.filter((l) => (l.x || l.site) && hub.some((b) => b.token === l.token && !b.removed && !b.links.website && !b.links.x)).map((l) => [l.token, l]));
  if (bare.size) await d.chain.saveFigures((await d.chain.projects([...bare.keys()])).map((p) => ({ ...p, links: { website: bare.get(p.token)!.site, x: bare.get(p.token)!.x } })));
  return { added, marks, checked, opened: missing.length, told };
}
