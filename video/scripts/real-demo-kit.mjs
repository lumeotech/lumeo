// The made-up brand kit the "real feature" films record with: Kestrow. One idea for the mark: a K drawn as an upright
// bar and a chevron pointing forward. Coral on a deep ink ground, with cream text and a mint extra. Not a real project.
export const KESTROW = { ground: "#14112B", accent: "#FF6A3D", text: "#F7F2EA", extra: "#5BD6C0" };
export const KESTROW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect x="34" y="28" width="38" height="144" rx="8" fill="${KESTROW.accent}"/><path d="M160 28 L98 100 L160 172" fill="none" stroke="${KESTROW.accent}" stroke-width="38" stroke-linejoin="miter" stroke-linecap="butt"/></svg>`;
export const KESTROW_LOGO = `data:image/svg+xml;base64,${Buffer.from(KESTROW_SVG).toString("base64")}`;
export const DEMO_KIT = {
  id: "kit_kestrow", name: "Kestrow", colors: [KESTROW.ground, KESTROW.accent, KESTROW.text, KESTROW.extra], useExtra: true,
  logo: { src: KESTROW_LOGO, aspect: 1, name: "kestrow.svg" }, display: "display", body: "text",
};
/** The studio's storage (lumeo.kits.v2) with Kestrow as the only own kit, and active. */
export const DEMO_STORE = JSON.stringify({ kits: [DEMO_KIT], activeId: DEMO_KIT.id, doc: { text: "", formatId: "post-16x9", style: "glow" } });
