import assert from "node:assert/strict";
import { test } from "node:test";
import { formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { planLayouts } from "../src/lib/layout.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { readStudioPrefill, studioLink, USE_CASES } from "../src/lib/use-cases.ts";
import { planCard } from "../src/lib/cards.ts";
import { cardExample } from "../src/lib/card-examples.ts";

const SENTENCES = USE_CASES.filter((c) => !c.card);

test("use cases: the eight common crypto posts, each with a layout that passes every check in its format", () => {
  assert.equal(SENTENCES.length, 8);
  assert.equal(new Set(USE_CASES.map((c) => c.slug)).size, USE_CASES.length);
  for (const c of SENTENCES) {
    const f = formatById(c.format);
    assert.ok(f, c.format);
    const ls = planLayouts(SAMPLE_KIT, f!, parseAnnouncement(c.line), c.seed);
    assert.ok(ls.some((l) => l.pass), `${c.slug}: no passing layout in ${c.format}`);
  }
});

test("use cases: every card type example plans a passing card, and Make this opens that card in Studio", () => {
  const cards = USE_CASES.filter((c) => c.card);
  assert.deepEqual(cards.map((c) => c.card).sort(), ["countdown", "leaderboard", "milestone", "partnership", "pnl", "recap", "stats"]);
  for (const c of cards) {
    assert.equal(studioLink(c), `/studio?card=${c.card}`);
    const spec = cardExample(c.card!);
    assert.ok(spec, c.slug);
    assert.ok(planCard(SAMPLE_KIT, formatById(c.format)!, spec!, c.seed).some((l) => l.pass), c.slug);
  }
});

test("use cases: example projects only, no ticker, prices, tokenomics or burn", () => {
  const words = JSON.stringify(USE_CASES);
  assert.ok(!/\$[A-Z]{2,}|\bLUMEO\b|tokenomic|\bburn|\bprice\b|\bapy\b|\bairdrop/i.test(words.replace(/Lumeo/g, "")), words);
});

test("Make this: the Studio link carries the words and format, and Studio reads them back", () => {
  for (const c of SENTENCES) {
    const link = studioLink(c);
    assert.ok(link.startsWith("/studio?"));
    assert.deepEqual(readStudioPrefill(link.slice("/studio".length)), { text: c.line, formatId: c.format, starter: null, seed: c.seed });
  }
  assert.equal(readStudioPrefill(studioLink({ line: "Hello", format: "square", kit: "neon" }).slice("/studio".length))!.starter!.name, "Neon");
  assert.equal(readStudioPrefill("?text=Hello&kit=nope")!.starter, null);
  assert.equal(readStudioPrefill("?text=%20%20"), null);
  assert.equal(readStudioPrefill(""), null);
  assert.deepEqual(readStudioPrefill("?text=Hello&format=not-a-format"), { text: "Hello", formatId: null, starter: null, seed: null });
  assert.equal(readStudioPrefill(`?text=${"a".repeat(400)}`)!.text.length, 160);
});
