import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { cardOf, LOGO_MAX, pickLogo, SITE } from "../src/lib/radar-card.ts";
import { CALL_LABEL, type Checked, type Launch } from "../src/lib/radar.ts";

const require = createRequire(import.meta.url);
type View = { tone: string; headline: string; status: string; subject: string; reason: string; original: { label: string; logo: string | null } | null; links: { label: string; url: string }[]; logo: string | null };
const W = require("../extension/shared.js") as {
  parseXUrl(h: string): { handle: string; kind: string; id?: string } | null;
  parseTerminalUrl(h: string): { site: string; token?: string; pair?: string } | null;
  tokenFromLinks(hrefs: string[], pair: string): string | null;
  view(c: unknown): View; tokenView(r: unknown): View;
  PALETTE: Record<string, Record<string, string>>; TONE: Record<string, Record<string, string>>; contrast(a: string, b: string): number;
};

const TOKEN = "0x21b483097dff4d841cf15be47e122f81a4cc6c78", TWIN = "0x82ff000000000000000000000000000000006af3";
const launch = (v: Checked["verdict"], extra: Partial<Checked> = {}): Checked => ({
  token: TOKEN, name: "PonsBlk2 R7", symbol: "PB2R7", logo: "https://img.example/a.png", x: "ponsblk2", site: null, deployer: null, at: "2026-12-17T19:35:01.000Z", via: "pons", verdict: v, checkedAt: "2026-12-17T19:35:19.000Z", ...extra,
});
const twin: Launch = { token: TWIN, name: "PonsFam R7", symbol: "PFR7", logo: "https://img.example/b.png", x: null, site: null, deployer: null, at: "2026-12-17T10:00:00.000Z", via: "pons" };

test("parseXUrl: profiles and posts give the account, everything else gives null", () => {
  assert.deepEqual(W.parseXUrl("https://x.com/LumeoTech"), { handle: "lumeotech", kind: "profile" });
  assert.deepEqual(W.parseXUrl("https://twitter.com/lumeotech/with_replies"), { handle: "lumeotech", kind: "profile" });
  assert.deepEqual(W.parseXUrl("https://x.com/lumeotech/media?x=1#top"), { handle: "lumeotech", kind: "profile" });
  assert.deepEqual(W.parseXUrl("https://www.x.com/lumeotech/status/1234567890/"), { handle: "lumeotech", kind: "post", id: "1234567890" });
  assert.deepEqual(W.parseXUrl("https://mobile.twitter.com/a_b/status/9"), { handle: "a_b", kind: "post", id: "9" });
  for (const bad of ["https://x.com/", "https://x.com/home", "https://x.com/explore", "https://x.com/i/status/123", "https://x.com/search?q=a", "https://x.com/hashtag/lumeo", "https://x.com/lumeotech/followers", "https://x.com/lumeotech/status/abc", "https://x.com/lumeotech/status/1/photo/1/more", "https://x.com/thisnameistoolongforx", "https://x.com.evil.com/lumeotech", "https://evilx.com/lumeotech", "http://x.com/lumeotech", "not a url", "javascript:alert(1)"]) assert.equal(W.parseXUrl(bad), null, bad);
});

test("cardOf: no launch on record says so and nothing else", () => {
  assert.deepEqual(cardOf("someone", null), { found: false, handle: "someone" });
  assert.deepEqual(cardOf("someone", launch(null)), { found: false, handle: "someone" });
  const v = W.view(cardOf("someone", null));
  assert.equal(v.status, "Not checked yet");
  assert.equal(v.headline, "Not checked yet");
  assert.equal(v.original, null);
  assert.equal(v.tone, "none");
  assert.deepEqual(v.links.map((l) => l.url), [`${SITE}/check?q=%40someone`]);
});

test("cardOf: a copy names its original, shows both logos and offers the radar row and the report", () => {
  const c = cardOf("ponsblk2", launch({ call: "copycat", text: "Same logo as $PFR7 (0x82ff…6af3), launched earlier by another wallet.", twin: TWIN }), new Map([[TWIN, twin]]));
  assert.ok(c.found);
  assert.equal(c.label, CALL_LABEL.copycat);
  assert.equal(c.reason, "Same logo as $PFR7");
  assert.equal(c.original?.label, "$PFR7");
  assert.equal(c.logo, `${SITE}/api/radar/widget/logo?t=${TOKEN}`);
  assert.equal(c.original?.logo, `${SITE}/api/radar/widget/logo?t=${TWIN}`);
  const v = W.view(c);
  assert.equal(v.headline, "Copy of $PFR7");
  assert.equal(v.status, "Copycat");
  assert.deepEqual(v.original, { label: "$PFR7", logo: `${SITE}/api/radar/widget/logo?t=${TWIN}` });
  assert.deepEqual(v.links, [{ label: "Case file", url: `${SITE}/radar?t=${TOKEN}` }, { label: "Report", url: `${SITE}/watch` }]);
});

test("cardOf: the reason is the radar page's wording for every call", () => {
  const reason = (v: NonNullable<Checked["verdict"]>, twins = new Map<string, Launch>()) => { const c = cardOf("a", launch(v), twins); assert.ok(c.found); return c.reason; };
  assert.equal(reason({ call: "official", text: "@a shows this contract.", handle: "a" }), "@a posts this contract");
  assert.equal(reason({ call: "official", text: "x.io shows this contract." }), "Its site shows this contract");
  assert.equal(reason({ call: "lifted", text: "…", handle: "brand" }), "Logo is @brand's picture");
  assert.equal(reason({ call: "copycat", text: "…", brand: { token: TWIN, name: "Acme" } }), "Uses Acme's name");
  assert.equal(reason({ call: "unclear", text: "It lists no X account and no website." }), "It lists no X account and no website.");
});

test("cardOf: official and unclear launches get no report link and no 'looks like'", () => {
  for (const call of ["official", "unclear"] as const) {
    const c = cardOf("a", launch({ call, text: "t" }));
    assert.ok(c.found);
    assert.equal(c.reportUrl, null);
    assert.equal(c.original, null);
    assert.equal(W.view(c).original, null);
  }
});

test("cardOf: a brand original has a name and no logo; no prices or buy words anywhere in the card", () => {
  const c = cardOf("a", launch({ call: "copycat", text: "Uses Acme's name.", brand: { token: TWIN, name: "Acme" } }));
  assert.ok(c.found);
  assert.deepEqual(c.original, { label: "Acme", logo: null });
  assert.doesNotMatch(JSON.stringify(c), /price|market ?cap|\bbuy\b|chart|vault|payout|pool/i);
});

test("palette: text is readable (WCAG 4.5:1) and each call's dot and ring show against the card (3:1) in both themes", () => {
  for (const theme of ["dark", "light"]) {
    const p = W.PALETTE[theme];
    for (const [fg, bg] of [["text", "bg"], ["muted", "bg"], ["link", "bg"], ["text", "chip"], ["muted", "chip"], ["link", "chip"]]) assert.ok(W.contrast(p[fg], p[bg]) >= 4.5, `${theme} ${fg} on ${bg}`);
    for (const [tone, color] of Object.entries(W.TONE[theme])) assert.ok(W.contrast(color, p.bg) >= 3, `${theme} ${tone} dot`);
  }
});

test("manifest: content only on x.com and the three terminals, one host permission, a store-sized description, no remote code", () => {
  const m = JSON.parse(readFileSync("extension/manifest.json", "utf8"));
  assert.equal(m.manifest_version, 3);
  assert.deepEqual(m.host_permissions, ["https://lumeo.technology/*"]);
  assert.deepEqual(m.permissions, ["storage"]);
  assert.deepEqual(m.content_scripts[0].matches, ["https://x.com/*", "https://twitter.com/*"]);
  const hosts = new Set(m.content_scripts.flatMap((c: { matches: string[] }) => c.matches).map((p: string) => new URL(p.replace("*", "")).hostname.replace(/^www\./, "")));
  assert.deepEqual([...hosts].sort(), ["dexscreener.com", "gmgn.ai", "ponsfamily.com", "twitter.com", "x.com"]);
  assert.ok(m.description.length <= 132, "Chrome Web Store caps the description at 132 characters");
  assert.match(m.description, /only the account or contract you view/i);
  assert.match(m.description, /never reads your wallet/i);
  for (const f of ["background.js", "content.js", "terminals.js", "card.js", "shared.js", "popup.js"]) assert.doesNotMatch(readFileSync(`extension/${f}`, "utf8"), /\beval\(|new Function|innerHTML|\.src\s*=\s*["']http|document\.cookie|localStorage|sessionStorage|ethereum|wallet\./, f);
});

const CA = "0xce79d0754725e553c7b49e39e7b705ec1a4e6a91", POOL = "0x20dd87a6d70f52016d520188f8aa4ea3e881746f688054764e5f91ee4339e3d2", PAIR40 = "0x75ae79fd767a7cc410ab4eed13f8d3498e878d6a";
test("parseTerminalUrl: GMGN and Pons give the contract, Dexscreener gives the pool, every other page or chain gives null", () => {
  assert.deepEqual(W.parseTerminalUrl(`https://gmgn.ai/robinhood/token/${CA}`), { site: "gmgn", token: CA });
  assert.deepEqual(W.parseTerminalUrl(`https://gmgn.ai/robinhood/token/${CA.toUpperCase().replace("0X", "0x")}?ref=abc#x`), { site: "gmgn", token: CA });
  assert.deepEqual(W.parseTerminalUrl(`https://www.ponsfamily.com/launchpad/${CA}`), { site: "pons", token: CA });
  assert.deepEqual(W.parseTerminalUrl(`https://ponsfamily.com/launchpad/${CA}/`), { site: "pons", token: CA });
  assert.deepEqual(W.parseTerminalUrl(`https://dexscreener.com/robinhood/${POOL}`), { site: "dexscreener", pair: POOL });
  assert.deepEqual(W.parseTerminalUrl(`https://dexscreener.com/robinhood/${PAIR40}?maker=0x1`), { site: "dexscreener", pair: PAIR40 });
  for (const bad of [
    `https://gmgn.ai/eth/token/${CA}`, `https://gmgn.ai/sol/token/${CA}`, "https://gmgn.ai/robinhood", "https://gmgn.ai/", `https://gmgn.ai/robinhood/token/${CA}/more`, "https://gmgn.ai/robinhood/token/0x123",
    `https://dexscreener.com/ethereum/${PAIR40}`, "https://dexscreener.com/robinhood", "https://dexscreener.com/robinhood/uniswap", `https://dexscreener.com/robinhood/${CA}/x`,
    `https://ponsfamily.com/launchpad`, `https://ponsfamily.com/portfolio/${CA}`,
    `https://gmgn.ai.evil.com/robinhood/token/${CA}`, `https://evilgmgn.ai/robinhood/token/${CA}`, `http://gmgn.ai/robinhood/token/${CA}`, `https://birdeye.so/token/${CA}?chain=robinhood`, `https://www.dextools.io/app/robinhood/pair-explorer/${PAIR40}`, "not a url",
  ]) assert.equal(W.parseTerminalUrl(bad), null, bad);
});

test("tokenFromLinks: reads the pool page's own swap link, needs its explorer link, and never takes the chain's own coin", () => {
  // The links of a real Dexscreener pool page (Robinhood Chain), in page order.
  const hrefs = [
    "https://dexscreener.com/robinhood", "https://dexscreener.com/robinhood/uniswap",
    `https://app.uniswap.org/swap?outputCurrency=0xCE79d0754725e553c7b49e39e7B705ec1A4E6A91&chain=robinhood`,
    `https://robin.etherscan.io/address/${POOL}`, "https://robin.etherscan.io/token/0xCE79d0754725e553c7b49e39e7B705ec1A4E6A91#balances", "https://robin.etherscan.io/token/0xCE79d0754725e553c7b49e39e7B705ec1A4E6A91",
    "https://robin.etherscan.io/token/0x0000000000000000000000000000000000000000#balances", "https://dexscreener.com/robinhood/0x10cc6bd38112cac182db90b6a71d8bb5939526ba",
  ];
  assert.equal(W.tokenFromLinks(hrefs, POOL), CA);
  assert.equal(W.tokenFromLinks(hrefs.filter((h) => !h.includes("outputCurrency")), POOL), CA); // explorer links alone
  assert.equal(W.tokenFromLinks(hrefs, POOL.toUpperCase().replace("0X", "0x")), CA);
  // A page that has not redrawn after a navigation still holds the old pool's links: no answer rather than the wrong token.
  assert.equal(W.tokenFromLinks(hrefs, PAIR40), null);
  assert.equal(W.tokenFromLinks([], POOL), null);
  // Only the chain's own coin on offer: nothing.
  assert.equal(W.tokenFromLinks([`https://robin.etherscan.io/address/${POOL}`, "https://robin.etherscan.io/token/0x0000000000000000000000000000000000000000"], POOL), null);
  // A look-alike host is no explorer.
  assert.equal(W.tokenFromLinks([`https://robin.etherscan.io.evil.com/address/${POOL}`, `https://app.uniswap.org.evil.com/swap?outputCurrency=${CA}`], POOL), null);
});

test("tokenView: every status says what the radar found and nothing safe, with the case file link", () => {
  const url = `${SITE}/radar?t=${CA}`;
  const copy = W.tokenView({ token: CA, status: "checked", call: "copycat", reason: "Same logo as $PFR7", original: { kind: "launch", token: TWIN, name: "PonsFam R7", ticker: "PFR7", x: null, site: null }, radarUrl: url, logo: "data:a", originalLogo: "data:b" });
  assert.equal(copy.headline, "Copy of $PFR7");
  assert.equal(copy.status, "Copycat");
  assert.equal(copy.tone, "copycat");
  assert.deepEqual(copy.original, { label: "$PFR7", logo: "data:b" });
  assert.equal(copy.logo, "data:a");
  assert.deepEqual(copy.links, [{ label: "Case file", url }, { label: "Report", url: `${SITE}/watch` }]);
  const lifted = W.tokenView({ token: CA, status: "checked", call: "lifted", reason: "Logo is @brand's picture", original: { kind: "x_account", token: null, name: null, ticker: null, x: "brand", site: null }, radarUrl: url });
  assert.equal(lifted.headline, "Logo borrowed from @brand");
  assert.equal(lifted.original?.logo, null);
  const brand = W.tokenView({ token: CA, status: "checked", call: "copycat", reason: "Uses Acme's name", original: { kind: "hub_brand", token: TWIN, name: "Acme", ticker: null, x: null, site: null }, radarUrl: url });
  assert.equal(brand.headline, "Copy of Acme");
  const official = W.tokenView({ token: CA, status: "checked", call: "official", reason: "@a posts this contract", original: null, radarUrl: url });
  assert.deepEqual([official.tone, official.headline, official.original, official.links.length], ["official", "Official", null, 1]);
  const unconfirmed = W.tokenView({ token: CA, status: "checked", call: "unconfirmed", reason: "It lists no X account and no website.", original: null, radarUrl: url });
  assert.deepEqual([unconfirmed.tone, unconfirmed.headline, unconfirmed.status], ["unclear", "Not confirmed", "Not confirmed"]);
  const pending = W.tokenView({ token: CA, status: "pending", call: null, radarUrl: url });
  assert.deepEqual([pending.tone, pending.headline], ["none", "Not checked yet"]);
  const unknown = W.tokenView({ token: CA, status: "unknown", call: null, radarUrl: url });
  assert.deepEqual([unknown.tone, unknown.headline, unknown.status], ["none", "Not on the radar", "No record"]);
  for (const v of [copy, lifted, brand, official, unconfirmed, pending, unknown]) assert.doesNotMatch(JSON.stringify(v), /\bsafe\b|sniper|signal|price|market ?cap|\bbuy\b|\bsell\b|chart/i);
});

test("pickLogo: the resized picture first, the listed logo when the proxy gave no image, nothing for SVG or oversize", () => {
  const png = { type: "image/png", size: 4000 };
  assert.equal(pickLogo(png, { type: "image/jpeg", size: 9000 }), "resized");
  // wsrv answers 404 with JSON for some IPFS gateways: the logo itself is used.
  assert.equal(pickLogo({ type: "application/json", size: 40 }, { type: "image/webp", size: 9000 }), "original");
  assert.equal(pickLogo(null, { type: "image/jpeg; charset=binary", size: 9000 }), "original");
  assert.equal(pickLogo(null, { type: "IMAGE/GIF", size: 9000 }), "original");
  assert.equal(pickLogo(null, { type: "image/svg+xml", size: 900 }), null);
  assert.equal(pickLogo(null, { type: "text/html", size: 900 }), null);
  assert.equal(pickLogo(null, { type: null, size: 900 }), null);
  assert.equal(pickLogo(null, { type: "image/png", size: LOGO_MAX + 1 }), null);
  assert.equal(pickLogo(null, { type: "image/png", size: 0 }), null);
  assert.equal(pickLogo({ type: "image/png", size: LOGO_MAX + 1 }, png), "original");
  assert.equal(pickLogo(null, null), null);
});
