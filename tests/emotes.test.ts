import assert from "node:assert/strict";
import { test } from "node:test";
import { CHAT_GROUNDS, EMOTES, EMOTE_SECONDS, LIMITS, READS, TINY, TINY_LETTERS, capHeight, emoteName, emotePose, kb, outlineAt, overLimit, packPlan, packReadme, readsOn, wordAt } from "../src/lib/emotes.ts";

const ids = EMOTES.map((e) => e.id);

test("emotes: twelve, with unique ids", () => {
  assert.equal(EMOTES.length, 12);
  assert.equal(new Set(ids).size, 12);
});

test("emotes: the pack has every size each platform asks for", () => {
  const plan = packPlan("Acme", ids, true), moving = EMOTES.filter((e) => e.moves).length;
  const of = (p: string, kind?: string) => plan.filter((f) => f.platform === p && (!kind || f.kind === kind));
  assert.equal(of("discord").length, 12);
  assert.ok(of("discord").every((f) => f.px === 128));
  assert.equal(of("discord", "gif").length, moving);
  assert.deepEqual([...new Set(of("twitch").map((f) => f.px))], [28, 56, 112]);
  assert.equal(of("twitch").length, 36);
  assert.ok(of("twitch").every((f) => f.kind === "png"));
  assert.equal(of("telegram", "webp").length, 12);
  assert.equal(of("telegram", "webm").length, moving);
  assert.ok(of("telegram").every((f) => f.px === 512));
  assert.equal(new Set(plan.map((f) => f.path)).size, plan.length);
  // Without a VP9 encoder there is no WebM, and nothing else changes.
  assert.equal(packPlan("Acme", ids, false).length, plan.length - moving);
});

test("emotes: every file carries its platform's limit", () => {
  for (const f of packPlan("Acme", ids, true)) {
    const want = ({ "discord:png": 256_000, "discord:gif": 256_000, "twitch:png": 1_000_000, "telegram:webp": 512_000, "telegram:webm": 256_000 } as Record<string, number>)[`${f.platform}:${f.kind}`];
    assert.equal(f.limit, want, f.path);
    assert.equal(f.seconds, f.kind === "gif" || f.kind === "webm" ? EMOTE_SECONDS : 0);
  }
  assert.ok(EMOTE_SECONDS <= 3, "Telegram video stickers are 3 s at most");
});

test("emotes: files over a limit are named with their size and the limit; ones at the limit pass", () => {
  const over = overLimit([
    { path: "discord/acme_lfg.gif", platform: "discord", bytes: 301_200, limit: LIMITS.discord.gif },
    { path: "discord/acme_gm.gif", platform: "discord", bytes: 256_000, limit: LIMITS.discord.gif },
    { path: "telegram/acme_spin.webm", platform: "telegram", bytes: 256_001, limit: LIMITS.telegram.webm },
    { path: "telegram/acme_spin.webp", platform: "telegram", bytes: 300_000, limit: LIMITS.telegram.webp },
    { path: "twitch/acme_gm_112.png", platform: "twitch", bytes: 999_999, limit: LIMITS.twitch.png },
  ]);
  assert.deepEqual(over.map((o) => o.path), ["discord/acme_lfg.gif", "telegram/acme_spin.webm"]);
  assert.equal(over[0].why, "discord/acme_lfg.gif is 302 KB; Discord takes 256 KB.");
  assert.equal(over[1].why, "telegram/acme_spin.webm is 257 KB; Telegram takes 256 KB.");
  assert.equal(kb(LIMITS.twitch.png), "1 MB");
});

test("emotes: names are what Discord and Twitch take", () => {
  for (const kit of ["Acme", "Lumeo X Idle", "  $PEPE!!  ", "a".repeat(80), "日本"]) for (const id of ids) {
    const n = emoteName(kit, id);
    assert.match(n, /^[a-z0-9_]{2,32}$/, n);
    assert.ok(n.endsWith(`_${id}`));
  }
  assert.equal(emoteName("Lumeo X", "gm"), "lumeo_x_gm");
});

test("emotes: at 28 px a word has three letters at most and capitals at least 8 px tall", () => {
  for (const e of EMOTES) {
    const w = wordAt(e, TINY);
    assert.ok(w.replace(/ /g, "").length <= TINY_LETTERS, `${e.id}: "${w}"`);
    if (w) assert.ok(capHeight(w, TINY) >= 8, `${e.id}: ${capHeight(w, TINY).toFixed(1)} px`);
  }
  assert.equal(wordAt(EMOTES.find((e) => e.id === "wagmi")!, TINY), "");
  assert.equal(wordAt(EMOTES.find((e) => e.id === "wagmi")!, 56), "WAGMI");
  assert.equal(wordAt(EMOTES.find((e) => e.id === "lfg")!, TINY), "LFG");
  assert.ok(outlineAt(TINY) >= 1);
});

test("emotes: every loop starts and ends at rest", () => {
  for (const e of EMOTES) {
    const a = emotePose(e.id, 0), b = emotePose(e.id, EMOTE_SECONDS - 1e-6);
    for (const k of ["x", "y", "scale", "rot", "sx", "sy"] as const) assert.ok(Math.abs(a[k] - b[k]) < 1e-3, `${e.id}.${k}`);
    const rest = { x: 0, y: 0, scale: 1, rot: 0, sx: 1, sy: 1 };
    for (const [k, v] of Object.entries(rest)) assert.ok(Math.abs(a[k as keyof typeof rest] - v) < 1e-9, `${e.id}.${k} at rest`);
  }
  // The moving ones do move.
  for (const e of EMOTES.filter((x) => x.moves && x.id !== "wagmi")) {
    const moved = Array.from({ length: 20 }, (_, i) => emotePose(e.id, (i / 20) * EMOTE_SECONDS)).some((p) => p.x || p.y || p.rot || p.scale !== 1 || p.sx !== 1 || p.sy !== 1);
    assert.ok(moved, e.id);
  }
});

test("emotes: the small-size check counts what stands apart from the chat ground", () => {
  const px = (colors: [number, number, number, number][]) => Uint8ClampedArray.from(colors.flat());
  const white = [255, 255, 255, 255] as [number, number, number, number], black = [0, 0, 0, 255] as [number, number, number, number], clear = [0, 0, 0, 0] as [number, number, number, number];
  // A black logo with a white fill: half of it reads on dark, half on light.
  const both = px([black, black, white, white, clear, clear]);
  assert.equal(readsOn(both, CHAT_GROUNDS.dark), 0.5);
  assert.equal(readsOn(both, CHAT_GROUNDS.light), 0.5);
  // All black is lost on Discord's dark chat.
  assert.ok(readsOn(px([black, black, black]), CHAT_GROUNDS.dark) < READS);
  assert.equal(readsOn(px([clear, clear]), CHAT_GROUNDS.dark), 0);
  // A black outline melts into the dark chat and counts as ground there; on white it is what reads.
  assert.equal(readsOn(both, CHAT_GROUNDS.dark, "#000000"), 1);
  assert.equal(readsOn(both, CHAT_GROUNDS.light, "#000000"), 0.5);
  // A black logo with a black outline leaves nothing that reads on dark.
  assert.equal(readsOn(px([black, black, black]), CHAT_GROUNDS.dark, "#000000"), 0);
});

test("emotes: the README lists what was left out", () => {
  const plan = packPlan("Acme", ["gm"], true), r = packReadme("Acme", plan, ["discord/acme_gm.gif is 300 KB; Discord takes 256 KB."]);
  assert.match(r, /discord\/ \(1 files\)/);
  assert.match(r, /Left out because they are over a size limit:\n- discord\/acme_gm\.gif/);
  assert.doesNotMatch(packReadme("Acme", plan, []), /Left out/);
});
