import assert from "node:assert/strict";
import { test } from "node:test";
import type { Hub, HubKit } from "../src/lib/hub.ts";
import { EXAMPLE_TX } from "../src/lib/proof.ts";
import type { Remix } from "../src/lib/remix.ts";
import {
  CARD_H, CARD_W, CHECK_NAMES, hubPostLayout, onBrand, ownProof, postChecks, TREND_DAYS, trustCardHtml, trustCardSvg, trustPosts, trustStats, trustWords, type TrustPost,
} from "../src/lib/trust.ts";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const KIT: HubKit = { name: "Orbit", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA"], useExtra: false, display: "display", body: "text", logo: { src: PNG, aspect: 1, name: "o.png" } };
/** Text nearly the ground's color: nothing laid out in it can pass Text contrast. */
const DIM: HubKit = { ...KIT, colors: ["#0B0A0A", "#16130F", "#121010"] };
const TX = "0x" + "ab".repeat(32);
const TX2 = "0x" + "cd".repeat(32);
const NOW = new Date("2026-12-10T12:00:00Z");
const pass = CHECK_NAMES.map((name) => ({ name, pass: true, detail: "" }));
const failing = (...names: string[]) => CHECK_NAMES.map((name) => ({ name, pass: !names.includes(name), detail: "" }));
const post = (over: Partial<TrustPost> = {}): TrustPost => ({ id: Math.random().toString(36), source: "hub", text: "x", at: null, tx: null, checks: pass, ...over });
const remix = (over: Partial<Remix> = {}): Remix => ({ id: "rx_" + "1".repeat(24), slug: "orbit", text: "gm: we build through every market", format: "square", credit: "@fan", tx: null, figure: null, hasImage: false, status: "approved", createdAt: "2026-12-08T09:00:00Z", ...over });
const hub = (over: Partial<Hub> = {}) => ({ kit: KIT, remix: true, posts: [{ tx: TX, text: "1,250,000.75 ORBIT moved: on Robinhood Chain", format: "post-16x9" as const, figure: "1,250,000.75", added: "2026-12-05T10:00:00Z" }], ...over });

test("an empty Hub has no numbers: no percentage, no card, no words", () => {
  const t = trustStats([], NOW);
  assert.equal(t.total, 0);
  assert.equal(t.brand.pct, null, "never 0 % for a Hub with nothing to count");
  assert.equal(t.proof.pct, null);
  assert.equal(trustWords(t), null);
  assert.equal(trustCardSvg(t, { name: "Orbit", slug: "orbit", domain: "orbit.xyz" }, "dark", NOW), null);
  assert.equal(t.trend.days.length, TREND_DAYS);
});

test("posts on brand: every one of the six checks must pass; the check that fails most is named", () => {
  const t = trustStats([post(), post(), post({ checks: failing("Text contrast") }), post({ checks: failing("Text contrast", "Safe area") }), post({ checks: failing("Safe area") }), post({ checks: failing("Text contrast") })], NOW);
  assert.equal(t.brand.onBrand, 2);
  assert.equal(t.brand.pct, 33);
  assert.deepEqual(t.brand.fails, [{ name: "Text contrast", count: 3 }, { name: "Safe area", count: 2 }]);
  assert.match(trustWords(t)!.top, /Fails most: Text contrast \(3 posts\)/);
  const tie = trustStats([post({ checks: failing("Text limits") }), post({ checks: failing("Clear space") })], NOW);
  assert.equal(tie.brand.top!.name, "Clear space", "ties follow Design's order of the checks");
  const none = trustStats([post({ checks: null })], NOW);
  assert.equal(none.brand.onBrand, 0, "a post that cannot be laid out is not on brand");
  assert.equal(none.brand.undrawable, 1);
  assert.equal(trustWords(trustStats([post()], NOW))!.top, "No check failed");
});

test("posts with proof: a real transaction of the project's own; Lumeo's example burn never counts", () => {
  assert.equal(ownProof(EXAMPLE_TX), false);
  assert.equal(ownProof(EXAMPLE_TX.toUpperCase().replace("0X", "0x")), false);
  assert.equal(ownProof("0x12"), false);
  assert.equal(ownProof(null), false);
  assert.equal(ownProof(TX), true);
  const t = trustStats([post({ tx: TX, text: "a" }), post({ tx: EXAMPLE_TX, text: "b" }), post({ tx: null }), post({ tx: TX2.toUpperCase().replace("0X", "0x"), source: "community", text: "c" })], NOW);
  assert.equal(t.proof.count, 2);
  assert.equal(t.proof.pct, 50);
  assert.equal(t.proof.example, 1);
  assert.deepEqual(t.proof.posts.map((p) => p.tx), [TX, TX2], "links go to /p/<tx> in lower case");
});

test("trend: the last 30 days by UTC day; older posts and undated ones stay out of it, and undated ones are counted", () => {
  const t = trustStats([
    post({ at: "2026-12-10T01:00:00Z" }),
    post({ at: "2026-12-10T11:00:00Z", checks: failing("Color accuracy") }),
    post({ at: "2026-11-11T00:00:00Z" }), // the first day of the window
    post({ at: "2026-11-10T23:59:59Z" }), // the day before it
    post({ at: "2026-12-11T00:00:00Z" }), // the future is not drawn
    post({ at: null }),
    post({ at: "not a date" }),
  ], NOW);
  const days = t.trend.days;
  assert.equal(days[0].day, "2026-11-11");
  assert.equal(days[TREND_DAYS - 1].day, "2026-12-10");
  assert.deepEqual(days[TREND_DAYS - 1], { day: "2026-12-10", total: 2, onBrand: 1 });
  assert.deepEqual(days[0], { day: "2026-11-11", total: 1, onBrand: 1 });
  assert.equal(t.trend.total, 3);
  assert.equal(t.trend.onBrand, 2);
  assert.equal(t.trend.undated, 2);
  assert.equal(t.total, 7, "every post is in the totals");
});

test("Design's six checks run on each post as the Hub draws it", () => {
  const l = hubPostLayout(KIT, hub().posts[0], 0);
  assert.ok(l);
  const checks = postChecks(KIT, l)!;
  assert.deepEqual(checks.map((c) => c.name), [...CHECK_NAMES]);
  assert.ok(onBrand({ checks }), checks.filter((c) => !c.pass).map((c) => c.detail).join("; "));
  const dim = postChecks(DIM, hubPostLayout(DIM, hub().posts[0], 0))!;
  assert.equal(dim.find((c) => c.name === "Text contrast")!.pass, false, "a kit whose text cannot be read fails Text contrast");
  assert.equal(postChecks(KIT, null), null);
});

test("what is counted: the Hub's checked posts and approved community posts, only when the Hub takes them", () => {
  const rx = [remix(), remix({ id: "rx_" + "2".repeat(24), status: "pending" }), remix({ id: "rx_" + "3".repeat(24), tx: TX2, figure: null }), remix({ id: "rx_" + "4".repeat(24), tx: TX2, figure: "42" })];
  const ps = trustPosts(hub(), rx);
  assert.deepEqual(ps.map((p) => p.source), ["hub", "community", "community", "community"], "pending posts are not counted");
  assert.equal(ps[0].at, "2026-12-05T10:00:00Z");
  assert.equal(ps[2].tx, null, "a transaction whose figure was not checked is not a proof");
  assert.equal(ps[3].tx, TX2);
  const t = trustStats(ps, NOW);
  assert.equal(t.sources.hub, 1);
  assert.equal(t.sources.community, 3);
  assert.equal(t.proof.count, 2);
  assert.equal(t.brand.onBrand, 4, "posts laid out in a readable kit pass all six checks");
  assert.equal(trustPosts(hub({ remix: false }), rx).length, 1, "a Hub closed to the community counts only its own posts");
  const ex = trustStats(trustPosts(hub({ posts: [{ ...hub().posts[0], tx: EXAMPLE_TX }] }), []), NOW);
  assert.equal(ex.proof.count, 0);
  assert.equal(ex.proof.example, 1);
  const dim = trustStats(trustPosts(hub({ kit: DIM }), [remix()]), NOW);
  assert.equal(dim.brand.onBrand, 0, "when the kit changes, the count follows");
  assert.equal(dim.brand.top!.name, "Text contrast");
});

test("the card: 16:9, plain words, the day it was measured, names escaped; the embed links to the Hub and loads nothing", () => {
  const t = trustStats([post({ tx: TX, at: "2026-12-09T00:00:00Z" }), post({ checks: failing("Safe area") })], NOW);
  const svg = trustCardSvg(t, { name: "Orbit <b>&", slug: "orbit", domain: "orbit.xyz" }, "light", NOW)!;
  assert.match(svg, new RegExp(`viewBox="0 0 ${CARD_W} ${CARD_H}"`));
  assert.equal(CARD_W / CARD_H, 16 / 9);
  for (const s of ["posts on brand", "posts with proof", "50%", "1 of 2 posts pass all six kit checks", "Fails most: Safe area (1 post)", "10 Dec 2026", "Orbit &lt;b&gt;&amp;", "lumeo.technology/b/orbit"]) assert.ok(svg.includes(s), s);
  assert.ok(!/trust score|\$LUMEO/i.test(svg));
  const html = trustCardHtml(svg, "orbit");
  assert.match(html, /^<a href="https:\/\/lumeo\.technology\/b\/orbit"/);
  assert.match(html, /width="600" height="338"/);
  assert.ok(!/<script|<img|src="http/i.test(html), "nothing to load, nothing to run");
});
