/**
 * Brand alarm's jobs (src/lib/brand-alarm.ts has the rule): compare tokens as discovery meets them, search DEX Screener
 * by name for the ones made before, look where each contract is live, and tell the teams that asked. Chain, network and storage are passed in.
 */
import { alarmMessage, alike, look, type Alike, type Brand, type Live, type SeenToken } from "../../lib/brand-alarm.ts";
import { MAX_NAMED, pageNames } from "../../lib/brand-check.ts";
import { bestByToken, DEXSCREENER, DS_CHAIN, isSharedSite, isTokenizedAsset, readPair, type Claim, type ProjectLinks, type ReadPair } from "../../lib/chain-hub.ts";
import { cleanDomain } from "../../lib/hub.ts";
import { readXProfile } from "../../lib/link-kit.ts";
import { WETH } from "../../lib/pnl.ts";
import { dohResolve, safeFetch, type Resolve } from "../../lib/safe-fetch.ts";
import { say, type Telegram } from "../telegram/alarm.ts";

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
  /** The brand whose alarm goes to this chat, if any. */
  brandOfChat(chat: string): Promise<string | null>;
  /** Every chat with an alarm on, with its brand name. */
  alarmChats(): Promise<{ token: string; name: string; chat: string }[]>;
  /** The Telegram chat to send to; null switches it off. Tokens found so far count as told, so a new chat starts quiet. */
  setAlarm(brand: string, chat: string | null): Promise<void>;
  /** Brands with the alarm on and tokens their team has not been told about. One found less than 15 minutes ago waits until it was looked up. */
  toRing(now: Date, limit: number): Promise<{ token: string; name: string; chat: string; live: Live | null; alikes: Alike[] }[]>;
  told(brand: string, tokens: string[]): Promise<void>;
  /** Forgets a token on both sides: as a brand and as another brand's look-alike. */
  dropAlikes(token: string): Promise<void>;
};

const SEARCH_EVERY_MS = 3 * 86_400_000;
/** A token whose pool is older than this is shown on the page, but is no news. */
const NEWS_MS = 3 * 86_400_000;
const SEARCHES = 6;
const RINGS = 5;
const PROVE_EVERY_MS = 6 * 3_600_000;
const PROVES = 6;
/** Tokens looked up per tick: what one DEX Screener call takes. */
export const PROVE_TOKENS = 30;
/**
 * A Worker run may open 50 connections. The tables, the queries and DEX Screener take up to 20 of them, and one token up
 * to 12: for its website and its X page, two DNS lookups, the page and three redirects each.
 */
const PROVE_CONNECTIONS = 28, PER_TOKEN = 12;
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

type ProveDeps = { store: Pick<AlarmStore, "toProve" | "proved">; fetch: typeof fetch; resolve?: Resolve };
const td = new TextDecoder();

/** One tick of its own: looks for each contract where its own token says to look, the home page of its website and the bio of its X account. Gives the number of brands looked up. */
export async function proveTick(d: ProveDeps & { now?: () => Date }): Promise<number> {
  const now = d.now?.() ?? new Date();
  let left = PROVE_CONNECTIONS;
  const fetchImpl = ((u: string, init?: RequestInit) => { left--; return d.fetch(u, init); }) as typeof fetch;
  const resolve: Resolve = (host) => { left -= 2; return (d.resolve ?? dohResolve)(host); };
  const seen = new Map<string, Promise<string[]>>(), read = new Map<string, Promise<string[] | "many" | null>>();
  /** The contracts a page shows, or null when it did not answer. A page that is gone shows none. */
  const contracts = (url: string, of: (html: string) => string[] | "many" | null) => {
    if (!read.has(url)) read.set(url, safeFetch(url, { maxBytes: 1_500_000, timeoutMs: 8000, accept: "text/html,application/xhtml+xml", fetchImpl, resolve, seen })
      .then((r) => (r.status >= 200 && r.status < 300 ? of(td.decode(r.bytes)) : r.status === 404 || r.status === 410 ? [] : null), () => null));
    return read.get(url)!;
  };
  // A list of tokens (a launchpad, a tracker) shows every one of them, so it is no evidence either way.
  const onSite = (html: string) => { const all = pageNames(html).contracts; return all.length > MAX_NAMED ? "many" : all; };
  const inBio = (html: string) => { const x = readXProfile(html); return x && pageNames(x.bio ?? "").contracts; };
  const liveOf = async (token: string, links: ProjectLinks, claim: Claim | null): Promise<Live> => {
    if (claim && claim.method !== "wallet" && claim.method !== "github") return { on: claim.method === "x" ? `@${claim.subject}` : claim.subject, looked: [], unread: false };
    const host = links.website && !isSharedSite(links.website) ? new URL(links.website).hostname : null;
    const spots = (await Promise.all([
      ...(host ? [contracts(`https://${host}/`, onSite).then((got) => ({ at: cleanDomain(host) ?? host, got }))] : []),
      ...(links.x ? [contracts(`https://x.com/${links.x}`, inBio).then((got) => ({ at: `@${links.x}`, got }))] : []),
    ])).filter((s): s is { at: string; got: string[] | null } => s.got !== "many");
    return { on: spots.find((s) => s.got?.includes(token))?.at ?? null, looked: spots.filter((s) => s.got).map((s) => s.at), unread: spots.some((s) => !s.got) };
  };
  const due: ToProve[] = [];
  for (const b of await d.store.toProve(new Date(now.getTime() - PROVE_EVERY_MS), PROVES)) {
    const room = PROVE_TOKENS - due.reduce((n, x) => n + x.alikes.length, 0);
    if (room > 0) due.push({ ...b, alikes: b.alikes.slice(0, room) });
  }
  if (!due.length) return 0;
  const r = await d.fetch(`${DEXSCREENER}/tokens/v1/${DS_CHAIN}/${[...new Set(due.flatMap((b) => b.alikes))].join(",")}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`DEX Screener answered ${r.status}`);
  const raw: unknown = await r.json();
  // A copy can sit in a pool with any token, and only its links matter here.
  const pairs = bestByToken((Array.isArray(raw) ? raw : []).map((p) => readPair(p, now) ?? readPair({ ...(p as object), quoteToken: { address: WETH } }, now)).filter((p): p is ReadPair => !!p));
  let done = 0;
  // One after the other, so the count of connections is known before the next one. What does not fit is looked up on the next tick.
  for (const b of due) {
    if (left < PER_TOKEN) break;
    const own = await liveOf(b.token, b.links, b.claim), alikes: Record<string, Live> = {};
    for (const t of b.alikes) if (left >= PER_TOKEN) alikes[t] = await liveOf(t, pairs.get(t)?.links ?? { website: null, x: null }, null);
    // A brand's site that is down for an hour still showed its contract the last time.
    await d.store.proved(b.token, own.unread && !own.on && b.live?.on ? b.live : own, alikes, now);
    done++;
  }
  return done;
}

/** One tick: search a few brands' names for tokens made before their page, then tell the teams what is new. */
export async function alarmTick(d: { store: AlarmStore; fetch: typeof fetch; telegram: Telegram | null; now?: () => Date }): Promise<{ searched: number; found: number; told: number }> {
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
  if (d.telegram) for (const b of await d.store.toRing(now, RINGS)) {
    const text = alarmMessage(b, b.alikes);
    let r = await say(d.telegram, b.chat, text);
    const moved = r.movedTo;
    if (moved) r = await say(d.telegram, moved, text);
    if (r.ok) { await (moved ? d.store.setAlarm(b.token, moved) : d.store.told(b.token, b.alikes.map((a) => a.token))); told += b.alikes.length; }
    // The team removed the bot: nowhere to write any more.
    else if (r.gone) await d.store.setAlarm(b.token, null);
  }
  return { searched: done.length, found, told };
}
