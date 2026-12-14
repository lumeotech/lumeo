import assert from "node:assert/strict";
import { test } from "node:test";
import { planCard, signalColor } from "../src/lib/cards.ts";
import { worstContrastOnScrim } from "../src/lib/color.ts";
import { FORMATS, formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT, type Kit } from "../src/lib/kit.ts";
import { manualWords, PNL_EXAMPLE, pnlSpec, type PnlWords } from "../src/lib/pnl-card.ts";
import { NOT_ADVICE, NOT_CHECKED } from "../src/lib/pnl.ts";
import { layoutToFrame } from "../src/lib/design/adapt.ts";
import { checkFrame } from "../src/lib/design/checks.ts";
import { cardExample } from "../src/lib/card-examples.ts";
import { emptyDoc } from "../src/lib/design/model.ts";
import { kitFromStored } from "../src/lib/design/kits.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";

const LIGHT: Kit = { ...SAMPLE_KIT, name: "Paper", colors: [{ role: "ground", value: "#F6F2EA" }, { role: "accent", value: "#E4572E" }, { role: "text", value: "#14110F" }] };
const VERIFIED: PnlWords = {
  token: "ORBIT", quote: "ETH", pct: "+49.80%", pnl: "+0.498", usd: "+$1,804.20", entry: "0.001", exit: "0.0015", held: "3d 4h", wallet: "0x1111…1111", date: "9 Dec 2026",
  series: [1, 1.1, 1.05, 1.2, 1.3, 1.28, 1.45, 1.5], gain: true, proof: { url: "https://lumeo.technology/p/pnl/AAAA", line: "Checked on Robinhood Chain: lumeo.technology/p/pnl/AAAA…" },
};
const texts = (l: ReturnType<typeof planCard>[number]) => l.layers.flatMap((x) => (x.type === "text" ? [x.block] : []));

test("PnL cards pass the six checks in 16:9, square and 9:16, in a dark and a light kit", () => {
  for (const kit of [SAMPLE_KIT, LIGHT]) for (const id of ["post-16x9", "square", "story"] as const) {
    const ls = planCard(kit, formatById(id)!, pnlSpec(VERIFIED));
    assert.deepEqual(ls.map((l) => l.variant), ["share", id === "story" ? "story" : "card", "poster"], `${kit.name} ${id}`);
    for (const l of ls) {
      assert.ok(l.pass, `${kit.name} ${id} ${l.variant}: ${l.checks.filter((c) => !c.pass).map((c) => c.detail).join("; ")}`);
      assert.equal(l.checks.length, 6);
      assert.ok(l.layers.some((x) => x.type === "qr"), "a verified card carries the proof QR");
      assert.ok(texts(l).some((b) => b.lines.some((ln) => ln.text === NOT_ADVICE)), "and the disclaimer");
      if (l.variant === "share") continue;
      const hero = texts(l).find((b) => b.role === "headline")!;
      assert.equal(hero.signal, "gain");
      assert.ok(l.layers.some((x) => x.type === "path" && x.name === "Chart line"));
    }
  }
});

test("a typed PnL card says so, carries no QR, and computes its numbers from the maker's prices", () => {
  const w = manualWords({ token: "Orbit", quote: "ETH", entry: "0.002", exit: "0.0015", amount: "1000", held: "2d", date: "9 Dec 2026" });
  assert.ok(!("error" in w));
  if ("error" in w) return;
  assert.equal(w.pct, "-25%");
  assert.equal(w.pnl, "-0.5");
  assert.equal(w.gain, false);
  for (const l of planCard(SAMPLE_KIT, formatById("square")!, pnlSpec(w))) {
    assert.ok(l.pass, l.checks.filter((c) => !c.pass).map((c) => c.detail).join("; "));
    assert.ok(!l.layers.some((x) => x.type === "qr"));
    for (const s of ["SELF-REPORTED", NOT_CHECKED.split(":")[0]]) assert.ok(texts(l).some((b) => b.lines.some((ln) => ln.text.startsWith(s))), `${l.variant}: ${s}`);
    if (l.variant !== "share") assert.equal(texts(l).find((b) => b.role === "headline")!.signal, "loss");
  }
  assert.deepEqual(manualWords({ token: "x", quote: "y", entry: "0", exit: "1", amount: "1", held: "", date: "" }), { error: "Entry, exit and amount are positive numbers." });
});

test("the share card: pair, side chip, the figure on a signal block, rows; long and short with leverage", () => {
  const long = manualWords({ token: "BTC", quote: "USDT", entry: "96400", exit: "98950", amount: "0.5", held: "6h", date: "9 Dec 2026", side: "long", leverage: "10" });
  const short = manualWords({ token: "SOL", quote: "USDC", entry: "182.4", exit: "189.1", amount: "40", held: "2h", date: "9 Dec 2026", side: "short", leverage: "5" });
  assert.ok(!("error" in long) && !("error" in short));
  if ("error" in long || "error" in short) return;
  // Leverage multiplies the return on margin; the PnL is the price move times the amount.
  assert.equal(long.pct, "+26.45%");
  assert.equal(long.pnl, "+1,275");
  assert.equal(long.side, "Long 10x");
  assert.equal(short.pct, "-18.36%");
  assert.equal(short.pnl, "-267.99");
  assert.equal(short.gain, false);
  assert.ok("error" in manualWords({ token: "x", quote: "y", entry: "1", exit: "2", amount: "1", held: "", date: "", side: "long", leverage: "0" }), "leverage under 1 is refused");
  const cases: PnlWords[] = [long, short, VERIFIED];
  for (const kit of [SAMPLE_KIT, LIGHT]) for (const id of ["post-16x9", "square", "story", "link-preview"] as const) for (const w of cases) {
    const l = planCard(kit, formatById(id)!, pnlSpec(w)).find((x) => x.variant === "share");
    assert.ok(l, `${kit.name} ${id} ${w.token}: no share card`);
    assert.ok(l.pass, `${kit.name} ${id} ${w.token}: ${l.checks.filter((c) => !c.pass).map((c) => c.detail).join("; ")}`);
    const all = texts(l).flatMap((b) => b.lines.map((ln) => ln.text));
    assert.ok(all.includes(`${w.token} / ${w.quote}`), "the pair");
    assert.ok(all.includes(w.pct), "the figure");
    assert.ok(all.includes(NOT_ADVICE), "the disclaimer");
    assert.equal(all.includes("LONG 10X"), w === long, "the side chip only for a perp");
    assert.equal(l.layers.some((x) => x.type === "qr"), w === VERIFIED, "the QR only with a proof");
    assert.equal(l.layers.filter((x) => x.type === "path" && x.name.startsWith("Tower ")).length, 24, "six towers of four faces when there is no picture");
    // Brought into Design it still passes: the side chip is a fill Design can measure text on.
    const r = layoutToFrame(emptyDoc(), kit, l, { x: 0, y: 0 }, { seed: 1 });
    const d = checkFrame(r.doc, kit, r.id);
    assert.ok(d.checks.every((c) => c.pass), `Design ${kit.name} ${id} ${w.token}: ${d.checks.filter((c) => !c.pass).map((c) => c.detail).join("; ")}`);
  }
  assert.equal(planCard(SAMPLE_KIT, formatById("x-banner")!, pnlSpec(long)).some((l) => l.variant === "share"), false, "no share card on a banner");
});

test("signal green and red pass the kit's contrast on the card panel", () => {
  for (const kit of [SAMPLE_KIT, LIGHT]) for (const s of ["gain", "loss"] as const) {
    const c = signalColor(kit, s)!;
    assert.ok(c, `${kit.name} ${s}`);
    assert.ok(worstContrastOnScrim(c, kit.colors[0].value, 0.86) >= kit.rules.minTextContrast);
  }
});

test("cards are not planned for the logo mark, and every text format at least plans", () => {
  assert.deepEqual(planCard(SAMPLE_KIT, formatById("token-logo")!, pnlSpec(VERIFIED)), []);
  const passing = FORMATS.filter((f) => f.text).map((f) => [f.id, planCard(SAMPLE_KIT, f, pnlSpec(VERIFIED)).filter((l) => l.pass).length] as const);
  assert.ok(passing.filter(([, n]) => n > 0).length >= 4, JSON.stringify(passing));
});

test("styles: glass, grain, ticker, badge and the 3D logo slot keep every card at six passing checks", async () => {
  const { cardExample } = await import("../src/lib/card-examples.ts");
  const { partnershipSpec, PARTNERSHIP_EXAMPLE } = await import("../src/lib/data-cards.ts");
  const ART = { src: "data:image/png;base64,iVBORw0KGgo=", aspect: 1.2 };
  const p = partnershipSpec(PARTNERSHIP_EXAMPLE, { src: "data:image/png;base64,iVBORw0KGgo=", aspect: 2.4, name: "Northwind" });
  assert.ok(!("error" in p));
  const specs = [...(["pnl", "milestone", "stats", "recap", "leaderboard", "countdown"] as const).map((t) => [t, cardExample(t)!] as const), ["partnership", p as ReturnType<typeof pnlSpec>] as const];
  const styles = [{ panel: "solid" as const }, { panel: "glass" as const, grain: true, ticker: true, sticker: "Live", art: ART }];
  for (const kit of [SAMPLE_KIT, LIGHT]) for (const id of ["post-16x9", "square", "story"] as const) for (const [name, spec] of specs) for (const st of styles) {
    const ls = planCard(kit, formatById(id)!, spec, 1, st);
    assert.ok(ls.length >= 1, `${name} ${kit.name} ${id} ${JSON.stringify(Object.keys(st))}: no layout`);
    for (const l of ls) assert.ok(l.pass, `${name} ${kit.name} ${id} ${l.variant}: ${l.checks.filter((c) => !c.pass).map((c) => c.detail).join("; ")}`);
  }
  const rich = planCard(SAMPLE_KIT, formatById("square")!, cardExample("recap")!, 1, styles[1])[0];
  assert.ok(rich.layers.some((x) => x.type === "image" && x.opacity < 0.2), "grain");
  assert.ok(rich.layers.some((x) => x.type === "text" && x.block.lines[0].text === "LIVE"), "badge");
  assert.ok(rich.layers.some((x) => x.type === "text" && x.block.lines[0].text.includes("  ●  ")), "ticker");
  assert.ok(rich.layers.some((x) => x.type === "image" && x.src === ART.src), "3D logo in the empty slot");
  const lock = planCard(SAMPLE_KIT, formatById("post-16x9")!, p as ReturnType<typeof pnlSpec>)[0];
  assert.ok(lock.layers.some((x) => x.type === "text" && x.block.lines[0].text === "×"), "partner lockup");
});

test("paths move with their frame in Design: absolute commands shift, relative ones stay", async () => {
  const { translatePath } = await import("../src/lib/layout.ts");
  assert.equal(translatePath("M1 2L3 4H5V6a1 1 0 1 0 2 0ZQ1 1 2 2", 10, 20), "M11 22L13 24H15V26a1 1 0 1 0 2 0ZQ11 21 12 22");
  assert.equal(translatePath("M1.5 -2", 0, 0), "M1.5 -2");
});

test("the card's entrance (preview and video): the figure counts up and every layer comes to rest on the planned card", async () => {
  const { cardMotion, frameOf, figureParts, figureAt } = await import("../src/components/cards/motion.ts");
  const p = figureParts("+1,275.50 USDT")!;
  assert.equal(figureAt(p, 1275.5), "+1,275.50 USDT");
  assert.equal(figureAt(figureParts("-18.36%")!, 3.1), "-3.10%");
  const spec = pnlSpec(manualWords({ ...PNL_EXAMPLE, side: "long", leverage: "10" }) as PnlWords);
  const l = planCard(SAMPLE_KIT, formatById("post-16x9")!, spec).find((x) => x.variant === "share")!;
  const m = cardMotion(l, { autoplay: false });
  const block = l.layers.findIndex((x) => x.type === "fill" && x.rect.w < l.width - 1);
  m.tl.seek(0);
  assert.equal(m.poses[block]!.wipe, 0, "the figure block starts wiped out");
  m.tl.seek(m.tl.duration * 0.45);
  const mid = frameOf(m, l);
  const hero = l.layers.findIndex((x) => x.type === "text" && x.block.role === "headline");
  const t = mid.layout.layers[hero];
  assert.ok(t.type === "text" && t.block.lines[0].text !== spec.hero, "mid-way the figure is still counting");
  m.tl.seek(m.tl.duration);
  const end = frameOf(m, l);
  assert.deepEqual(end.layout, l, "the last frame draws the planned layout");
  assert.ok(end.frame.layers.every((q) => q.alpha === 1 && q.dx === 0 && q.dy === 0 && q.scale === 1 && q.wipe === 1), "every layer at rest");
});

test("with a scene, cards of numbers are laid out beside it, words on the plain ground, and pass every check", () => {
  for (const kit of [SAMPLE_KIT, ...STARTER_KITS.map((k) => kitFromStored({ ...k, colors: [...k.colors], useExtra: true }))]) {
    for (const type of ["recap", "milestone", "countdown", "partnership", "pnl"] as const) for (const id of ["post-16x9", "square", "story"]) {
      const spec = cardExample(type, new Date("2026-12-12T12:00:00Z"), "#F4F1EA")!, l = planCard(kit, formatById(id)!, { ...spec, people: [] }, 1, { scene: "blob:scene" })[0];
      assert.equal(l.variant, "scene", `${kit.name} ${type} ${id}`);
      assert.ok(l.pass, `${kit.name} ${type} ${id}: ${l.checks.filter((c) => !c.pass).map((c) => c.detail)}`);
      const pic = l.layers.find((x) => x.type === "image" && x.src === "blob:scene") as { rect: { x: number; y: number; h: number } };
      for (const x of l.layers) if (x.type === "text") assert.ok(id === "story" ? x.block.box.y >= pic.rect.h : x.block.box.x + x.block.box.w <= pic.rect.x, `${kit.name} ${type} ${id}: "${x.block.lines[0].text}" lies on the picture`);
    }
  }
  assert.ok(!planCard(SAMPLE_KIT, formatById("square")!, cardExample("recap")!).some((l) => l.variant === "scene"));
});
