import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contrast } from "../src/lib/color.ts";
import { isUiIcon, leadFamily, parseColor, proposeKit, readColors, readFonts, readPage, readXProfile, toneHint, xHandleOf } from "../src/lib/link-kit.ts";
import { readLink } from "../src/server/link-kit.ts";
import { healthiestColors, kitHealth } from "../src/lib/kit-library.ts";
import { SAMPLE_KIT, type Kit } from "../src/lib/kit.ts";

const fx = (f: string) => readFileSync(new URL(`./fixtures/link-kit/${f}`, import.meta.url), "utf8");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(60).fill(1)]);

/** A fake web: path → body (and type). Every request is recorded. */
function web(pages: Record<string, [string | Uint8Array, string]>) {
  const asked: string[] = [];
  const f = (async (u: string) => {
    asked.push(u);
    const hit = pages[u];
    return hit ? new Response(hit[0] as BodyInit, { headers: { "content-type": hit[1] } }) : new Response("nope", { status: 404 });
  }) as unknown as typeof fetch;
  return { f, asked };
}
const resolve = async () => ["93.184.215.14"];

test("colors: hex, rgb, hsl, oklch and bare HSL channels read exactly; translucent and keywords skipped", () => {
  assert.equal(parseColor("#2563eb"), "#2563EB");
  assert.equal(parseColor("#fff"), "#FFFFFF");
  assert.equal(parseColor("rgb(124 45 18)"), "#7C2D12");
  assert.equal(parseColor("rgba(194, 65, 12, 1)"), "#C2410C");
  assert.equal(parseColor("hsl(0 0% 100%)"), "#FFFFFF");
  assert.equal(parseColor("222.2 84% 4.9%"), "#020817");
  assert.equal(parseColor("oklch(1 0 0)"), "#FFFFFF");
  assert.equal(parseColor("oklch(0.546 0.245 262.881)"), "#155DFC");
  assert.equal(parseColor("rgba(0,0,0,.05)"), null);
  assert.equal(parseColor("#00000080"), null);
  assert.equal(parseColor("transparent"), null);
  assert.equal(parseColor("var(--x)"), null);
});

test("fonts: the lead family of a stack, next/font names unwrapped, system faces skipped", () => {
  assert.equal(leadFamily("'__Inter_d65c78','__Inter_Fallback_d65c78',system-ui"), "Inter");
  assert.equal(leadFamily("'__Space_Grotesk_3a1b2c', sans-serif"), "Space Grotesk");
  assert.equal(leadFamily("-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"), null);
  assert.equal(leadFamily('"Lato", Helvetica'), "Lato");
});

test("a Next.js + Tailwind page: header SVG first, oklch variables, next/font faces, manifest icons", async () => {
  const { f, asked } = web({
    "https://northwind.example/": [fx("next-tailwind.html"), "text/html; charset=utf-8"],
    "https://northwind.example/_next/static/css/app.css": [fx("northwind-app.css"), "text/css"],
    "https://northwind.example/site.webmanifest": [fx("northwind.webmanifest"), "application/manifest+json"],
    "https://northwind.example/icon.svg": ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#2563EB"/></svg>', "image/svg+xml"],
    "https://northwind.example/apple-touch-icon.png": [PNG, "image/png"],
    "https://northwind.example/icon-512.png": [new Uint8Array([...PNG.slice(0, 8), ...new Array(80).fill(7)]), "application/octet-stream"],
  });
  const k = await readLink("northwind.example", { fetchImpl: f, resolve });
  assert.equal(k.kind, "site");
  assert.equal(k.name, "Northwind");
  assert.equal(k.source, "northwind.example");
  assert.equal(k.logos[0].label, "Header logo (SVG)");
  assert.ok(k.logos[0].src.startsWith("data:image/svg+xml;base64,"));
  assert.ok(Math.abs((k.logos[0].aspect ?? 0) - 140 / 32) < 1e-9);
  assert.ok(!k.logos.some((l) => l.aspect === 1 && /Header/.test(l.label)), "the 20px menu icon is not a logo");
  assert.ok(k.logos.some((l) => l.label === "App icon (manifest)" && l.src.startsWith("data:image/png")), "an icon sent as octet-stream is sniffed");
  assert.ok(!asked.some((u) => /mono\.png/.test(u)), "monochrome manifest icons are skipped");
  assert.ok(!asked.some((u) => /cdn\.northwind/.test(u)) || k.logos.length >= 4);
  const hex = k.colors.map((c) => c.hex);
  assert.ok(hex.includes("#2563EB") && k.colors.find((c) => c.hex === "#2563EB")!.from === "theme-color");
  assert.equal(k.colors.find((c) => c.hex === "#FFFFFF")?.hint, "ground");
  assert.ok(!hex.includes("#FAFAFA"), "dark-mode values do not lead");
  assert.equal(k.fonts?.body, "Inter");
  assert.equal(k.fonts?.headline, "Space Grotesk");
  assert.equal(k.fonts?.display, "display");
  assert.equal(k.fonts?.text, "text");
  const [ground, accent, text] = k.proposal.colors;
  assert.equal(ground, "#FFFFFF");
  assert.equal(accent, "#2563EB");
  assert.ok(contrast(text, ground) >= 4.5);
  assert.equal(k.proposal.colors[3], "#F97316", "the secondary color becomes the second accent");
  assert.ok(k.tone && /talks to the reader|team/.test(k.tone));
});

test("a WordPress page: custom-logo image, Google Fonts, body and button colors from the theme CSS", async () => {
  const { f } = web({
    "https://bloom.example/": [fx("wordpress.html"), "text/html"],
    "https://bloom.example/wp-content/themes/bloom/style.css?ver=6.4": [fx("bloom-style.css"), "text/css"],
    "https://bloom.example/wp-content/uploads/bloom-logo.png": [PNG, "image/png"],
    "https://bloom.example/wp-content/uploads/cropped-icon-180x180.png": [PNG, "image/png"],
  });
  const k = await readLink("https://bloom.example/", { fetchImpl: f, resolve });
  assert.equal(k.name, "Bloom Bakery");
  assert.equal(k.logos[0].label, "Logo image");
  assert.deepEqual(k.fonts?.families.slice(0, 2), ["Playfair Display", "Lato"]);
  assert.equal(k.fonts?.headline, "Playfair Display");
  assert.equal(k.fonts?.display, "display", "a serif headline maps to the expressive face");
  assert.equal(k.fonts?.text, "text");
  assert.deepEqual(k.proposal.colors.slice(0, 3), ["#FFF8F0", "#C2410C", "#2B2118"]);
  assert.match(k.description ?? "", /sourdough/);
  assert.match(k.tone ?? "", /upbeat/);
  assert.ok(k.notes.every((n) => !/No logo/.test(n)));
});

test("a shadcn page: HSL channel variables through hsl(var(--x)), font from a variable", () => {
  const html = fx("shadcn.html");
  const p = readPage(html, new URL("https://paperless.example/"));
  const colors = readColors(p, [p.inlineCss], null);
  const fonts = readFonts([p.inlineCss], p.googleFonts);
  assert.equal(p.name, "Paperless");
  assert.equal(p.logos[0].label, "Header logo");
  const prop = proposeKit(colors);
  assert.equal(prop.colors[0], "#FFFFFF");
  assert.equal(prop.colors[1], "#7C3AED");
  assert.equal(prop.colors[2], "#020817");
  assert.equal(fonts.body, "Geist");
  assert.equal(fonts.text, "text");
});

test("the proposed kit from a real page passes the six checks in every X format", async () => {
  const p = readPage(fx("wordpress.html"), new URL("https://bloom.example/"));
  const prop = proposeKit(readColors(p, [fx("bloom-style.css")], null));
  const kit: Kit = { ...SAMPLE_KIT, logo: { src: "x.png", aspect: 220 / 80 }, colors: prop.colors.slice(0, prop.useExtra ? 4 : 3).map((value, i) => ({ role: (["ground", "accent", "text", "extra"] as const)[i], value })) };
  const h = kitHealth(kit);
  assert.equal(h.passed, h.total, JSON.stringify(h.failures));
});

test("nothing stated: the proposal still reads (white ground, dark text) and the visitor is told", async () => {
  const { f } = web({ "https://plain.example/": ["<html><head><title>Plain</title></head><body><p>hi</p></body></html>", "text/html"] });
  const k = await readLink("plain.example", { fetchImpl: f, resolve });
  assert.ok(contrast(k.proposal.colors[2], k.proposal.colors[0]) >= 4.5);
  assert.ok(k.notes.some((n) => /No logo/.test(n)));
  assert.ok(k.notes.some((n) => /states no colors/.test(n)));
});

test("errors the visitor can act on", async () => {
  const { f } = web({ "https://shut.example/": ["", "text/html"] });
  await assert.rejects(readLink("", { fetchImpl: f, resolve }), /Paste your website/);
  await assert.rejects(readLink("lumeo", { fetchImpl: f, resolve }), /Add the domain/);
  await assert.rejects(readLink("@way_too_long_for_x_handles", { fetchImpl: f, resolve }), /1 to 15/);
  await assert.rejects(readLink("gone.example", { fetchImpl: f, resolve }), /error \(404\)/);
  await assert.rejects(readLink("http://192.168.1.1", { fetchImpl: f, resolve }), /private/);
});

test("X: handles in every usual form; a public profile gives name, bio, picture and header, and says what it cannot", async () => {
  assert.equal(xHandleOf("@northwind"), "northwind");
  assert.equal(xHandleOf("https://x.com/northwind"), "northwind");
  assert.equal(xHandleOf("twitter.com/North_Wind/"), "North_Wind");
  assert.equal(xHandleOf("x.com/home"), null);
  assert.equal(xHandleOf("northwind.example"), null);
  const prof = readXProfile(fx("x-profile.html"));
  assert.equal(prof?.name, "Northwind");
  assert.equal(prof?.avatar, "https://pbs.twimg.com/profile_images/1/abc_400x400.jpg");
  const jpg = new Uint8Array([0xff, 0xd8, ...new Array(60).fill(2)]);
  const { f, asked } = web({
    "https://x.com/northwind": [fx("x-profile.html"), "text/html"],
    "https://pbs.twimg.com/profile_images/1/abc_400x400.jpg": [jpg, "image/jpeg"],
    "https://pbs.twimg.com/profile_banners/1/1700000000": [jpg, "image/jpeg"],
  });
  const k = await readLink("@northwind", { fetchImpl: f, resolve });
  assert.equal(k.kind, "x");
  assert.equal(k.name, "Northwind");
  assert.deepEqual(k.logos.map((l) => l.label), ["Profile picture"], "the same bytes twice are kept once");
  assert.ok(k.notes.some((n) => /does not show exact brand colors or fonts/.test(n)));
  assert.ok(asked.every((u) => /^https:\/\/(x\.com|pbs\.twimg\.com)\//.test(u)), "the handle goes to X only");
  const closed = web({ "https://x.com/northwind": ["<html><body>Log in</body></html>", "text/html"] });
  const none = await readLink("@northwind", { fetchImpl: closed.f, resolve });
  assert.equal(none.logos.length, 0);
  assert.ok(none.notes.some((n) => /never signs in/.test(n)));
});

test("tone: a short hint, or nothing when there is too little text", () => {
  assert.equal(toneHint(["Hi"]), null);
  assert.match(toneHint(["Build faster with our API. You ship, we scale."]) ?? "", /short, direct lines.*technical/i);
});

test("a read kit too pale to pass gets a readable text color; one that passes keeps its colors as read", () => {
  const pale = healthiestColors(["#FFFFFF", "#F5F5F5", "#EEEEEE", "#FAFAFA"], false, 3);
  assert.deepEqual(pale.colors, ["#FFFFFF", "#F5F5F5", "#0B0A0A", "#FAFAFA"]);
  assert.equal(pale.health.passed, pale.health.total);
  const fine = healthiestColors(["#FFFFFF", "#2563EB", "#0B0A0A", "#F97316"], true, 3);
  assert.deepEqual(fine.colors, ["#FFFFFF", "#2563EB", "#0B0A0A", "#F97316"]);
});

test("interface states and utility palettes are not the brand; the logo's colors beat them, a named brand color beats the logo", () => {
  const css = `:root{--primary:#171717;--destructive:#E40014;--color-emerald-400:#00D294;--border:#E5E5E5}
    .bg-destructive\/10{background-color:#E40014}.text-emerald-400{color:#00D294}.text-emerald-400:hover{color:#00D294}`;
  const found = readColors({ themeColors: ["#0B0A0A"] }, [css], null);
  assert.ok(!found.some((c) => c.hex === "#E40014"), "destructive is skipped");
  const logo = [{ hex: "#FF6B35", from: "pixels" as const, label: "Header logo, pixels", weight: 16, hint: null }];
  assert.equal(proposeKit([...found, ...logo]).colors[1], "#FF6B35");
  const branded = readColors({ themeColors: [] }, [":root{--brand-primary:#533AFD}"], null);
  assert.equal(proposeKit([...branded, ...logo]).colors[1], "#533AFD");
});

test("button icons in a header are not its logo: the X mark, icon libraries, line icons", () => {
  const x = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17z"/></svg>';
  const lucide = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" class="lucide lucide-layout-grid"><rect width="7" height="7" x="3" y="3"></rect></svg>';
  const menu = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M4 12h16M4 17h16"></path></svg>';
  const styled = '<svg viewBox="0 0 32 32" class="size-4.5 fill-none stroke-current" stroke-width="2.1"><path d="M5 10 L7 5 L12 9 H20"></path></svg>';
  const own = '<svg viewBox="0 0 24 24"><path d="M3 20 L10 4 L14 12 L21 4" fill="none" stroke="#B6FF4D" stroke-width="2.4"/></svg>';
  const mark = '<svg viewBox="0 0 32 32" fill="currentColor"><path d="M17.4520 2.0080 L14.5480 2.0080 L14.5480 12.4946 L7.1329 5.0794"/></svg>';
  assert.deepEqual([x, lucide, menu, styled, own, mark].map(isUiIcon), [true, true, true, true, false, false]);
  const page = readPage(`<link rel="apple-touch-icon" href="/a.png"><header><a href="https://x.com/chump">${x}</a></header>`, new URL("https://chump.example/"));
  assert.equal(page.logos[0].label, "App icon", "the site's own icon comes first, not the X button");
});

test("a price going down, a favicon's tile and another theme's bar are not the brand", () => {
  const html = `<html data-p-theme="light"><head><meta name="theme-color" content="#0b0b0b" media="(prefers-color-scheme: dark)"><meta name="theme-color" content="#f5f5f7" media="(prefers-color-scheme: light)"><meta name="msapplication-TileColor" content="#da532c"></head></html>`;
  const page = readPage(html, new URL("https://pons.test"));
  assert.deepEqual(page.themeColors, ["#F5F5F7"]);
  const css = `:root{--bg:#0B0B0B;--p-accent:#00C805;--app-down:#FF5000;--ink:#FFFFFF} [data-p-theme=light]{--bg:#F5F5F7;--ink:#0C1500} body{background:var(--bg);color:var(--ink)} .row b{color:var(--app-down)} .a{color:#FF5000} .bg-red-500{background:#EF4444} .x{--color-red-500:#EF4444}`;
  const p = proposeKit(readColors(page, [css], null));
  assert.deepEqual(p.colors.slice(0, 3), ["#F5F5F7", "#00C805", "#0C1500"]);
  assert.equal(p.useExtra, false, "neither the down color nor Tailwind's red is a second accent");
  assert.equal(readPage(`<html class="h-full dark"></html>`, new URL("https://d.test")).theme, "dark");
  // The same orange named as the brand's own stays.
  assert.equal(proposeKit(readColors({ themeColors: [] }, [":root{--down:#FF5000;--brand:#FF5000}"], null)).colors[1], "#FF5000");
});
