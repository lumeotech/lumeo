// Freezes real Robinhood Chain Hub pages for HubFilm2.tsx: each project's public record from production, its site read
// again with this repo's kit reader, and the kit finished from the logo's pixels, as the page does in the browser.
// Run from video/: node --experimental-strip-types scripts/hub-projects.mjs PONS HEY ...
//   -> ../brand/video/hub-film-v2/projects.json
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { draftLogos, exampleLine } from "../../src/lib/chain-hub.ts";
import { healthiestColors } from "../../src/lib/kit-library.ts";
import { proposeKit } from "../../src/lib/link-kit.ts";
import { dominantColors, plateOf } from "../../src/lib/palette-extract.ts";
import { readLink } from "../../src/server/link-kit.ts";

const sharp = createRequire(new URL("../../package.json", import.meta.url))("sharp"); // the site has it, the video does not
const API = "https://lumeo.technology/api/chain-hub", want = process.argv.slice(2);
const get = async (u) => { for (let i = 0; ; i++) { const r = await fetch(u, { signal: AbortSignal.timeout(20_000) }); if (r.ok) return r.json(); if (i === 2) throw new Error(`${u}: ${r.status}`); } };
const { projects } = await get(API);
const out = [];
for (const symbol of want) {
  const row = projects.find((p) => p.symbol === symbol);
  if (!row) { console.log(symbol, "is not listed"); continue; }
  const { project: p } = await get(`${API}/${row.token}`);
  const k = await readLink(p.links.website);
  const pixels = [];
  let first = null;
  for (const l of draftLogos(k.logos).slice(0, 2)) {
    try {
      const bytes = Buffer.from(l.src.split(",")[1], "base64"), aspect = l.aspect ?? await sharp(bytes).metadata().then((m) => m.width / m.height), h = Math.max(1, Math.round(96 / aspect));
      const px = new Uint8ClampedArray(await sharp(bytes, { density: 200 }).resize(96, h, { fit: "fill" }).ensureAlpha().raw().toBuffer());
      first ??= { src: l.src, aspect, plate: plateOf(px, 96, h) };
      pixels.push(...dominantColors(px).map((d) => ({ hex: d.hex, from: "pixels", label: `${l.label}, pixels`, weight: Math.round(d.share * 40), hint: null })));
    } catch (e) { console.log(symbol, l.label, e.message); }
  }
  if (!first) { console.log(symbol, "has no logo"); continue; }
  const found = [...k.colors, ...pixels], prop = proposeKit(found);
  if (!found.some((f) => f.hex === prop.colors[1])) prop.colors[1] = prop.colors[2];
  const { colors } = healthiestColors(prop.colors, prop.useExtra, first.aspect);
  const src = /svg/.test(first.src.slice(0, 20)) ? `data:image/svg+xml;base64,${Buffer.from(Buffer.from(first.src.split(",")[1], "base64").toString().replace(/currentColor/gi, colors[2])).toString("base64")}` : first.src;
  out.push({
    token: p.token, name: p.name, symbol: p.symbol, site: new URL(p.links.website).hostname.replace(/^www\./, ""), line: exampleLine({ name: p.name, draft: { ok: true, ...k } }).text, market: p.market,
    colors: colors.slice(0, prop.useExtra ? 4 : 3).map((hex) => ({ hex: hex.toUpperCase(), from: found.find((f) => f.hex === hex)?.label ?? null })), fonts: k.fonts, plate: first.plate, logo: { src, aspect: first.aspect }, claimed: !!p.claim,
  });
  console.log(symbol, colors.join(" "), "|", out.at(-1).line, "| plate", first.plate, "|", p.claim ? "claimed" : "unclaimed");
}
mkdirSync(new URL("../../brand/video/hub-film-v2/", import.meta.url), { recursive: true });
writeFileSync(new URL("../../brand/video/hub-film-v2/projects.json", import.meta.url), JSON.stringify({ readAt: new Date().toISOString(), listed: projects.length, claimed: projects.filter((p) => p.claimed).length, projects: out }, null, 1));
