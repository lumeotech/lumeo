import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { radarAsk } from "../src/lib/radar.ts";
import { pasteOf, radarQuery } from "../src/lib/radar-paste.ts";

const require = createRequire(import.meta.url);
const W = require("../extension/shared.js") as { parseTerminalUrl(h: string): { site: string; token?: string; pair?: string } | null };

const CA = "0xce79d0754725e553c7b49e39e7b705ec1a4e6a91", POOL = "0x20dd87a6d70f52016d520188f8aa4ea3e881746f688054764e5f91ee4339e3d2";
const GOOD: [string, { token: string } | { pair: string }][] = [
  [CA, { token: CA }],
  [`  ${CA.toUpperCase().replace("0X", "0x")}  `, { token: CA }],
  [`https://gmgn.ai/robinhood/token/${CA}`, { token: CA }],
  [`gmgn.ai/robinhood/token/${CA}?ref=x`, { token: CA }],
  [`https://www.ponsfamily.com/launchpad/${CA}`, { token: CA }],
  [`ponsfamily.com/launchpad/${CA}/`, { token: CA }],
  [`https://dexscreener.com/robinhood/${POOL}`, { pair: POOL }],
  [`https://dexscreener.com/robinhood/0x75ae79fd767a7cc410ab4eed13f8d3498e878d6a`, { pair: "0x75ae79fd767a7cc410ab4eed13f8d3498e878d6a" }],
];
const BAD = [
  "", "Orbit", "$ORB", "@orbit", "https://x.com/orbit/status/1", "x.com/orbit", "0x123",
  `https://gmgn.ai/eth/token/${CA}`, `https://dexscreener.com/ethereum/${POOL}`, `https://gmgn.ai.evil.com/robinhood/token/${CA}`, `http://gmgn.ai/robinhood/token/${CA}`,
  `https://birdeye.so/token/${CA}?chain=robinhood`, `https://www.dextools.io/app/robinhood/pair-explorer/${CA}`, "https://gmgn.ai/robinhood",
];

test("pasteOf: a contract or a token link from GMGN, Pons or Dexscreener is understood, nothing else is", () => {
  for (const [input, want] of GOOD) assert.deepEqual(pasteOf(input), want, input);
  for (const input of BAD) assert.equal(pasteOf(input), null, input);
});

test("the page's parser and the extension's read every address the same way", () => {
  for (const [input, want] of GOOD) {
    if (!input.startsWith("https://")) continue;
    const ext = W.parseTerminalUrl(input);
    assert.deepEqual(ext && ("token" in ext ? { token: ext.token } : { pair: ext.pair }), want, input);
  }
  for (const input of BAD) assert.equal(W.parseTerminalUrl(input), null, input);
});

test("radarQuery: a pasted link asks the radar for the contract and stays in the radar, text is left as typed", () => {
  assert.equal(radarQuery(`https://gmgn.ai/robinhood/token/${CA}`), CA);
  assert.equal(radarQuery(CA.toUpperCase().replace("0X", "0x")), CA);
  assert.equal(radarAsk(radarQuery(`https://gmgn.ai/robinhood/token/${CA}`)), "radar");
  assert.equal(radarAsk(radarQuery(`https://dexscreener.com/robinhood/${POOL}`)), "radar"); // not a brand-check link
  assert.equal(radarQuery("Orbit"), "Orbit");
  assert.equal(radarQuery("@orbit"), "@orbit");
  assert.equal(radarAsk(radarQuery("https://x.com/orbit/status/1")), "check");
});
