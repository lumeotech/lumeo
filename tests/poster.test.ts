import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { handleMcp } from "../src/lib/api/mcp.ts";
import { ApiError, parseRequest, planRequest } from "../src/lib/api/v1.ts";
import { cardExample } from "../src/lib/card-examples.ts";
import { planCard } from "../src/lib/cards.ts";
import { kitFromStored } from "../src/lib/design/kits.ts";
import { formatById, FORMATS } from "../src/lib/formats.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import type { Layout } from "../src/lib/layout.ts";
import { materialOf, onMaterial } from "../src/lib/materials.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { planPosts } from "../src/lib/poster.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";

const plan = (body: Record<string, unknown>) => planRequest(parseRequest({ look: "poster", kit: "midnight", format: "post-16x9", text: "Orbit 2.0 is live: sync is 40% faster", include: ["svg", "plan"], ...body }));
const wordsOf = (l: Layout) => l.layers.flatMap((x) => (x.type === "text" ? [x.block] : []));
const call = async (args: Record<string, unknown>) => {
  const r = await handleMcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "make_post", arguments: args } }, { origin: "https://x.test", hubKit: async () => null, brandCheck: async () => { throw new Error("not used"); } });
  return r!.result as { isError?: boolean; content: { text: string }[]; structuredContent: { image: string; layout: string; checks: { pass: boolean }[] } };
};

test("the poster passes the six checks in every kit and text format, and is the same every time", () => {
  const names = planRequest(parseRequest({ kit: "midnight", format: "square", text: "Orbit 2.0 is live" })).layouts[0].checks.map((c) => c.name);
  for (const k of STARTER_KITS) for (const f of FORMATS) if (f.text) {
    const got = plan({ kit: k.id, format: f.id }), [l] = got.layouts, where = `${k.id} ${f.id}`;
    assert.equal(got.layouts.length, 1, where);
    assert.deepEqual(l.checks.map((c) => c.name), names, where);
    assert.ok(l.pass, `${where}: ${l.checks.filter((c) => !c.pass).map((c) => c.detail)}`);
    assert.equal(wordsOf(l.plan!).flatMap((b) => b.lines.map((x) => x.text)).join(" "), "Orbit 2.0 is live sync is 40% faster", `${where}: every word is there`);
    assert.equal(plan({ kit: k.id, format: f.id }).layouts[0].svg, l.svg, where);
  }
  const art = (o: Record<string, unknown>) => JSON.stringify(plan(o).layouts[0].plan!.layers.filter((x) => x.type === "path"));
  assert.notEqual(art({}), art({ kit: "ocean" }), "the kit picks the pattern");
});

test("the checks can fail: length, contrast, words that do not fit", () => {
  const bad = (body: Record<string, unknown>) => plan(body).layouts.flatMap((l) => (assert.equal(l.pass, false), l.checks.filter((c) => !c.pass).map((c) => `${c.name}: ${c.detail}`)));
  assert.deepEqual(bad({ format: "square", text: "The new mobile app is open to every workspace on the free plan" }), ["Text limits: headline 62/48 characters"]);
  assert.match(bad({ kit: undefined, colors: ["#777777", "#8A8A8A", "#999999"] })[0], /^Text contrast: /);
  assert.deepEqual(plan({ text: "W".repeat(60) }).layouts, []);
});

test("the logo keeps its proportions and stays in the safe area, wide or tall", () => {
  for (const aspect of [0.2, 1, 5]) for (const f of FORMATS) if (f.text) {
    const l = plan({ format: f.id, logo: { url: "https://x.test/l.svg", aspect } }).layouts[0];
    const logos = l.plan!.layers.flatMap((x) => (x.type === "logo" ? [x.rect] : []));
    assert.equal(logos.length, 1);
    assert.ok(Math.abs(logos[0].w / logos[0].h / aspect - 1) < 1e-6 && l.pass, `${f.id} at ${aspect}`);
  }
});

test("make_post: look poster is opt-in, its link redraws it, and a refusal names the check", async () => {
  const args = { text: "The new mobile app is open to every workspace on the free plan", kit: "midnight" };
  const made = await call({ ...args, look: "poster" }), q = new URL(made.structuredContent.image).searchParams;
  assert.equal(made.structuredContent.layout, "post-16x9-poster-3");
  assert.ok(made.structuredContent.checks.length === 6 && made.structuredContent.checks.every((c) => c.pass));
  assert.equal(q.get("look"), "poster");
  const standard = await call(args);
  assert.equal(new URL(standard.structuredContent.image).searchParams.has("look"), false);
  assert.doesNotMatch(standard.structuredContent.layout, /poster/);
  for (const text of [args.text, `${args.text}, and to everyone who was on the waiting list since the spring`]) {
    const no = await call({ ...args, text, look: "poster", format: "x-banner" });
    assert.equal(no.isError, true);
    assert.match(no.content[0].text, /- Text limits: FAIL \(headline \d+\/48 characters\)$/);
  }
});

test("look refuses what it cannot draw", () => {
  for (const body of [{ look: "fancy" }, { format: "token-logo" }, { tx: `0x${"a".repeat(64)}` }]) assert.throws(() => plan(body), ApiError);
});

test("materials: every ready-made kit has its pictures on disk, an edited kit has none", () => {
  for (const s of [...STARTER_KITS.map((k) => kitFromStored({ ...k, useExtra: true })), SAMPLE_KIT]) {
    const all = new Set(Array.from({ length: 12 }, (_, i) => materialOf(s, i + 1)));
    assert.ok(all.size >= 3, s.name);
    for (const src of all) assert.ok(existsSync(`public${src}`), String(src));
    assert.equal(materialOf({ ...s, colors: s.colors.map((c) => (c.role === "accent" ? { ...c, value: "#123456" } : c)) }, 1), null);
    assert.equal(materialOf({ ...s, logo: { ...s.logo, src: "/own.svg" } }, 1), null);
  }
});

test("Studio's plans: the poster leads on the kit's material, steps aside for a proof, and keeps the team's own rules", () => {
  const kit = kitFromStored({ ...STARTER_KITS[0], useExtra: true }), p = parseAnnouncement("v2 is live: exports are 3x faster"), own = (rules: object) => ({ ...kit, rules: { ...kit.rules, own: rules } }) as typeof kit;
  for (const f of FORMATS) if (f.text) {
    const [l] = planPosts(kit, f, p, 3);
    assert.equal(l.variant, "poster", f.id);
    assert.ok(l.pass && l.layers.some((x) => x.type === "image" && x.src === "/materials/midnight-1.webp"));
  }
  const f = formatById("post-16x9")!, flat = planPosts({ ...kit, logo: { ...kit.logo, src: "/own.svg" } }, f, p, 3)[0];
  assert.ok(flat.variant === "poster" && !flat.layers.some((x) => x.type === "image"));
  assert.ok(planPosts(kit, f, p, 3, { proof: "lumeo.technology/p/0x1" }).every((l) => l.variant !== "poster"));
  const ruled = planPosts(own({ banned: [], disclaimer: "", handle: "", minLogo: 1 }), f, p, 3)[0];
  assert.equal(ruled.checks.length, 7);
  assert.ok(planPosts(own({ banned: ["live"], disclaimer: "", handle: "", minLogo: 0 }), f, p, 3).every((l) => l.variant !== "poster"));
});

test("cards on a material keep their checks, and their own layers stay on top of it", () => {
  const l = planCard(SAMPLE_KIT, formatById("square")!, cardExample("milestone")!, 1)[0], m = onMaterial(l, "/materials/lumeo-1.webp");
  assert.equal(m.layers[0].type, "image");
  assert.deepEqual(m.layers.slice(1), l.layers.filter((x) => x.type !== "background"));
  assert.equal(onMaterial(l, null), l);
});

test("a Japanese headline never cuts a word in two when a smaller size keeps it whole", () => {
  const kit = kitFromStored({ ...STARTER_KITS[5], useExtra: true });
  const [l] = planPosts(kit, formatById("post-16x9")!, parseAnnouncement("シーズン2開幕: 新クエスト40個"), 3);
  const lines = wordsOf(l)[0].lines.map((x) => x.text);
  assert.ok(lines.some((t) => t.includes("シーズン")), lines.join(" / "));
});
