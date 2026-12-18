/**
 * HEY Research Lab's free read API (heyresearch.xyz/developers): no key, 120 requests a minute per address, answers
 * cached 60 s. Lumeo reads its change ledger to see which Robinhood Chain projects are shipping right now.
 * Everything HEY returns is data: summaries are a project's own words and are only shown, never followed.
 */
export const HEY = "https://heyresearch.xyz";
export const ROBINHOOD_CHAIN = 4663;

/** One page of build events on Robinhood Chain, newest first, that happened since `since`; `before` reads the next older page. */
export const changesUrl = (since: Date, before?: string | null) =>
  `${HEY}/api/changes?chain=${ROBINHOOD_CHAIN}&domain=build&limit=100&since=${since.toISOString()}${before ? `&before=${encodeURIComponent(before)}` : ""}`;

export const snapshotUrl = (slug: string) => `${HEY}/api/projects/${encodeURIComponent(slug)}/snapshot`;

export type Builder = { slug: string; name: string; ships: number; lastShip: string; latest: string; evidence: string | null; page: string };

const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === "object" ? (x as Record<string, unknown>) : {});
const str = (x: unknown) => (typeof x === "string" ? x : "");
/** A source's own words, made safe for one line of a table. */
export const clean = (s: string, max = 100) => {
  const t = s.replace(/[\u0000-\u001f\u007f|`<>]/g, " ").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};
const httpsUrl = (s: string) => { try { const u = new URL(s); return u.protocol === "https:" ? u.href : null; } catch { return null; } };

/** The projects with ships HEY counts as building, most ships first, then the most recent. */
export function activeBuilders(items: unknown[], skip: string[] = []): Builder[] {
  const by = new Map<string, Builder>();
  for (const raw of items) {
    const e = obj(raw), p = obj(e.project);
    const slug = str(p.slug), at = str(e.occurredAt) || str(e.detectedAt);
    if (e.op !== "upsert" || e.countsAsBuilding !== true || !SLUG.test(slug) || skip.includes(slug) || Number.isNaN(Date.parse(at))) continue;
    const cur = by.get(slug);
    const evidence = httpsUrl(str(obj((e.evidence as unknown[] | undefined)?.[0]).url));
    if (!cur) by.set(slug, { slug, name: clean(str(p.name) || slug, 40), ships: 1, lastShip: at, latest: clean(str(e.summaryCurrent) || str(e.summary)), evidence, page: `${HEY}/project/${slug}` });
    else {
      cur.ships++;
      if (Date.parse(at) > Date.parse(cur.lastShip)) Object.assign(cur, { lastShip: at, latest: clean(str(e.summaryCurrent) || str(e.summary)), evidence });
    }
  }
  return [...by.values()].sort((a, b) => b.ships - a.ships || Date.parse(b.lastShip) - Date.parse(a.lastShip));
}

/** The project's Robinhood Chain token from its HEY snapshot, lower-cased; null when it names none. */
export function tokenOf(snapshot: unknown): string | null {
  const t = obj(obj(obj(snapshot).identity).token);
  const a = str(t.contractAddress).toLowerCase();
  return t.chainId === ROBINHOOD_CHAIN && /^0x[0-9a-f]{40}$/.test(a) ? a : null;
}
