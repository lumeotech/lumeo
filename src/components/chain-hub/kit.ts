import { prepare, tinted, type Logo } from "@/components/LinkKitReview";
import { draftLogos, type ChainProject, type ListItem } from "@/lib/chain-hub";
import type { HubKit } from "@/lib/hub";
import { healthiestColors } from "@/lib/kit-library";
import { proposeKit, svgAspect, type FoundColor } from "@/lib/link-kit";

/** The kit a page shows: the team's, as locked; else the draft, finished here from what the reader found (as the Studio's review does). */
export type ShownKit = { kit: HubKit; found: FoundColor[] | null; plate: string | null };

const NO_LOGO: Logo = { src: "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==", label: "", aspect: 1, pixels: [], plate: null, own: false };

function finish(name: string, found: FoundColor[], logo: Logo, source: string, faces: Pick<HubKit, "display" | "body">): ShownKit {
  const prop = proposeKit(found);
  // No color anywhere but black, white and grays: the kit stays so, rather than taking the Studio's stand-in accent.
  if (!found.some((f) => f.hex === prop.colors[1])) prop.colors[1] = prop.colors[2];
  const colors = healthiestColors(prop.colors, prop.useExtra, logo.aspect).colors.map((c) => c.toUpperCase());
  return {
    found, plate: logo.plate,
    kit: { name, colors, useExtra: prop.useExtra, ...faces, logo: { src: tinted(logo.src, colors[2]), aspect: logo.aspect, name: `${source} ${logo.label}`.toLowerCase() } },
  };
}

/** The kit of a project's page, or null when no logo could be read. */
export async function pageKit(p: ChainProject): Promise<ShownKit | null> {
  if (p.team) return { kit: p.team.kit, found: null, plate: (await prepare({ ...p.team.kit.logo, label: "" }))?.plate ?? null };
  if (!p.draft?.ok) return null;
  const logos = (await Promise.all(draftLogos(p.draft.logos).map(prepare))).filter((l) => !!l);
  if (!logos.length) return null;
  return finish(p.draft.name || p.name, [...p.draft.colors, ...logos.slice(0, 2).flatMap((l) => l.pixels)], logos[0], p.draft.source, { display: p.draft.fonts?.display ?? "display", body: p.draft.fonts?.text ?? "text" });
}

/** A directory tile's kit, from the few colors in the list: drawn at once, then again when the logo is in. */
export function tileKit(p: ListItem, logo: Logo = NO_LOGO): ShownKit {
  const faces = { display: p.face ?? "display", body: "text" } as const;
  if (p.claimed && p.colors.length) return { found: null, plate: logo.plate, kit: { name: p.name, colors: p.colors.map((c) => c || "#7B3FE4"), useExtra: p.colors.length > 3, ...faces, logo: { src: logo.src, aspect: logo.aspect, name: "" } } };
  const roles = [["ground", 100], ["accent", 100], ["text", 100], ["accent", 50]] as const;
  const read = p.colors.flatMap((hex, i): FoundColor[] => (hex ? [{ hex, from: "css", label: "", weight: roles[i][1], hint: roles[i][0] }] : []));
  // No kit read: Lumeo's own neutral ground, never colors that could pass for the project's.
  return finish(p.name, [...(read.length ? read : [{ hex: "#191614", from: "css", label: "", weight: 1, hint: "ground" }, { hex: "#A8A29A", from: "css", label: "", weight: 1, hint: "text" }] satisfies FoundColor[]), ...logo.pixels], logo, "", faces);
}

const tiles = new Map<string, ShownKit | null>();
/** A tile kit finished earlier in this visit, so going back or switching views does not load its logo again. */
export const doneTile = (token: string) => tiles.get(token) ?? null;

export async function loadTile(p: ListItem): Promise<ShownKit | null> {
  const r = await fetch(`/api/chain-hub/${p.token}/logo`);
  if (!r.ok) return null;
  const blob = await r.blob(), svg = blob.type.startsWith("image/svg");
  const src = await new Promise<string>((ok, fail) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = () => fail(f.error); f.readAsDataURL(blob); });
  const logo = await prepare({ src, label: "logo", aspect: svg ? svgAspect(await blob.text()) : null });
  const kit = logo && tileKit(p, logo);
  tiles.set(p.token, kit);
  return kit;
}
