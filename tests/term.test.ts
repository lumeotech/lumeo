import assert from "node:assert/strict";
import { test } from "node:test";
import { withEdgeCache } from "../cloudflare/edge-cache.ts";
import { decodePng, logoImage, rasterSvg } from "../src/lib/term-image.ts";
import { ansiSpans, blank, halfBlocks, logoBox, nameLines, renderTerm, termColor, termKey, termWidth, visibleWidth, WIDTHS, type Img, type TermBrand } from "../src/lib/term.ts";

const px = (img: Img, x: number, y: number) => [...img.data.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 4)];
function paint(img: Img, x: number, y: number, c: number[]) { img.data.set([...c, 255], (y * img.w + x) * 4); }

test("term: the width snaps to 40, 80 or 120 columns", () => {
  assert.equal(termWidth(null), 80);
  assert.equal(termWidth("abc"), 80);
  assert.equal(termWidth("40"), 40);
  assert.equal(termWidth("120"), 120);
  assert.equal(termWidth("0"), 40);
  assert.equal(termWidth("55"), 40);
  assert.equal(termWidth("101"), 120);
  assert.equal(termWidth("4000"), 120);
});

test("term: half blocks put two pixels in a cell, top as ▀ over the bottom's background", () => {
  const img = blank(3, 3);
  paint(img, 0, 0, [255, 0, 0]); paint(img, 0, 1, [0, 0, 255]); // both, different colors
  paint(img, 1, 0, [0, 255, 0]); // top only
  paint(img, 2, 1, [9, 9, 9]); paint(img, 2, 0, [9, 9, 9]); // both, same color
  paint(img, 1, 2, [1, 2, 3]); // a third row: odd height
  const mono = halfBlocks(img, false);
  assert.deepEqual(mono, ["█▀█", " ▀ "]);
  const color = halfBlocks(img, true);
  assert.equal(color.length, 2);
  assert.ok(color[0].startsWith("\x1b[48;2;0;0;255m\x1b[38;2;255;0;0m▀"), JSON.stringify(color[0]));
  assert.ok(color[0].includes("\x1b[49m\x1b[38;2;0;255;0m▀"), "the background is reset after a two-color cell");
  assert.ok(color[0].includes("\x1b[38;2;9;9;9m█"));
  assert.ok(color[0].endsWith("\x1b[0m"));
  for (const l of color) assert.equal(visibleWidth(l), 3);
  // A pixel under half opacity is left to the terminal.
  const faint = blank(1, 2); faint.data.set([255, 255, 255, 100], 0);
  assert.deepEqual(halfBlocks(faint, true), [" "]);
});

const TOKEN_PAGE = `https://lumeo.technology/hub/robinhood/0x${"ab".repeat(20)}`;
const brand = (over: Partial<TermBrand> = {}): TermBrand => ({ name: "Orbit Labs", tagline: "Launch day for everyone", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], logo: null, link: "https://lumeo.technology/b/orbit", linkLabel: "Official brand page", ...over });

test("term: every line fits the width, in color and in plain text", async () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect width="100" height="50" rx="10" fill="#FF6B35"/><circle cx="25" cy="25" r="15" fill="#fff"/></svg>`;
  for (const w of WIDTHS) {
    const logo = await logoImage(`data:image/svg+xml;base64,${btoa(svg)}`, logoBox(w).inner);
    assert.ok(logo && logo.w <= logoBox(w).inner && logo.h <= logoBox(w).inner);
    for (const b of [brand({ logo }), brand({ name: "The Extraordinarily Long Decentralized Brand Name Collective DAO", tagline: "x".repeat(300) }), brand({ name: "测试", colors: [], link: TOKEN_PAGE, linkLabel: "Unclaimed page, drafted by Lumeo:" })]) {
      for (const color of [true, false]) {
        const out = renderTerm(b, w, color);
        assert.ok(out.endsWith("\n"));
        // Every line fits, but a link wider than the terminal, which is never cut.
        for (const l of out.split("\n")) assert.ok(visibleWidth(l) <= w || l.replace(/\x1b\[[0-9;]*m/g, "").trim() === b.link, `${w} ${color}: ${visibleWidth(l)} ${JSON.stringify(l)}`);
        if (!color) assert.ok(!out.includes("\x1b"), "plain text has no escapes");
        assert.ok(out.includes(b.link));
      }
    }
  }
  // A name the font cannot draw is printed as it is.
  assert.ok(renderTerm(brand({ name: "测试" }), 80, false).includes("测试"));
  // The plain card names the colors and has no logo.
  const plain = renderTerm(brand(), 80, false);
  assert.ok(plain.includes("#FF6B35") && !plain.includes("██ #"));
});

test("term: names wrap by word into at most three lines of block letters", () => {
  assert.deepEqual(nameLines("Orbit Labs", 76), ["ORBIT LABS"]);
  assert.deepEqual(nameLines("Orbit Labs", 36), ["ORBIT", "LABS"]);
  const long = nameLines("Supercalifragilistic expialidocious brand kit", 36);
  assert.ok(long.length <= 3);
  assert.equal(long[0], "SUPERC");
  assert.deepEqual(nameLines("✦✦✦", 76), []);
});

test("term: colors for terminal clients, plain text for scripts and agents, the query decides", () => {
  assert.equal(termColor("curl/8.5.0", null), true);
  assert.equal(termColor("Wget/1.21", null), true);
  assert.equal(termColor("HTTPie/3.2", null), true);
  assert.equal(termColor("Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100", null), true);
  assert.equal(termColor("python-requests/2.31", null), false);
  assert.equal(termColor("Claude-User", null), false);
  assert.equal(termColor(null, null), false);
  assert.equal(termColor("curl/8.5.0", "0"), false);
  assert.equal(termColor("node", "1"), true);
});

test("term: the edge keeps one copy per color and width, never the browser page", async () => {
  const h = (o: Record<string, string>) => new Headers(o);
  const u = (p: string) => new URL(`https://lumeo.technology${p}`);
  assert.equal(termKey(u("/t/Orbit?w=120"), h({ "user-agent": "curl/8" })), "https://lumeo.technology/t/orbit?color=1&w=120");
  assert.equal(termKey(u("/t/orbit?w=99&x=1"), h({ "user-agent": "bot" })), "https://lumeo.technology/t/orbit?color=0&w=80");
  assert.equal(termKey(u("/t/orbit"), h({ accept: "text/html,application/xhtml+xml" })), null);
  assert.equal(termKey(u("/t/orbit"), h({ rsc: "1" })), null);
  assert.equal(termKey(u("/t/a/b"), h({})), null);

  const kept = new Map<string, Response>(), wait: Promise<unknown>[] = [];
  const cache = { match: async (k: string) => kept.get(k)?.clone(), put: async (k: string, r: Response) => { kept.set(k, r); } };
  let runs = 0;
  const get = async (path: string, headers: Record<string, string>) => {
    const r = await withEdgeCache(new Request(`https://lumeo.technology${path}`, { headers }), { waitUntil: (p) => { wait.push(p); } }, cache, "b1", async () => new Response(`run ${++runs}`));
    await Promise.all(wait);
    return r.text();
  };
  assert.equal(await get("/t/orbit", { "user-agent": "curl/8" }), "run 1");
  assert.equal(await get("/t/orbit", { "user-agent": "curl/8.1" }), "run 1");
  assert.equal(await get("/t/orbit?w=40", { "user-agent": "curl/8" }), "run 2");
  assert.equal(await get("/t/orbit", { "user-agent": "agent" }), "run 3");
  assert.equal(await get("/t/orbit", { accept: "text/html" }), "run 4");
  assert.equal(await get("/t/orbit", { accept: "text/html" }), "run 5");
});

test("term: the browser reads the same escapes back as styled runs", () => {
  const out = renderTerm(brand({ logo: (() => { const i = blank(4, 4); paint(i, 1, 1, [255, 0, 0]); return i; })() }), 80, true);
  for (const line of out.split("\n")) assert.equal(ansiSpans(line).map((s) => s.text).join(""), line.replace(/\x1b\[[0-9;]*m/g, ""));
  const [a, b] = ansiSpans("\x1b[48;2;1;2;3m\x1b[38;2;4;5;6m▀\x1b[49m▄\x1b[0m");
  assert.deepEqual([a.fg, a.bg, b.fg, b.bg], ["rgb(4,5,6)", "rgb(1,2,3)", "rgb(4,5,6)", null]);
});

test("term: SVG logos keep their shape, paths, strokes and gradients", () => {
  const half = rasterSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><path d="M0 0H10V10H0Z" fill="red"/></svg>`, 20)!;
  assert.deepEqual([half.w, half.h], [20, 10]);
  assert.deepEqual(px(half, 2, 5), [255, 0, 0, 255]);
  assert.equal(px(half, 15, 5)[3], 0);
  // Relative commands, an arc and a CSS class.
  const ring = rasterSvg(`<svg viewBox="0 0 10 10"><style>.k{fill:#00f}</style><path class="k" fill-rule="evenodd" d="M5 0a5 5 0 1 1 0 10a5 5 0 1 1 0-10zm0 3a2 2 0 1 0 0 4a2 2 0 1 0 0-4z"/></svg>`, 40)!;
  assert.deepEqual(px(ring, 20, 4), [0, 0, 255, 255]);
  assert.equal(px(ring, 20, 20)[3], 0, "the hole stays open");
  assert.equal(px(ring, 1, 1)[3], 0, "the corner is outside");
  // A round-capped gradient stroke (Lumeo's own mark is drawn this way), and a CSS variable with a fallback.
  const ray = rasterSvg(`<svg viewBox="0 0 100 20"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="0"><stop offset="0" stop-color="#FF0000"/><stop offset="1" stop-color="#0000FF"/></linearGradient></defs><line x1="10" y1="10" x2="90" y2="10" stroke="url(#g)" stroke-width="8" stroke-linecap="round"/><rect width="4" height="4" fill="var(--mark, #00FF00)"/></svg>`, 100)!;
  const [l, r] = [px(ray, 12, 10), px(ray, 88, 10)];
  assert.ok(l[0] > 200 && l[2] < 60 && l[3] === 255, String(l));
  assert.ok(r[2] > 200 && r[0] < 60, String(r));
  assert.equal(px(ray, 50, 2)[3], 0);
  assert.deepEqual(px(ray, 1, 1), [0, 255, 0, 255]);
  // Nothing drawable, or not an SVG at all.
  assert.equal(rasterSvg(`<svg style="display:none" viewBox="0 0 2 2"><rect width="2" height="2"/></svg>`, 10), null);
  assert.equal(rasterSvg("<html></html>", 10), null);
});

/** A PNG from rows of RGBA pixels, each row with the given filter. */
async function png(w: number, h: number, rgba: number[], filter = 0): Promise<Uint8Array> {
  const raw: number[] = [];
  for (let y = 0; y < h; y++) {
    raw.push(filter);
    for (let x = 0; x < w * 4; x++) {
      const v = rgba[y * w * 4 + x], left = x >= 4 ? rgba[y * w * 4 + x - 4] : 0;
      raw.push(filter === 1 ? (v - left) & 255 : v);
    }
  }
  const z = new Uint8Array(await new Response(new Blob([new Uint8Array(raw)]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const chunk = (kind: string, data: Uint8Array) => { const c = new Uint8Array(12 + data.length), dv = new DataView(c.buffer); dv.setUint32(0, data.length); c.set([...kind].map((ch) => ch.charCodeAt(0)), 4); c.set(data, 8); return c; };
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h); ihdr.set([8, 6, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", z), chunk("IEND", new Uint8Array())];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((o, p) => (out.set(p, o), o + p.length), 0);
  return out;
}

test("term: PNG logos are unpacked, unfiltered and sampled down", async () => {
  // 4 x 2: left half red, right half see-through; the second row is the same.
  const px4 = [255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const filter of [0, 1]) {
    const same = (await decodePng(await png(4, 2, [...px4, ...px4], filter), 4))!;
    assert.deepEqual([same.w, same.h], [4, 2]);
    assert.deepEqual(px(same, 0, 1), [255, 0, 0, 255]);
    assert.equal(px(same, 3, 0)[3], 0);
  }
  const small = (await decodePng(await png(4, 2, [...px4, ...px4]), 2))!;
  assert.deepEqual([small.w, small.h], [2, 1]);
  assert.deepEqual(px(small, 0, 0), [255, 0, 0, 255]);
  // A favicon is scaled up in whole pixels.
  const big = (await decodePng(await png(4, 2, [...px4, ...px4]), 12))!;
  assert.deepEqual([big.w, big.h], [12, 6]);
  assert.equal(await logoImage("data:image/jpeg;base64,/9j/4AAQ", 20), null, "JPEG gets the letter tile");
  assert.equal(await decodePng(new Uint8Array([1, 2, 3]), 10), null);
});
