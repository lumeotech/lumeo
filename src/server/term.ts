import "server-only";
import { LUMEO_RAYS } from "@/lib/badge";
import { draftLogos, isToken, isTokenizedAsset, listColors, projectPath, type ChainProject } from "@/lib/chain-hub";
import { hubPath, SLUG } from "@/lib/hub";
import { SAMPLE_KIT } from "@/lib/kit";
import { SITE } from "@/lib/proof";
import { chainStore } from "@/server/chain-hub/store";
import { hubDb } from "@/server/hub/store";

/** What /t/<slug> prints, before the logo is drawn for a width. */
export type TermSource = { name: string; tagline: string; colors: string[]; logoSrc: string | null; link: string; linkLabel: string };
export type TermFind = { brand: TermSource } | { many: { token: string; name: string }[] } | null;

// Lumeo's own mark, the same twelve rays as public/lumeo-icon.svg.
const LUMEO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="103.5" y1="0" x2="920.5" y2="0"><stop offset="0" stop-color="#FFB627"/><stop offset="0.34" stop-color="#FF6B35"/><stop offset="0.68" stop-color="#E0348C"/><stop offset="1" stop-color="#7B3FE4"/></linearGradient></defs><g stroke="url(#g)" stroke-width="73.1" stroke-linecap="round">${LUMEO_RAYS.map(([a, b, c, d]) => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}"/>`).join("")}</g></svg>`;
const LUMEO: TermSource = {
  name: "Lumeo", tagline: "One brand, every visual.",
  colors: [...SAMPLE_KIT.colors.map((c) => c.value), "#7B3FE4"], logoSrc: `data:image/svg+xml;base64,${btoa(LUMEO_SVG)}`,
  link: SITE, linkLabel: "Make yours at",
};

const visible = <T extends ChainProject>(p: T | null | undefined): p is T => !!p && p.status !== "removed" && !isTokenizedAsset(p.name, p.links);

function fromChain(p: ChainProject): TermSource {
  return {
    name: p.team?.name ?? p.name, tagline: p.team?.tagline ?? "",
    colors: listColors(p.team?.kit ?? null, p.draft?.ok ? p.draft.colors : null).filter(Boolean),
    logoSrc: p.team?.kit.logo.src || (p.draft?.ok ? draftLogos(p.draft.logos)[0]?.src : undefined) || null,
    link: `${SITE}${projectPath(p.token)}`,
    // An unclaimed page is Lumeo's draft from public data, and says so, as the page itself does.
    linkLabel: p.claim ? "Brand page" : "Unclaimed page, drafted by Lumeo:",
  };
}

/**
 * The brand at /t/<slug>, read with the helpers the pages already use: an official Hub by its slug, `lumeo`, a Robinhood
 * Chain Hub page by its token address, or by its symbol when only one page (or only one claimed page) carries it.
 * Nothing market-related is read out.
 */
export async function findTermBrand(slug: string): Promise<TermFind> {
  const s = slug.toLowerCase();
  if (SLUG.test(s)) {
    const hub = await hubDb()?.bySlug(s).catch(() => null);
    if (hub) return { brand: { name: hub.name, tagline: hub.tagline, colors: hub.kit.colors.slice(0, hub.kit.useExtra ? 4 : 3), logoSrc: hub.kit.logo.src || null, link: `${SITE}${hubPath(s)}`, linkLabel: "Official brand page" } };
  }
  if (s === "lumeo") return { brand: LUMEO };
  const store = chainStore();
  if (!store) return null;
  if (s.startsWith("0x")) {
    if (!isToken(s)) return null;
    const p = await store.project(s).catch(() => null);
    return visible(p) ? { brand: fromChain(p) } : null;
  }
  if (!/^[a-z0-9]{2,16}$/.test(s)) return null;
  const tokens = await store.tokensOfSymbol(s.toUpperCase()).catch(() => [] as string[]);
  const pages = (await Promise.all(tokens.map((t) => store.project(t).catch(() => null)))).filter(visible);
  const claimed = pages.filter((p) => p.claim);
  const one = pages.length === 1 ? pages[0] : claimed.length === 1 ? claimed[0] : null;
  if (one) return { brand: fromChain(one) };
  return pages.length ? { many: pages.map((p) => ({ token: p.token, name: p.team?.name ?? p.name })).sort((a, b) => a.token.localeCompare(b.token)) } : null;
}
