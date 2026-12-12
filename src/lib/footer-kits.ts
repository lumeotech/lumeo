/** The kits the site footer can wear. Its swatches are radio buttons and the rest is this CSS, so it needs no JavaScript. */
import { blend, contrast, hexToRgb } from "./color.ts";
import { STARTER_KITS } from "./starter-kits.ts";

/** Colors: ground, accent, ink, extra. Lumeo's own paper first. */
export const FOOTER_KITS: { id: string; name: string; colors: string[] }[] = [
  { id: "lumeo", name: "Lumeo", colors: ["#F4F1EA", "#FF6B35", "#0B0A0A", "#7B3FE4"] },
  ...["midnight", "neon", "forest", "sunset"].map((id) => STARTER_KITS.find((k) => k.id === id)!).map(({ id, name, colors }) => ({ id, name, colors })),
];

/** Text contrast is at least this anywhere in the footer, by the engine's own measure: on the ground, on each glow at full strength, and on both at once. */
export function footerContrast([ground, accent, ink, extra]: string[], glow: number) {
  const [g, a, e, t] = [ground, accent, extra, ink].map(hexToRgb), low = blend(e, g, glow);
  return Math.min(...[g, blend(a, g, glow), low, blend(a, low, glow)].map((c) => contrast(t, c)));
}

/** The strongest glow, up to half, that keeps text at 7:1 or better. */
export function footerGlow(colors: string[]) {
  let pct = 50;
  while (pct > 0 && footerContrast(colors, pct / 100) < 7) pct -= 1;
  return pct / 100;
}

const NAMES = ["ground", "accent", "ink", "extra"];
const vars = (colors: string[]) => [...NAMES.map((n, i) => `--kit-${n}:${colors[i]}`), `--kit-glow:${Math.round(footerGlow(colors) * 100)}%`].join(";");
const glow = (c: string) => `color-mix(in srgb,var(--kit-${c}) var(--kit-glow),transparent),transparent`;

/** The footer's colors replace the site's inside it, so shared parts such as the contract address follow the kit too. */
export const footerCss = () => [
  // Registered as colors, so a change of kit can fade.
  ...NAMES.map((n, i) => `@property --kit-${n}{syntax:"<color>";inherits:true;initial-value:${FOOTER_KITS[0].colors[i]}}`),
  `.kit-footer{${vars(FOOTER_KITS[0].colors)};--foreground:var(--kit-ink);--background:var(--kit-ground);--card:transparent;--secondary:transparent;--secondary-foreground:var(--kit-ink);--ring:var(--kit-ink);color:var(--kit-ink);`,
  `background:radial-gradient(46% 95% at 100% 0%,${glow("accent")}),radial-gradient(40% 80% at 78% 112%,${glow("extra")}),var(--kit-ground)}`,
  `@media (prefers-reduced-motion:no-preference){.kit-footer{transition:${NAMES.map((n) => `--kit-${n} .5s`).join()}}}`,
  ".kit-footer [data-kit]{display:none}",
  ...FOOTER_KITS.map((k) => `.kit-footer:has([value="${k.id}"]:checked){${vars(k.colors)}}.kit-footer:has([value="${k.id}"]:checked) [data-kit="${k.id}"]{display:inline}`),
].join("");
