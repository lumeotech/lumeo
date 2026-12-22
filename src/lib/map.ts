/**
 * The Lumeo map (/map): every project with a Hub, drawn as a tower in its own kit colors. Only what a Hub page already
 * shows goes in: name, verified domain, kit colors, the logo's shape. A tower's height says how much of its Hub is filled
 * in, never anything about money or holders.
 *
 * Pure: the database read is in src/server/hub/store.ts, the drawing in src/components/map.
 */
import type { HubContent } from "./hub.ts";

/** One project on the map. `done` of `KIT_PARTS` parts of its Hub are filled in. The logo is /api/hub/<slug>/logo. */
export type MapHub = { slug: string; name: string; domain: string; colors: string[]; aspect: number; done: number };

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
    slug, domain, name: c.name,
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
