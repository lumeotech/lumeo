import assert from "node:assert/strict";
import { test } from "node:test";
import { AD_TEMPLATES } from "../src/lib/ad-templates.ts";
import { cardType, cleanQuery, cleanShare, DEMO_KITS, HIDE_AT_REPORTS, NEUTRAL, SHARES_PER_DAY, shareProblem, stripForShare, takeDesign, type Query, type Shared } from "../src/lib/community.ts";
import { seedDesigns } from "../src/lib/community-seed.ts";
import { kitFromStored } from "../src/lib/design/kits.ts";
import type { Node, TextNode } from "../src/lib/design/model.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { exampleSentence, PHOTO_SLOT, SLOT_NAME, templateLayout, type MyTemplate } from "../src/lib/my-templates.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { hide, isAdmin, report, share, use, type CommunityStore, type ModRow } from "../src/server/community/service.ts";

const texts = (t: MyTemplate) => Object.values(t.nodes).filter((n): n is TextNode => n.type === "text");

/** An ad template with a team's private words written into it, as a team's own saved template would be. */
function teamTemplate(): MyTemplate {
  const t = structuredClone(AD_TEMPLATES[0]);
  for (const n of texts(t)) {
    if (n.name === SLOT_NAME.headline) n.text = "Acme Swap v3 is";
    else if (n.name === SLOT_NAME.body) n.text = "Secret partner deal with Initech, 4 Jan";
    else if (n.name === SLOT_NAME.link) n.text = "acme.xyz/launch";
    else if (n.text === "{brand}") n.text = "ACME SWAP";
    else n.text = "Internal: q3 roadmap";
  }
  t.name = "Acme private launch";
  // A fixed kicker with private words, as a team would add in Design.
  const kicker = { ...texts(t).find((n) => n.name === SLOT_NAME.body)!, id: "kicker", parent: null, name: "Kicker", text: "Internal: q3 roadmap", x: 96, y: 60 };
  t.nodes.kicker = kicker;
  t.children.push("kicker");
  // A layer name can carry words too.
  const rect = Object.values(t.nodes).find((n) => n.type === "rect")!;
  rect.name = "Initech logo plate";
  return t;
}

test("sharing takes out every word, the kit name and layer names, and keeps the layout", () => {
  const raw = teamTemplate();
  const s = stripForShare(raw, ["Acme Swap", "Other kit"], "Launch window")!;
  const blob = JSON.stringify(s);
  for (const secret of ["Acme", "ACME", "Initech", "acme.xyz", "Secret", "q3 roadmap", "private"]) assert.ok(!blob.includes(secret), `"${secret}" left in the shared design`);
  assert.equal(s.name, "Launch window");
  assert.equal(s.source, "community");
  assert.equal(s.created, 0);
  const byName = (name: string) => texts(s).find((n) => n.name === name)!;
  assert.equal(byName(SLOT_NAME.headline).text, NEUTRAL.headline);
  assert.equal(byName(SLOT_NAME.body).text, NEUTRAL.body);
  assert.equal(byName(SLOT_NAME.link).text, NEUTRAL.link);
  const fixed = texts(s).filter((n) => !Object.values(SLOT_NAME).includes(n.name)).map((n) => n.text);
  assert.ok(fixed.includes("{BRAND}"), "the kit's name in capitals becomes {BRAND}");
  assert.ok(fixed.includes("Label"), "any other fixed text becomes Label");
  // Same layout: the same nodes in the same places, colors still kit roles, the logo still a logo slot.
  assert.deepEqual(Object.keys(s.nodes).sort(), Object.keys(raw.nodes).sort());
  for (const [id, n] of Object.entries(s.nodes)) { assert.equal(n.x, raw.nodes[id].x); assert.equal(n.y, raw.nodes[id].y); assert.equal(n.w, raw.nodes[id].w); }
  assert.ok(Object.values(s.nodes).some((n) => n.type === "logo"));
  assert.ok(!/#[0-9a-f]{6}/i.test(blob), "no hex color, only kit roles");
});

test("a shared design keeps no picture, QR or chain source, and an unsafe field never survives", () => {
  const t = structuredClone(AD_TEMPLATES[4]);
  const bad = {
    ...t,
    nodes: {
      ...t.nodes,
      pic: { id: "pic", parent: null, type: "image", name: "Photo", x: 0, y: 0, w: 10, h: 10, opacity: 1, src: "javascript:alert(1)", radius: 0 },
      qr: { id: "qr", parent: null, type: "qr", name: "QR", x: 0, y: 0, w: 10, h: 10, opacity: 1, data: "https://evil.example" },
      xss: { id: "xss", parent: null, type: "script", name: "<script>alert(1)</script>", x: 0, y: 0, w: 1, h: 1 },
    },
    children: [...t.children, "pic", "qr", "xss"],
  } as unknown as MyTemplate;
  const s = stripForShare(bad, [], "Shot")!;
  const blob = JSON.stringify(s);
  assert.ok(!blob.includes("javascript:") && !blob.includes("evil.example") && !blob.includes("<script>"));
  assert.ok(Object.values(s.nodes).every((n: Node) => ["frame", "text", "rect", "ellipse", "logo"].includes(n.type)));
  assert.ok(Object.values(s.nodes).some((n) => n.type === "rect" && n.name === PHOTO_SLOT), "the photo slot stays a slot");
  assert.equal(stripForShare({ v: 1 } as unknown as MyTemplate, [], "x"), null);
});

test("a taken design is drawn in the taker's kit and passes the six checks", () => {
  const shared = stripForShare(teamTemplate(), ["Acme Swap"], "Launch window")!;
  assert.equal(shareProblem(shared), null);
  const t = takeDesign({ title: "Launch window", template: shared }, 1_700_000_000_000)!;
  assert.notEqual(t.id, shared.id);
  assert.equal(t.name, "Launch window");
  assert.equal(t.created, 1_700_000_000_000);
  for (const s of STARTER_KITS) {
    const kit = kitFromStored({ name: s.name, colors: [...s.colors], useExtra: true, logo: s.logo, display: s.display, body: s.body });
    const l = templateLayout(t, kit, "Orbit v2 is live: faster swaps for everyone");
    assert.ok(l, s.name);
    assert.ok(l.pass, `${s.name}: ${l.checks.filter((c) => !c.pass).map((c) => c.name).join(", ")}`);
    // {BRAND} draws the taker's name.
    assert.ok(l.layers.some((x) => x.type === "text" && x.block.lines.some((ln) => ln.text.includes(s.name.toUpperCase()))), `${s.name} name drawn`);
  }
});

test("a share request is checked field by field", () => {
  const ok = { template: AD_TEMPLATES[1], kitNames: ["Acme"], title: "Hero under the fold", tags: ["launch"], credit: "Acme", own: true };
  const r = cleanShare(ok);
  assert.equal(typeof r, "object");
  const bad = (patch: Record<string, unknown>) => cleanShare({ ...ok, ...patch });
  assert.match(bad({ own: false }) as string, /your own/);
  assert.match(bad({ title: "ab" }) as string, /3 to 48/);
  assert.match(bad({ title: "Get it at acme.xyz" }) as string, /no links/);
  assert.match(bad({ title: "Ape into $ACME now" }) as string, /tickers/);
  assert.match(bad({ title: "Follow @acme today" }) as string, /handles/);
  assert.match(bad({ title: "<img src=x onerror=alert(1)>" }) as string, /simple punctuation/);
  assert.match(bad({ tags: [] }) as string, /one to three/);
  assert.match(bad({ tags: ["launch", "pnl", "stat", "quote"] }) as string, /one to three/);
  assert.match(bad({ tags: ["airdrop"] }) as string, /one to three/);
  assert.match(bad({ credit: "visit https://x.co" }) as string, /no links/);
  assert.match(bad({ template: { v: 2, format: "token-logo", nodes: {}, children: [] } }) as string, /Lumeo can read|post, square/);
  assert.equal((bad({ hub: "acme", hubKey: "k" }) as { hub: string }).hub, "acme");
  assert.equal((bad({ credit: "", hub: "acme" }) as { hub: string | null }).hub, null, "a Hub link only comes with a credit");
});

test("the gallery opens with 10 to 15 of Lumeo's own designs, each passing in both demo kits", () => {
  const seeds = seedDesigns();
  assert.ok(seeds.length >= 10 && seeds.length <= 15, `${seeds.length} seeds`);
  assert.equal(new Set(seeds.map((s) => s.id)).size, seeds.length);
  for (const s of seeds) {
    assert.equal(shareProblem(s.template), null, s.title);
    assert.equal(s.credit, "Lumeo");
    assert.ok(s.tags.length >= 1 && s.tags.length <= 3);
    assert.ok(!JSON.stringify(s.template).includes("Lumeo"), `${s.title} keeps no kit name`);
  }
  assert.ok(new Set(seeds.map((s) => s.format)).size >= 3, "several formats to filter by");
  assert.ok(seeds.some((s) => s.type === "number") && seeds.some((s) => s.type === "photo"));
  for (const k of DEMO_KITS) assert.ok(templateLayout(seeds[0].template, k, exampleSentence(seeds[0].template))?.pass);
  assert.equal(cardType(seeds[0].template), seeds[0].type);
});

test("a query from the address bar only takes known values", () => {
  const q = cleanQuery(new URLSearchParams("type=number&format=story&tag=pnl&sort=used&page=3"));
  assert.deepEqual(q, { type: "number", format: "story", tag: "pnl", sort: "used", page: 3 });
  assert.deepEqual(cleanQuery(new URLSearchParams("type=x&format=token-logo&tag=drop&sort=x&page=-4")), { type: null, format: null, tag: null, sort: "new", page: 0 });
});

// ---- the server side, with a store in memory ---------------------------------------------------------------

function memStore() {
  const rows = new Map<string, ModRow & { accountId: string }>();
  const store: CommunityStore = {
    list: async (q: Query, size) => { const xs = [...rows.values()].filter((r) => !r.hidden); return { items: xs.slice(0, size), more: xs.length > size }; },
    add: async (s, accountId) => { rows.set(s.id, { ...s, reports: 0, hidden: false, accountId }); },
    sharedSince: async (a, since) => [...rows.values()].filter((r) => r.accountId === a && r.createdAt > since.toISOString()).length,
    use: async (id) => { const r = rows.get(id); return r && !r.hidden ? ++r.uses : null; },
    report: async (id, at) => { const r = rows.get(id); if (!r || r.hidden) return false; if (++r.reports >= at) r.hidden = true; return true; },
    setHidden: async (id, h) => { const r = rows.get(id); if (!r) return false; r.hidden = h; if (!h) r.reports = 0; return true; },
    moderation: async () => [...rows.values()].filter((r) => r.hidden || r.reports > 0),
  };
  return { rows, store };
}
const body = (over: Record<string, unknown> = {}) => ({ template: teamTemplate(), kitNames: ["Acme Swap"], title: "Launch window", tags: ["launch"], credit: "Acme", own: true, ...over });

test("the server strips again, checks, limits per account and checks the Hub key", async () => {
  const { rows, store } = memStore();
  const d = { store, ownsHub: async (slug: string, key: string) => slug === "acme" && key === "right" };
  // The page sends the unstripped template: the server must not trust it.
  const r = await share(body(), "acc_1", d);
  assert.ok(r.ok);
  const kept = JSON.stringify(rows.get((r as { design: Shared }).design.id)!.template);
  assert.ok(!kept.includes("Acme") && !kept.includes("Initech"));
  assert.equal((await share(body({ hub: "acme", hubKey: "wrong" }), "acc_1", d) as { status: number }).status, 403);
  assert.ok((await share(body({ hub: "acme", hubKey: "right" }), "acc_1", d)).ok);
  for (let i = 2; i < SHARES_PER_DAY; i++) assert.ok((await share(body(), "acc_1", d)).ok);
  assert.equal((await share(body(), "acc_1", d) as { status: number }).status, 429);
  assert.ok((await share(body(), "acc_2", d)).ok, "another account has its own limit");
  assert.equal((await share(body({ own: false }), "acc_3", d) as { status: number }).status, 400);
});

test("a design that fails the checks is never shown", async () => {
  const { rows, store } = memStore();
  const t = structuredClone(AD_TEMPLATES[0]);
  // Type far too big for the frame: Auto-fix cannot rescue it, so the checks fail.
  for (const n of Object.values(t.nodes)) if (n.type === "text") n.size = 600;
  const r = await share(body({ template: t }), "acc_1", { store, ownsHub: async () => false });
  assert.equal((r as { status: number }).status, 422);
  assert.equal(rows.size, 0);
});

test("uses count, enough reports hide a design, and only the owner hides or shows", async () => {
  const { store } = memStore();
  const d = { store, ownsHub: async () => false };
  const r = await share(body(), "acc_1", d) as { design: Shared };
  const id = r.design.id;
  assert.deepEqual(await use(id, d), { ok: true, uses: 1 });
  assert.equal((await use("c_nothere00", d) as { status: number }).status, 404);
  assert.equal((await use("../etc", d) as { status: number }).status, 404);
  for (let i = 0; i < HIDE_AT_REPORTS; i++) assert.ok((await report(id, d)).ok);
  assert.equal((await store.list(cleanQuery(new URLSearchParams()), 24)).items.length, 0, "hidden after enough reports");
  assert.equal((await use(id, d) as { status: number }).status, 404, "a hidden design cannot be taken");

  const owner = "0x" + "ab".repeat(20);
  process.env.COMMUNITY_ADMINS = ` ${owner.toUpperCase().replace("0X", "0x")} , not-a-wallet`;
  assert.ok(isAdmin(owner));
  assert.ok(!isAdmin("0x" + "cd".repeat(20)));
  assert.ok(!isAdmin(null));
  assert.equal((await hide(id, false, "0x" + "cd".repeat(20), d) as { status: number }).status, 403);
  assert.equal((await hide(id, "no", owner, d) as { status: number }).status, 400);
  assert.ok((await hide(id, false, owner, d)).ok);
  assert.equal((await store.list(cleanQuery(new URLSearchParams()), 24)).items.length, 1, "shown again, reports reset");
  assert.ok((await hide(id, true, owner, d)).ok);
  assert.equal((await store.moderation())[0].hidden, true);
  delete process.env.COMMUNITY_ADMINS;
  assert.ok(!isAdmin(owner), "no list, no owner");
});

test("SAMPLE_KIT stays the seeds' source kit", () => assert.equal(SAMPLE_KIT.name, "Lumeo"));
