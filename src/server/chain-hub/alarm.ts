/**
 * Brand alarm's jobs (src/lib/brand-alarm.ts has the rule): compare tokens as discovery meets them, search DEX Screener
 * by name for the ones made before, and tell the teams that asked. Chain, network and storage are passed in.
 */
import { alarmMessage, alike, discordHook, helloMessage, look, type Alike, type Brand, type SeenToken } from "../../lib/brand-alarm.ts";
import { bestByToken, DEXSCREENER, isTokenizedAsset, readPair, type ReadPair } from "../../lib/chain-hub.ts";

/** `told`: nobody needs a message about it, because it is old. */
export type FoundAlike = Alike & { brand: string; told: boolean };
export type AlarmStore = {
  /** Every page's names and links. Removed pages too, so their tokens are never shown again. */
  brands(): Promise<(Brand & { removed: boolean })[]>;
  /** A token already kept for that brand only changes when it now shares more. */
  addAlikes(rows: FoundAlike[]): Promise<void>;
  /** Newest first. */
  alikesOf(brand: string, limit: number): Promise<Alike[]>;
  /** Pages whose name was never searched, or not since `before`: claimed ones first, then those in the directory. */
  toSearch(before: Date, limit: number): Promise<{ token: string; name: string }[]>;
  searched(tokens: string[], now: Date): Promise<void>;
  alarmOn(brand: string): Promise<boolean>;
  /** Null switches it off. Tokens found so far count as told, so a new channel starts quiet. */
  setAlarm(brand: string, hook: string | null): Promise<void>;
  /** Brands with the alarm on and tokens their team has not been told about. */
  toRing(limit: number): Promise<{ token: string; name: string; hook: string; alikes: Alike[] }[]>;
  told(brand: string, tokens: string[]): Promise<void>;
  /** Forgets a token on both sides: as a brand and as another brand's look-alike. */
  dropAlikes(token: string): Promise<void>;
};

const SEARCH_EVERY_MS = 3 * 86_400_000;
/** A token whose pool is older than this is shown on the page, but is no news. */
const NEWS_MS = 3 * 86_400_000;
const SEARCHES = 6;
const RINGS = 10;
const clean = (s: string) => s.replace(/\p{C}/gu, "").replace(/\s+/g, " ").trim().slice(0, 60);

/** Keeps every token here that uses a brand's name. */
export async function watch(store: Pick<AlarmStore, "brands" | "addAlikes">, seen: SeenToken[], now: Date): Promise<number> {
  if (!seen.length) return 0;
  const all = await store.brands(), gone = new Set(all.filter((b) => b.removed).map((b) => b.token));
  const by = new Map<string, Brand[]>();
  const put = (k: string, b: Brand) => { by.set(k, [...(by.get(k) ?? []), b]); };
  for (const b of all) if (!b.removed) {
    for (const n of new Set(b.names.map(look))) if (n) put(`name ${n}`, b);
    if (look(b.symbol)) put(`ticker ${look(b.symbol)}`, b);
  }
  const rows = new Map<string, FoundAlike>();
  for (const raw of seen) {
    const t = { ...raw, name: clean(raw.name), symbol: clean(raw.symbol) };
    if (!t.name || gone.has(t.token) || isTokenizedAsset(t.name, t.links)) continue;
    for (const b of new Set([...(by.get(`name ${look(t.name)}`) ?? []), ...(by.get(`ticker ${look(t.symbol)}`) ?? [])])) {
      const why = b.token === t.token ? null : alike(b, t), k = `${b.token} ${t.token}`;
      if (why && why.length > (rows.get(k)?.why.length ?? 0)) rows.set(k, { brand: b.token, token: t.token, name: t.name, symbol: t.symbol, why, openedAt: t.openedAt, foundAt: now.toISOString(), told: !t.openedAt || now.getTime() - Date.parse(t.openedAt) > NEWS_MS });
    }
  }
  if (rows.size) await store.addAlikes([...rows.values()]);
  return rows.size;
}

export const seenOf = (p: ReadPair): SeenToken => ({ token: p.token.address, name: p.token.name, symbol: p.token.symbol, links: p.links, openedAt: p.market.pairCreatedAt ? new Date(p.market.pairCreatedAt).toISOString() : null });

const post = (f: typeof fetch, hook: string, message: unknown) => f(hook, { method: "POST", redirect: "manual", headers: { "content-type": "application/json" }, body: JSON.stringify(message), signal: AbortSignal.timeout(8000) });

/** One tick: search a few brands' names for tokens made before their page, then tell the teams what is new. */
export async function alarmTick(d: { store: AlarmStore; fetch: typeof fetch; now?: () => Date }): Promise<{ searched: number; found: number; told: number }> {
  const now = d.now?.() ?? new Date();
  const due = await d.store.toSearch(new Date(now.getTime() - SEARCH_EVERY_MS), SEARCHES);
  const seen: SeenToken[] = [], done: string[] = [];
  for (const b of due) {
    // shortcut: DEX Screener's search answers with 30 pairs from every chain, so a very common name can miss older tokens. New ones are read from the chain.
    try {
      const r = await d.fetch(`${DEXSCREENER}/latest/dex/search?q=${encodeURIComponent(b.name)}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) continue;
      const pairs = ((await r.json()) as { pairs?: unknown[] | null }).pairs ?? [];
      seen.push(...[...bestByToken(pairs.map((p) => readPair(p, now)).filter((p): p is ReadPair => !!p)).values()].map(seenOf));
      done.push(b.token);
    } catch { /* searched again on the next tick */ }
  }
  const found = await watch(d.store, seen, now);
  if (done.length) await d.store.searched(done, now);

  let told = 0;
  for (const b of await d.store.toRing(RINGS)) {
    let status = 0;
    try { status = (await post(d.fetch, b.hook, alarmMessage(b, b.alikes))).status; } catch { /* told on the next tick */ }
    if (status >= 200 && status < 300) { await d.store.told(b.token, b.alikes.map((a) => a.token)); told += b.alikes.length; }
    // The team deleted the webhook: nothing to post to any more.
    else if (status === 401 || status === 403 || status === 404) await d.store.setAlarm(b.token, null);
  }
  return { searched: done.length, found, told };
}

/** Switches a brand's alarm on (after a first message reached the channel) or off. An error in words, or null. */
export async function switchAlarm(b: { token: string; name: string }, input: string, d: { store: Pick<AlarmStore, "setAlarm">; fetch: typeof fetch }): Promise<string | null> {
  if (!input.trim()) { await d.store.setAlarm(b.token, null); return null; }
  const hook = discordHook(input);
  if (!hook) return "Paste a Discord webhook address, like https://discord.com/api/webhooks/…";
  let ok = false;
  try { ok = (await post(d.fetch, hook, helloMessage(b.name))).ok; } catch { /* below */ }
  if (!ok) return "Discord did not accept that webhook. Check that it still exists in the channel's settings, then try again.";
  await d.store.setAlarm(b.token, hook);
  return null;
}
