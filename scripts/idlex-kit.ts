// Builds the Idlex brand kit with Lumeo's own "kit from a link" (src/server/link-kit.ts) on idlex.network, picks the
// colors the same way the review panel does (healthiestColors), and saves it as a Lumeo kit file
// (brand/x/idlex-collab/kit/idlex.lumeo-kit.json, importable in /studio and /design) with the mark as an SVG.
// Usage: node --experimental-strip-types scripts/idlex-kit.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { healthiestColors } from "../src/lib/kit-library.ts";
import { kitFile } from "../src/lib/studio-store.ts";
import { readLink } from "../src/server/link-kit.ts";

const OUT = "brand/x/idlex-collab/kit";
mkdirSync(OUT, { recursive: true });
const link = await readLink("idlex.network");

// The link reader finds a 128 px PNG tile and an SVG that is a GPU vendor's mark from the site's hardware strip, not
// Idlex's. So the logo is the site's own mark drawn as a vector: four capsule petals at 45° steps and a core, filled
// with the gradient the site uses on light surfaces (base #cfe646 → #76c629, mint, warm and lime glows).
function capsule(deg: number) {
  const r = 11, rad = (deg * Math.PI) / 180;
  const rot = (x: number, y: number) => [50 + (x - 50) * Math.cos(rad) - (y - 50) * Math.sin(rad), 50 + (x - 50) * Math.sin(rad) + (y - 50) * Math.cos(rad)];
  const [ax, ay] = rot(50, 12), [bx, by] = rot(50, 20);
  const len = Math.hypot(bx - ax, by - ay), nx = (-(by - ay) / len) * r, ny = ((bx - ax) / len) * r;
  const f = (n: number) => n.toFixed(3);
  return `M${f(ax + nx)} ${f(ay + ny)}L${f(bx + nx)} ${f(by + ny)}A${r} ${r} 0 0 0 ${f(bx - nx)} ${f(by - ny)}L${f(ax - nx)} ${f(ay - ny)}A${r} ${r} 0 0 0 ${f(ax + nx)} ${f(ay + ny)}Z`;
}
const MARK = [45, 135, 225, 315].map(capsule).join("") + "M61 50A11 11 0 1 1 39 50A11 11 0 1 1 61 50Z";
const glow = (id: string, cx: number, cy: number, r: number, c: string) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
const markSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512"><defs><linearGradient id="b" gradientUnits="userSpaceOnUse" x1="8" y1="8" x2="92" y2="92"><stop offset="0" stop-color="#cfe646"/><stop offset="1" stop-color="#76c629"/></linearGradient>${glow("m", 92, 10, 50, "#b2e65a")}${glow("w", 6, 94, 40, "#5aad2a")}${glow("l", 50, 104, 48, "#88d034")}</defs>${["b", "m", "w", "l"].map((g) => `<path d="${MARK}" fill="url(#${g})"/>`).join("")}</svg>\n`;
const inkSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512"><path d="${MARK}" fill="#0c0e0d"/></svg>\n`;
writeFileSync(`${OUT}/idlex-mark.svg`, markSvg);
writeFileSync(`${OUT}/idlex-mark-ink.svg`, inkSvg);

const logo = { src: `data:image/svg+xml;base64,${Buffer.from(markSvg).toString("base64")}`, aspect: 1, name: "idlex-mark.svg" };
const best = healthiestColors(link.proposal.colors, link.proposal.useExtra, 1);
const kit = { id: "idlex", name: "Idlex", colors: best.colors, useExtra: link.proposal.useExtra, logo, display: link.fonts?.display ?? "display", body: link.fonts?.text ?? "text" } as const;
writeFileSync(`${OUT}/idlex.lumeo-kit.json`, kitFile(kit) + "\n");

const read = {
  source: link.source, name: link.name, description: link.description, tone: link.tone,
  logosFound: link.logos.map((l) => l.label), fonts: link.fonts, notes: link.notes,
  colorsFound: link.colors.map((c) => ({ hex: c.hex, from: c.from, label: c.label })),
  proposal: link.proposal, kept: best.colors, health: { passed: best.health.passed, total: best.health.total, failures: best.health.failures },
};
writeFileSync(`${OUT}/from-link.json`, JSON.stringify(read, null, 2) + "\n");
console.log(JSON.stringify({ kept: best.colors, health: read.health, fonts: link.fonts, logos: read.logosFound }, null, 2));
