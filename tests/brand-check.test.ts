import assert from "node:assert/strict";
import { test } from "node:test";
import type { Claim } from "../src/lib/chain-hub.ts";
import { AskError, answerText, forBrand, judgeToken, pageNames, parseAsk, siteState } from "../src/lib/brand-check.ts";
import { checkBrand, type BrandCheckDeps } from "../src/server/chain-hub/brand-check.ts";
import { readPair } from "../src/lib/chain-hub.ts";
import type { SlimProject, StoredProject } from "../src/server/chain-hub/service.ts";

const REAL = "0x" + "a1".repeat(20), FAKE = "0x" + "b2".repeat(20), THIRD = "0x" + "c3".repeat(20), WETH_LIKE = "0x" + "00".repeat(20);

test("parseAsk: what people paste, and what cannot be checked", () => {
  const ok = (s: string) => parseAsk(s);
  assert.deepEqual(ok(` ${REAL.toUpperCase().replace("0X", "0x")} `), { kind: "token", token: REAL });
  assert.deepEqual(ok(`https://robin.etherscan.io/token/${REAL}`), { kind: "token", token: REAL });
  assert.deepEqual(ok("$orbit"), { kind: "ticker", symbol: "ORBIT" });
  assert.deepEqual(ok("@Orbit_xyz"), { kind: "x", handle: "orbit_xyz" });
  assert.deepEqual(ok("x.com/Orbit_xyz"), { kind: "x", handle: "orbit_xyz" });
  assert.deepEqual(ok("https://twitter.com/orbit/status/1866000000000000001?s=20"), { kind: "post", url: "https://x.com/orbit/status/1866000000000000001", handle: "orbit" });
  assert.deepEqual(ok("https://www.Orbit.xyz/app"), { kind: "site", domain: "orbit.xyz" });
  for (const bad of ["", "0x1234", `0x${"ab".repeat(32)}`, "https://t.me/orbit", "two words here", "x".repeat(301)]) assert.ok("error" in ok(bad), bad);
});

test("a home page's contracts and X accounts; a list of tokens names none as its own", () => {
  const p = pageNames(`<a href="https://x.com/Orbit">X</a><a href="https://twitter.com/intent/tweet">s</a> CA: ${REAL.toUpperCase().replace("0X", "0x")} tx 0x${"d4".repeat(32)}`);
  assert.deepEqual(p.contracts, [REAL], "a 64-character hash is not a contract");
  assert.ok(p.handles.includes("orbit"));
  assert.equal(siteState(REAL, [REAL, FAKE], p).state, "names");
  assert.deepEqual(siteState(FAKE, [REAL, FAKE], p), { state: "other", other: REAL });
  assert.equal(siteState(THIRD, [THIRD], p).state, "silent", "another project's contract on the page is not a contradiction");
  const many = { contracts: [REAL, ...Array.from({ length: 25 }, (_, i) => "0x" + String(i).padStart(40, "0"))], handles: [] };
  assert.equal(siteState(REAL, [REAL], many).state, "many");
  assert.equal(siteState(REAL, [REAL], null).state, "unread");
});

test("a wallet claim proves no identity, and the website's own word outweighs an X claim", () => {
  const c = (method: Claim["method"]): Claim => ({ method, subject: method === "x" ? "orbit" : method === "wallet" ? FAKE : "orbit.xyz", at: "" });
  const v = (claim: Claim | null, state: "names" | "other" | "silent") => judgeToken({ symbol: "ORB", website: "orbit.xyz", claim, site: { state, other: state === "other" ? REAL : null } }).verdict;
  assert.deepEqual([v(c("dns"), "silent"), v(c("x"), "silent"), v(c("wallet"), "silent")], ["claimed", "claimed", "unproven"]);
  assert.deepEqual([v(c("x"), "other"), v(c("wallet"), "other"), v(null, "other")], ["other", "other", "other"]);
  assert.deepEqual([v(c("wallet"), "names"), v(null, "names")], ["named", "named"]);
});

// ---- with a fake network ---------------------------------------------------------------------------------------

const pair = (address: string, over: { symbol?: string; liq?: number; site?: string | null; x?: string | null } = {}) => ({
  chainId: "robinhood", dexId: "uniswap", url: `https://dexscreener.com/robinhood/${address}`, pairAddress: address,
  baseToken: { address, name: "Orbit", symbol: over.symbol ?? "ORB" }, quoteToken: { address: WETH_LIKE, name: "Ether", symbol: "ETH" },
  txns: { h24: { buys: 1, sells: 1 } }, volume: { h24: 1 }, liquidity: { usd: over.liq ?? 1000 }, pairCreatedAt: 1,
  info: { websites: over.site === null ? [] : [{ url: over.site ?? "https://orbit.xyz/" }], socials: over.x === null ? [] : [{ type: "twitter", url: `https://x.com/${over.x ?? "orbit"}` }] },
});
function net(pairs: ReturnType<typeof pair>[], sites: Record<string, string>, o: { author?: string; hub?: Partial<SlimProject>[]; down?: boolean; saved?: StoredProject[] } = {}): BrandCheckDeps {
  const hub = (o.hub ?? []) as SlimProject[];
  return {
    wait: async () => {}, resolve: async () => ["93.184.216.34"], now: () => new Date("2026-12-13T00:00:00Z"),
    store: { tokensOfSymbol: async (y) => hub.filter((p) => p.symbol?.toUpperCase() === y).map((p) => p.token), saveProjects: async (ps) => { o.saved?.push(...ps); }, projects: async (ts) => hub.filter((p) => ts.includes(p.token)), tokensOfX: async (x) => pairs.filter((p) => p.info.socials[0]?.url.endsWith(`/${x}`)).map((p) => p.baseToken.address) },
    fetch: (async (url: string | URL) => {
      const u = new URL(String(url));
      if (u.hostname === "api.dexscreener.com") {
        if (o.down) return new Response("busy", { status: 429 });
        return Response.json(u.pathname.startsWith("/tokens/") ? pairs.filter((p) => u.pathname.includes(p.baseToken.address)) : { pairs });
      }
      if (u.hostname === "publish.twitter.com") return o.author ? Response.json({ author_url: `https://x.com/${o.author}`, html: "" }) : new Response("", { status: 404 });
      assert.equal(u.pathname, "/", "only the home page is read");
      return sites[u.hostname] === undefined ? new Response("", { status: 404 }) : new Response(sites[u.hostname], { headers: { "content-type": "text/html" } });
    }) as typeof fetch,
  };
}
const SITE = { "orbit.xyz": `CA ${REAL} <a href="https://x.com/orbit">X</a>` };
const twins = [pair(REAL), pair(FAKE, { liq: 9000 })];

test("a copy that lists the real project's website is called out, and the real one is named", async () => {
  const bad = await checkBrand(FAKE, net(twins, SITE));
  assert.deepEqual([bad.tone, bad.tokens[0].token, bad.tokens[0].verdict], ["bad", FAKE, "other"]);
  assert.match(bad.detail, /orbit\.xyz shows a different ORB contract: 0xa1a1…a1a1/);
  const good = await checkBrand(REAL, net(twins, SITE));
  assert.deepEqual([good.tone, good.tokens[0].verdict], ["good", "named"]);
  // A copy with no website gets no red verdict, but is told about the proven one.
  const bare = await checkBrand(FAKE, net([pair(REAL), pair(FAKE, { site: null, x: null })], SITE));
  assert.equal(bare.tone, "unsure");
  assert.match(bare.detail, /The Orbit that orbit\.xyz names has another contract, 0xa1a1…a1a1/);
});

test("a ticker answers with the brand behind it, whatever the pools hold", async () => {
  const a = await checkBrand("$orb", net([...twins, pair(THIRD, { symbol: "ORBS" })], SITE));
  assert.equal(a.title, "$ORB is Orbit's");
  assert.deepEqual(a.tokens.map((t) => t.token), [REAL, FAKE]);
  assert.match(answerText(a), /safety check or advice to buy/);
  assert.ok(!answerText(a).includes(FAKE), "a contract that only shares the ticker is not listed as a brand");
  const odd = { ...pair(FAKE), quoteToken: { address: THIRD, name: "Other", symbol: "OTH" } };
  assert.equal((await checkBrand("$orb", net([pair(REAL), odd], SITE))).tokens.length, 2, "a copy in a pool with another token is found too");
  assert.match((await checkBrand("NOPE", net(twins, SITE))).title, /^No brand found for \$NOPE/);
});

test("an X account typed without its @ is the account, even when DEX Screener refuses", async () => {
  const hub = [{ token: REAL, name: "Orbit", symbol: "ORB", status: "unclaimed", links: { website: "https://orbit.xyz/", x: "orbit" }, market: readPair(pair(REAL), new Date())!.market }] as unknown as Partial<SlimProject>[];
  for (const down of [false, true]) assert.deepEqual((await checkBrand("Orbit", net([pair(REAL)], SITE, { hub, down }))).ask, { kind: "x", handle: "orbit" });
  assert.equal((await checkBrand("orb", net([pair(REAL)], SITE, { hub }))).ask.kind, "ticker");
});

test("a website: the token's own, or one that shows a token that lists another site", async () => {
  assert.equal((await checkBrand("orbit.xyz", net(twins, SITE))).tone, "good");
  const friends = await checkBrand("orbit.xyz", net([pair(REAL), pair(THIRD, { symbol: "COM", site: "https://comet.xyz/" })], { "orbit.xyz": `${REAL} with ${THIRD}`, "comet.xyz": THIRD }));
  assert.deepEqual(friends.tokens.map((t) => t.token), [REAL], "a partner's contract on the page does not make the page the partner's");
  const copy = await checkBrand("orbit-claim.xyz", net(twins, { ...SITE, "orbit-claim.xyz": SITE["orbit.xyz"] }));
  assert.equal(copy.tone, "unsure");
  assert.match(copy.title, /not the website Orbit lists/);
  assert.match((await checkBrand("gone.xyz", net(twins, SITE))).title, /could not be read/);
});

test("an X account counts when the token's website links to it; a post counts for who wrote it, not for its link", async () => {
  const a = await checkBrand("@orbit", net([pair(REAL)], SITE));
  assert.deepEqual([a.tone, a.title], ["good", "This is Orbit's own account"]);
  assert.equal((await checkBrand("@orbit", net([pair(REAL)], { "orbit.xyz": REAL }))).tone, "unsure", "listed on DEX Screener only");
  assert.equal((await checkBrand("@nobody", net([pair(REAL)], SITE))).tone, "unsure");
  const url = "https://x.com/orbit/status/1866000000000000001";
  assert.equal((await checkBrand(url, net([pair(REAL)], SITE, { author: "Orbit" }))).tone, "good");
  const dressed = await checkBrand(url, net([pair(REAL)], SITE, { author: "orb1t" }));
  assert.deepEqual([dressed.tone, dressed.title], ["bad", "This post is not by @orbit"]);
  await assert.rejects(checkBrand(url, net([pair(REAL)], SITE)), (e: AskError) => e.status === 502);
});

test("on a brand's page, what is proven to be another brand's is not this one's", async () => {
  const a = await checkBrand("orbit.xyz", net([pair(REAL)], SITE));
  assert.equal(forBrand(a, { token: REAL, name: "Orbit" }), a);
  const other = forBrand(a, { token: THIRD, name: "Comet" });
  assert.deepEqual([other.tone, other.title], ["bad", "This is Orbit's, not Comet's"]);
  const unsure = await checkBrand("gone.xyz", net([pair(REAL)], SITE));
  assert.equal(forBrand(unsure, { token: THIRD, name: "Comet" }), unsure, "not proven stays not proven");
});

test("a checked token that clears the Hub's bar gets a page to claim; one below it, known or removed does not", async () => {
  const busy = { ...pair(REAL, { liq: 9000 }), txns: { h24: { buys: 20, sells: 20 } } }, saved: StoredProject[] = [];
  const a = await checkBrand(REAL, net([busy, pair(FAKE)], SITE, { saved }));
  assert.deepEqual(saved.map((p) => [p.token, p.status, p.claim]), [[REAL, "listed", null]]);
  assert.equal(a.tokens[0].hub, true);
  for (const status of ["removed", "below"] as const) await checkBrand(REAL, net([busy], SITE, { saved, hub: [{ token: REAL, status, claim: null }] }));
  assert.equal(saved.length, 1);
});

test("a source that is down is an error, never a verdict", async () => {
  await assert.rejects(checkBrand(REAL, net(twins, SITE, { down: true })), (e: AskError) => e.status === 502);
  assert.match((await checkBrand("$ORB", net(twins, {}))).detail, /did not answer just now/);
  assert.equal((await checkBrand(REAL, net(twins, {}))).tone, "unsure", "an unread website proves nothing either way");
  const market = { liquidityUsd: 1 } as SlimProject["market"], known = [{ token: REAL, status: "listed" as const, claim: null, name: "Orbit", symbol: "ORB", market, links: { website: "https://orbit.xyz/", x: "orbit" } }];
  for (const q of [REAL, "$orb", "orbit.xyz", "@orbit"]) assert.equal((await checkBrand(q, net(twins, SITE, { down: true, hub: known }))).tone, "good", `${q}: the Hub's own reading answers when DEX Screener does not`);
  await assert.rejects(checkBrand(FAKE, net(twins, SITE, { down: true, hub: known })), (e: AskError) => e.status === 502);
  const claimed = await checkBrand(REAL, net(twins, {}, { hub: [{ token: REAL, status: "listed", claim: { method: "dns", subject: "orbit.xyz", at: "" } }] }));
  assert.deepEqual([claimed.tone, claimed.tokens[0].verdict, claimed.tokens[0].hub], ["good", "claimed", true]);
});
