/**
 * Brand check's network half: DEX Screener for tokens and the links they list, each token's home page for what it
 * names, X's oEmbed for who wrote a post, and the Hub for claims. Read fresh each time; the question is not stored. A token
 * that clears the Hub's bar and has no page yet gets one, so its team has something to claim.
 */
import { barProblem, bestByToken, DEXSCREENER, DS_CHAIN, oembedUrl, readPair, xHandleOfUrl, type ReadPair } from "../../lib/chain-hub.ts";
import { cleanDomain } from "../../lib/hub.ts";
import { AskError, byVerdict, judgeToken, MAX_NAMED, pageNames, parseAsk, saySite, sayTicker, sayToken, sayX, siteState, type Answer, type PageNames, type TokenAnswer } from "../../lib/brand-check.ts";
import { WETH } from "../../lib/pnl.ts";
import { safeFetch, type Resolve } from "../../lib/safe-fetch.ts";
import { newPage, type ChainStore } from "./service.ts";

/** Tokens judged per question: each costs one page read. */
const MAX_TOKENS = 6;
const td = new TextDecoder();

export type BrandCheckDeps = { store: Pick<ChainStore, "projects" | "tokensOfX" | "tokensOfSymbol" | "saveProjects"> | null; fetch: typeof fetch; resolve?: Resolve; now?: () => Date; wait?: (ms: number) => Promise<void> };

export async function checkBrand(input: string, d: BrandCheckDeps): Promise<Answer> {
  let ask = parseAsk(input);
  if ("error" in ask) throw new AskError(ask.error);
  // An X account typed without its @ reads as a ticker. When the Hub knows the account and no such ticker, it is the account.
  if (ask.kind === "ticker" && d.store && !input.includes("$")) {
    const handle = ask.symbol.toLowerCase(), [accounts, tickers] = await Promise.all([d.store.tokensOfX(handle), d.store.tokensOfSymbol(ask.symbol)]);
    if (accounts.length && !tickers.length) ask = { kind: "x", handle };
  }
  const now = d.now?.() ?? new Date();

  const wait = d.wait ?? ((ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)));
  /** Null when DEX Screener refused twice: it limits by address, and a Worker shares its address with other sites. */
  const ds = async (path: string): Promise<unknown[] | null> => {
    for (let n = 0; n < 2; n++) {
      if (n) await wait(400);
      try {
        const r = await d.fetch(`${DEXSCREENER}${path}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(6000) });
        if (!r.ok) continue;
        const j: unknown = await r.json();
        return Array.isArray(j) ? j : ((j as { pairs?: unknown[] | null }).pairs ?? []);
      } catch { /* again, then the Hub */ }
    }
    return null;
  };
  /** The Hub's own reading, an hour old at most, instead. What it does not know either is an error, never "not found". */
  const fromHub = async (tokens: string[]): Promise<Map<string, ReadPair>> => {
    const rows = d.store && tokens.length ? await d.store.projects(tokens) : [];
    const got = new Map(rows.flatMap((p) => (p.status !== "removed" && p.market ? [[p.token, { token: { address: p.token, name: p.name, symbol: p.symbol }, market: p.market, links: p.links }] as [string, ReadPair]] : [])));
    if (!got.size) throw new AskError("DEX Screener did not answer. Try again in a minute.", 502);
    return got;
  };
  // The Hub reads pools against ETH, WETH or USDG. A copy can sit in a pool with any other token, so its base token counts here too.
  const read = (raw: unknown[]) => bestByToken(raw.map((p) => readPair(p, now) ?? readPair({ ...(p as object), quoteToken: { address: WETH } }, now)).filter((p): p is ReadPair => !!p));
  const byAddress = async (tokens: string[]) => {
    if (!tokens.length) return new Map<string, ReadPair>();
    const raw = await ds(`/tokens/v1/${DS_CHAIN}/${tokens.slice(0, 30).join(",")}`);
    return raw ? read(raw) : fromHub(tokens);
  };
  // shortcut: DEX Screener's search answers with 30 pairs from every chain, so a very common ticker can miss contracts here.
  const byTicker = async (symbol: string) => {
    const raw = await ds(`/latest/dex/search?q=${encodeURIComponent(symbol)}`);
    return raw ? new Map([...read(raw)].filter(([, p]) => p.token.symbol.toUpperCase() === symbol)) : fromHub(d.store ? await d.store.tokensOfSymbol(symbol) : []);
  };

  // One read per site and question. Only the home page counts: a page deeper in can be a listing anyone made.
  const pages = new Map<string, Promise<PageNames | null>>(), seen = new Map<string, Promise<string[]>>();
  const page = (host: string) => {
    if (!pages.has(host)) pages.set(host, safeFetch(`https://${host}/`, { maxBytes: 1_500_000, timeoutMs: 8000, accept: "text/html,application/xhtml+xml", fetchImpl: d.fetch, resolve: d.resolve, seen })
      .then((r) => (r.status >= 200 && r.status < 300 ? pageNames(td.decode(r.bytes)) : null), () => null));
    return pages.get(host)!;
  };

  /** Verdicts for these tokens, each compared with the others that share its ticker. `first` is judged even past the limit. */
  const judge = async (found: Map<string, ReadPair>, first?: string): Promise<TokenAnswer[]> => {
    const all = [...found.values()].sort((a, b) => Number(b.token.address === first) - Number(a.token.address === first) || b.market.liquidityUsd - a.market.liquidityUsd);
    const some = all.slice(0, MAX_TOKENS);
    const rows = d.store ? await d.store.projects(some.map((p) => p.token.address)) : [];
    const known = new Map(rows.filter((p) => p.status !== "removed").map((p) => [p.token, p]));
    const fresh = some.filter((p) => !rows.some((k) => k.token === p.token.address) && !barProblem(p.market, p.links, now, p.token.name)).map((p) => newPage(p, null, now));
    if (d.store && fresh.length) {
      await d.store.saveProjects(fresh);
      for (const p of fresh) known.set(p.token, p);
    }
    return (await Promise.all(some.map(async (p): Promise<TokenAnswer> => {
      const { address: token, name, symbol } = p.token, hub = known.get(token);
      const website = p.links.website ? cleanDomain(p.links.website) : null;
      const names = p.links.website ? await page(new URL(p.links.website).hostname) : null;
      const twins = all.filter((o) => o.token.symbol.toUpperCase() === symbol.toUpperCase()).map((o) => o.token.address);
      return {
        token, name, symbol, website, x: p.links.x, xOnSite: !!p.links.x && !!names?.handles.includes(p.links.x), unread: !!website && !names, hub: !!hub,
        ...judgeToken({ symbol, website, claim: hub?.claim ?? null, site: website ? siteState(token, twins, names) : { state: "none", other: null } }),
      };
    }))).sort(byVerdict);
  };
  const answer = (words: Pick<Answer, "tone" | "title" | "detail">, tokens: TokenAnswer[]): Answer => ({ ask, ...words, tokens, checkedAt: now.toISOString() });

  if (ask.kind === "token") {
    const self = (await byAddress([ask.token])).get(ask.token);
    if (!self) return answer(sayToken(ask.token, []), []);
    // The others with its ticker only help to name a copy: without them the token is judged on its own.
    const twins = self.token.symbol ? await byTicker(self.token.symbol.toUpperCase()).catch(() => []) : [];
    const tokens = await judge(new Map([...twins, [ask.token, self]]), ask.token);
    return answer(sayToken(ask.token, tokens), tokens.sort((a, b) => Number(b.token === ask.token) - Number(a.token === ask.token)));
  }
  if (ask.kind === "ticker") {
    const found = await byTicker(ask.symbol), tokens = await judge(found);
    return answer(sayTicker(ask.symbol, tokens, found.size), tokens);
  }
  if (ask.kind === "site") {
    const names = await page(ask.domain) ?? await page(`www.${ask.domain}`), many = !!names && names.contracts.length > MAX_NAMED;
    const shown = names && !many ? [...await byAddress(names.contracts)] : [];
    // A home page can show other projects' contracts too: only the brands that list this site are its own.
    const own = shown.filter(([, p]) => p.links.website && cleanDomain(p.links.website) === ask.domain);
    const tokens = await judge(new Map(own.length ? own : shown.slice(0, 1)));
    return answer(saySite(ask.domain, tokens, !!names, many), tokens);
  }

  // An X account, or the one that wrote the post.
  let handle = ask.handle;
  if (ask.kind === "post") {
    let j: { author_url?: unknown } | null = null;
    try {
      const r = await d.fetch(oembedUrl(ask.url), { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
      j = r.ok ? await r.json() : null;
    } catch { /* below */ }
    const author = typeof j?.author_url === "string" ? xHandleOfUrl(j.author_url) : null;
    if (!author) throw new AskError("X did not show that post. Check that it is public, then try again.", 502);
    handle = author;
  }
  const listed = d.store ? await d.store.tokensOfX(handle) : [];
  // The Hub's copy of the link can be an hour old: only tokens that list the account now count.
  const tokens = await judge(new Map([...(await byAddress(listed))].filter(([, p]) => p.links.x === handle)));
  const claims = d.store && tokens.length ? await d.store.projects(tokens.map((t) => t.token)) : [];
  const claimedWith = claims.some((p) => p.claim?.method === "x" && p.claim.subject === handle);
  return answer(sayX(handle, tokens, claimedWith, ask.kind === "post" ? { linked: ask.handle } : null), tokens);
}
