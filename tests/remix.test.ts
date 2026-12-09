import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanContent, hashKey, newOwnerKey, NO_RECORD, type HubKit } from "../src/lib/hub.ts";
import { cleanRemix, imageProblem, MAX_IMAGE, MAX_PENDING, remixLayout, type RemixInput } from "../src/lib/remix.ts";
import { approvedImage, decide, queue, submit, wall, type RemixDeps, type RemixRow, type RemixStore } from "../src/server/hub/remix.ts";
import type { HubStore, StoredHub } from "../src/server/hub/service.ts";

const b64 = (bytes: number[], pad = 0) => btoa(String.fromCharCode(...bytes, ...new Array(pad).fill(0)));
const PNG = "data:image/png;base64," + b64([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 24);
const JPEG = "data:image/jpeg;base64," + b64([0xff, 0xd8, 0xff, 0xe0], 24);
const WEBP = "data:image/webp;base64," + btoa("RIFF\0\0\0\0WEBPVP8 " + "\0".repeat(20));
const TX = "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13";
const KIT: HubKit = { name: "Orbit", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], useExtra: false, display: "display", body: "text", logo: { src: PNG, aspect: 1, name: "o.png" } };
const ok = (over: Partial<RemixInput> = {}) => ({ text: "gm: we build through every market", format: "square", credit: "@orbit_fan", ...over });

test("remix words: no links, handles-as-domains or addresses; a credit and a text format are needed", () => {
  const r = cleanRemix(ok());
  assert.equal(typeof r, "object");
  assert.equal((r as RemixInput).tx, null);
  for (const text of ["claim at https://orbit-airdrop.io now", "go to www.orbit.io", "orbit-claim.com is live", "join t.me/orbitclaim", "send to 0x1111111111111111111111111111111111111111"]) {
    assert.match(cleanRemix(ok({ text })) as string, /links and addresses/, text);
  }
  assert.match(cleanRemix(ok({ text: "x".repeat(161) })) as string, /too long/);
  assert.match(cleanRemix(ok({ credit: "" })) as string, /credit/);
  assert.match(cleanRemix(ok({ credit: "visit orbit.io" })) as string, /credit/);
  assert.match(cleanRemix(ok({ format: "token-logo" as never })) as string, /format/);
  assert.match(cleanRemix(ok({ tx: "0x12" })) as string, /transaction/);
  assert.equal((cleanRemix(ok({ tx: TX.toUpperCase().replace("0X", "0x") })) as RemixInput).tx, TX);
});

test("remix images: PNG, JPEG or WebP by their first bytes, small; SVG and fakes refused", () => {
  for (const src of [PNG, JPEG, WEBP]) assert.equal(imageProblem(src), null);
  assert.match(imageProblem("data:image/svg+xml;base64," + btoa("<svg/>"))!, /PNG, JPEG or WebP/);
  assert.match(imageProblem("data:image/png;base64," + b64([0xff, 0xd8, 0xff], 20))!, /not what its type says/);
  assert.match(imageProblem("data:image/jpeg;base64," + "A".repeat(MAX_IMAGE))!, /too large/);
  assert.match(cleanRemix(ok({ image: "https://evil.example/x.png" })) as string, /PNG, JPEG or WebP/);
});

test("remix layout: the six checks in the Hub's kit decide; an image gets a variant that shows it", () => {
  const l = remixLayout(KIT, { text: "gm: we build through every market", format: "square", tx: null }, 3);
  assert.ok(l && l.pass);
  const withImage = remixLayout(KIT, { text: "gm: we build through every market", format: "square", tx: null, hasImage: true }, 3);
  assert.ok(withImage?.usesBackground);
  const long = "We are so incredibly proud of every single one of you in this community for showing up every day and building with us through it all";
  assert.equal(remixLayout(KIT, { text: long, format: "x-banner", tx: null }, 3), null, "too long for a banner");
});

test("a Hub takes remixes only when its owner switched them on (off by default)", () => {
  const base = { name: "Orbit", kit: KIT, links: [], posts: [] };
  assert.equal((cleanContent(base) as { remix: boolean }).remix, false);
  assert.equal((cleanContent({ ...base, remix: "yes" }) as { remix: boolean }).remix, false);
  assert.equal((cleanContent({ ...base, remix: true }) as { remix: boolean }).remix, true);
});

async function world(remix = true) {
  const key = newOwnerKey();
  const now = new Date().toISOString();
  const hubs = new Map<string, StoredHub>([
    ["orbit", { slug: "orbit", domain: "orbit.xyz", keyHash: await hashKey(key), verifiedAt: now, updatedAt: now, name: "Orbit", tagline: "", kit: KIT, links: [], posts: [], remix, record: NO_RECORD }],
    ["other", { slug: "other", domain: "other.xyz", keyHash: await hashKey(newOwnerKey()), verifiedAt: now, updatedAt: now, name: "Other", tagline: "", kit: KIT, links: [], posts: [], remix: true, record: NO_RECORD }],
  ]);
  const rows = new Map<string, RemixRow>();
  const hubStore: HubStore = { bySlug: async (s) => hubs.get(s) ?? null, byDomain: async () => null, save: async () => {}, remove: async () => {} };
  const remixes: RemixStore = {
    add: async (r) => { rows.set(r.id, structuredClone(r)); },
    counts: async (s) => ({ pending: [...rows.values()].filter((r) => r.slug === s && r.status === "pending").length, today: [...rows.values()].filter((r) => r.slug === s).length }),
    list: async (s, status, limit, withImages) => [...rows.values()].filter((r) => r.slug === s && r.status === status).slice(0, limit).map((r) => ({ ...r, image: withImages ? r.image : null })),
    get: async (id) => rows.get(id) ?? null,
    approve: async (id) => { rows.get(id)!.status = "approved"; },
    remove: async (id) => { rows.delete(id); },
  };
  const d: RemixDeps = { hubs: hubStore, remixes, events: async (tx) => (tx === TX ? [{ exact: "1250000.75" }] : []) };
  return { key, rows, d };
}

test("queue: anyone sends, only the owner key approves; the wall and images show approved posts only", async () => {
  const w = await world();
  const sent = await submit("orbit", ok({ image: PNG }), w.d);
  assert.ok(sent.ok);
  const id = sent.ok ? sent.id : "";
  assert.deepEqual(await wall("orbit", w.d), [], "pending posts are not on the wall");
  assert.equal(await approvedImage(id, w.d), null, "a pending image is not served");

  const wrong = await queue("orbit", newOwnerKey(), w.d);
  assert.equal(!wrong.ok && wrong.status, 403);
  const q = await queue("orbit", w.key, w.d);
  assert.ok(q.ok && q.pending.length === 1 && q.pending[0].image === PNG);

  assert.equal((await decide("other", w.key, id, "approve", w.d)).ok, false, "another Hub's key cannot approve it");
  assert.ok((await decide("orbit", w.key, id, "approve", w.d)).ok);
  const shown = await wall("orbit", w.d);
  assert.equal(shown.length, 1);
  assert.equal(shown[0].credit, "@orbit_fan");
  assert.equal(shown[0].hasImage, true);
  assert.ok(!("image" in shown[0]), "the wall carries no image bytes");
  const img = await approvedImage(id, w.d);
  assert.equal(img?.type, "image/png");
  assert.equal(img?.bytes[0], 0x89);

  assert.ok((await decide("orbit", w.key, id, "remove", w.d)).ok);
  assert.deepEqual(await wall("orbit", w.d), []);

  const second = await submit("orbit", ok({ text: "We keep shipping, every single week" }), w.d);
  assert.ok(second.ok && (await decide("orbit", w.key, second.id, "reject", w.d)).ok);
  assert.equal(w.rows.size, 0, "rejected posts are deleted, not kept");
});

test("limits: closed Hubs, failing checks, wrong figures and a full queue are refused", async () => {
  const closed = await world(false);
  assert.equal((await submit("orbit", ok(), closed.d) as { status: number }).status, 403);
  const w = await world();
  assert.equal((await submit("nope", ok(), w.d) as { status: number }).status, 404);
  const long = "We are so incredibly proud of every single one of you in this community for showing up every day and building with us through it all";
  assert.equal((await submit("orbit", ok({ text: long, format: "x-banner" }), w.d) as { status: number }).status, 422);
  assert.equal((await submit("orbit", ok({ text: "1,250,001 moved to the treasury", tx: TX }), w.d) as { status: number }).status, 422);
  const right = await submit("orbit", ok({ text: "1,250,000.75 moved to the treasury", tx: TX }), w.d);
  assert.ok(right.ok);
  assert.equal(w.rows.get(right.ok ? right.id : "")!.figure, "1,250,000.75");
  for (let i = w.rows.size; i < MAX_PENDING; i++) assert.ok((await submit("orbit", ok({ text: `gm number ${i} from the community` }), w.d)).ok);
  assert.equal((await submit("orbit", ok(), w.d) as { status: number }).status, 429);
});
