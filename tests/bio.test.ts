import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateSync, strToU8 } from "fflate";
import { contrast } from "../src/lib/color.ts";
import { bioLink, cleanBio, cleanLink, decodeBio, defaultLabel, encodeBio, inks, kindOf, LIMITS, linkProblem } from "../src/lib/bio.ts";
import { fitLogo, type Pixels } from "../src/lib/game/link.ts";

const logo: Pixels = { w: 32, h: 32, rgba: new Uint8ClampedArray(32 * 32 * 4).fill(255) };
const bytes = fitLogo(() => logo).bytes;
const base = { name: "Acme", bio: "Brand tools for builders", colors: ["#101014", "#FF7A1A", "#F5F1EA"], display: "display", body: "text", layout: "card", pattern: "tile", qr: true } as const;

test("bio: links are http or https only", () => {
  for (const bad of ["javascript:alert(1)", "JavaScript:alert(1)", " javascript:alert(1)", "java\tscript:alert(1)", "data:text/html,<b>x</b>", "file:///etc/passwd", "vbscript:x", "ftp://acme.xyz", "mailto:a@acme.xyz", "https://user:pw@acme.xyz", "https://localhost/x", "https://127.0.0.1", "acme", "https://acme.xyz/\u202Eevil", "https://acme.xyz/\"onmouseover=x", "x".repeat(400)]) {
    assert.equal(cleanLink(bad), "", bad);
  }
  assert.equal(cleanLink("acme.xyz"), "https://acme.xyz/");
  assert.equal(cleanLink("http://acme.xyz/docs"), "http://acme.xyz/docs");
  assert.equal(cleanLink("acme.xyz:8080/a"), "https://acme.xyz:8080/a");
  assert.equal(cleanLink("@acme_hq", "x"), "https://x.com/acme_hq");
  assert.equal(cleanLink("@acme_hq", "telegram"), "https://t.me/acme_hq");
  assert.equal(cleanLink("@acme_hq"), "");
});

test("bio: trade and chart pages never become a button", () => {
  for (const t of ["https://dexscreener.com/base/0xabc", "pump.fun/coin/abc", "https://app.uniswap.org/swap", "www.coingecko.com/en/coins/x"]) assert.equal(cleanLink(t), "", t);
  assert.match(linkProblem("https://dexscreener.com/x"), /Trade and chart/);
  assert.match(linkProblem("javascript:alert(1)"), /http or https/);
  assert.equal(linkProblem("acme.xyz"), "");
});

test("bio: kinds and default labels come from the address", () => {
  assert.equal(kindOf("https://x.com/acme"), "x");
  assert.equal(kindOf("https://twitter.com/acme"), "x");
  assert.equal(kindOf("https://t.me/acme"), "telegram");
  assert.equal(kindOf("https://discord.gg/abc"), "discord");
  assert.equal(kindOf("https://docs.acme.xyz/"), "docs");
  assert.equal(kindOf("https://acme.xyz/docs/start"), "docs");
  assert.equal(defaultLabel("https://www.acme.xyz/"), "acme.xyz");
  assert.equal(defaultLabel("https://t.me/acme"), "Telegram");
});

test("bio: a page packs after the # and comes back the same", () => {
  const b = cleanBio({ ...base, links: [{ label: "", url: "https://x.com/acme" }, { label: "Join the chat", url: "https://t.me/acme" }, { label: "Read", url: "https://docs.acme.xyz/" }] })!;
  const link = bioLink("https://lumeo.technology", b, bytes), u = new URL(link);
  assert.equal(u.pathname, "/link");
  const back = decodeBio(u.hash)!;
  assert.deepEqual(back.bio, { ...b, links: [{ label: "", url: "https://x.com/acme" }, ...b.links.slice(1)] });
  assert.deepEqual([back.logo.w, back.logo.h], [32, 32]);
  // A label equal to the default isn't carried.
  const same = cleanBio({ ...base, links: [{ label: "X", url: "https://x.com/acme" }] })!;
  assert.equal(decodeBio(encodeBio(same, bytes))!.bio.links[0].label, "");
});

test("bio: a link from anyone is checked again when it is opened", () => {
  assert.equal(decodeBio(""), null);
  assert.equal(decodeBio("#b1.abc"), null);
  assert.equal(decodeBio("#1.abc.def"), null);
  const good = encodeBio(cleanBio({ ...base, links: [] })!, bytes);
  assert.equal(decodeBio(good.slice(0, -10)), null, "a cut-off link");
  // A hand-made link with bad addresses, too many links and long words.
  const words = JSON.stringify(["N".repeat(99), "B", "101014FF7A1AF5F1EA", 9, 0, 7, 1, 1, [["", "javascript:alert(1)"], ["ok", "https://acme.xyz"], ...Array.from({ length: 20 }, (_, i) => [`L${i}`, `https://a${i}.xyz`])]]);
  const s = decodeBio(`b1.${Buffer.from(deflateSync(strToU8(words))).toString("base64url")}.${good.split(".")[2]}`)!;
  assert.equal(s.bio.name.length, LIMITS.name);
  assert.ok(s.bio.links.length <= LIMITS.links);
  assert.ok(s.bio.links.every((l) => /^https?:\/\//.test(l.url)));
  assert.equal(s.bio.links[0].url, "https://acme.xyz/");
  assert.equal(s.bio.display, "display", "an unknown font falls back");
  assert.equal(s.bio.layout, "stack", "an unknown layout falls back");
});

test("bio: text and button labels always read", () => {
  for (const c of [["#101014", "#FF7A1A", "#F5F1EA"], ["#FFFFFF", "#FFE500", "#F0F0F0"], ["#777777", "#787878", "#767676"], ["#0B3D2E", "#2FD27F", "#0C3E2F"]]) {
    const k = inks(c);
    assert.ok(contrast(k.text, k.ground) >= 4.5, `text ${c}`);
    assert.ok(contrast(k.onAccent, k.accent) >= 4.5 || contrast(k.onAccent, k.accent) >= Math.max(contrast("#000000", k.accent), contrast("#FFFFFF", k.accent)), `button ${c}`);
  }
  assert.equal(inks(["#101014", "#FF7A1A", "#F5F1EA"]).text, "#F5F1EA", "the kit's own text color when it passes");
});
