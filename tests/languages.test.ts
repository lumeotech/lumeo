import assert from "node:assert/strict";
import { test } from "node:test";
import { planFrame } from "../src/lib/design/adapt.ts";
import { checkFrame } from "../src/lib/design/checks.ts";
import { frameCopy, frameWordsOf, makeLanguages } from "../src/lib/design/languages.ts";
import { kitFromStored } from "../src/lib/design/kits.ts";
import { descendants, emptyDoc, safeOf, type Doc, type FrameNode, type TextNode } from "../src/lib/design/model.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { acceptTranslations, translationProblem } from "../src/lib/translate.ts";
import { WIDE } from "./helpers/translations.ts";

const kit = SAMPLE_KIT;
const SRC = { headline: "Weekend update", support: "v2 is live with 3 new formats" };

test("a translation keeps every figure exactly, fits the limit and keeps the shape of the copy", () => {
  assert.equal(translationProblem(SRC, { headline: "Kabar akhir pekan", support: "v2 sudah rilis dengan 3 format baru" }, 64), null);
  assert.match(translationProblem(SRC, { headline: "Kabar akhir pekan", support: "v2 sudah rilis dengan tiga format baru" }, 64)!, /figure/);
  assert.match(translationProblem(SRC, { headline: "Kabar akhir pekan", support: "v2 sudah rilis dengan 3 format baru, 50% lebih cepat" }, 64)!, /figure/);
  assert.match(translationProblem(SRC, { headline: "Kabar akhir pekan", support: null }, 64)!, /missing/);
  assert.match(translationProblem(SRC, { headline: "x".repeat(70), support: "v2 3" }, 64)!, /70\/64/);
  assert.match(translationProblem(SRC, { headline: "Kabar akhir pekan 🎉", support: "v2 sudah rilis, 3 format" }, 64)!, /emoji/);
  const kept = acceptTranslations(SRC, ["id", "es"], [
    { lang: "ID", headline: "Kabar akhir pekan", support: "v2 sudah rilis dengan 3 format baru" },
    { lang: "es", headline: "Novedades del fin de semana", support: "v2 ya está aquí con tres formatos nuevos" },
    { lang: "fr", headline: "Mise à jour", support: "v2 est là avec 3 nouveaux formats" },
    { lang: "id", headline: "Duplikat", support: "v2 3" },
  ], 64);
  assert.deepEqual(kept.map((k) => k.lang), ["id"], "the changed figure (es), the language not asked for (fr) and the duplicate are dropped");
});

test("the frame's copy: headline and supporting line, never the chain's text", () => {
  const tx = { tx: "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13", exact: "1200.5", figure: "1,200.5", mustRead: "1,200.5 WETH", block: 1, token: "0x0bd7d308f8e1639fab988df18a8011f41eacad73" };
  const r = planFrame(emptyDoc(), kit, "1,200.5 WETH moved: read from the chain", "post-16x9", { seed: 4, tx })!;
  const c = frameCopy(r.doc, r.id);
  assert.equal(c.headline?.source, undefined);
  assert.ok(Object.values(r.doc.nodes).some((n) => n.type === "text" && n.source), "the frame does carry chain text");
  const plain = planFrame(emptyDoc(), kit, "Weekend update: v2 is live with 3 new formats", "post-16x9", { seed: 4 })!;
  assert.deepEqual(frameWordsOf(plain.doc, plain.id), SRC);
});

test("language frames: a checked copy per language under the source, words swapped, source untouched", () => {
  const p = planFrame(emptyDoc(), kit, "Weekend update: v2 is live with 3 new formats", "post-16x9", { seed: 9, variant: "stack" })!;
  const r = makeLanguages(p.doc, kit, p.id, [
    { lang: "id", words: { headline: "Kabar akhir pekan", support: "v2 sudah rilis dengan 3 format baru" } },
    { lang: "de", words: { headline: "Wochenend-Update", support: "v2 ist da, mit 3 neuen Formaten" } },
  ]);
  assert.deepEqual(r.results.map((x) => x.lang), ["id", "de"]);
  const src = r.doc.nodes[p.id] as FrameNode;
  const frames = r.results.map((x) => r.doc.nodes[x.id] as FrameNode);
  assert.deepEqual(frames.map((f) => f.name), [`${src.name} · ID`, `${src.name} · DE`]);
  assert.ok(frames[0].y >= src.y + src.h && frames[1].y >= frames[0].y + frames[0].h, "a column under the source, no overlap");
  assert.deepEqual(frameWordsOf(r.doc, frames[0].id), { headline: "Kabar akhir pekan", support: "v2 sudah rilis dengan 3 format baru" });
  assert.deepEqual(frameWordsOf(r.doc, p.id), SRC, "the source keeps its words");
  for (const x of r.results) assert.equal(x.pass, checkFrame(r.doc, kit, x.id).pass);
  // Made again: the new copies go under the first ones.
  const again = makeLanguages(r.doc, kit, p.id, [{ lang: "es", words: { headline: "Novedades", support: "v2 ya está aquí con 3 formatos nuevos" } }]);
  const es = again.doc.nodes[again.results[0].id] as FrameNode;
  assert.ok(es.y >= frames[1].y + frames[1].h);
});

test("over every starter kit and X format, real translations fit: they pass, or Auto-fix makes them pass, inside the safe area", () => {
  const T = [
    { lang: "id" as const, words: { headline: "Kabar akhir pekan", support: "v2 sudah rilis dengan 3 format baru" } },
    { lang: "es" as const, words: { headline: "Novedades del fin de semana", support: "v2 ya está aquí con 3 formatos nuevos" } },
    { lang: "pt" as const, words: { headline: "Novidades do fim de semana", support: "v2 chegou com 3 novos formatos" } },
    { lang: "fr" as const, words: { headline: "Nouveautés du week-end", support: "v2 est là avec 3 nouveaux formats" } },
    { lang: "de" as const, words: { headline: "Neu am Wochenende", support: "v2 ist da, mit 3 neuen Formaten" } },
    // Update 34: the wider set, in their own scripts (Arabic right to left).
    ...WIDE,
  ];
  let frames = 0, fixed = 0;
  for (const sk of [kit, ...STARTER_KITS.map((k) => kitFromStored({ ...k, useExtra: true }))]) {
    for (const f of ["post-16x9", "square", "story", "link-preview"] as const) {
      const p = planFrame(emptyDoc(), sk, "Weekend update: v2 is live with 3 new formats", f, { seed: 2 });
      if (!p || !checkFrame(p.doc, sk, p.id).pass) continue;
      const r = makeLanguages(p.doc, sk, p.id, T);
      for (const x of r.results) {
        frames++;
        if (x.fixed.length) fixed++;
        assert.ok(x.pass, `${sk.name} ${f} ${x.lang}: ${x.failing.map((c) => `${c.name}: ${c.detail}`).join("; ")}`);
        const fr = r.doc.nodes[x.id] as FrameNode, safe = safeOf(fr);
        for (const t of Object.values(r.doc.nodes).filter((n): n is TextNode => n.type === "text" && !n.hidden && n.parent === x.id)) {
          assert.ok(t.x >= safe.x - 1 && t.x + t.w <= safe.x + safe.w + 1, `${sk.name} ${f} ${x.lang}: text inside the safe area`);
        }
      }
    }
  }
  assert.ok(frames >= 100, `${frames} language frames checked`);
  assert.ok(fixed <= frames / 10, `${fixed} of ${frames} needed Auto-fix: the fit step should keep the arrangement`);
});

const SAY = "Season 2 is open: 40 new quests";
const laidOut = (variant: string, sentence = SAY) => planFrame(emptyDoc(), kit, sentence, "post-16x9", { variant, strict: true, seed: 7, name: "Post image" })!;
const label = (d: Doc, id: string) => descendants(d, id).map((x) => d.nodes[x]).find((n): n is TextNode => n.type === "text" && n.name === "Label")!;
const pill = (d: Doc, id: string) => descendants(d, id).map((x) => d.nodes[x]).find((n) => n.type === "rect" && n.h < 100 && n.h > 20)!;

test("the quote mark and the big number are not the frame's words", () => {
  for (const v of ["quote", "stat", "stack", "center", "panel"]) {
    const r = laidOut(v);
    assert.deepEqual(frameWordsOf(r.doc, r.id), { headline: "Season 2 is open", support: "40 new quests" }, v);
  }
  for (const [v, mark] of [["quote", "“"], ["stat", "2"]]) {
    const r = laidOut(v), m = makeLanguages(r.doc, kit, r.id, [{ lang: "id", words: { headline: "Musim 2 sudah dibuka", support: "40 misi baru" } }]), id = m.results[0].id;
    assert.equal(label(m.doc, id).text, mark);
    assert.deepEqual(frameWordsOf(m.doc, id), { headline: "Musim 2 sudah dibuka", support: "40 misi baru" });
    assert.ok(m.results[0].pass);
  }
  // A number the person made the headline is still the headline.
  const own = laidOut("stack", "40: that is 40 new quests");
  assert.equal(frameWordsOf(own.doc, own.id)!.headline, "40");
});

test("a badge's word sits inside its pill, and a translated one gets a pill of its own width", () => {
  const r = laidOut("badge"), t = label(r.doc, r.id), p = pill(r.doc, r.id);
  assert.ok(t.x - p.x > t.size * 0.8, `${t.x} in ${p.x}`);
  assert.ok(t.x + t.w <= p.x + p.w + 0.5);
  const m = makeLanguages(r.doc, kit, r.id, [
    { lang: "de", words: { headline: "40 neue Aufgaben", support: "Saison 2 ist jetzt eröffnet" } }, { lang: "es", words: { headline: "40 misiones nuevas", support: "Temporada 2" } }, { lang: "ar", words: { headline: "40 مهمة جديدة", support: "الموسم 2 مفتوح" } },
  ]);
  const [de, es, ar] = m.results.map((x) => ({ t: label(m.doc, x.id), p: pill(m.doc, x.id), pass: x.pass, id: x.id }));
  assert.equal(de.t.text, "SAISON 2 IST JETZT ERÖFFNET");
  assert.ok(de.p.w > p.w && es.p.w < p.w);
  for (const c of [de, es]) { assert.ok(Math.abs(c.t.x - c.p.x - (t.x - p.x)) < 0.5); assert.ok(Math.abs(c.t.h - t.h) < 0.5, "one line"); assert.ok(c.pass); }
  // Right to left: the badge moves as a whole to the right end of the words.
  const head = descendants(m.doc, ar.id).map((x) => m.doc.nodes[x]).find((n) => n.name === "Headline")!;
  assert.ok(Math.abs(ar.p.x + ar.p.w - Math.max(head.x + head.w, ar.p.x + ar.p.w)) < 0.5);
  assert.ok(ar.t.align === "middle" && Math.abs(ar.t.x - ar.p.x) < 0.5 && ar.pass);
});
