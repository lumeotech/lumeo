/** The address of a kit's moving scene on lumeo.technology/scene (scene-embed.ts reads it). */
export const scenePath = (scene: string, colors: string[]) => `/scene?s=${scene.replace("shader:", "")}&c=${colors.map((c) => c.slice(1)).join("-")}`;
export const sceneUrl = (scene: string, colors: string[], site = typeof location === "undefined" ? "https://lumeo.technology" : location.origin) => `${site}${scenePath(scene, colors)}`;

/** The code a team pastes into its own website: the scene behind one section, out of the way of clicks and screen readers. */
export const sceneEmbed = (scene: string, colors: string[], site?: string) => `<div style="position:relative;isolation:isolate">
  <iframe src="${sceneUrl(scene, colors, site).replace(/&/g, "&amp;")}" title="" aria-hidden="true" tabindex="-1" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;border:0;z-index:-1;pointer-events:none"></iframe>
  <!-- your section here -->
</div>`;
