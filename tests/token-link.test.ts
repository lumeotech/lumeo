import assert from "node:assert/strict";
import { test } from "node:test";
import { chainName, contractOf, countedChain, tokenFromPairs } from "../src/lib/token-link.ts";
import { readLink } from "../src/server/link-kit.ts";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(60).fill(2)]);
const resolve = async () => ["93.184.215.14"];
const EVM = "0x7e7e1F2162352b7BfF3b977C6F5A827BcAC9eF86";
const SOL = "BqfTfd6E5MafeyQDzNtC15QZzx5K34DXMAymLr2hpump";

const pair = (chainId: string, address: string, usd: number, info?: object) => ({
  chainId, baseToken: { address, name: "Fiona", symbol: "FIONA" }, quoteToken: { address: "0xq", symbol: "WETH" }, liquidity: { usd }, ...(info ? { info } : {}),
});

function web(pages: Record<string, [string | Uint8Array, string]>) {
  const asked: string[] = [];
  const f = (async (u: string) => {
    asked.push(u);
    const hit = pages[u];
    return hit ? new Response(hit[0] as BodyInit, { headers: { "content-type": hit[1] } }) : new Response("nope", { status: 404 });
  }) as unknown as typeof fetch;
  return { f, asked };
}

test("contract addresses: EVM lowercased, Solana mints as they are, anything else is not one", () => {
  assert.equal(contractOf(` ${EVM} `), EVM.toLowerCase());
  assert.equal(contractOf(SOL), SOL);
  assert.equal(contractOf("0x1234"), null);
  assert.equal(contractOf("lumeo.technology"), null);
  assert.equal(contractOf("@lumeotechnology"), null);
  assert.equal(contractOf("0OIl0OIl0OIl0OIl0OIl0OIl0OIl0OIl0OIl"), null, "0, O, I and l are not base58");
});

test("the deepest pair where the token is the base decides the chain; links come from that chain's pairs only", () => {
  const t = tokenFromPairs({ pairs: [
    pair("base", EVM, 6000, { imageUrl: "https://cdn.dexscreener.com/a.png", websites: [{ url: "https://fiona.forum/" }] }),
    pair("base", EVM, 900, { socials: [{ type: "twitter", url: "https://x.com/FionaHippo" }] }),
    pair("ethereum", EVM, 100, { websites: [{ url: "https://elsewhere.example/" }] }),
    { ...pair("base", "0xother", 99999), quoteToken: { address: EVM } },
  ] }, EVM.toLowerCase());
  assert.deepEqual(t, { chain: "base", address: EVM, name: "Fiona", symbol: "FIONA", image: "https://cdn.dexscreener.com/a.png", header: null, website: "https://fiona.forum/", x: "fionahippo" });
  assert.equal(tokenFromPairs({ pairs: [] }, EVM.toLowerCase()), null);
  assert.equal(tokenFromPairs(null, SOL), null);
  assert.equal(tokenFromPairs({ pairs: [pair("solana", SOL.toLowerCase(), 5)] }, SOL), null, "Solana mints are case-sensitive");
});

test("chain names and the counted chains", () => {
  assert.equal(chainName("bsc"), "BNB Chain");
  assert.equal(chainName("sui"), "Sui");
  assert.equal(countedChain("solana"), "solana");
  assert.equal(countedChain("ethereum"), "other");
});

test("readLink: a Solana contract reads its listing, then the website it names; the token picture comes first", async () => {
  const { f, asked } = web({
    [`https://api.dexscreener.com/latest/dex/tokens/${SOL}`]: [JSON.stringify({ pairs: [pair("solana", SOL, 5000, { imageUrl: "https://cdn.dexscreener.com/t.png", websites: [{ url: "https://permanent.io/" }] })] }), "application/json"],
    "https://cdn.dexscreener.com/t.png": [PNG, "image/png"],
    "https://permanent.io/": [`<html><head><title>Permanent</title><meta name="theme-color" content="#123456"></head><body></body></html>`, "text/html"],
  });
  const k = await readLink(SOL, { fetchImpl: f, resolve });
  assert.equal(k.kind, "token");
  assert.equal(k.chain, "solana");
  assert.equal(k.source, "$FIONA on Solana");
  assert.equal(k.logos[0].label, "Token picture");
  assert.ok(k.colors.some((c) => c.hex === "#123456"));
  assert.ok(k.notes[0].includes("permanent.io"));
  assert.ok(asked.includes("https://permanent.io/"));
});

test("readLink: a listing with no links still gives the picture; an unlisted contract says what to do", async () => {
  const lone = web({
    [`https://api.dexscreener.com/latest/dex/tokens/${EVM.toLowerCase()}`]: [JSON.stringify({ pairs: [pair("bsc", EVM, 10, { imageUrl: "https://cdn.dexscreener.com/b.png" })] }), "application/json"],
    "https://cdn.dexscreener.com/b.png": [PNG, "image/png"],
  });
  const k = await readLink(EVM, { fetchImpl: lone.f, resolve });
  assert.equal(k.chain, "bsc");
  assert.equal(k.logos.length, 1);
  assert.match(k.notes[0], /names no website or X account/);

  const bare = web({ [`https://api.dexscreener.com/latest/dex/tokens/${EVM.toLowerCase()}`]: [JSON.stringify({ pairs: [pair("bsc", EVM, 10)] }), "application/json"] });
  const b = await readLink(EVM, { fetchImpl: bare.f, resolve });
  assert.equal(b.logos.length, 0);
  assert.match(b.notes[0], /has no picture, website or X account/);
  assert.equal(b.notes.length, 1);

  const none = web({ [`https://api.dexscreener.com/latest/dex/tokens/${EVM.toLowerCase()}`]: [JSON.stringify({ pairs: null }), "application/json"] });
  await assert.rejects(readLink(EVM, { fetchImpl: none.f, resolve }), /No pool lists that contract/);
  await assert.rejects(readLink(EVM, { fetchImpl: web({}).f, resolve }), /DEX Screener did not answer/);
});

test("a kit keeps the chain it was read from, and an export event may carry it", async () => {
  const { cleanKit } = await import("../src/lib/studio-store.ts");
  const { cleanEvent } = await import("../src/lib/events.ts");
  const logo = { src: "/lumeo-icon.svg", aspect: 1, name: "x" };
  const kit = (chain?: unknown) => cleanKit({ id: "kit_a", name: "A", colors: ["#FFFFFF", "#E8590C", "#0B0A0A"], useExtra: false, logo, display: "display", body: "text", ...(chain === undefined ? {} : { chain }) }, logo);
  assert.equal(kit("solana")?.chain, "solana");
  assert.equal(kit("sui")?.chain, "other");
  assert.equal("chain" in (kit() ?? {}), false);
  assert.equal(typeof cleanEvent({ v: 1, kind: "download-all", chain: "base" }), "object");
  assert.equal(cleanEvent({ v: 1, kind: "download-all", chain: "0xabc" }), "field chain has the wrong shape");
});
