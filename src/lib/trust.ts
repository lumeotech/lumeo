/**
 * Brand trust panel (update 35): on a project's Hub, two plain counts over the posts the Hub shows.
 *
 * 1. Posts on brand. Every post is laid out in the Hub's current kit exactly as the Hub draws it, turned into a Design
 *    frame and run through Design's six checks (src/lib/design/checks.ts: Logo integrity, Clear space, Color accuracy,
 *    Text contrast, Safe area, Text limits). A post is on brand when it passes every check, the same rule the brand
 *    audit uses (src/lib/audit.ts `overall`). Which check fails most, and the last 30 days by day.
 * 2. Posts with proof. A post carries an on-chain proof when it names a Robinhood Chain transaction whose figure
 *    Lumeo checked when the post was added. Lumeo's own example burn (EXAMPLE_TX) never counts as a project's proof.
 *
 * Counted: the Hub's checked posts and, when the Hub takes them, the community posts the team approved. Not counted:
 * Build Record ship posts (suggestions until the team posts them) and drafts (private). Nothing is estimated: a post
 * without a date is in the totals and left out of the trend, and the card says how many.
 *
 * Pure: no network, no DOM, so all of it is tested. The card image is an SVG string (like the Verified by Lumeo
 * badge), drawn in the browser, so a Hub view costs the Worker nothing.
 */
import { isTxHash } from "./agent.ts";
import { overall } from "./audit.ts";
import { BADGE_COLORS, BADGE_FONT, LUMEO_RAYS, linkTo, type BadgeTheme } from "./badge.ts";
import { layoutToFrame } from "./design/adapt.ts";
import { checkFrame } from "./design/checks.ts";
import { kitFromStored } from "./design/kits.ts";
import { emptyDoc } from "./design/model.ts";
import { formatById, type FormatId } from "./formats.ts";
import { hubUrl, type Hub, type HubKit, type HubPost } from "./hub.ts";
import { planLayouts, type Layout } from "./layout.ts";
import { parseAnnouncement } from "./parse.ts";
import { isExampleTx, proofLine, proofUrl } from "./proof.ts";
import { remixLayout, remixSeed, type Remix } from "./remix.ts";

/** The six checks, in the order Design shows them. */
export const CHECK_NAMES = ["Logo integrity", "Clear space", "Color accuracy", "Text contrast", "Safe area", "Text limits"] as const;
export const TREND_DAYS = 30;
const DAY = 86_400_000;

export type TrustSource = "hub" | "community";
export type PostCheck = { name: string; pass: boolean; detail: string };
export type TrustPost = {
  id: string;
  source: TrustSource;
  text: string;
  /** When the post was added to the Hub (ISO), or null when that was not kept. */
  at: string | null;
  /** The post's Robinhood Chain transaction, when it names one. */
  tx: string | null;
  /** Design's six checks on the post as the Hub draws it; null when it cannot be laid out in this kit at all. */
  checks: PostCheck[] | null;
};

// ---- the posts, laid out the way the Hub draws them ------------------------------------------------------------

/** A checked post as the Hub draws it: the first layout that passes, else the first one planned. */
export function hubPostLayout(kit: HubKit, p: Pick<HubPost, "tx" | "text" | "format">, i: number): Layout | null {
  const f = formatById(p.format);
  if (!f) return null;
  try {
    const ls = planLayouts(kitFromStored(kit), f, parseAnnouncement(p.text), i + 1, { proof: proofLine(p.tx), qr: proofUrl(p.tx) });
    return ls.find((l) => l.pass) ?? ls[0] ?? null;
  } catch { return null; }
}

/** A community post as the wall draws it (remixLayout); when no layout passes any more, the first one planned. */
export function communityLayout(kit: HubKit, r: Pick<Remix, "id" | "text" | "format" | "tx" | "hasImage">): Layout | null {
  const ok = remixLayout(kit, r, remixSeed(r.id));
  if (ok) return ok;
  const f = formatById(r.format as FormatId);
  if (!f) return null;
  try {
    return planLayouts(kitFromStored(kit), f, parseAnnouncement(r.text), remixSeed(r.id), r.tx ? { proof: proofLine(r.tx), qr: proofUrl(r.tx) } : {})[0] ?? null;
  } catch { return null; }
}

/** Design's six checks on a layout: it becomes a Design frame and checkFrame runs on it, as in /design. */
export function postChecks(kit: HubKit, l: Layout | null): PostCheck[] | null {
  if (!l) return null;
  try {
    const k = kitFromStored(kit);
    const { doc, id } = layoutToFrame(emptyDoc(), k, l, { x: 0, y: 0 }, { scene: "glow" });
    return checkFrame(doc, k, id).checks.map((c) => ({ name: c.name, pass: c.pass, detail: c.detail }));
  } catch { return null; }
}

/** Every post the Hub shows, checked: its checked posts, then (when it takes them) the approved community posts. */
export function trustPosts(hub: Pick<Hub, "kit" | "posts" | "remix">, community: Remix[]): TrustPost[] {
  const own: TrustPost[] = hub.posts.map((p, i) => ({
    id: `post:${p.tx}`, source: "hub", text: p.text, at: p.added ?? null, tx: p.tx, checks: postChecks(hub.kit, hubPostLayout(hub.kit, p, i)),
  }));
  const theirs: TrustPost[] = hub.remix
    ? community.filter((r) => r.status === "approved").map((r) => ({
      id: `remix:${r.id}`, source: "community", text: r.text, at: r.createdAt ?? null, tx: r.figure ? r.tx : null, checks: postChecks(hub.kit, communityLayout(hub.kit, r)),
    }))
    : [];
  return [...own, ...theirs];
}

// ---- the counts ------------------------------------------------------------------------------------------------

export const onBrand = (p: Pick<TrustPost, "checks">) => !!p.checks && p.checks.length > 0 && p.checks.every((c) => c.pass);
/** A proof of the project's own: a real transaction hash that is not Lumeo's example burn. */
export const ownProof = (tx: string | null | undefined): tx is string => !!tx && isTxHash(tx) && !isExampleTx(tx);

export type TrendDay = { day: string; total: number; onBrand: number };
export type TrustStats = {
  total: number;
  sources: Record<TrustSource, number>;
  brand: {
    onBrand: number;
    /** Whole percent of posts on brand, or null with no posts (never 0 % for an empty Hub). */
    pct: number | null;
    /** Posts that could not be laid out in the kit at all (counted as not on brand). */
    undrawable: number;
    /** How many posts fail each check, most first; only checks that failed at least once. */
    fails: { name: string; count: number }[];
    top: { name: string; count: number } | null;
  };
  proof: {
    count: number;
    pct: number | null;
    posts: { tx: string; text: string; source: TrustSource }[];
    /** Posts that name Lumeo's example burn: shown, never counted as proof. */
    example: number;
  };
  trend: { days: TrendDay[]; total: number; onBrand: number; undated: number };
};

const pctOf = (n: number, of: number) => (of ? Math.round((n / of) * 100) : null);
const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);

export function trustStats(posts: TrustPost[], now: Date = new Date()): TrustStats {
  const total = posts.length;
  const sum = overall(posts.map((p) => ({ score: p.checks?.length ? p.checks.filter((c) => c.pass).length / p.checks.length : 0, onBrand: onBrand(p) })));
  const counts = new Map<string, number>();
  for (const p of posts) for (const c of p.checks ?? []) if (!c.pass) counts.set(c.name, (counts.get(c.name) ?? 0) + 1);
  const order = (n: string) => { const i = (CHECK_NAMES as readonly string[]).indexOf(n); return i < 0 ? 99 : i; };
  const fails = [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || order(a.name) - order(b.name));

  const proofs = posts.filter((p) => ownProof(p.tx));
  const example = posts.filter((p) => !!p.tx && isExampleTx(p.tx)).length;

  // Day buckets in UTC, oldest first, ending today.
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = end - (TREND_DAYS - 1) * DAY;
  const days: TrendDay[] = Array.from({ length: TREND_DAYS }, (_, i) => ({ day: dayOf(start + i * DAY), total: 0, onBrand: 0 }));
  let undated = 0;
  for (const p of posts) {
    const t = p.at ? Date.parse(p.at) : NaN;
    if (!Number.isFinite(t)) { undated++; continue; }
    const i = Math.floor((t - start) / DAY);
    if (i < 0 || i >= TREND_DAYS || t > now.getTime()) continue;
    days[i].total++;
    if (onBrand(p)) days[i].onBrand++;
  }
  const inWindow = days.reduce((a, d) => a + d.total, 0);

  return {
    total,
    sources: { hub: posts.filter((p) => p.source === "hub").length, community: posts.filter((p) => p.source === "community").length },
    brand: { onBrand: sum.onBrand, pct: pctOf(sum.onBrand, total), undrawable: posts.filter((p) => !p.checks).length, fails, top: fails[0] ?? null },
    proof: { count: proofs.length, pct: pctOf(proofs.length, total), posts: proofs.map((p) => ({ tx: p.tx!.toLowerCase(), text: p.text, source: p.source })), example },
    trend: { days, total: inWindow, onBrand: days.reduce((a, d) => a + d.onBrand, 0), undated },
  };
}

// ---- words -----------------------------------------------------------------------------------------------------

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The sentences the panel and the card share, so both say the same thing. */
export function trustWords(t: TrustStats) {
  if (!t.total) return null;
  return {
    brand: `${t.brand.onBrand} of ${plural(t.total, "post")} pass${t.brand.onBrand === 1 && t.total === 1 ? "es" : ""} all six kit checks`,
    proof: `${t.proof.count} of ${plural(t.total, "post")} carry a figure checked on Robinhood Chain`,
    top: t.brand.top ? `Fails most: ${t.brand.top.name} (${plural(t.brand.top.count, "post")})` : "No check failed",
    trend: t.trend.total ? `Last ${TREND_DAYS} days: ${t.trend.onBrand} of ${plural(t.trend.total, "post")} on brand` : `No posts added in the last ${TREND_DAYS} days`,
  };
}

// ---- the card image --------------------------------------------------------------------------------------------

export const CARD_W = 1200;
export const CARD_H = 675;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
export const asOfDay = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * The score card as a standalone 16:9 SVG (1200 × 675): the project, its two counts in plain words, the check that
 * fails most, the last 30 days, and the day it was measured. Its gradient id is namespaced so it can sit inline.
 * Null for a Hub with no posts: there is nothing honest to put on a card.
 */
export function trustCardSvg(t: TrustStats, hub: { name: string; slug: string; domain: string }, theme: BadgeTheme, asOf: Date): string | null {
  const w = trustWords(t);
  if (!w) return null;
  const c = BADGE_COLORS[theme];
  const ok = theme === "dark" ? "#34D399" : "#047857";
  const warn = theme === "dark" ? "#FBBF24" : "#B45309";
  const rays = LUMEO_RAYS.map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`).join("");
  const T = (x: number, y: number, size: number, fill: string, s: string, extra = "") => `<text x="${x}" y="${y}" font-family="${BADGE_FONT}" font-size="${size}" fill="${fill}"${extra}>${esc(s)}</text>`;

  // Last 30 days: one column per day, on-brand part in green, the rest in amber; empty days a faint tick.
  const max = Math.max(1, ...t.trend.days.map((d) => d.total));
  const bx = 80, by = 590, bw = 1040, bh = 56, step = bw / TREND_DAYS, colW = step * 0.62;
  const bars = t.trend.days.map((d, i) => {
    const x = (bx + i * step + (step - colW) / 2).toFixed(1);
    if (!d.total) return `<rect x="${x}" y="${by - 2}" width="${colW.toFixed(1)}" height="2" fill="${c.line}"/>`;
    const hAll = Math.max(4, (d.total / max) * bh), hOk = (d.onBrand / d.total) * hAll;
    return `<rect x="${x}" y="${(by - hAll).toFixed(1)}" width="${colW.toFixed(1)}" height="${Math.max(0, hAll - hOk - (hOk > 0 && hOk < hAll ? 2 : 0)).toFixed(1)}" fill="${warn}"/>`
      + `<rect x="${x}" y="${(by - hOk).toFixed(1)}" width="${colW.toFixed(1)}" height="${hOk.toFixed(1)}" fill="${ok}"/>`;
  }).join("");
  const big = (n: number | null) => (n == null ? "–" : `${n}%`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}" role="img" aria-label="${esc(`${hub.name}: ${w.brand}; ${w.proof}. Measured by Lumeo on ${asOfDay(asOf)}.`)}">`
    + `<defs><linearGradient id="lumeo-trust-sunset" gradientUnits="userSpaceOnUse" x1="103.5" y1="0" x2="920.5" y2="0">`
    + `<stop offset="0" stop-color="#FFB627"/><stop offset="0.34" stop-color="#FF6B35"/><stop offset="0.68" stop-color="#E0348C"/><stop offset="1" stop-color="#7B3FE4"/></linearGradient></defs>`
    + `<rect x="1" y="1" width="${CARD_W - 2}" height="${CARD_H - 2}" rx="36" fill="${c.fill}" stroke="${c.line}" stroke-width="2"/>`
    + `<svg x="80" y="56" width="44" height="44" viewBox="0 0 1024 1024"><g stroke="url(#lumeo-trust-sunset)" stroke-width="73.1" stroke-linecap="round">${rays}</g></svg>`
    + T(138, 87, 24, c.muted, `On brand, with proof · lumeo.technology/b/${hub.slug}`)
    + T(80, 166, 56, c.text, clip(hub.name, 30), ` font-weight="800"`)
    + T(80, 204, 24, c.muted, `Official Hub of ${clip(hub.domain, 44)}`)
    // Posts on brand
    + T(80, 328, 112, c.text, big(t.brand.pct), ` font-weight="800"`)
    + T(80, 374, 34, c.text, "posts on brand", ` font-weight="700"`)
    + T(80, 414, 26, c.muted, w.brand)
    + T(80, 450, 26, t.brand.top ? warn : ok, w.top)
    // Posts with proof
    + T(660, 328, 112, c.text, big(t.proof.pct), ` font-weight="800"`)
    + T(660, 374, 34, c.text, "posts with proof", ` font-weight="700"`)
    + T(660, 414, 26, c.muted, `${t.proof.count} of ${plural(t.total, "post")} carry a figure`)
    + T(660, 450, 26, c.muted, "checked on Robinhood Chain")
    // Last 30 days
    + T(80, 506, 24, c.muted, `${w.trend}${t.trend.undated ? ` · ${t.trend.undated} undated` : ""}`)
    + bars
    + T(80, 634, 20, c.muted, `Measured by Lumeo on ${asOfDay(asOf)}, on the posts this Hub shows. A record, not a rating.`)
    + `</svg>`;
}

/** HTML with the card drawn inline, linking to the Hub: no script and nothing loads from Lumeo, like the badge. */
export function trustCardHtml(svg: string, slug: string, width = 600): string {
  const sized = svg.replace(`width="${CARD_W}" height="${CARD_H}"`, `width="${width}" height="${Math.round((width * CARD_H) / CARD_W)}"`);
  return linkTo(hubUrl(slug), "On brand, with proof: Lumeo", sized);
}
