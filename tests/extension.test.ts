import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { cardOf, LOGO_MAX, pickLogo, SITE } from "../src/lib/radar-card.ts";
import { CALL_LABEL, type Checked, type Launch } from "../src/lib/radar.ts";

const require = createRequire(import.meta.url);
const W = require("../extension/shared.js") as {
  parseXUrl(h: string): { handle: string; kind: string; id?: string } | null;
  view(c: unknown): { tone: string; badge: string; title: string; reason: string; looks: string | null; links: { label: string; url: string }[]; logo: string | null };
  PALETTE: Record<string, Record<string, string>>; BADGE: Record<string, Record<string, [string, string]>>; contrast(a: string, b: string): number;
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
  assert.equal(v.badge, "Not checked yet");
  assert.equal(v.looks, null);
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
  assert.equal(v.looks, "Looks like $PFR7");
  assert.deepEqual(v.links, [{ label: "Radar row", url: `${SITE}/radar?t=${TOKEN}` }, { label: "Report", url: `${SITE}/watch` }]);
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
    assert.equal(W.view(c).looks, null);
  }
});

test("cardOf: a brand original has a name and no logo; no prices or buy words anywhere in the card", () => {
  const c = cardOf("a", launch({ call: "copycat", text: "Uses Acme's name.", brand: { token: TWIN, name: "Acme" } }));
  assert.ok(c.found);
  assert.deepEqual(c.original, { label: "Acme", logo: null });
  assert.doesNotMatch(JSON.stringify(c), /price|market ?cap|\bbuy\b|chart|vault|payout|pool/i);
});

test("palette: every text and badge color is readable (WCAG 4.5:1) in both themes", () => {
  for (const theme of ["dark", "light"]) {
    const p = W.PALETTE[theme];
    for (const [fg, bg] of [["text", "bg"], ["muted", "bg"], ["link", "bg"], ["text", "chip"], ["muted", "chip"], ["link", "chip"]]) assert.ok(W.contrast(p[fg], p[bg]) >= 4.5, `${theme} ${fg} on ${bg}`);
    for (const [tone, [bg, fg]] of Object.entries(W.BADGE[theme])) assert.ok(W.contrast(fg, bg) >= 4.5, `${theme} badge ${tone}`);
  }
});

test("manifest: only x.com content, one host permission, no remote code", () => {
  const m = JSON.parse(readFileSync("extension/manifest.json", "utf8"));
  assert.equal(m.manifest_version, 3);
  assert.deepEqual(m.host_permissions, ["https://lumeo.technology/*"]);
  assert.deepEqual(m.permissions, ["storage"]);
  assert.deepEqual(m.content_scripts[0].matches, ["https://x.com/*", "https://twitter.com/*"]);
  for (const f of ["background.js", "content.js", "shared.js", "popup.js"]) assert.doesNotMatch(readFileSync(`extension/${f}`, "utf8"), /\beval\(|new Function|innerHTML/, f);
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
