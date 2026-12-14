import { parseShader } from "./shader-scene.ts";

const query = (scene: string, colors: string[]) => `s=${scene.replace("shader:", "")}&c=${colors.map((c) => c.slice(1)).join("-")}`;
/** The address of a kit's moving scene on lumeo.technology/scene (scene-embed.ts reads it). */
export const scenePath = (scene: string, colors: string[]) => `/scene?${query(scene, colors)}`;

/** The page where a brand's community puts the scene around their own pictures, and takes its wallpapers. */
export const wearPath = (scene: string, colors: string[], name: string) => `/wear?${query(scene, colors)}&n=${encodeURIComponent(name)}`;

/** The scene, colors and name in such an address, or null when it is not complete. */
export function readScene(search: string): { scene: string; colors: string[]; name: string } | null {
  const q = new URLSearchParams(search), scene = `shader:${q.get("s")}`, colors = (q.get("c") ?? "").split("-");
  if (!parseShader(scene) || colors.length < 2 || colors.length > 4 || !colors.every((c) => /^[0-9a-f]{6}$/i.test(c))) return null;
  return { scene, colors: colors.map((c) => `#${c.toUpperCase()}`), name: (q.get("n") ?? "").replace(/\s+/g, " ").trim().slice(0, 40) };
}

export const sceneUrl = (scene: string, colors: string[], site = typeof location === "undefined" ? "https://lumeo.technology" : location.origin) => `${site}${scenePath(scene, colors)}`;

/** The code a team pastes into its own website: the scene behind one section, out of the way of clicks and screen readers. */
export const sceneEmbed = (scene: string, colors: string[], site?: string) => `<div style="position:relative;isolation:isolate">
  <iframe src="${sceneUrl(scene, colors, site).replace(/&/g, "&amp;")}" title="" aria-hidden="true" tabindex="-1" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;border:0;z-index:-1;pointer-events:none"></iframe>
  <!-- your section here -->
</div>`;
