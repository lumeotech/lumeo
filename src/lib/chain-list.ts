import type { ListItem } from "./chain-hub.ts";
import { hexToRgb, hsl } from "./color.ts";

/**
 * How a visitor looks at the Robinhood Chain Hub's directory: view, filters, sort, search and how far down, all kept in
 * the page's address so a view can be shared and the back button works. Pure; src/components/chain-hub/Directory.tsx
 * reads and writes the address.
 */
export const VIEWS = ["brands", "table"] as const;
export type View = (typeof VIEWS)[number];

export const SORTS = { volume: "Most traded", liquidity: "Deepest pool", trades: "Most trades", new: "Newest listed" } as const;
export type Sort = keyof typeof SORTS;

/** Minimum liquidity steps, in dollars. The bar to be listed is already $5,000. */
export const LIQUIDITY = [0, 10_000, 50_000, 100_000, 500_000] as const;

/** Color families by hue; `swatch` stands for the family in the filter. */
export const FAMILIES = {
  red: { label: "Red", swatch: "#E5383B", from: 345 }, orange: { label: "Orange", swatch: "#F98B30", from: 16 }, yellow: { label: "Yellow", swatch: "#F2C230", from: 43 },
  green: { label: "Green", swatch: "#27B35F", from: 68 }, teal: { label: "Teal", swatch: "#2BC4BE", from: 162 }, blue: { label: "Blue", swatch: "#3B7DF0", from: 195 },
  purple: { label: "Purple", swatch: "#8B5CF6", from: 250 }, pink: { label: "Pink", swatch: "#EC5FA8", from: 298 }, mono: { label: "Black and white", swatch: "linear-gradient(135deg,#111 50%,#F5F5F5 50%)", from: null },
} as const;
export type Family = keyof typeof FAMILIES;

/** The family a brand belongs to: its accent's, or "mono" when its site has no color. Null when no kit was read. */
export function familyOf(colors: string[]): Family | null {
  if (!colors.some(Boolean)) return null;
  const [h, s] = colors[1] ? hsl(hexToRgb(colors[1])) : [0, 0];
  if (s < 0.12) return "mono";
  const hues = Object.entries(FAMILIES).flatMap(([id, f]) => (f.from === null ? [] : [[f.from, id as Family] as const])).sort((a, b) => b[0] - a[0]);
  return hues.find(([from]) => h >= from)?.[1] ?? "red";
}

/** The directory's address as last seen in this tab, so a project page's back link returns to the same view. */
export const BACK_KEY = "lumeo.chainhub.back";

export const PAGE = 24;
export type Query = { view: View | null; q: string; kit: boolean; x: boolean; fresh: boolean; claimed: boolean; liquidity: number; color: Family | null; sort: Sort; show: number };
export const ALL: Query = { view: null, q: "", kit: false, x: false, fresh: false, claimed: false, liquidity: 0, color: null, sort: "volume", show: PAGE };

const pick = <T extends string>(v: string | null, of: readonly T[]): T | null => (of.includes(v as T) ? (v as T) : null);

/** Reads an address's query string; anything unknown falls back to the default. */
export function readQuery(search: string): Query {
  const p = new URLSearchParams(search), on = (k: string) => p.get(k) === "1", show = Number(p.get("show"));
  return {
    view: pick(p.get("view"), VIEWS), q: (p.get("q") ?? "").slice(0, 80), kit: on("kit"), x: on("x"), fresh: on("new"), claimed: on("claimed"),
    liquidity: LIQUIDITY.find((n) => n === Number(p.get("min"))) ?? 0, color: pick(p.get("color"), Object.keys(FAMILIES) as Family[]),
    sort: pick(p.get("sort"), Object.keys(SORTS) as Sort[]) ?? "volume", show: Number.isFinite(show) ? Math.min(600, Math.max(1, Math.ceil(show / PAGE)) * PAGE) : PAGE,
  };
}

/** The query string for a view, with only what differs from the default: "" or "?color=green&min=50000". */
export function writeQuery(v: Query): string {
  const p = new URLSearchParams();
  if (v.view) p.set("view", v.view);
  if (v.q.trim()) p.set("q", v.q.trim());
  for (const [k, on] of [["kit", v.kit], ["x", v.x], ["new", v.fresh], ["claimed", v.claimed]] as const) if (on) p.set(k, "1");
  if (v.liquidity) p.set("min", String(v.liquidity));
  if (v.color) p.set("color", v.color);
  if (v.sort !== "volume") p.set("sort", v.sort);
  if (v.show > PAGE) p.set("show", String(v.show));
  return p.size ? `?${p}` : "";
}

const WEEK = 7 * 86_400_000;
export const isFresh = (p: ListItem, now: number) => !!p.market?.pairCreatedAt && now - p.market.pairCreatedAt < WEEK;

/** The projects a view shows: every filter that is on has to fit. */
export function choose(all: ListItem[], v: Query, now: number): ListItem[] {
  const s = v.q.trim().toLowerCase().replace(/^[$@]/, "");
  const by = (p: ListItem) => (v.sort === "new" ? Date.parse(p.listedAt) : p.market?.[v.sort === "volume" ? "volume24hUsd" : v.sort === "liquidity" ? "liquidityUsd" : "trades24h"] ?? 0);
  return all.filter((p) => (!v.kit || p.hasLogo) && (!v.x || !!p.x) && (!v.fresh || isFresh(p, now)) && (!v.claimed || p.claimed)
    && (p.market?.liquidityUsd ?? 0) >= v.liquidity && (!v.color || familyOf(p.colors) === v.color)
    && (!s || [p.name, p.symbol, p.token, p.x ?? ""].some((t) => t.toLowerCase().includes(s)))).sort((a, b) => by(b) - by(a));
}
