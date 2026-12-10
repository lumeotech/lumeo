/**
 * "Verified by Lumeo" (update 23): a small badge a project puts on its own website, linking to the proof page /p/<tx>
 * of a visual it posted, so a visitor can check the figure on the visual against the chain. The badge says nothing
 * about a token or an amount: the proof page does, read from the chain.
 *
 * Three snippets: HTML with the badge drawn inline (no script, nothing loads from Lumeo, so no visitor is tracked),
 * an <img> link for places that strip inline SVG, and Markdown for READMEs. The image files in public/badge/ are this
 * module's output (a test keeps them equal).
 */
import { isTxHash } from "./agent.ts";
import { proofUrl, SITE } from "./proof.ts";

export type BadgeTheme = "dark" | "light";
export const BADGE_W = 200;
export const BADGE_H = 44;
export const BADGE_ALT = "Verified by Lumeo. Check it on the chain";
export const badgePath = (theme: BadgeTheme) => `/badge/verified-${theme}.svg`;

export const BADGE_COLORS: Record<BadgeTheme, { fill: string; line: string; text: string; muted: string }> = {
  dark: { fill: "#0B0A0A", line: "#2E2A28", text: "#F4F1EA", muted: "#A8A29E" },
  light: { fill: "#FFFFFF", line: "#E2DDD5", text: "#0B0A0A", muted: "#6B6560" },
};
export const BADGE_FONT = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
// Lumeo's mark (public/lumeo-icon.svg): twelve rays in the sunset gradient.
export const LUMEO_RAYS = [
  [684, 512, 881.8, 512], [660.96, 598, 832.26, 696.9], [598, 660.96, 696.9, 832.26], [512, 684, 512, 881.8],
  [426, 660.96, 327.1, 832.26], [363.04, 598, 191.74, 696.9], [340, 512, 142.2, 512], [363.04, 426, 191.74, 327.1],
  [426, 363.04, 327.1, 191.74], [512, 340, 512, 142.2], [598, 363.04, 696.9, 191.74], [660.96, 426, 832.26, 327.1],
];

/** The badge as a standalone SVG (its gradient id is namespaced, so it can sit inline in any page). */
export function badgeSvg(theme: BadgeTheme, sub = "Check it on the chain"): string {
  const c = BADGE_COLORS[theme];
  const rays = LUMEO_RAYS.map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${BADGE_W}" height="${BADGE_H}" viewBox="0 0 ${BADGE_W} ${BADGE_H}" role="img" aria-label="${BADGE_ALT}">`
    + `<defs><linearGradient id="lumeo-badge-sunset" gradientUnits="userSpaceOnUse" x1="103.5" y1="0" x2="920.5" y2="0">`
    + `<stop offset="0" stop-color="#FFB627"/><stop offset="0.34" stop-color="#FF6B35"/><stop offset="0.68" stop-color="#E0348C"/><stop offset="1" stop-color="#7B3FE4"/></linearGradient></defs>`
    + `<rect x="0.5" y="0.5" width="${BADGE_W - 1}" height="${BADGE_H - 1}" rx="10" fill="${c.fill}" stroke="${c.line}"/>`
    + `<svg x="9" y="8" width="28" height="28" viewBox="0 0 1024 1024"><g stroke="url(#lumeo-badge-sunset)" stroke-width="73.1" stroke-linecap="round">${rays}</g></svg>`
    + `<text x="45" y="20" font-family="${BADGE_FONT}" font-size="14" font-weight="700" fill="${c.text}">Verified by Lumeo</text>`
    + `<text x="45" y="35" font-family="${BADGE_FONT}" font-size="11" fill="${c.muted}">${sub}</text>`
    + `</svg>`;
}

export const linkTo = (href: string, title: string, inner: string) =>
  `<a href="${href}" target="_blank" rel="noopener" title="${title}" style="display:inline-block;line-height:0;text-decoration:none">${inner}</a>`;
const link = (tx: string, inner: string) => linkTo(proofUrl(tx), BADGE_ALT, inner);

/** A Hub's badge (update 27): the same mark, linking to the project's official brand page /b/<slug>. */
export const HUB_BADGE_SUB = "Official brand page";
export function hubBadgeHtml(hubUrl: string, theme: BadgeTheme): string {
  return linkTo(hubUrl, `Verified by Lumeo. ${HUB_BADGE_SUB}`, badgeSvg(theme, HUB_BADGE_SUB));
}

/** HTML with the badge drawn inline. Null for anything but a transaction hash. */
export function badgeHtml(tx: string, theme: BadgeTheme): string | null {
  return isTxHash(tx) ? link(tx, badgeSvg(theme)) : null;
}

/** HTML with the badge as an image served by Lumeo, for editors that strip inline SVG. */
export function badgeImg(tx: string, theme: BadgeTheme): string | null {
  return isTxHash(tx) ? link(tx, `<img src="${SITE}${badgePath(theme)}" alt="${BADGE_ALT}" width="${BADGE_W}" height="${BADGE_H}" style="border:0">`) : null;
}

/** Markdown (READMEs, docs sites). */
export function badgeMarkdown(tx: string, theme: BadgeTheme): string | null {
  return isTxHash(tx) ? `[![${BADGE_ALT}](${SITE}${badgePath(theme)})](${proofUrl(tx)})` : null;
}
