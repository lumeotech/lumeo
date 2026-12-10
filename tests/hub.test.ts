import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanContent, cleanDomain, hashKey, hubMeta, logoProblem, metaMatches, newOwnerKey, OWNER_KEY, ownerRecord, postFigure, siteOf, slugFromDomain, slugProblem, txtMatches, underSite, type HubContent } from "../src/lib/hub.ts";
import { publish, remove, update, type HubStore, type StoredHub } from "../src/server/hub/service.ts";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const svg = (s: string) => `data:image/svg+xml;base64,${btoa(s)}`;
const TX = "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13";
const TX2 = "0x" + "ab".repeat(32);

const content = (over: Partial<HubContent> = {}): unknown => ({
  name: "Orbit", tagline: "Trade in one tap",
  kit: { name: "Orbit", colors: ["#0b0a0a", "#ff6b35", "#f4f1ea"], useExtra: false, display: "display", body: "text", logo: { src: PNG, aspect: 1, name: "orbit.png" } },
  links: [{ label: "Website", url: "https://orbit.xyz" }, { label: "X", url: "https://x.com/orbit" }],
  posts: [],
  ...over,
});

test("slugs and domains: public names only, a fake domain or a reserved name is refused", () => {
  assert.equal(slugProblem("orbit"), null);
  assert.equal(slugProblem("orbit-labs-2"), null);
  for (const bad of ["ab", "-orbit", "orbit-", "Orbit", "or bit", "a".repeat(33), "lumeo", "admin", "new"]) assert.ok(slugProblem(bad), bad);
  assert.equal(cleanDomain("https://www.Orbit.xyz/about?x=1"), "orbit.xyz");
  assert.equal(cleanDomain("app.orbit.finance"), "app.orbit.finance");
  for (const bad of ["localhost", "192.168.1.1", "orbit", "orbit.local", "foo.test", "http://", "a..b.com", "x.example"]) assert.equal(cleanDomain(bad), null, bad);
  assert.equal(slugFromDomain("orbit.xyz"), "orbit");
});

test("owner record: the domain commits to the slug and the key's hash, never the key", async () => {
  const key = newOwnerKey();
  assert.match(key, OWNER_KEY);
  assert.notEqual(newOwnerKey(), key);
  const h = await hashKey(key);
  assert.match(h, /^[0-9a-f]{64}$/);
  const rec = ownerRecord("orbit", h);
  assert.ok(!rec.includes(key));
  assert.ok(txtMatches([`"${rec}"`], "orbit", h));
  assert.ok(txtMatches([`"${rec.slice(0, 40)}" "${rec.slice(40)}"`], "orbit", h), "a long TXT value split in chunks");
  assert.ok(!txtMatches([`"${rec}"`], "orbit2", h));
  assert.ok(!txtMatches([`"${ownerRecord("orbit", "0".repeat(64))}"`], "orbit", h));
  assert.ok(metaMatches(`<head><meta content="${rec}" name="lumeo-hub"></head>`, "orbit", h));
  assert.ok(metaMatches(`<meta name='lumeo-hub' content='${rec}' />`, "orbit", h));
  assert.ok(!metaMatches(`<meta name="description" content="${rec}">`, "orbit", h));
});

test("logos: PNG or plain SVG only; scripts, handlers and outside links are refused", () => {
  assert.equal(logoProblem(PNG), null);
  assert.equal(logoProblem(svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g"/></defs><rect fill="url(#g)" width="10" height="10"/><use href="#g"/></svg>`)), null);
  for (const bad of [
    `<svg><script>alert(1)</script></svg>`, `<svg onload="x()"></svg>`, `<svg><a href="https://evil.example">x</a></svg>`,
    `<svg><foreignObject><div/></foreignObject></svg>`, `<svg><image xlink:href="https://evil.example/x.png"/></svg>`, `<!DOCTYPE svg [<!ENTITY x "y">]><svg/>`,
  ]) assert.ok(logoProblem(svg(bad)), bad);
  assert.ok(logoProblem("data:image/jpeg;base64,AAAA"));
  assert.ok(logoProblem("https://orbit.xyz/logo.svg"));
  assert.ok(logoProblem("data:image/png;base64," + "A".repeat(400_000)));
});

test("content: names, kit, https links and posts are checked", () => {
  const ok = cleanContent(content());
  assert.equal(typeof ok, "object");
  assert.equal((ok as HubContent).kit.colors[1], "#FF6B35");
  assert.match(cleanContent(content({ name: " " })) as string, /name/);
  assert.match(cleanContent(content({ links: [{ label: "Site", url: "http://orbit.xyz" }] })) as string, /https/);
  assert.match(cleanContent(content({ links: [{ label: "Site", url: "javascript:alert(1)" }] })) as string, /https/);
  assert.match(cleanContent(content({ links: Array.from({ length: 7 }, () => ({ label: "a", url: "https://a.io" })) })) as string, /at most 6/);
  assert.match(cleanContent(content({ posts: [{ tx: "0x12", text: "x", format: "square", figure: "" }] })) as string, /transaction hash/);
  assert.match(cleanContent(content({ posts: [{ tx: TX, text: "1 thing", format: "token-logo", figure: "" }] })) as string, /format/);
});

test("a post is kept only when its words carry the transaction's exact figure", () => {
  const evs = [{ exact: "91435455.491427" }];
  assert.equal(postFigure("91,435,455.49 ORBIT moved: on Robinhood Chain", evs), "91,435,455.49");
  assert.equal(postFigure("91,435,455.5 ORBIT moved", evs), null, "rounded up");
  assert.equal(postFigure("91,435,455.49 ORBIT moved, 2 wallets", evs), null, "a second figure");
  assert.equal(postFigure("Big news today", evs), null);
});

/** An in-memory store and a fake DNS that answers what the test publishes. */
function world() {
  const rows = new Map<string, StoredHub>();
  const store: HubStore = {
    bySlug: async (s) => rows.get(s) ?? null,
    byDomain: async (site) => [...rows.values()].find((h) => underSite(h.domain, site)) ?? null,
    save: async (h) => { rows.set(h.slug, structuredClone(h)); },
    remove: async (s) => { rows.delete(s); },
  };
  const txt = new Map<string, string>();
  const pages = new Map<string, string>();
  const fakeFetch = (async (url: string | URL) => {
    const u = new URL(String(url));
    if (u.hostname === "cloudflare-dns.com") {
      const v = txt.get(u.searchParams.get("name")!);
      return new Response(JSON.stringify({ Answer: v ? [{ type: 16, data: `"${v}"` }] : [] }), { status: 200 });
    }
    const html = pages.get(u.hostname);
    return html ? new Response(html, { status: 200 }) : new Response("no", { status: 404 });
  }) as typeof fetch;
  const chain = new Map<string, { exact: string }[]>([[TX, [{ exact: "1250000.75" }]], [TX2, [{ exact: "42" }]]]);
  const deps = { store, fetch: fakeFetch, events: async (tx: string) => chain.get(tx) ?? [] };
  return { rows, txt, pages, deps };
}

test("publish: only with the owner record on the domain; then edits need the key; the domain can take it back", async () => {
  const w = world();
  const key = newOwnerKey();
  const h = await hashKey(key);
  const noRecord = await publish({ slug: "orbit", domain: "orbit.xyz", key, content: content() }, w.deps);
  assert.equal(noRecord.ok, false);
  assert.equal((noRecord as { status: number }).status, 403);
  assert.equal(w.rows.size, 0);

  w.txt.set("_lumeo.orbit.xyz", ownerRecord("orbit", h));
  const pub = await publish({ slug: "orbit", domain: "https://www.orbit.xyz", key, content: content() }, w.deps);
  assert.ok(pub.ok);
  assert.equal(pub.ok && pub.via, "dns");
  assert.equal(w.rows.get("orbit")!.keyHash, h);
  assert.ok(!JSON.stringify(pub).includes(h), "the key hash is never sent out");

  // Someone else: another domain cannot take the name; the same domain cannot open a second Hub.
  const thief = newOwnerKey();
  w.txt.set("_lumeo.orbit-fake.xyz", ownerRecord("orbit", await hashKey(thief)));
  const stolen = await publish({ slug: "orbit", domain: "orbit-fake.xyz", key: thief, content: content() }, w.deps);
  assert.equal(!stolen.ok && stolen.status, 409);
  const second = await publish({ slug: "orbit2", domain: "orbit.xyz", key, content: content() }, w.deps);
  assert.equal(!second.ok && second.status, 409);

  // Edits: the right key only.
  const bad = await update({ slug: "orbit", key: newOwnerKey(), content: content({ name: "Hacked" }) }, w.deps);
  assert.equal(!bad.ok && bad.status, 403);
  const good = await update({ slug: "orbit", key, content: content({ tagline: "Now on mobile" }) }, w.deps);
  assert.ok(good.ok);
  assert.equal(w.rows.get("orbit")!.tagline, "Now on mobile");

  // Lost key: the domain publishes a new record (here as a meta tag) and verifies again.
  const key2 = newOwnerKey();
  w.txt.delete("_lumeo.orbit.xyz");
  w.pages.set("orbit.xyz", `<html><head><meta name="lumeo-hub" content="${ownerRecord("orbit", await hashKey(key2))}"></head>`);
  const back = await publish({ slug: "orbit", domain: "orbit.xyz", key: key2, content: content() }, w.deps);
  assert.ok(back.ok && back.via === "meta");
  assert.equal((await update({ slug: "orbit", key, content: content() }, w.deps)).ok, false, "the old key no longer works");

  assert.equal((await remove({ slug: "orbit", key }, w.deps)).ok, false);
  assert.ok((await remove({ slug: "orbit", key: key2 }, w.deps)).ok);
  assert.equal(w.rows.size, 0);
});

test("posts: checked against the chain when added, refused when the figure is not the transaction's", async () => {
  const w = world();
  const key = newOwnerKey();
  w.txt.set("_lumeo.orbit.xyz", ownerRecord("orbit", await hashKey(key)));
  const wrong = await publish({ slug: "orbit", domain: "orbit.xyz", key, content: content({ posts: [{ tx: TX, text: "1,250,001 ORBIT moved: on Robinhood Chain", format: "post-16x9", figure: "" }] }) }, w.deps);
  assert.equal(!wrong.ok && wrong.status, 422);
  const right = await publish({ slug: "orbit", domain: "orbit.xyz", key, content: content({ posts: [{ tx: TX, text: "1,250,000.75 ORBIT moved: on Robinhood Chain", format: "post-16x9", figure: "999" }] }) }, w.deps);
  assert.ok(right.ok);
  assert.equal(right.ok && right.hub.posts[0].figure, "1,250,000.75", "the figure comes from the chain, not from the request");
  let reads = 0;
  const counting = { ...w.deps, events: async (tx: string) => { reads++; return w.deps.events(tx); } };
  const more = await update({ slug: "orbit", key, content: content({ posts: [right.ok ? right.hub.posts[0] : null!, { tx: TX2, text: "42 new partners: welcome", format: "square", figure: "" }] }) }, counting);
  assert.ok(more.ok);
  assert.equal(reads, 1, "a post already checked is not read again");
});

test("one Hub per registrable domain: a domain's subdomains cannot each take a project's name", async () => {
  assert.equal(siteOf("orbit.xyz"), "orbit.xyz");
  assert.equal(siteOf("uniswap.attacker-owned.xyz"), "attacker-owned.xyz");
  assert.equal(siteOf("a.b.attacker-owned.xyz"), "attacker-owned.xyz");
  assert.equal(siteOf("orbit.co.uk"), "orbit.co.uk");
  assert.equal(siteOf("app.orbit.co.id"), "orbit.co.id");
  assert.equal(siteOf("orbit.vercel.app"), "orbit.vercel.app", "shared hosts: each project is its own site");
  assert.equal(siteOf("docs.orbit.github.io"), "orbit.github.io");
  assert.ok(underSite("aave.attacker-owned.xyz", "attacker-owned.xyz"));
  assert.ok(!underSite("notattacker-owned.xyz", "attacker-owned.xyz"));

  const w = world();
  const key = newOwnerKey();
  const h = await hashKey(key);
  w.txt.set("_lumeo.uniswap.attacker-owned.xyz", ownerRecord("uniswap", h));
  w.txt.set("_lumeo.aave.attacker-owned.xyz", ownerRecord("aave", h));
  w.txt.set("_lumeo.attacker-owned.xyz", ownerRecord("attacker", h));
  const first = await publish({ slug: "uniswap", domain: "uniswap.attacker-owned.xyz", key, content: content({ name: "Uniswap" }) }, w.deps);
  assert.ok(first.ok);
  const second = await publish({ slug: "aave", domain: "aave.attacker-owned.xyz", key, content: content({ name: "Aave" }) }, w.deps);
  assert.equal(!second.ok && second.status, 409);
  assert.match(!second.ok ? second.error : "", /attacker-owned\.xyz .*already has a Hub at \/b\/uniswap/);
  const apex = await publish({ slug: "attacker", domain: "attacker-owned.xyz", key, content: content() }, w.deps);
  assert.equal(!apex.ok && apex.status, 409, "the apex is the same site");
  const again = await publish({ slug: "uniswap", domain: "uniswap.attacker-owned.xyz", key, content: content({ name: "Uniswap" }) }, w.deps);
  assert.ok(again.ok, "the same Hub can verify again");

  // Two projects on a shared host are two sites.
  const k2 = newOwnerKey();
  w.txt.set("_lumeo.orbit.vercel.app", ownerRecord("orbit-app", await hashKey(k2)));
  const k3 = newOwnerKey();
  w.txt.set("_lumeo.comet.vercel.app", ownerRecord("comet-app", await hashKey(k3)));
  assert.ok((await publish({ slug: "orbit-app", domain: "orbit.vercel.app", key: k2, content: content() }, w.deps)).ok);
  assert.ok((await publish({ slug: "comet-app", domain: "comet.vercel.app", key: k3, content: content() }, w.deps)).ok);
});

test("a Hub's title and description name the domain that was verified, not only the typed name", () => {
  const m = hubMeta({ name: "Uniswap", domain: "uniswap.attacker-owned.xyz" });
  assert.match(m.title, /uniswap\.attacker-owned\.xyz/);
  assert.doesNotMatch(m.title, /official/i);
  assert.match(m.description, /uniswap\.attacker-owned\.xyz/);
  assert.doesNotMatch(m.description, /Uniswap's official/);
});

test("posts are dated by the server when first checked (update 35); the date stays, and the owner cannot set it", async () => {
  const w = world();
  const key = newOwnerKey();
  w.txt.set("_lumeo.orbit.xyz", ownerRecord("orbit", await hashKey(key)));
  const first = new Date("2026-12-01T10:00:00Z"), later = new Date("2026-12-09T08:00:00Z");
  const post = { tx: TX, text: "1,250,000.75 ORBIT moved: on Robinhood Chain", format: "post-16x9", figure: "", added: "2020-01-01T00:00:00Z" };
  const pub = await publish({ slug: "orbit", domain: "orbit.xyz", key, content: content({ posts: [post as never] }) }, { ...w.deps, now: () => first });
  assert.ok(pub.ok);
  assert.equal(pub.ok && pub.hub.posts[0].added, first.toISOString(), "the owner's date is ignored");
  const next = await update({ slug: "orbit", key, content: content({ posts: [{ ...post, added: "2030-01-01T00:00:00Z" } as never, { tx: TX2, text: "42 new partners: welcome", format: "square", figure: "" }] }) }, { ...w.deps, now: () => later });
  assert.ok(next.ok);
  assert.deepEqual(next.ok && next.hub.posts.map((p) => p.added), [first.toISOString(), later.toISOString()]);
  // A Hub saved before dates were kept: its posts stay undated rather than getting a made-up date.
  const row = w.rows.get("orbit")!;
  row.posts = row.posts.map(({ added: _a, ...p }) => p);
  const old = await update({ slug: "orbit", key, content: content({ posts: row.posts as never }) }, { ...w.deps, now: () => later });
  assert.deepEqual(old.ok && old.hub.posts.map((p) => p.added ?? null), [null, null]);
});
