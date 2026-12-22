/**
 * The Lumeo map (/map): every project with a Hub, drawn as a tower in its own kit colors. Only what a Hub page already
 * shows goes in: name, verified domain, kit colors, the logo's shape. A tower's height says how much of its Hub is filled
 * in, never anything about money or holders.
 *
 * Pure: the database read is in src/server/hub/store.ts, the drawing in src/components/map.
 */
import { isTokenizedAsset, projectPath, type ListItem } from "./chain-hub.ts";
import { hubPath, type HubContent } from "./hub.ts";

/**
 * One project on the map. `done` of `KIT_PARTS` parts of its Hub are filled in.
 * kind "hub": an official Hub its team published (slug, verified domain). kind "chain": a Robinhood Chain Hub page that
 * Lumeo drew from public data (slug is the token, domain ""), claimed by its team or not yet.
 */
export type MapHub = { kind: "hub" | "chain"; slug: string; name: string; domain: string; colors: string[]; aspect: number; done: number; claimed: boolean; logo: boolean };

/** Kit roles for a page whose draft found fewer colors: background, accent, text. */
const NEUTRAL = ["#1b1715", "#d9d2c7", "#f5f1ea"];

/** A listed Robinhood Chain Hub page as the map shows it: no market, pool or trading figures. Null for a tokenized stock or ETF. */
export function chainToMapHub(p: ListItem): MapHub | null {
  if (isTokenizedAsset(p.name, { website: null, x: null })) return null;
  const colors = [0, 1, 2].map((i) => p.colors[i] || NEUTRAL[i]).concat(p.colors[3] ? [p.colors[3]] : []);
  const found = p.colors.filter(Boolean).length;
  return { kind: "chain", slug: p.token, name: p.name, domain: "", colors, aspect: 1, claimed: p.claimed, logo: p.hasLogo, done: Number(p.hasLogo && found >= 3) + Number(found >= 4) };
}

/** Official Hubs first (they stand nearest the coin), then claimed chain pages, then the rest in the order Lumeo listed them. */
export function mapOrder(hubs: MapHub[], chain: ListItem[]): MapHub[] {
  const rows = [...chain].sort((a, b) => Number(b.claimed) - Number(a.claimed) || a.listedAt.localeCompare(b.listedAt) || a.token.localeCompare(b.token));
  return [...hubs, ...rows.map(chainToMapHub).filter((h): h is MapHub => !!h)];
}

/** Where a tower's Hub page is, its logo, and the one line under its name. */
export const mapHref = (h: MapHub) => (h.kind === "hub" ? hubPath(h.slug) : projectPath(h.slug));
export const mapLogo = (h: MapHub) => (!h.logo ? null : h.kind === "hub" ? `/api/hub/${h.slug}/logo` : `/api/chain-hub/${h.slug}/logo`);
export const mapNote = (h: MapHub) => (h.kind === "hub" ? `Hub verified by ${h.domain}` : h.claimed ? "Robinhood Chain Hub, claimed by its team" : "Robinhood Chain Hub, not claimed yet");

/** What a full Hub has, in the words the page uses. */
export const KIT_PARTS = [
  "Logo and colors",
  "A fourth color",
  "A tagline",
  "An official link",
  "Three official links",
  "A checked post",
  "A build record",
  "Open to community remixes",
] as const;

/** Which parts of a Hub are filled in, in KIT_PARTS order. Takes content without the logo file (the list leaves it out). */
export function kitParts(c: Pick<HubContent, "tagline" | "kit" | "links" | "posts" | "remix" | "record">): boolean[] {
  const links = c.links?.length ?? 0;
  return [
    (c.kit?.colors?.length ?? 0) >= 3,
    (c.kit?.colors?.length ?? 0) >= 4,
    !!c.tagline?.trim(),
    links >= 1,
    links >= 3,
    (c.posts?.length ?? 0) >= 1,
    (c.record?.repos?.length ?? 0) > 0 || !!c.record?.hey,
    c.remix === true,
  ];
}

/** A stored Hub as the map shows it. */
export function toMapHub(slug: string, domain: string, c: HubContent): MapHub {
  return {
    kind: "hub", slug, domain, name: c.name, claimed: true, logo: true,
    colors: c.kit.colors.slice(0, 4),
    aspect: Number(c.kit.logo?.aspect) || 1,
    done: kitParts(c).filter(Boolean).length,
  };
}

/** Tower height in scene units: every Hub stands, a full one about three times as tall. */
export const towerHeight = (done: number) => 1.1 + (Math.max(0, Math.min(done, KIT_PARTS.length)) / KIT_PARTS.length) * 2.4;

/**
 * Grid cell of the n-th project (0-based), walking out from the middle in square rings, so the first Hubs stand nearest
 * the center. The center cell (0, 0) is Lumeo's own.
 */
export function plot(n: number): [number, number] {
  const k = n + 1;
  const ring = Math.ceil((Math.sqrt(k + 1) - 1) / 2);
  const side = 2 * ring, before = (2 * ring - 1) ** 2 - 1, i = k - 1 - before;
  const edge = Math.floor(i / side), t = (i % side) + 1 - ring;
  return edge === 0 ? [ring, t] : edge === 1 ? [-t, ring] : edge === 2 ? [-ring, -t] : [t, -ring];
}

/** How many open plots the map shows after the last project: room for the next ones. */
export const OPEN_PLOTS = 6;

/** Projects whose name, slug or domain contain the words, best matches first (name start, then anywhere). */
export function searchHubs<T extends Pick<MapHub, "name" | "slug" | "domain">>(hubs: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const rank = (h: T) => {
    const name = h.name.toLowerCase();
    if (name.startsWith(q) || h.slug.startsWith(q)) return 0;
    if (name.includes(q) || h.slug.includes(q)) return 1;
    return h.domain.includes(q) ? 2 : -1;
  };
  return hubs.map((h) => [h, rank(h)] as const).filter(([, r]) => r >= 0).sort((a, b) => a[1] - b[1] || a[0].name.localeCompare(b[0].name)).map(([h]) => h);
}
