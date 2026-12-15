import assert from "node:assert/strict";
import { test } from "node:test";
import {
  barProblem, bestByToken, CHAIN_TOPIC, claimCode, claimRecord, cleanTeam, draftFrom, draftLogos, exampleLine, isSharedSite, launchOf, linksOf, listColors, oembedProves, poolsFromLogs,
  postRef, projectMeta, projectSide, readPair, V3_FACTORY, xHandleOfUrl, type ChainLog, type ListItem,
} from "../src/lib/chain-hub.ts";
import { hashKey, newOwnerKey } from "../src/lib/hub.ts";
import { POOL_MANAGER, TOPIC, WETH } from "../src/lib/pnl.ts";
import { alarmMessage, alike, brandText, callOf, callText, whyText, type Brand, type Live, type SeenToken } from "../src/lib/brand-alarm.ts";
import { alarmTick, proveTick, watch, type FoundAlike } from "../src/server/chain-hub/alarm.ts";
import { patient } from "../src/server/chain-hub/patient.ts";
import { alarmCode, alarmLink, connect, startCode, telegram } from "../src/server/telegram/alarm.ts";
import { alarm, claim, discover, draftTick, takedown, update, type ChainStore, type PoolRow, type StoredProject, type Takedown } from "../src/server/chain-hub/service.ts";

const NOW = new Date("2026-12-12T12:00:00Z");
const TOKEN = "0x5be717bedbd31be918e7ba830da24b851055454d";
const LAUNCHER = "0x57ab602dd3221ad5913d0b0cfcbbbea51cdbe6d7";
const POOL_ID = "0x958e79bb1cd5c076adbb378a866f4a2f6b5b94be1a9e290d9a7b270a74e02d04";
const pad = (a: string) => `0x${a.slice(2).padStart(64, "0")}`;
const ZERO = "0x0000000000000000000000000000000000000000";
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const initLog = (id: string, c0: string, c1: string, tx = "0xaa"): ChainLog => ({ address: POOL_MANAGER, topics: [CHAIN_TOPIC.initialize, id, pad(c0), pad(c1)], data: "0x", transactionHash: tx, blockNumber: "0x10" });
const v3Log = (t0: string, t1: string, pool: string): ChainLog => ({ address: V3_FACTORY, topics: [CHAIN_TOPIC.poolCreated, pad(t0), pad(t1), pad("0x0bb8")], data: `0x${"0".repeat(63)}a${pool.slice(2).padStart(64, "0")}`, transactionHash: "0xbb", blockNumber: "0x11" });

const pair = (over: Record<string, unknown> = {}) => ({
  chainId: "robinhood", dexId: "uniswap", url: `https://dexscreener.com/robinhood/${POOL_ID}`, pairAddress: POOL_ID,
  baseToken: { address: "0x5Be717BedBd31BE918E7bA830dA24b851055454d", name: "Lumeo", symbol: "LUMEO" }, quoteToken: { address: ZERO, name: "Ether", symbol: "ETH" },
  txns: { h24: { buys: 21, sells: 11 } }, volume: { h24: 2958.93 }, liquidity: { usd: 10478.63 }, pairCreatedAt: Date.parse("2026-12-07T12:57:00Z"),
  info: { websites: [{ url: "https://lumeo.technology/", label: "Website" }], socials: [{ url: "https://x.com/lumeotechnology", type: "twitter" }] },
  ...over,
});

test("logs: v4 Initialize, v3 PoolCreated and swaps become pools, with the project side picked", () => {
  const swapV4: ChainLog = { address: POOL_MANAGER, topics: [CHAIN_TOPIC.swapV4, POOL_ID], data: "0x", transactionHash: "0xcc", blockNumber: "0x12" };
  const swapV3: ChainLog = { address: "0x" + "12".repeat(20), topics: [CHAIN_TOPIC.swapV3], data: "0x", transactionHash: "0xdd", blockNumber: "0x12" };
  const fake: ChainLog = { ...initLog("0x" + "ee".repeat(32), ZERO, TOKEN), address: "0x" + "99".repeat(20) };
  const pools = poolsFromLogs([swapV4, initLog(POOL_ID, ZERO, TOKEN), v3Log(WETH, "0x" + "34".repeat(20), "0x" + "56".repeat(20)), swapV3, fake]);
  assert.equal(pools.length, 3, "an Initialize from another contract is ignored; a pool made and swapped is one entry");
  const v4 = pools.find((p) => p.pool === POOL_ID)!;
  assert.deepEqual([v4.via, v4.tokens], ["v4", [ZERO, TOKEN]]);
  const v3 = pools.find((p) => p.via === "v3")!;
  assert.equal(v3.pool, "0x" + "56".repeat(20));
  assert.equal(projectSide(v3.tokens!), "0x" + "34".repeat(20));
  assert.equal(pools.find((p) => p.via === "swap")!.pool, "0x" + "12".repeat(20));
  assert.equal(projectSide([ZERO, WETH]), null);
  assert.equal(projectSide([TOKEN, "0x" + "34".repeat(20)]), null);
});

test("launch wallet: only when the token minted in the transaction that made its pool", () => {
  const mint = { address: TOKEN, topics: [TOPIC.transfer, pad(ZERO), pad(LAUNCHER)] };
  const r = { from: LAUNCHER.toUpperCase().replace("0X", "0x"), transactionHash: "0xCB", blockNumber: "0x7e2333c", logs: [mint] };
  assert.deepEqual(launchOf(r, TOKEN), { wallet: LAUNCHER, tx: "0xcb", block: 0x7e2333c });
  assert.equal(launchOf({ ...r, logs: [{ ...mint, topics: [TOPIC.transfer, pad(LAUNCHER), pad(ZERO)] }] }, TOKEN), null, "a transfer is not a mint");
  assert.equal(launchOf({ ...r, logs: [{ ...mint, address: WETH }] }, TOKEN), null, "another token minting proves nothing");
  assert.equal(launchOf(null, TOKEN), null);
});

test("DEX Screener: the project side, figures, links, and the bar", () => {
  const r = readPair(pair(), NOW)!;
  assert.equal(r.token.address, TOKEN);
  assert.deepEqual([r.market.liquidityUsd, r.market.trades24h, r.market.volume24hUsd], [10478.63, 32, 2958.93]);
  assert.deepEqual(r.links, { website: "https://lumeo.technology/", x: "lumeotechnology" });
  assert.equal(barProblem(r.market, r.links, NOW, r.token.name), null);
  assert.match(barProblem({ ...r.market, liquidityUsd: 4999 }, r.links, NOW, r.token.name)!, /liquidity/);
  assert.match(barProblem({ ...r.market, trades24h: 19 }, r.links, NOW, r.token.name)!, /trades/);
  assert.match(barProblem({ ...r.market, pairCreatedAt: NOW.getTime() - 3_600_000 }, r.links, NOW, r.token.name)!, /24 hours/);
  assert.match(barProblem(r.market, { website: null, x: null }, NOW, r.token.name)!, /website or X/);
  assert.match(barProblem(r.market, r.links, NOW, "NVIDIA Tokenized Stock (Robinhood)")!, /tokenized/, "Robinhood's stock tokens are not projects");
  assert.match(barProblem(r.market, r.links, NOW, "SPDR Gold Shares Tokenized ETF (Robinhood)")!, /tokenized/);
  assert.match(barProblem(r.market, { website: "https://robinhood.com/us/en/stocks/NVDA/", x: null }, NOW, "NVDA")!, /tokenized/);
  assert.equal(barProblem(r.market, r.links, NOW, "Hooked Bitcoin"), null);
  assert.equal(readPair(pair({ chainId: "base" }), NOW), null);
  assert.equal(readPair(pair({ baseToken: { address: WETH } }), NOW), null, "WETH against ETH is not a project");
  const flipped = readPair(pair({ baseToken: { address: ZERO, symbol: "ETH" }, quoteToken: { address: TOKEN, name: "Lumeo", symbol: "LUMEO" } }), NOW)!;
  assert.equal(flipped.token.symbol, "LUMEO");
  const deep = readPair(pair({ pairAddress: "0x" + "77".repeat(20), liquidity: { usd: 50_000 }, info: {} }), NOW)!;
  const best = bestByToken([r, deep]).get(TOKEN)!;
  assert.equal(best.market.liquidityUsd, 50_000);
  assert.equal(best.links.x, "lumeotechnology", "links from every pair of the token");
});

test("links: https websites and X profiles only", () => {
  assert.deepEqual(linksOf({ websites: [{ url: "http://a.xyz" }, { url: "https://192.168.0.1/" }, { url: "https://b.xyz/app" }], socials: [{ type: "telegram", url: "https://t.me/x" }, { type: "twitter", url: "https://twitter.com/Orbit_X" }] }), { website: "https://b.xyz/app", x: "orbit_x" });
  assert.equal(xHandleOfUrl("https://x.com/home"), null);
  assert.equal(xHandleOfUrl("https://x.com/orbit/status/1"), null);
  assert.equal(xHandleOfUrl("https://mobile.twitter.com/orbit?s=1"), "orbit");
});

test("claim records and the X post check", async () => {
  const keyHash = await hashKey(newOwnerKey());
  assert.equal(claimRecord(TOKEN.toUpperCase().replace("0X", "0x"), keyHash), `lumeo-claim=${TOKEN};key=${keyHash}`);
  assert.equal(claimCode(keyHash).length, "lumeo-claim:".length + 24);
  assert.deepEqual(postRef("https://twitter.com/Orbit/status/1866000000000000001?s=20"), { handle: "orbit", id: "1866000000000000001", url: "https://x.com/Orbit/status/1866000000000000001" });
  assert.equal(postRef("https://x.com/orbit"), null);
  assert.equal(postRef("http://x.com/orbit/status/123456"), null);
  const html = `<blockquote><p>Claiming our page ${claimCode(keyHash)}</p></blockquote>`;
  assert.ok(oembedProves({ author_url: "https://x.com/Orbit", html }, "orbit", claimCode(keyHash)));
  assert.ok(!oembedProves({ author_url: "https://x.com/someone", html }, "orbit", claimCode(keyHash)), "the author decides, not the link sent");
  assert.ok(!oembedProves({ author_url: "https://x.com/orbit", html: "<p>hello</p>" }, "orbit", claimCode(keyHash)));
});

test("unclaimed pages never read as the project's own; examples use the site's words or a plain fact", () => {
  const p = { name: "Orbit", symbol: "ORB", claim: null, team: null };
  assert.match(projectMeta(p).title, /unclaimed/);
  assert.match(projectMeta(p).description, /Not made or endorsed by Orbit/);
  assert.match(projectMeta({ ...p, claim: { method: "x", subject: "orbit", at: "" } }).title, /claimed by the team/);
  assert.deepEqual(exampleLine({ name: "Orbit", draft: null }), { text: "Orbit on Robinhood Chain", from: "the token's name" });
  const draft = draftFrom({ source: "orbit.xyz", name: "Orbit", description: null, headings: ["Hi", "Trade every stock in one tap"], logos: [{ src: PNG, label: "Logo", aspect: null }, { src: "x".repeat(400_000), label: "Big", aspect: 1 }], colors: [], fonts: null, notes: [] }, NOW);
  assert.ok(draft.ok && draft.logos.length === 1, "logos over the size limit are dropped");
  const xMark = "data:image/svg+xml;base64," + btoa('<svg viewBox="0 0 24 24"><path d="M18.244 2.25h3.308z"/></svg>');
  assert.deepEqual(draftLogos([{ src: xMark, label: "Header logo (SVG)", aspect: 1 }, { src: PNG, label: "App icon", aspect: 1 }]).map((l) => l.label), ["App icon"]);
  assert.equal(exampleLine({ name: "Orbit", draft }).text, "Trade every stock in one tap");
  assert.equal(typeof cleanTeam({ name: "", kit: {} }), "string");
});

// ---- the service, with a store in memory -----------------------------------------------------------------------

function memStore() {
  const state = new Map<string, string>(), pools = new Map<string, PoolRow>(), projects = new Map<string, StoredProject>(), takedowns: Takedown[] = [];
  const alikes = new Map<string, FoundAlike>(), chats = new Map<string, string | null>(), searched = new Set<string>(), lives = new Map<string, Live>();
  const c = <T,>(v: T): T => structuredClone(v);
  const store: ChainStore = {
    getState: async (k) => state.get(k) ?? null,
    setState: async (k, v) => { state.set(k, v); },
    addPools: async (rows) => { for (const r of rows) { const h = pools.get(r.pool); pools.set(r.pool, h ? { ...h, token: h.token ?? r.token, launch: h.launch ?? r.launch } : c(r)); } },
    duePools: async (seen, now, limit) => [...pools.values()].filter((p) => (!p.checkedAt && Date.parse(p.foundAt) <= now.getTime() - 86_400_000) || (seen.includes(p.pool) && !p.checkedAt)).slice(0, limit).map(c),
    markChecked: async (ps, now) => { for (const p of ps) pools.get(p)!.checkedAt = now.toISOString(); },
    project: async (t) => c(projects.get(t) ?? null),
    projects: async (ts) => ts.flatMap((t) => (projects.has(t) ? [c(projects.get(t)!)] : [])),
    saveProjects: async (ps) => { for (const p of ps) projects.set(p.token, c(p)); },
    saveFigures: async (ps) => { for (const { token, status, market, links, launch, belowSince, updatedAt } of ps) { const cur = projects.get(token); if (cur && cur.status !== "removed") projects.set(token, c({ ...cur, status, market, links, launch, belowSince, updatedAt })); } },
    logo: async () => null,
    stale: async (before, limit) => [...projects.values()].filter((p) => p.status !== "removed" && Date.parse(p.updatedAt) < before.getTime()).slice(0, limit).map(c),
    needsDraft: async () => c([...projects.values()].find((p) => p.status === "listed" && !p.claim && (!p.draft || (p.draft.ok && (p.draft.reader ?? 1) < 3))) ?? null),
    listed: async () => [] as ListItem[],
    tokensOfSymbol: async () => [], tokensOfX: async (x) => [...projects.values()].filter((p) => p.links.x === x).map((p) => p.token),
    addTakedown: async (t) => { takedowns.push(t); },
    brands: async () => [...projects.values()].map((p) => ({ token: p.token, names: [p.name, p.team?.name ?? ""].filter(Boolean), symbol: p.symbol, links: p.links, removed: p.status === "removed" })),
    addAlikes: async (rows) => { for (const r of rows) { const k = `${r.brand} ${r.token}`, had = alikes.get(k); if (!had) alikes.set(k, c(r)); else if (r.why.length > had.why.length) had.why = r.why; } },
    alikesOf: async (b) => [...alikes.values()].filter((a) => a.brand === b),
    toSearch: async () => [...projects.values()].filter((p) => p.status !== "removed" && !searched.has(p.token)).map((p) => ({ token: p.token, name: p.name })),
    searched: async (ts) => { for (const t of ts) searched.add(t); },
    toProve: async () => [...projects.values()].flatMap((p) => { const l = [...alikes.values()].filter((a) => a.brand === p.token && !a.live); return l.length ? [{ token: p.token, links: p.links, claim: p.claim, live: lives.get(p.token) ?? null, alikes: l.map((a) => a.token) }] : []; }),
    proved: async (b, live, found) => { lives.set(b, live); for (const [t, l] of Object.entries(found)) alikes.get(`${b} ${t}`)!.live = l; },
    brandLive: async (b) => lives.get(b) ?? null,
    alarmOn: async (b) => !!chats.get(b),
    brandOfChat: async (ch) => [...chats].find(([, v]) => v === ch)?.[0] ?? null,
    alarmChats: async () => [...chats].flatMap(([token, chat]) => (chat ? [{ token, name: projects.get(token)?.name ?? "", chat }] : [])),
    setAlarm: async (b, chat) => { chats.set(b, chat); for (const a of alikes.values()) if (a.brand === b) a.told = true; },
    toRing: async () => [...chats].flatMap(([token, chat]) => { const l = [...alikes.values()].filter((a) => a.brand === token && !a.told); return chat && l.length ? [{ token, name: projects.get(token)!.name, chat, live: lives.get(token) ?? null, alikes: l }] : []; }),
    told: async (b, ts) => { for (const t of ts) alikes.get(`${b} ${t}`)!.told = true; },
    pushPages: async () => [],
    dropAlikes: async (t) => { chats.delete(t); for (const [k, a] of alikes) if (a.brand === t || a.token === t) alikes.delete(k); },
  };
  return { store, state, pools, projects, takedowns, alikes, chats };
}

const HEAD = 136_126_471;
function chain(logs: ChainLog[]) {
  const calls: string[] = [];
  const rpc = async (cs: { method: string; params: unknown[] }[]) => cs.map((c) => {
    calls.push(c.method);
    if (c.method === "eth_blockNumber") return `0x${HEAD.toString(16)}`;
    if (c.method === "eth_getLogs") {
      const f = c.params[0] as { topics: string[][]; fromBlock: string };
      return f.topics[0].includes(CHAIN_TOPIC.initialize) ? (f.fromBlock === `0x${(HEAD - 40_000).toString(16)}` ? logs : []) : [];
    }
    if (c.method === "eth_getTransactionReceipt") return { from: LAUNCHER, transactionHash: "0xaa", blockNumber: "0x10", logs: [{ address: TOKEN, topics: [TOPIC.transfer, pad(ZERO), pad(LAUNCHER)] }] };
    if (c.method === "eth_call") return pad("0x" + "ab".repeat(20));
    return null;
  });
  return { rpc, calls };
}
const dsFetch = (pairs: unknown[]): typeof fetch => (async (url: string | URL) => {
  const u = String(url);
  if (u.includes("/latest/dex/pairs/")) return new Response(JSON.stringify({ pairs }));
  if (u.includes("/tokens/v1/")) return new Response(JSON.stringify(pairs));
  return new Response("not found", { status: 404 });
}) as typeof fetch;

test("discover: a new Pons pool waits a day, then clears the bar and becomes a page with its launch wallet", async () => {
  const m = memStore();
  const { rpc } = chain([initLog(POOL_ID, ZERO, TOKEN)]);
  const r1 = await discover({ store: m.store, rpc, fetch: dsFetch([pair()]), now: () => NOW });
  assert.equal(r1.pools, 1);
  assert.equal(r1.checked, 0, "a new pool is looked up only after a day");
  assert.equal(m.pools.get(POOL_ID)!.launch!.wallet, LAUNCHER);
  assert.equal(Number(m.state.get("cursor")), HEAD - 40_000 + 19 * 2_000, "19 ranges of 2,000 blocks a tick; the next tick carries on");
  const later = new Date(NOW.getTime() + 25 * 3_600_000);
  const r2 = await discover({ store: m.store, rpc, fetch: dsFetch([pair()]), now: () => later });
  assert.deepEqual([r2.checked, r2.added], [1, 1]);
  const p = m.projects.get(TOKEN)!;
  assert.deepEqual([p.status, p.name, p.launch?.wallet, p.links.x], ["listed", "Lumeo", LAUNCHER, "lumeotechnology"]);
  // Hours on, the page is refreshed; below the bar it leaves the directory with a date. A kit read meanwhile stays.
  m.projects.set(TOKEN, { ...p, draft: { ok: false, readAt: later.toISOString(), error: "no answer" } });
  const r3 = await discover({ store: m.store, rpc, fetch: dsFetch([pair({ liquidity: { usd: 100 } })]), now: () => new Date(later.getTime() + 7 * 3_600_000) });
  assert.equal(r3.refreshed, 1);
  assert.equal(m.projects.get(TOKEN)!.status, "below");
  assert.ok(m.projects.get(TOKEN)!.belowSince);
  assert.equal(m.projects.get(TOKEN)!.draft?.ok, false, "a refresh writes the figures only");
});

test("discover: a token DEX Screener leaves out of an answer stays listed on its last reading, until that is six hours old", async () => {
  const m = memStore();
  const { rpc } = chain([initLog(POOL_ID, ZERO, TOKEN)]);
  const at = (h: number) => new Date(NOW.getTime() + h * 3_600_000), go = (h: number, pairs: unknown[]) => discover({ store: m.store, rpc, fetch: dsFetch(pairs), now: () => at(h) });
  await go(0, [pair()]); await go(25, [pair()]);
  const read = m.projects.get(TOKEN)!.market!.checkedAt;
  assert.equal((await go(27, [])).refreshed, 1);
  assert.equal((await go(27.1, [])).refreshed, 0, "asked again an hour later, not on the next tick");
  assert.equal(m.projects.get(TOKEN)!.status, "listed");
  await go(32, []);
  assert.equal(m.projects.get(TOKEN)!.status, "below");
  assert.equal(m.projects.get(TOKEN)!.market!.checkedAt, read, "old figures keep the date they were read");
  await go(34, [pair()]);
  assert.deepEqual([m.projects.get(TOKEN)!.status, m.projects.get(TOKEN)!.belowSince], ["listed", null]);
});

test("discover: a side pool never replaces the figures of the token's main pool", async () => {
  const m = memStore();
  const { rpc } = chain([initLog(POOL_ID, ZERO, TOKEN)]);
  const side = pair({ liquidity: { usd: 6_000 } }), main = pair({ liquidity: { usd: 900_000 } });
  let up = false;
  const f = (async (url: string | URL) => String(url).includes("/latest/dex/pairs/") ? new Response(JSON.stringify({ pairs: [side] })) : up ? new Response(JSON.stringify([main])) : new Response("", { status: 500 })) as typeof fetch;
  await discover({ store: m.store, rpc, fetch: f, now: () => NOW });
  const later = new Date(NOW.getTime() + 25 * 3_600_000);
  const r = await discover({ store: m.store, rpc, fetch: f, now: () => later });
  assert.deepEqual([r.checked, r.added], [0, 0], "no main pool read: the pool stays due");
  up = true;
  await discover({ store: m.store, rpc, fetch: f, now: () => later });
  assert.equal(m.projects.get(TOKEN)!.market!.liquidityUsd, 900_000);
});

test("discover: a pool below the bar is not a page, and a removed token is never listed again", async () => {
  const m = memStore();
  const { rpc } = chain([initLog(POOL_ID, ZERO, TOKEN)]);
  await discover({ store: m.store, rpc, fetch: dsFetch([]), now: () => NOW });
  const later = new Date(NOW.getTime() + 25 * 3_600_000);
  await discover({ store: m.store, rpc, fetch: dsFetch([pair({ txns: { h24: { buys: 1, sells: 0 } } })]), now: () => later });
  assert.equal(m.projects.size, 0);
  m.projects.set(TOKEN, { token: TOKEN, status: "removed", name: "", symbol: "", market: null, links: { website: null, x: null }, launch: null, draft: null, claim: null, team: null, keyHash: null, belowSince: null, createdAt: "", updatedAt: "" });
  m.pools.get(POOL_ID)!.checkedAt = null;
  await discover({ store: m.store, rpc, fetch: dsFetch([pair()]), now: () => later });
  assert.equal(m.projects.get(TOKEN)!.status, "removed");
});

const listed = (over: Partial<StoredProject> = {}): StoredProject => ({
  token: TOKEN, status: "listed", name: "Lumeo", symbol: "LUMEO", market: readPair(pair(), NOW)!.market, links: { website: "https://lumeo.technology/", x: "lumeotechnology" },
  launch: { wallet: LAUNCHER, tx: "0xaa", block: 1 }, draft: null, claim: null, team: null, keyHash: null, belowSince: null, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), ...over,
});

test("a page on a platform is not the project's site: no link, no kit from it, and an old kit from it goes", async () => {
  const yes = ["https://v.douyin.com/a/", "iesdouyin.com", "https://knowyourmeme.com/memes/wofl", "https://t.me/x", "https://x.com/i/communities/1"];
  const no = ["https://uniwall.org/", "https://newjazzcity.pages.dev/jazz/", "@fugui_cto", "https://zzz.link/", "https://pools.xyz/"];
  assert.deepEqual([yes.filter((u) => !isSharedSite(u)), no.filter(isSharedSite)], [[], []]);
  assert.equal(linksOf({ websites: [{ url: yes[0] }, { url: "https://b.xyz/" }] }).website, "https://b.xyz/");
  const m = memStore();
  const old = draftFrom({ source: "iesdouyin.com", name: "A", description: null, headings: [], logos: [{ src: PNG, label: "Logo", aspect: null }], colors: [], fonts: null, notes: [] }, NOW);
  m.projects.set(TOKEN, listed({ links: { website: yes[0], x: "fugui_cto" }, draft: { ...old, reader: undefined } as StoredProject["draft"] }));
  let asked = "";
  await draftTick({ store: m.store, now: () => NOW, readLink: async (l) => { asked = l; throw new Error("X did not answer"); } });
  assert.equal(asked, "@fugui_cto");
  assert.equal(m.projects.get(TOKEN)!.draft!.ok, false);
});

test("draft kit: read once, kept as found, failures dated; a claimed page is never rewritten", async () => {
  const m = memStore();
  m.projects.set(TOKEN, listed());
  const r = await draftTick({ store: m.store, now: () => NOW, readLink: async (l) => ({ source: new URL(l).hostname, name: "Lumeo", description: null, headings: ["Post on brand"], logos: [{ src: PNG, label: "Logo", aspect: null }], colors: [], fonts: null, notes: [] }) });
  assert.deepEqual(r, { token: TOKEN, ok: true });
  assert.equal(m.projects.get(TOKEN)!.draft!.ok, true);
  m.projects.set(TOKEN, listed());
  assert.deepEqual(await draftTick({ store: m.store, now: () => NOW, readLink: async () => { throw new Error("That site answered with an error (500)."); } }), { token: TOKEN, ok: false });
  assert.match((m.projects.get(TOKEN)!.draft as { error: string }).error, /500/);
});

test("claim: by DNS on the listed domain, by an X post, by the launch wallet; edits need the key", async () => {
  const m = memStore();
  m.projects.set(TOKEN, listed());
  const { rpc } = chain([]);
  const key = newOwnerKey();
  const keyHash = await hashKey(key);
  const dns = (async (url: string | URL) => String(url).includes("_lumeo.lumeo.technology")
    ? new Response(JSON.stringify({ Answer: [{ type: 16, data: `"${claimRecord(TOKEN, keyHash)}"` }] }))
    : new Response("", { status: 404 })) as typeof fetch;
  const base = { store: m.store, rpc, now: () => NOW, wallet: null };
  assert.equal((await claim({ token: TOKEN, key, method: "domain" }, { ...base, fetch: (async () => new Response("", { status: 404 })) as typeof fetch })).ok, false);
  const r = await claim({ token: TOKEN, key, method: "domain" }, { ...base, fetch: dns });
  assert.ok(r.ok);
  assert.deepEqual(m.projects.get(TOKEN)!.claim, { method: "dns", subject: "lumeo.technology", at: NOW.toISOString() });
  assert.ok(r.ok && !("keyHash" in r.project), "the key hash never leaves the server");

  // Another proof cannot take a claimed page over; the same proof replaces a lost key.
  const other = newOwnerKey();
  const xFetch = (async (url: string | URL) => String(url).startsWith("https://publish.twitter.com/oembed")
    ? new Response(JSON.stringify({ author_url: "https://x.com/lumeotechnology", html: `<p>${claimCode(await hashKey(other))}</p>` }))
    : new Response("", { status: 404 })) as typeof fetch;
  const taken = await claim({ token: TOKEN, key: other, method: "x", post: "https://x.com/lumeotechnology/status/1866000000000000001" }, { ...base, fetch: xFetch });
  assert.deepEqual(taken.ok ? null : taken.status, 409);

  // Fresh page: X post, then the wallet.
  m.projects.set(TOKEN, listed());
  assert.ok((await claim({ token: TOKEN, key: other, method: "x", post: "https://x.com/lumeotechnology/status/1866000000000000001" }, { ...base, fetch: xFetch })).ok);
  m.projects.set(TOKEN, listed());
  const noWallet = await claim({ token: TOKEN, key, method: "wallet" }, { ...base, fetch: dns });
  assert.deepEqual(noWallet.ok ? null : noWallet.status, 401);
  const stranger = await claim({ token: TOKEN, key, method: "wallet" }, { ...base, fetch: dns, wallet: "0x" + "cd".repeat(20) });
  assert.deepEqual(stranger.ok ? null : stranger.status, 403);
  assert.ok((await claim({ token: TOKEN, key, method: "wallet" }, { ...base, fetch: dns, wallet: LAUNCHER })).ok);
  m.projects.set(TOKEN, listed());
  assert.ok((await claim({ token: TOKEN, key, method: "wallet" }, { ...base, fetch: dns, wallet: "0x" + "ab".repeat(20) })).ok, "the token's owner() counts too");

  const team = { name: "Lumeo", tagline: "Brand studio", kit: { name: "Lumeo", colors: ["#0b0a0a", "#ff6b35", "#f4f1ea"], useExtra: false, display: "display", body: "text", logo: { src: PNG, aspect: 1, name: "l.png" } }, links: [] };
  assert.equal((await update({ token: TOKEN, key: other, content: team }, base)).ok, false);
  const u = await update({ token: TOKEN, key, content: team }, base);
  assert.ok(u.ok && u.project.team?.kit.colors[1] === "#FF6B35");
});

test("takedown: with the key or a proof the page goes at once; without, a request is kept and nothing changes", async () => {
  const m = memStore();
  const key = newOwnerKey();
  m.projects.set(TOKEN, listed({ claim: { method: "x", subject: "lumeotechnology", at: "" }, keyHash: await hashKey(key) }));
  const { rpc } = chain([]);
  const d = { store: m.store, rpc, fetch: dsFetch([]), now: () => NOW, wallet: null, newId: () => "t1" };
  assert.deepEqual(await takedown({ token: TOKEN, reason: "x" }, d), { ok: false, status: 400, error: "Say in a few words why the page should go." });
  assert.deepEqual(await takedown({ token: TOKEN, reason: "We did not ask for this page", contact: "team@orbit.xyz" }, d), { ok: true, removed: false });
  assert.equal(m.takedowns.length, 1);
  assert.equal(m.projects.get(TOKEN)!.status, "listed");
  assert.deepEqual(await takedown({ token: TOKEN, key }, d), { ok: true, removed: true });
  const gone = m.projects.get(TOKEN)!;
  assert.deepEqual([gone.status, gone.name, gone.draft, gone.keyHash], ["removed", "", null, null]);
  assert.equal((await claim({ token: TOKEN, key, method: "wallet" }, { ...d, wallet: LAUNCHER })).ok, false, "a removed page cannot be claimed back");
});

test("directory colors: the team's kit, else only colors the site uses, never Lumeo's stand-ins", () => {
  const c = (hex: string, hint: "ground" | "text" | "accent" | null) => ({ hex, from: "css" as const, label: "css", weight: 10, hint });
  assert.deepEqual(listColors(null, [c("#101010", "ground"), c("#FFFFFF", "text")]), ["#101010", "", "#FFFFFF", ""], "no accent found, none shown, and each color keeps its role");
  assert.deepEqual(listColors(null, [c("#101010", "ground"), c("#FFFFFF", "text"), c("#22CC88", "accent")]), ["#101010", "#22CC88", "#FFFFFF", ""]);
  assert.deepEqual(listColors({ colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], useExtra: false }, null), ["#0B0A0A", "#FF6B35", "#F4F1EA"]);
  assert.deepEqual(listColors(null, null), []);
});

test("the example post takes a real heading, not a lone word or a button's label", () => {
  const line = (...headings: string[]) => exampleLine({ name: "Morph", draft: { ok: true, source: "morph.test", headings } as never }).text;
  assert.equal(line("Launches", "inspector — ×", "Proof of work. In the original sense."), "Proof of work. In the original sense.");
  assert.equal(line("Launches"), "Morph on Robinhood Chain");
});

// ---- Brand alarm -----------------------------------------------------------------------------------------------

const none = { website: null, x: null };
const COPY = "0x" + "c0".repeat(20), OTHER = "0x" + "d1".repeat(20);
/** A bot whose messages land in `sent`; `answer` is what Telegram says to each. */
function fakeBot(answer: (b: { chat_id: string; text: string }) => [number, object] = () => [200, { ok: true }]) {
  const sent: { chat_id: string; text: string }[] = [], asked: string[] = [];
  const bot = telegram("1:secret", (async (u: string | URL, init?: RequestInit) => {
    const method = String(u).split("/").pop()!, b = JSON.parse(String(init!.body));
    asked.push(method);
    if (method === "getMe") return new Response(JSON.stringify({ ok: true, result: { username: "LumeoBot" } }));
    if (method !== "sendMessage") return new Response(JSON.stringify({ ok: true, result: true }));
    sent.push(b);
    const [status, body] = answer(b);
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch)!;
  return { bot, sent, asked };
}
const tok = (name: string, symbol: string, over: Partial<SeenToken> = {}): SeenToken => ({ token: COPY, name, symbol, links: none, openedAt: NOW.toISOString(), ...over });

test("brand alarm: the name decides; a ticker or a website alone does not", () => {
  const b: Brand = { token: TOKEN, names: ["Cash Cat"], symbol: "CASHCAT", links: { website: "https://cashcat.xyz/", x: "cashcat" } };
  assert.deepEqual(alike(b, tok("CASH CAT", "CC")), ["name"]);
  assert.deepEqual(alike(b, tok("cash-cat", "CashCat")), ["name", "ticker"]);
  assert.deepEqual(alike(b, tok("\u0421ash C4t", "X")), ["looks"], "a Cyrillic letter and a 4 read as the same name");
  assert.deepEqual(alike(b, tok("Cash Cats", "CASHCAT")), ["near", "ticker"]);
  assert.equal(alike(b, tok("Cash Cats", "CATS")), null, "one letter off without the ticker is another name");
  assert.equal(alike(b, tok("Something", "CASHCAT")), null, "most tokens that only share a ticker are unrelated");
  assert.deepEqual(alike(b, tok("Something", "CASHCAT", { links: { website: null, x: "cashcat" } })), ["ticker", "x"]);
  assert.equal(alike(b, tok("Dog", "DOG", { links: { website: "https://cashcat.xyz", x: null } })), null, "launchpads: their tokens list their site");
  assert.equal(alike({ ...b, names: ["🐱"], symbol: "" }, tok("🐶", "")), null, "nothing left to compare is not a match");
  assert.deepEqual(alike({ ...b, names: ["富贵"] }, tok("富贵", "A")), ["name"]);
  assert.equal(whyText(["name", "ticker", "x", "site"]), "Same name and ticker, lists the same X account and website");
  assert.equal(whyText(["near", "ticker"]), "Same ticker, and a name one letter away");
});

test("brand alarm: a token's name and the pages it lists cannot format, link or mention in Telegram", () => {
  const text = alarmMessage({ token: TOKEN, name: "A&B", live: { on: "a.xyz", looked: ["a.xyz"], unread: false } }, Array.from({ length: 9 }, () => ({ token: COPY, name: "<a href='https://evil.xyz'>free</a> evil.xyz @you", symbol: "L", why: ["name" as const], openedAt: null, foundAt: "", live: { on: null, looked: ["evil.xyz", "@evil"], unread: false } })));
  assert.ok(text.length < 4096 && text.includes("And 4 more.") && text.includes("9 more tokens use the name A&amp;B"));
  assert.ok(text.includes("It lists <code>evil.xyz</code> and <code>@evil</code>, but its contract is not there."));
  const loose = text.replace(/<code>[^<]*<\/code>/g, "").replace(/<a href="https:\/\/lumeo\.technology\/[^"]+">[^<]+<\/a>/g, "").replace(/<\/?b>/g, "");
  assert.ok(!/[<>@]|xyz/.test(loose), loose);
});

test("brand alarm: a new token is read from the chain the moment its pool opens, kept once, and told once", async () => {
  const m = memStore();
  await m.store.saveProjects([{ token: OTHER, status: "listed", name: "Lumeo", symbol: "LUMEO", market: null, links: none, launch: null, draft: null, claim: null, team: null, keyHash: null, belowSince: null, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() }]);
  const str = (v: string) => "0x" + "20".padStart(64, "0") + v.length.toString(16).padStart(64, "0") + Buffer.from(v).toString("hex").padEnd(64, "0");
  const { rpc } = chain([initLog(POOL_ID, ZERO, COPY)]);
  const named = async (cs: { method: string; params: unknown[] }[]) => (await rpc(cs)).map((r, i) => (cs[i].method === "eth_call" ? str((cs[i].params[0] as { data: string }).data === "0x06fdde03" ? "LUMEO " : "LMO") : r));
  const go = () => discover({ store: m.store, rpc: named, fetch: dsFetch([]), now: () => NOW, seen: async (t) => { await watch(m.store, t, NOW); } });
  await m.store.setAlarm(OTHER, "-100");
  await go();
  assert.deepEqual([...m.alikes.values()].map((a) => [a.brand, a.token, a.name, a.why, a.told]), [[OTHER, COPY, "LUMEO", ["name"], false]]);
  const down = async (cs: { method: string; params: unknown[] }[]) => { if (cs.some((c) => c.method === "eth_call")) throw new Error("chain down"); return rpc(cs); };
  assert.equal((await discover({ store: memStore().store, rpc: down, fetch: dsFetch([]), now: () => NOW, seen: async () => {} })).pools, 1, "names that can't be read don't stop discovery");
  let answer: [number, object] = [500, {}];
  const { bot, sent } = fakeBot((b) => (b.chat_id === "-200" ? [200, { ok: true }] : answer));
  const f = (async () => new Response(JSON.stringify({ pairs: [] }))) as typeof fetch;
  const tick = async () => (await alarmTick({ store: m.store, fetch: f, telegram: bot, now: () => NOW })).told;
  assert.equal((await alarmTick({ store: m.store, fetch: f, telegram: null, now: () => NOW })).told, 0, "no bot: nothing is sent or lost");
  assert.equal(await tick(), 0, "Telegram down: kept for the next tick");
  answer = [200, { ok: true }];
  assert.equal(await tick(), 1);
  assert.equal(await tick(), 0);
  assert.equal(sent.length, 2);
  assert.match(sent[1].text, /Another token uses the name Lumeo/);
  // An old token found later by search is shown, not rung. A group that got a new id keeps its alarm; one without the bot switches it off.
  await watch(m.store, [tok("Lumeo", "LUMEO", { token: "0x" + "e2".repeat(20), openedAt: "2026-08-01T00:00:00Z" })], NOW);
  assert.equal((await m.store.toRing(NOW, 9)).length, 0);
  await watch(m.store, [tok("Lumeo", "LUMEO", { token: "0x" + "e3".repeat(20) })], NOW);
  answer = [400, { ok: false, description: "Bad Request: group chat was upgraded to a supergroup chat", parameters: { migrate_to_chat_id: -200 } }];
  assert.equal(await tick(), 1);
  assert.equal(m.chats.get(OTHER), "-200");
  await m.store.setAlarm(OTHER, "-300");
  await watch(m.store, [tok("Lumeo", "LUMEO", { token: "0x" + "e4".repeat(20) })], NOW);
  answer = [401, { ok: false, description: "Unauthorized" }];
  await tick();
  assert.equal(await m.store.alarmOn(OTHER), true, "a wrong token of ours is not the team's doing");
  answer = [403, { ok: false, description: "Forbidden: bot was kicked from the group chat" }];
  await tick();
  assert.equal(await m.store.alarmOn(OTHER), false);
});

test("brand alarm: the copycat is the one whose contract is live nowhere, also when it lists the brand's own X account", async () => {
  const at = (on: string | null, looked: string[] = [], unread = false): Live => ({ on, looked, unread });
  assert.equal(callOf(at("cashcat.xyz"), { why: ["name"], live: at(null, ["@cashcat"]) }), "copycat");
  assert.equal(callOf(at("cashcat.xyz"), { why: ["name"], live: at("other.xyz") }), "own", "two projects can share a name");
  assert.equal(callOf(at("cashcat.xyz"), { why: ["name"], live: at(null, [], true) }), "open", "a site that did not answer is no evidence");
  assert.equal(callOf(at(null, ["cashcat.xyz"]), { why: ["name"], live: at(null) }), "open", "nobody's contract is live: any of them can be the copy");
  assert.equal(callOf(at("cashcat.xyz"), { why: ["name"], live: null }), "open");
  assert.equal(callOf(at("cashcat.xyz"), { why: ["ticker", "x"], live: at(null, ["@cashcat"]) }), "open", "another name is another project, whatever it lists");
  assert.equal(callText(at(null, ["@cashcat"])), "It lists @cashcat, but its contract is not there.");
  assert.equal(brandText("Cash Cat", at("cashcat.xyz")), "Cash Cat's contract is live on cashcat.xyz.");
  assert.match(brandText("Cash Cat", at(null, ["cashcat.xyz", "@cashcat"]))!, /^cashcat\.xyz and @cashcat do not show a contract for Cash Cat\. Until/);

  const m = memStore(), E = (n: string) => "0x" + n.repeat(20), page = { status: "listed" as const, market: null, launch: null, draft: null, claim: null, team: null, keyHash: null, belowSince: null, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() };
  await m.store.saveProjects([
    { ...page, token: TOKEN, name: "Cash Cat", symbol: "CASHCAT", links: { website: "https://cashcat.xyz/app", x: "cashcat" } },
    { ...page, token: OTHER, name: "Novaline", symbol: "NOVA", links: { website: null, x: "novaline" } },
  ]);
  await watch(m.store, [tok("Cash Cat", "CASHCAT", { token: E("e1") }), tok("Cash Cat", "CASHCAT", { token: E("e2") }), tok("Cash Cat", "CASHCAT", { token: E("e3") }), tok("Novaline", "NOVA", { token: E("e4") })], NOW);
  const bio = (text: string) => `<meta property="og:title" content="Cat (@cat) / X"><meta property="og:description" content="${text}">`;
  const pages: Record<string, string> = { "cashcat.xyz": `CA ${TOKEN.toUpperCase().replace("0X", "0x")}`, "x.com/cashcat": bio("the cat"), "x.com/novaline": bio(`CA: ${OTHER}`), "othercat.xyz": `<b>${E("e2")}</b>` };
  const asked: string[] = [];
  const f = (async (u: string | URL) => {
    const url = String(u);
    if (url.includes("/search")) return new Response(JSON.stringify({ pairs: [] }));
    const ds = (token: string, info: object) => pair({ baseToken: { address: token, name: "Cash Cat", symbol: "CASHCAT" }, info });
    if (url.includes("/tokens/v1/")) return new Response(JSON.stringify([ds(E("e1"), { websites: [], socials: [{ type: "twitter", url: "https://x.com/cashcat" }] }), ds(E("e2"), { websites: [{ url: "https://othercat.xyz" }], socials: [] }), ds(E("e3"), { websites: [{ url: "https://down.xyz" }], socials: [] })]));
    asked.push(url);
    const hit = pages[url.replace("https://", "").replace(/\/$/, "")];
    return new Response(hit ?? "", { status: hit ? 200 : 503 });
  }) as typeof fetch;
  assert.equal(await proveTick({ store: m.store, fetch: f, resolve: async () => ["93.184.216.34"], now: () => NOW }), 2);
  const live = await m.store.brandLive(TOKEN), got = Object.fromEntries((await m.store.alikesOf(TOKEN, 9)).map((a) => [a.token.slice(2, 4), callOf(live, a)]));
  assert.equal(live?.on, "cashcat.xyz");
  assert.deepEqual(got, { e1: "copycat", e2: "own", e3: "open" });
  assert.equal((await m.store.brandLive(OTHER))?.on, "@novaline", "the contract in the X bio counts");
  assert.equal(callOf(await m.store.brandLive(OTHER), (await m.store.alikesOf(OTHER, 9))[0]), "copycat");
  assert.equal(asked.filter((u) => u.endsWith("x.com/cashcat")).length, 1, "a page is read once per tick");
  const text = alarmMessage({ token: TOKEN, name: "Cash Cat", live }, (await m.store.alikesOf(TOKEN, 9)).slice(0, 1));
  assert.ok(text.includes("<b>Likely a copycat.</b>") && text.includes("Cash Cat's contract is live on <code>cashcat.xyz</code>."), text);
});

test("brand alarm: only the owner key opens the link, the link connects one group, and a removed page leaves nothing", async () => {
  const m = memStore(), key = newOwnerKey();
  await m.store.saveProjects([{ token: TOKEN, status: "listed", name: "Lumeo", symbol: "LUMEO", market: null, links: none, launch: null, draft: null, claim: { method: "x", subject: "lumeotechnology", at: "" }, team: null, keyHash: await hashKey(key), belowSince: null, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() }]);
  let status = 200;
  const { bot, sent, asked } = fakeBot(() => [status, { ok: status === 200 }]);
  const d = { store: m.store, telegram: bot, now: () => NOW }, page = (await m.store.project(TOKEN))!;
  assert.deepEqual(await alarm({ token: TOKEN, key: newOwnerKey() }, d), { ok: false, status: 403, error: "That owner key does not open this page." });
  assert.deepEqual(await alarm({ token: TOKEN, key }, { ...d, telegram: null }), { ok: true, on: false, link: null }, "no bot yet");
  const r = await alarm({ token: TOKEN, key }, d), link = r.ok ? r.link! : "";
  assert.match(link, /^https:\/\/t\.me\/LumeoBot\?startgroup=[\w-]{48}$/);
  await alarmLink(bot, page, NOW);
  assert.deepEqual(asked, ["getMe", "setWebhook"], "asked once");
  const code = startCode(`/start@LumeoBot ${link.split("=")[1]}`)!, later = new Date(NOW.getTime() + 3_601_000);
  assert.equal(startCode("/start hello"), null);
  // Out of time, made up, for another page, or made before the page changed hands: nothing is switched on.
  const other = Buffer.from(code, "base64url"); other[3] ^= 1;
  for (const [c, at] of [[code, later], ["A".repeat(48), NOW], [other.toString("base64url"), NOW], [alarmCode("1:secret", { ...page, keyHash: "old" }, NOW), NOW]] as const) await connect(bot, m.store, "-1", c, at);
  assert.equal(await m.store.alarmOn(TOKEN), false);
  assert.ok(sent.length === 4 && sent.every((s) => s.text.startsWith("This link has run out")));
  status = 403;
  await connect(bot, m.store, "-1", code, NOW);
  assert.equal(await m.store.alarmOn(TOKEN), false, "the bot may not write there");
  status = 200;
  await connect(bot, m.store, "-1", code, NOW);
  await connect(bot, m.store, "-2", code, NOW);
  assert.equal(m.chats.get(TOKEN), "-1", "a group member who read the code cannot move the alarm");
  assert.match(sent.at(-2)!.text, /Brand alarm is on for <b>Lumeo<\/b>/);
  assert.deepEqual(await alarm({ token: TOKEN, key }, d), { ok: true, on: true, link: null }, "the chat is not in the answer");
  const off = await alarm({ token: TOKEN, key, off: true }, d);
  assert.ok(off.ok && !off.on && off.link);
  await m.store.setAlarm(TOKEN, "-1");
  await watch(m.store, [tok("Lumeo", "X")], NOW);
  assert.equal(m.alikes.size, 1);
  await takedown({ token: TOKEN, key }, { store: m.store, fetch, rpc: async () => [], wallet: null, newId: () => "1" });
  assert.deepEqual([m.alikes.size, m.chats.size], [0, 0]);
  assert.equal(await watch(m.store, [tok("Lumeo", "X")], NOW), 0, "a removed brand is not watched");
});

test("a timed job waits once when DEX Screener is busy, then asks again; other sites and long waits are left alone", async () => {
  const waits: number[] = [], asked: string[] = [];
  let busy = true;
  const at = (retry: string) => patient((async (u: string | URL, init?: RequestInit) => {
    asked.push(String(u));
    assert.ok(!init?.signal?.aborted, "a new time limit after the wait");
    return busy ? new Response("error code: 1015", { status: 429, headers: { "retry-after": retry } }) : new Response("{}");
  }) as typeof fetch, async (ms) => { waits.push(ms); gone.abort(); busy = false; });
  let gone = new AbortController();
  const ds = "https://api.dexscreener.com/x", f = at("33");
  assert.deepEqual((await Promise.all([f(ds, { signal: gone.signal }), f(ds), f(ds)])).map((r) => r.status), [200, 200, 200]);
  assert.deepEqual([waits, asked.length], [[34_000], 6], "three refused requests share one wait");
  busy = true;
  assert.equal((await f(ds)).status, 429, "still busy after the wait: left for the next run");
  assert.equal((await at("33")("https://x.com/a")).status, 429);
  assert.equal((await at("900")(ds)).status, 429);
  gone = new AbortController();
  assert.equal(waits.length, 1);
});

test("brand alarm: one run stays under the Worker's 50 connections and the next ones finish the rest", async () => {
  const m = memStore(), E = (i: number) => "0x" + i.toString(16).padStart(40, "a"), page = { status: "listed" as const, market: null, launch: null, draft: null, claim: null, team: null, keyHash: null, belowSince: null, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() };
  await m.store.saveProjects([{ ...page, token: TOKEN, name: "Cash Cat", symbol: "CASHCAT", links: { website: "https://cashcat.xyz/", x: "cashcat" } }]);
  await watch(m.store, Array.from({ length: 9 }, (_, i) => tok("Cash Cat", "CASHCAT", { token: E(i) })), NOW);
  let used = 0;
  const f = (async (u: string | URL) => {
    used++;
    if (String(u).includes("/tokens/v1/")) return new Response(JSON.stringify(Array.from({ length: 9 }, (_, i) => pair({ baseToken: { address: E(i), name: "Cash Cat", symbol: "CASHCAT" }, info: { websites: [{ url: `https://copy${i}.xyz` }], socials: [{ type: "twitter", url: `https://x.com/copy${i}` }] } }))));
    return new Response(String(u).includes("cashcat.xyz") ? TOKEN : "<p>hi</p>");
  }) as typeof fetch;
  const left = async () => (await m.store.alikesOf(TOKEN, 99)).filter((a) => !a.live).length;
  for (let run = 0, before = 9; before > 0; run++) {
    used = 0;
    await proveTick({ store: m.store, fetch: f, resolve: async () => { used += 2; return ["93.184.216.34"]; }, now: () => NOW });
    const now = await left();
    assert.ok(used <= 30, `${used} connections`);
    assert.ok(now < before && run < 9, "every run gets further");
    before = now;
  }
  await assert.rejects(proveTick({ store: { ...m.store, toProve: async () => [{ token: TOKEN, links: none, claim: null, live: null, alikes: [E(1)] }] }, fetch: (async () => new Response("", { status: 429 })) as typeof fetch }), /DEX Screener answered 429/, "shows in the log");
});
