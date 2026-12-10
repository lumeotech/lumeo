import assert from "node:assert/strict";
import { test } from "node:test";
import { planFrame } from "../src/lib/design/adapt.ts";
import { checkFrame, minTextSize } from "../src/lib/design/checks.ts";
import { flattenFrame } from "../src/lib/design/flatten.ts";
import { frameWordsOf, languageSet, makeLanguages } from "../src/lib/design/languages.ts";
import { kitFromStored } from "../src/lib/design/kits.ts";
import { emptyDoc, type FrameNode, type TextNode } from "../src/lib/design/model.ts";
import { formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { measure, planLayouts, wrap, type Layout, type TextBlock } from "../src/lib/layout.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { breakUnits, isRtl, joinLines, notoCssUrl, notoFamilies, scriptsOf, svgText, withScriptFallback } from "../src/lib/scripts.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { studioLanguages } from "../src/lib/studio-languages.ts";
import { layoutToSvg } from "../src/lib/svg.ts";
import { acceptTranslations, inScript, LANGS, translationProblem } from "../src/lib/translate.ts";
import { WIDE } from "./helpers/translations.ts";

const kit = SAMPLE_KIT;
const SRC = { headline: "Weekend update", support: "v2 is live with 3 new formats" };
const KITS = [kit, ...STARTER_KITS.map((k) => kitFromStored({ ...k, useExtra: true }))];
const X = ["post-16x9", "square", "story", "link-preview"] as const;
const blocks = (l: Layout) => l.layers.flatMap((x) => (x.type === "text" ? [x.block] : [])) as TextBlock[];

test("fourteen languages: the eight new ones, each with its script, Arabic right to left", () => {
  assert.equal(LANGS.length, 14);
  for (const id of ["ja", "ko", "zh", "hi", "th", "ar", "vi", "tr"]) assert.ok(LANGS.some((l) => l.id === id), id);
  assert.deepEqual(LANGS.filter((l) => "rtl" in l && l.rtl).map((l) => l.id), ["ar"]);
  for (const w of WIDE) assert.ok(inScript(w.lang, `${w.words.headline} ${w.words.support}`), `${w.lang} reads as its own script`);
});

test("scripts: read from the letters, one Noto family each, none for Latin", () => {
  assert.deepEqual(scriptsOf("Weekend update: v2 is live"), []);
  assert.deepEqual(scriptsOf("週末のアップデート"), ["japanese"]);
  assert.deepEqual(scriptsOf("周末更新"), ["chinese"]);
  assert.deepEqual(scriptsOf("주말 업데이트"), ["korean"]);
  assert.deepEqual(scriptsOf("सप्ताहांत अपडेट"), ["devanagari"]);
  assert.deepEqual(scriptsOf("อัปเดตสุดสัปดาห์"), ["thai"]);
  assert.deepEqual(scriptsOf("تحديث نهاية الأسبوع"), ["arabic"]);
  assert.deepEqual(scriptsOf("Cập nhật cuối tuần"), ["vietnamese"]);
  assert.deepEqual(scriptsOf("Hafta sonu güncellemesi"), [], "Turkish is drawn by the kit faces (latin-ext)");
  assert.deepEqual(notoFamilies("Weekend update"), []);
  assert.deepEqual(notoFamilies("v2 が公開"), ["Noto Sans JP"]);
  assert.equal(withScriptFallback("'Bricolage Grotesque'", "Weekend"), "'Bricolage Grotesque'");
  assert.equal(withScriptFallback("'Bricolage Grotesque'", "تحديث v2"), "'Bricolage Grotesque', 'Noto Sans Arabic'");
  assert.match(notoCssUrl(["Noto Sans Thai", "Noto Sans JP"])!, /^https:\/\/fonts\.googleapis\.com\/css2\?family=Noto\+Sans\+JP:wght@400\.\.800&family=Noto\+Sans\+Thai/);
  assert.ok(isRtl("الإصدار v2") && !isRtl("v2 is live"));
});

test("measuring: full-width CJK, zero-width combining marks, Latin unchanged", () => {
  assert.equal(measure("Weekend", 100, "display"), measure("Weekend", 100, "display"), "deterministic");
  assert.ok(measure("周末更新", 100, "display") >= 4 * 100, "four ideographs take at least four ems");
  assert.ok(Math.abs(measure("ก", 100, "text") - measure("กี", 100, "text")) < 0.01, "a Thai vowel mark adds no width");
  // Arabic, Devanagari and Thai are drawn without letter spacing, so they are measured without it.
  assert.equal(measure("تحديث", 100, "display", -0.02), measure("تحديث", 100, "display", 0));
});

test("line breaks: Chinese and Japanese between characters, Thai between words, figures and closing marks never split off", () => {
  const ja = "週末のアップデート：v2が3つの新しいフォーマットで登場。";
  const lines = wrap(ja, 40, 300, "display");
  assert.ok(lines.length > 1);
  assert.equal(joinLines(lines), ja, "the lines join back into the words, with no spaces added");
  for (const ln of lines) {
    assert.ok(measure(ln, 40, "display") <= 300 || [...ln].length <= 2, `"${ln}" fits the width`);
    assert.ok(!/^[、。，．！？）」』ー]/.test(ln), `"${ln}" does not start with a closing mark`);
  }
  const zh = wrap("新功能：1,200.5 WETH 已上线，新增 3 种格式", 40, 260, "display");
  assert.ok(zh.some((l) => l.includes("1,200.5")), `the figure stays whole: ${JSON.stringify(zh)}`);
  assert.ok(breakUnits("「新機能」が、3つ！").every((u) => !/^[」、！]/.test(u.t)), "kinsoku: no piece starts with a closing mark");
  const th = wrap("อัปเดตสุดสัปดาห์ v2 มาแล้วพร้อม 3 รูปแบบใหม่", 40, 300, "text");
  assert.ok(th.length > 1);
  for (const ln of th) assert.ok(!/^[ัิ-ฺ็-๎]/.test(ln), `"${ln}" never starts with a Thai mark`);
  // Latin wrapping is exactly as before: greedy, between words only.
  const before = (text: string, size: number, maxW: number) => {
    const out: string[] = [];
    let cur = "";
    for (const w of text.split(" ")) { const next = cur ? `${cur} ${w}` : w; if (cur && measure(next, size, "display") > maxW) { out.push(cur); cur = w; } else cur = next; }
    return cur ? [...out, cur] : out;
  };
  for (const t of ["Weekend update: v2 is live with 3 new formats", "Nouveautés du week-end : v2 est là", "1,200.5 WETH moved: read from the chain"]) {
    for (const w of [200, 300, 520]) assert.deepEqual(wrap(t, 40, w, "display"), before(t, 40, w), t);
  }
});

test("the guard: figures exact in every script, Western digits, the language's own script", () => {
  for (const w of WIDE) assert.equal(translationProblem(SRC, w.words, 64, w.lang), null, w.lang);
  assert.match(translationProblem(SRC, { headline: "تحديث نهاية الأسبوع", support: "الإصدار v2 متاح الآن مع ٣ تنسيقات جديدة" }, 64, "ar")!, /figure/, "Eastern Arabic digits are a changed figure");
  assert.match(translationProblem(SRC, { headline: "Weekend update", support: "v2 is live with 3 new formats" }, 64, "ja")!, /not written in Japanese/);
  assert.match(translationProblem(SRC, { headline: "週末のアップデート", support: "v2 が公開、3 つの新しいフォーマット" }, 64, "zh")!, /not written in Chinese/);
  assert.match(translationProblem(SRC, { headline: "주말 업데이트", support: "v2 출시, 새로운 형식 세 가지" }, 64, "ko")!, /figure/);
  const kept = acceptTranslations(SRC, ["ja", "th", "ar"], [
    { lang: "ja", headline: "週末のアップデート", support: "v2 が公開、3 つの新しいフォーマット" },
    { lang: "th", headline: "Weekend update", support: "v2 is live with 3 new formats" },
    { lang: "ar", headline: "تحديث نهاية الأسبوع", support: "الإصدار v2 متاح الآن مع 3 تنسيقات جديدة" },
  ], 64);
  assert.deepEqual(kept.map((k) => k.lang), ["ja", "ar"], "the English answer for Thai is dropped");
});

test("right to left: the engine sets Arabic flush right, headline, supporting line and proof line on one edge", () => {
  const p = { headline: "تحديث نهاية الأسبوع", support: "الإصدار v2 متاح الآن مع 3 تنسيقات جديدة", figures: ["2", "3"] };
  for (const sk of KITS) for (const f of X) {
    const ls = planLayouts(sk, formatById(f)!, p, 2, { proof: "Checked on Robinhood Chain: lumeo.technology/p/0x8181…bd13" });
    for (const l of ls.filter((x) => x.pass)) {
      const bs = blocks(l).filter((b) => b.anchor === "start" && b.role !== "label");
      if (!bs.length) continue;
      assert.ok(bs.every((b) => b.dir === "rtl"), `${sk.name} ${f} ${l.variant}: rtl`);
      const right = bs[0].box.x + bs[0].box.w;
      for (const b of bs) assert.ok(Math.abs(b.box.x + b.box.w - right) < 1.5, `${sk.name} ${f} ${l.variant}: one right edge`);
      assert.ok(right <= l.safe.x + l.safe.w + 1.5, `${sk.name} ${f} ${l.variant}: inside the safe area (${right} > ${l.safe.x + l.safe.w})`);
    }
  }
  const l = planLayouts(kit, formatById("post-16x9")!, p, 2).find((x) => x.pass && x.variant === "stack")!;
  const head = blocks(l)[0], t = svgText(head);
  assert.equal(t.anchor, "end");
  assert.equal(t.lines[0].x, head.box.x + head.box.w);
  assert.ok(t.lines.every((ln) => ln.text.startsWith("‫") && ln.text.endsWith("‬")), "each Arabic line is a right-to-left embedding");
  assert.equal(t.letterSpacing, 0, "no letter spacing on Arabic");
  // Latin compositions are untouched.
  const latin = planLayouts(kit, formatById("post-16x9")!, parseAnnouncement("Weekend update: v2 is live with 3 new formats"), 2);
  assert.ok(latin.every((x) => blocks(x).every((b) => b.dir === undefined)));
});

test("the SVG export brings in the Noto family of each script on the visual, and only then", () => {
  const ja = planLayouts(kit, formatById("square")!, { headline: "週末のアップデート", support: "v2 が公開、3 つの新しいフォーマット", figures: ["2", "3"] }, 1).find((x) => x.pass)!;
  const svg = layoutToSvg(ja, { palette: kit.colors.map((c) => c.value) });
  assert.match(svg, /@import url\('https:\/\/fonts\.googleapis\.com\/css2\?family=Noto\+Sans\+JP/);
  assert.match(svg, /font-family="[^"]*'Noto Sans JP'"/);
  assert.match(svg, /週末/);
  const latin = planLayouts(kit, formatById("square")!, parseAnnouncement("Weekend update: v2 is live"), 1).find((x) => x.pass)!;
  assert.doesNotMatch(layoutToSvg(latin, { palette: kit.colors.map((c) => c.value) }), /Noto/);
});

test("Design: Arabic copies sit flush right in their boxes, CJK lines join back without spaces, chain text untouched", () => {
  const tx = { tx: "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13", exact: "1200.5", figure: "1,200.5", mustRead: "1,200.5 WETH", block: 1, token: "0x0bd7d308f8e1639fab988df18a8011f41eacad73" };
  const p = planFrame(emptyDoc(), kit, "1,200.5 WETH moved: read from the chain", "post-16x9", { seed: 4, tx })!;
  const src = frameWordsOf(p.doc, p.id)!;
  const r = makeLanguages(p.doc, kit, p.id, [
    { lang: "ar", words: { headline: src.headline.replace(/[A-Za-z ]+$/, "").trim() ? "تم نقل 1,200.5 WETH" : "تم النقل", support: src.support ? "مقروء من السلسلة" : null } },
  ]);
  const ar = r.results[0];
  const chainBefore = Object.values(p.doc.nodes).filter((n): n is TextNode => n.type === "text" && !!n.source).map((n) => n.text);
  const copyIds = new Set(flattenFrame(r.doc, kit, ar.id).owners.filter(Boolean));
  const chainAfter = Object.values(r.doc.nodes).filter((n): n is TextNode => n.type === "text" && !!n.source && copyIds.has(n.id)).map((n) => n.text);
  assert.deepEqual(chainAfter, chainBefore, "the chain's text is copied, never translated");
  const flat = flattenFrame(r.doc, kit, ar.id).layout;
  const arabic = blocks(flat).filter((b) => isRtl(b.lines.map((l) => l.text).join(" ")));
  assert.ok(arabic.length && arabic.every((b) => b.dir === "rtl" || b.anchor === "middle"));
  // A plain frame: the Arabic headline and supporting line share one right edge.
  const plain = planFrame(emptyDoc(), kit, "One brand. Every visual.", "post-16x9", { seed: 1, variant: "stack" })!;
  const pr = makeLanguages(plain.doc, kit, plain.id, [{ lang: "ar", words: { headline: "علامة واحدة.", support: "لكل تصميم." } }]);
  assert.ok(pr.results[0].pass);
  const rights = blocks(flattenFrame(pr.doc, kit, pr.results[0].id).layout).filter((b) => b.dir === "rtl").map((b) => b.box.x + b.box.w);
  assert.equal(rights.length, 2);
  assert.ok(Math.abs(rights[0] - rights[1]) < 0.5, `one right edge: ${rights}`);
});

test("Studio: one step makes every language of the post, checked, in the same layout where it fits", () => {
  const source = parseAnnouncement("Weekend update: v2 is live with 3 new formats");
  let made = 0, same = 0;
  for (const sk of KITS) for (const f of X) {
    const fm = formatById(f)!;
    const orig = planLayouts(sk, fm, source, 2).find((x) => x.pass);
    if (!orig) continue;
    const out = studioLanguages(sk, fm, source, orig.variant, 2, {}, WIDE);
    for (const r of out) {
      assert.ok(r.layout, `${sk.name} ${f} ${r.lang}: ${r.note}`);
      assert.ok(r.layout!.pass);
      made++;
      if (r.same) same++;
      // Text never below the engine's readable minimum for this format.
      const min = fm.height * (fm.width / fm.height > 1.5 ? 0.07 : 0.045);
      const head = blocks(r.layout!).find((b) => b.role === "headline");
      if (head && r.layout!.variant === orig.variant && ["stack", "center", "panel", "float"].includes(r.layout!.variant)) assert.ok(head.size >= Math.floor(min) - 1, `${sk.name} ${f} ${r.lang}: headline ${head.size}px`);
    }
  }
  assert.ok(made >= 200, `${made} language versions`);
  assert.ok(same >= made * 0.9, `${same} of ${made} kept the original layout`);
  const bad = studioLanguages(kit, formatById("square")!, source, "stack", 2, {}, [{ lang: "ar", words: { headline: "تحديث", support: "الإصدار v2 مع ٣ تنسيقات" } }]);
  assert.equal(bad[0].layout, null);
  assert.match(bad[0].note, /figure/);
});

test("download every language: the source and its latest copy per language, from any of them", () => {
  const p = planFrame(emptyDoc(), kit, "Weekend update: v2 is live with 3 new formats", "post-16x9", { seed: 9 })!;
  const r1 = makeLanguages(p.doc, kit, p.id, WIDE.slice(0, 3));
  const r2 = makeLanguages(r1.doc, kit, p.id, [WIDE[2]]);
  const set = languageSet(r2.doc, r1.results[1].id);
  assert.deepEqual(set.map((x) => x.lang), [null, "tr", "vi", "ja"]);
  assert.equal(set[3].id, r2.results[0].id, "the newer Japanese copy");
  assert.equal(set[0].id, p.id);
  for (const x of set) assert.ok(checkFrame(r2.doc, kit, x.id).pass);
  assert.ok((r2.doc.nodes[set[3].id] as FrameNode).name.endsWith(" · JA"));
  void minTextSize;
});
