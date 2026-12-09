import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BADGE_ALT, badgeHtml, badgeImg, badgeMarkdown, badgePath, badgeSvg } from "../src/lib/badge.ts";

const TX = "0x81813C19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13";
const PROOF = "https://lumeo.technology/p/0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13";

test("every snippet links to the transaction's proof page and shows the badge", () => {
  for (const theme of ["dark", "light"] as const) {
    const html = badgeHtml(TX, theme)!;
    assert.ok(html.startsWith(`<a href="${PROOF}" target="_blank" rel="noopener"`), html.slice(0, 120));
    assert.ok(html.includes(badgeSvg(theme)), "the badge is drawn inline");
    assert.ok(!/<script|<img|https:\/\/(?!lumeo\.technology\/p\/)[^"]*"/.test(html.replace(/xmlns="[^"]*"/, "")), "nothing else loads");

    const img = badgeImg(TX, theme)!;
    assert.ok(img.includes(`href="${PROOF}"`));
    assert.ok(img.includes(`src="https://lumeo.technology${badgePath(theme)}" alt="${BADGE_ALT}"`));

    assert.equal(badgeMarkdown(TX, theme), `[![${BADGE_ALT}](https://lumeo.technology/badge/verified-${theme}.svg)](${PROOF})`);
  }
});

test("only a transaction hash gets a snippet", () => {
  for (const bad of ["", "0x1234", `${TX}00`, `"><script>alert(1)</script>`, `javascript:alert(1)`, TX.replace("0x", "0X")]) {
    assert.equal(badgeHtml(bad, "dark"), null, bad);
    assert.equal(badgeImg(bad, "dark"), null, bad);
    assert.equal(badgeMarkdown(bad, "dark"), null, bad);
  }
});

test("the badge says who checked and where, and nothing about a token, ticker, amount or vault", () => {
  for (const theme of ["dark", "light"] as const) {
    const svg = badgeSvg(theme);
    const words = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
    assert.deepEqual(words, ["Verified by Lumeo", "Check it on the chain"]);
    const said = words.join(" ") + " " + BADGE_ALT;
    assert.ok(!/token|ticker|vault|burn|mint|\d/i.test(said), said);
    assert.ok(!/\$[A-Z]|\bLUMEO\b/.test(said), "no ticker (the name Lumeo is fine)");
    assert.ok(!/id="(?!lumeo-badge-)/.test(svg), "ids are namespaced so the badge can sit inline in any page");
  }
});

test("the served badge files are the module's own output", () => {
  for (const theme of ["dark", "light"] as const) {
    assert.equal(readFileSync(new URL(`../public${badgePath(theme)}`, import.meta.url), "utf8"), badgeSvg(theme) + "\n", `${theme}: regenerate public/badge`);
  }
});
