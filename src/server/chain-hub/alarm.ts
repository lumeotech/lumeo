/**
 * Brand alarm's jobs (src/lib/brand-alarm.ts has the rule): compare tokens as discovery meets them, search DEX Screener
 * by name for the ones made before, look where each contract is live, and tell the teams that asked. Chain, network and storage are passed in.
 */
import { alarmMessage, alike, discordHook, helloMessage, look, type Alike, type Brand, type Live, type SeenToken } from "../../lib/brand-alarm.ts";
import { MAX_NAMED, pageNames } from "../../lib/brand-check.ts";
import { bestByToken, DEXSCREENER, DS_CHAIN, isSharedSite, isTokenizedAsset, readPair, type Claim, type ProjectLinks, type ReadPair } from "../../lib/chain-hub.ts";
import { cleanDomain } from "../../lib/hub.ts";
import { readXProfile } from "../../lib/link-kit.ts";
import { WETH } from "../../lib/pnl.ts";
import { safeFetch, type Resolve } from "../../lib/safe-fetch.ts";

/** `told`: nobody needs a message about it, because it is old. */
export type FoundAlike = Alike & { brand: string; told: boolean };
/** A brand to look up: its own links and claim, the last answer, and the tokens with its name, never looked up ones first. */
export type ToProve = { token: string; links: ProjectLinks; claim: Claim | null; live: Live | null; alikes: string[] };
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
  /** Brands with a token that was never looked up, or last looked at before `before`; claimed ones first. */
  toProve(before: Date, limit: number): Promise<ToProve[]>;
  proved(brand: string, live: Live, alikes: Record<string, Live>, now: Date): Promise<void>;
  brandLive(brand: string): Promise<Live | null>;
  alarmOn(brand: string): Promise<boolean>;
  /** Null switches it off. Tokens found so far count as told, so a new channel starts quiet. */
  setAlarm(brand: string, hook: string | null): Promise<void>;
  /** Brands with the alarm on and tokens their team has not been told about. One found less than 15 minutes ago waits until it was looked up. */
  toRing(now: Date, limit: number): Promise<{ token: string; name: string; hook: string; live: Live | null; alikes: Alike[] }[]>;
  told(brand: string, tokens: string[]): Promise<void>;
  /** Forgets a token on both sides: as a brand and as another brand's look-alike. */
  dropAlikes(token: string): Promise<void>;
};

const SEARCH_EVERY_MS = 3 * 86_400_000;
/** A token whose pool is older than this is shown on the page, but is no news. */
const NEWS_MS = 3 * 86_400_000;
const SEARCHES = 6;
const RINGS = 10;
const PROVE_EVERY_MS = 6 * 3_600_000;
const PROVES = 6;
/** Tokens looked up per brand and tick: with the brand itself, what one DEX Screener call takes. */
export const PROVE_TOKENS = 29;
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
      if (why && why.length > (rows.get(k)?.why.length ?? 0)) rows.set(k, { brand: b.token, token: t.token, name: t.name, symbol: t.symbol, why, openedAt: t.openedAt, foundAt: now.toISOString(), live: null, told: !t.openedAt || now.getTime() - Date.parse(t.openedAt) > NEWS_MS });
    }
  }
  if (rows.size) await store.addAlikes([...rows.values()]);
  return rows.size;
}

export const seenOf = (p: ReadPair): SeenToken => ({ token: p.token.address, name: p.token.name, symbol: p.token.symbol, links: p.links, openedAt: p.market.pairCreatedAt ? new Date(p.market.pairCreatedAt).toISOString() : null });

const post = (f: typeof fetch, hook: string, message: unknown) => f(hook, { method: "POST", redirect: "manual", headers: { "content-type": "application/json" }, body: JSON.stringify(message), signal: AbortSignal.timeout(8000) });

type ProveDeps = { store: Pick<AlarmStore, "toProve" | "proved">; fetch: typeof fetch; resolve?: Resolve };
const td = new TextDecoder();

/** Looks for each contract where its own token says to look: the home page of its website and the bio of its X account. */
async function prove(d: ProveDeps, now: Date): Promise<number> {
  const seen = new Map<string, Promise<string[]>>(), read = new Map<string, Promise<string[] | "many" | null>>();
  /** The contracts a page shows, or null when it did not answer. A page that is gone shows none. */
  const contracts = (url: string, of: (html: string) => string[] | "many" | null) => {
    if (!read.has(url)) read.set(url, safeFetch(url, { maxBytes: 1_500_000, timeoutMs: 8000, accept: "text/html,application/xhtml+xml", fetchImpl: d.fetch, resolve: d.resolve, seen })
      .then((r) => (r.status >= 200 && r.status < 300 ? of(td.decode(r.bytes)) : r.status === 404 || r.status === 410 ? [] : null), () => null));
    return read.get(url)!;
  };
  // A list of tokens (a launchpad, a tracker) shows every one of them, so it is no evidence either way.
  const onSite = (html: string) => { const all = pageNames(html).contracts; return all.length > MAX_NAMED ? "many" : all; };
  const inBio = (html: string) => { const x = readXProfile(html); return x && pageNames(x.bio ?? "").contracts; };
  const liveOf = async (token: string, links: ProjectLinks, claim: Claim | null): Promise<Live> => {
    if (claim && claim.method !== "wallet") return { on: claim.method === "x" ? `@${claim.subject}` : claim.subject, looked: [], unread: false };
    const host = links.website && !isSharedSite(links.website) ? new URL(links.website).hostname : null;
    const spots = (await Promise.all([
      ...(host ? [contracts(`https://${host}/`, onSite).then((got) => ({ at: cleanDomain(host) ?? host, got }))] : []),
      ...(links.x ? [contracts(`https://x.com/${links.x}`, inBio).then((got) => ({ at: `@${links.x}`, got }))] : []),
    ])).filter((s): s is { at: string; got: string[] | null } => s.got !== "many");
    return { on: spots.find((s) => s.got?.includes(token))?.at ?? null, looked: spots.filter((s) => s.got).map((s) => s.at), unread: spots.some((s) => !s.got) };
  };
  return (await Promise.all((await d.store.toProve(new Date(now.getTime() - PROVE_EVERY_MS), PROVES)).map(async (b) => {
    try {
      const r = await d.fetch(`${DEXSCREENER}/tokens/v1/${DS_CHAIN}/${b.alikes.slice(0, PROVE_TOKENS).join(",")}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) return 0;
      const raw: unknown = await r.json();
      // A copy can sit in a pool with any token, and only its links matter here.
      const pairs = bestByToken((Array.isArray(raw) ? raw : []).map((p) => readPair(p, now) ?? readPair({ ...(p as object), quoteToken: { address: WETH } }, now)).filter((p): p is ReadPair => !!p));
      const own = await liveOf(b.token, b.links, b.claim);
      const alikes = Object.fromEntries(await Promise.all(b.alikes.slice(0, PROVE_TOKENS).map(async (t) => [t, await liveOf(t, pairs.get(t)?.links ?? { website: null, x: null }, null)] as const)));
      // A brand's site that is down for an hour still showed its contract the last time.
      await d.store.proved(b.token, own.unread && !own.on && b.live?.on ? b.live : own, alikes, now);
      return 1;
    } catch { return 0; /* looked up again on the next tick */ }
  }))).reduce((a: number, n) => a + n, 0);
}

/** One tick: search a few brands' names for tokens made before their page, look up where contracts are live, then tell the teams what is new. */
export async function alarmTick(d: { store: AlarmStore; fetch: typeof fetch; resolve?: Resolve; now?: () => Date }): Promise<{ searched: number; found: number; proved: number; told: number }> {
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

  const proved = await prove(d, now);

  let told = 0;
  for (const b of await d.store.toRing(now, RINGS)) {
    let status = 0;
    try { status = (await post(d.fetch, b.hook, alarmMessage(b, b.alikes))).status; } catch { /* told on the next tick */ }
    if (status >= 200 && status < 300) { await d.store.told(b.token, b.alikes.map((a) => a.token)); told += b.alikes.length; }
    // The team deleted the webhook: nothing to post to any more.
    else if (status === 401 || status === 403 || status === 404) await d.store.setAlarm(b.token, null);
  }
  return { searched: done.length, found, proved, told };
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
