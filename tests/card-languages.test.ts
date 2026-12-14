import assert from "node:assert/strict";
import { test } from "node:test";
import { briefAnswer, type Ask } from "../src/lib/ai-tasks.ts";
import { BADGE, cardIn, cardLanguages, cardNames, cardParts } from "../src/lib/card-languages.ts";
import { cardWords, planCard, type CardSpec } from "../src/lib/cards.ts";
import { countdownSpec, exampleMark, milestoneSpec, MILESTONE_EXAMPLE, partnershipSpec, PARTNERSHIP_EXAMPLE, recapSpec, RECAP_EXAMPLE } from "../src/lib/data-cards.ts";
import { kitFromStored } from "../src/lib/design/kits.ts";
import { formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import type { Layout, TextBlock } from "../src/lib/layout.ts";
import { NOT_CHECKED } from "../src/lib/pnl.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { drawnText } from "../src/lib/scripts.ts";
import { heldIn, LANGS, partsProblem, type LangId } from "../src/lib/translate.ts";

const ok = (s: CardSpec | { error: string }): CardSpec => { assert.ok(!("error" in s), "error" in s ? s.error : ""); return s as CardSpec; };
const CARDS = {
  countdown: ok(countdownSpec({ project: "Orbit", event: "Mainnet launch", at: "2026-12-17T18:00" }, new Date("2026-12-14T09:00:00Z"))),
  partnership: ok(partnershipSpec(PARTNERSHIP_EXAMPLE, exampleMark("Northwind", "#FFFFFF"))),
  recap: ok(recapSpec(RECAP_EXAMPLE)),
  milestone: ok(milestoneSpec(MILESTONE_EXAMPLE)),
};
type Name = keyof typeof CARDS;
const WORDS: Record<Name, Partial<Record<LangId, string[]>>> = {
  countdown: {
    de: ["Countdown", "3 Tage", "Start des Mainnets", "Datum", "Uhrzeit"],
    ja: ["カウントダウン", "あと3日", "メインネット公開", "日付", "時刻"],
    ar: ["العد التنازلي", "3 أيام", "إطلاق الشبكة الرئيسية", "التاريخ", "الوقت"],
  },
  partnership: {
    de: ["Partnerschaft", "Eine Wallet, zwei Apps", "Handle auf Orbit direkt aus deiner Northwind Wallet", "Ab 12 Dec"],
    ja: ["パートナーシップ", "ひとつのウォレットで、ふたつのアプリ", "Northwind のウォレットから Orbit で取引", "12 Dec から"],
    ar: ["شراكة", "محفظة واحدة، تطبيقان", "تداول على Orbit من محفظة Northwind الخاصة بك", "ابتداءً من 12 Dec"],
  },
  recap: {
    de: ["Rückblick", "Novemberrückblick", "Veröffentlichungen", "Partnerschaften", "Neue Chains", "Community-Anrufe"],
    ja: ["まとめ", "November のまとめ", "リリース", "パートナー", "新しいチェーン", "コミュニティ通話"],
    ar: ["ملخص", "ملخص نوفمبر", "الإصدارات", "الشركاء", "شبكات جديدة", "مكالمات المجتمع"],
  },
  milestone: {
    de: ["Meilenstein", "Inhaber · +18.2% gegenüber letzter Woche"],
    ja: ["マイルストーン", "ホルダー · 先週比 +18.2%"],
    ar: ["إنجاز", "حاملون · +18.2% مقارنة بالأسبوع الماضي"],
  },
};
const blocks = (l: Layout) => l.layers.flatMap((x) => (x.type === "text" ? [x.block] : []));
const said = (b: TextBlock) => b.lines.map((ln) => ln.text).join(" ");

test("only words leave the card: names, values and a figure on its own stay behind", () => {
  assert.deepEqual(cardParts(CARDS.countdown).map((p) => p.text), ["Countdown", "3 days", "Mainnet launch", "Date", "Time"]);
  assert.deepEqual(cardParts(CARDS.partnership).map((p) => p.text), ["Partnership", "One wallet, two apps", "Trade on Orbit from your Northwind wallet", "From 12 Dec"]);
  assert.deepEqual(cardParts(CARDS.milestone).map((p) => p.text), ["Milestone", "holders · +18.2% vs last week"]);
  assert.deepEqual(cardNames(CARDS.partnership), ["Orbit", "Northwind"]);
  assert.ok(!cardParts(CARDS.recap).some((p) => /\d/.test(p.text)));
});

test("dates, times, tickers and names are found, and a month on its own is a word", () => {
  for (const [text, held] of [
    ["From 12 Dec", ["12 Dec"]], ["Live on December 17th, 2026", ["December 17th, 2026"]], ["Fri 18 Dec at 18:00 UTC", ["Fri 18 Dec", "18:00", "UTC"]], ["Doors at 6 PM", ["6 PM"]],
    ["Stake ETH and stETH", ["ETH", "stETH"]], ["Earn $ORBIT on v2", ["$ORBIT", "v2"]], ["Trade on Orbit", ["Orbit"]], ["November recap", []], ["3 Marketing wins", []], ["By @northwind, see orbit.xyz/app", ["@northwind", "orbit.xyz/app"]],
  ] as [string, string[]][]) assert.deepEqual(heldIn(text, ["Orbit"]), held, text);
});

test("a changed figure, date, time, ticker or name is refused, and so are another script's digits", () => {
  const bad = (src: string, t: string, why: RegExp, lang: LangId = "de") => assert.match(partsProblem([src], [t], ["Orbit"], lang) ?? "accepted", why, `${src} → ${t}`);
  assert.equal(partsProblem(["From 12 Dec"], ["Ab 12 Dec"], [], "de"), null);
  bad("From 12 Dec", "Ab 12 Dez", /12 Dec/);
  bad("From 12 Dec", "Ab 13 Dec", /figure/);
  bad("At 18:00 today", "Heute um 18 00", /18:00/);
  bad("+18.2% vs last week", "+18,2% zur Vorwoche", /figure/);
  bad("Stake ETH with us", "Stake Ether mit uns", /ETH/);
  bad("Trade on Orbit", "Handel auf Umlaufbahn", /Orbit/);
  bad("Trade on Orbit", "Orbits Handel", /Orbit/);
  bad("3 days", "Drei Tage", /figure/);
  bad("3 days", "٣ أيام", /Western digits/, "ar");
  bad("3 days", "3 أيام ٥٠", /Western digits/, "ar");
  bad("Today", "Today", /not written in Japanese/, "ja");
  assert.match(partsProblem(["Date", "Time"], ["Datum"], [], "de")!, /missing/);
});

test("every card in German, Japanese and Arabic passes the six checks in every kit and card format, figures and names kept", () => {
  let n = 0;
  for (const kit of [SAMPLE_KIT, ...STARTER_KITS.map((k) => kitFromStored({ ...k, useExtra: true }))]) for (const id of ["post-16x9", "square", "story"] as const) for (const [name, spec] of Object.entries(CARDS) as [Name, CardSpec][]) {
    const f = formatById(id)!, first = planCard(kit, f, spec)[0];
    if (!first?.pass) continue;
    for (const r of cardLanguages(kit, f, spec, first.variant, 1, {}, Object.entries(WORDS[name]).map(([lang, words]) => ({ lang: lang as LangId, words: words! })))) {
      const what = `${kit.name} ${id} ${name} ${r.lang}: ${r.note}`;
      assert.ok(r.layout?.pass, what);
      n++;
      const all = blocks(r.layout!).map(said).join(" | ");
      for (const keep of [...spec.tiles?.map((t) => t.value) ?? [], ...cardNames(spec).map((x) => x.toUpperCase()), ...(name === "milestone" ? ["10,000", "+18.2%"] : name === "partnership" ? ["12 Dec"] : name === "countdown" ? ["3"] : [])]) assert.ok(all.includes(keep), `${what}: ${keep} in ${all}`);
      if (name === "recap" || name === "milestone") assert.ok(all.includes(BADGE[r.lang].label.toUpperCase()) && all.includes(BADGE[r.lang].line.split(/\s?[:：]/)[0]), `${what}: badge in ${all}`);
    }
  }
  assert.ok(n > 100, `${n} cards`);
});

test("the Self-reported badge is on a typed card in all 14 languages, and nothing sent or typed can change it", () => {
  const spec = CARDS.milestone;
  assert.ok(!cardParts(spec).some((p) => /report|check/i.test(p.text)), "its words are never sent");
  for (const { id } of LANGS) {
    const badge = { ...BADGE[id] };
    for (const f of ["post-16x9", "square", "story"] as const) for (const s of [spec, CARDS.recap]) {
      const ls = planCard(SAMPLE_KIT, formatById(f)!, { ...s, badge });
      assert.ok(ls.length >= 2, `${id} ${f}`);
      for (const l of ls) {
        const t = blocks(l).map(said);
        assert.ok(l.pass && t.includes(badge.label.toUpperCase()) && t.some((x) => badge.line.startsWith(x)), `${id} ${f} ${l.variant}: ${t.join(" | ")}`);
      }
    }
  }
  const de = ok(cardIn(spec, WORDS.milestone.de!, "de"));
  assert.equal(de.proof.line, NOT_CHECKED, "still marked as typed");
  assert.match(cardWords(de).support!, /Selbst gemeldet, Nicht onchain geprüft/);
  assert.match(cardWords(spec).support!, /Self-reported, not checked onchain$/);
});

test("Arabic turns the card around: logo and words on the right, values flush right, all inside the safe area", () => {
  const f = formatById("post-16x9")!;
  for (const [name, spec] of Object.entries(CARDS) as [Name, CardSpec][]) {
    const en = planCard(SAMPLE_KIT, f, spec)[0], ar = planCard(SAMPLE_KIT, f, ok(cardIn(spec, WORDS[name].ar!, "ar")))[0];
    const logo = (l: Layout) => l.layers.find((x) => x.type === "logo")!.rect, mid = en.safe.x + en.safe.w / 2;
    assert.ok(logo(en).x < mid && logo(ar).x > mid, name);
    for (const b of blocks(ar)) {
      assert.ok(b.anchor === "middle" || b.dir === "rtl", said(b));
      assert.ok(b.box.x >= ar.safe.x && b.box.x + b.box.w <= ar.safe.x + ar.safe.w, said(b));
    }
  }
});

test("inside an Arabic line a date, a signed figure and a Latin name keep their own order", () => {
  const iso = (s: string) => `\u2066${s}\u2069`;
  assert.equal(drawnText("ابتداءً من 12 Dec"), `\u202bابتداءً من ${iso("12 Dec")}\u202c`);
  assert.equal(drawnText("حاملون · +18.2% مقارنة"), `\u202bحاملون · ${iso("+18.2%")} مقارنة\u202c`);
  assert.equal(drawnText("في 12، على Orbit."), `\u202bفي ${iso("12")}، على ${iso("Orbit")}.\u202c`);
  assert.equal(drawnText("From 12 Dec"), "From 12 Dec");
});

test("tall scripts get room above the title, and long labels take two rows rather than shrink", () => {
  const story = formatById("story")!, at = (l: Layout, t: string) => blocks(l).find((b) => said(b).includes(t))!;
  const ar = planCard(SAMPLE_KIT, story, ok(cardIn(CARDS.countdown, WORDS.countdown.ar!, "ar")))[0], hero = at(ar, "أيام");
  assert.ok(hero.lines[0].y - hero.size * 1.0 >= hero.box.y, "the letters' marks stay in the title's own box");
  const en = planCard(SAMPLE_KIT, story, CARDS.recap)[0], de = planCard(SAMPLE_KIT, story, ok(cardIn(CARDS.recap, WORDS.recap.de!, "de")))[0];
  assert.equal(at(en, "RELEASES").box.y, at(en, "COMMUNITY CALLS").box.y, "the original keeps its row");
  assert.ok(at(de, "VERÖFFENTLICHUNGEN").size > 20 && at(de, "COMMUNITY-ANRUFE").box.y > at(de, "VERÖFFENTLICHUNGEN").box.y, String(at(de, "VERÖFFENTLICHUNGEN").size));
});

test("a card that cannot hold the words is left out with the reason", () => {
  const f = formatById("square")!, r = (words: string[]) => cardLanguages(SAMPLE_KIT, f, CARDS.countdown, "card", 1, {}, [{ lang: "de", words }])[0];
  const long = r(["Countdown", "3 Tage", "Start des Mainnets", "D".repeat(90), "Uhrzeit"]);
  assert.equal(long.layout, null);
  assert.match(long.note, /left out: no layout passes/);
  assert.match(r(["Countdown", "3 Tage", "Start", "Datum", ""]).note, /not used: “Time” has no translation/);
});

test("Turkish capitals keep their dots, and a name keeps its own", () => {
  const s = ok(cardIn(ok(recapSpec({ project: "Orbit", title: "Weekly recap", tiles: [{ label: "Orbit links", value: "12" }, { label: "Partners", value: "3" }] })), ["Özet", "Haftalık özet", "Orbit bağlantıları ilk", "İş ortakları"], "tr"));
  assert.equal(s.tiles![0].label, "Orbit BAĞLANTILARI İLK");
  assert.equal(s.badge!.label, "KENDİ BEYANI");
});

test("the translate route answers a card: what may not change is named, and a changed one is dropped", async () => {
  let asked = "";
  const ask = (parts: Record<string, string[]>): Ask => async <T>(_: string, user: string) => { asked = user; return { translations: Object.entries(parts).map(([lang, p]) => ({ lang, parts: p })) } as T; };
  const body = { kind: "translate", parts: cardParts(CARDS.partnership).map((p) => p.text), names: cardNames(CARDS.partnership), langs: ["de", "ja"], format: "post-16x9" };
  const ja = [...WORDS.partnership.ja!]; ja[3] = "12月12日から";
  const a = await briefAnswer(ask({ de: WORDS.partnership.de!, ja }), body);
  assert.equal(a.status, 200);
  assert.deepEqual(a.body, { translations: [{ lang: "de", parts: WORDS.partnership.de }], missing: ["ja"] });
  for (const h of ["Orbit", "Northwind", "12 Dec"]) assert.ok(asked.includes(`"${h}"`), h);
  assert.equal((await briefAnswer(ask({ ja }), body)).status, 422);
  for (const parts of [[], ["12 Dec"], [7], Array(11).fill("word"), ["x".repeat(121)]]) assert.equal((await briefAnswer(ask({}), { ...body, parts })).status, 400);
});
