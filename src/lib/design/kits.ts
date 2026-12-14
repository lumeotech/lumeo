import { SAMPLE_KIT, type ColorRole, type Kit } from "../kit.ts";
import { STARTER_KITS } from "../starter-kits.ts";
import { cleanKit, readStore, type StoredKit } from "../studio-store.ts";

/**
 * The kits the design editor can lock to: the person's own kits from the studio (same browser storage, so a kit set
 * up in the studio is the kit here), then the ready-made kits. The editor never edits a kit; it links to the studio.
 */

export const STUDIO_STORE_KEY = "lumeo.kits.v2";
const ROLES: ColorRole[] = ["ground", "accent", "text", "extra"];

export type KitChoice = { id: string; name: string; kit: Kit; own: boolean };

export function kitFromStored(k: Pick<StoredKit, "name" | "colors" | "useExtra" | "logo" | "display" | "body"> & { rules?: StoredKit["rules"]; scene?: string }): Kit {
  return {
    ...SAMPLE_KIT,
    rules: { ...SAMPLE_KIT.rules, ...(k.rules ? { own: k.rules } : {}) },
    name: k.name,
    logo: { src: k.logo.src, aspect: k.logo.aspect, ...(k.logo.ink ? { ink: k.logo.ink } : {}) },
    colors: k.colors.slice(0, k.useExtra ? 4 : 3).map((value, i) => ({ role: ROLES[i], value: value.toUpperCase() })),
    type: { display: k.display, text: k.body },
    ...(k.scene ? { scene: k.scene } : {}),
  };
}

const SAMPLE: StoredKit = {
  id: "kit_sample", name: "Lumeo sample", colors: [...SAMPLE_KIT.colors.map((c) => c.value), "#7B3FE4"], useExtra: false,
  logo: { ...SAMPLE_KIT.logo, name: "lumeo-icon.svg" }, display: "display", body: "text",
};

/** Own kits (from the studio's storage, or the sample) followed by the ready-made kits. */
export function kitChoices(raw: string | null): KitChoice[] {
  const store = readStore(raw, null, { kit: SAMPLE, doc: { text: "", formatId: "post-16x9", style: "glow" } });
  const own = store.kits.map((k) => ({ id: k.id, name: k.name, kit: kitFromStored(k), own: true }));
  const starters = STARTER_KITS.map((s) => ({ id: `starter_${s.id}`, name: s.name, own: false, kit: kitFromStored({ name: s.name, colors: s.colors, useExtra: true, logo: s.logo, display: s.display, body: s.body }) }));
  return [...own, ...starters];
}

/** A kit in the studio's form, as .lumeo files and saved designs carry it. */
export const storedFromKit = (kit: Kit, id?: string | null) => ({
  ...(id ? { id } : {}), name: kit.name, colors: [...kit.colors.map((c) => c.value), ...(kit.colors.length === 3 ? ["#7B3FE4"] : [])], useExtra: kit.colors.length === 4,
  logo: { ...kit.logo, name: "logo" }, display: kit.type.display, body: kit.type.text, ...(kit.rules.own ? { rules: kit.rules.own } : {}), ...(kit.scene ? { scene: kit.scene } : {}),
});

/** The kit a design belongs to: the library's own when it is still there, else the copy that came with the design. */
export function carriedKit(d: { kitId?: string | null; kit?: unknown }, choices: KitChoice[]): KitChoice | null {
  const k = cleanKit(d.kit, SAMPLE.logo), id = d.kitId ?? k?.id;
  const here = choices.find((c) => c.id === id);
  if (here || !k) return here ?? null;
  return { id: /^(file|hub|card)_/.test(id!) ? id! : `file_${id}`, name: k.name, kit: kitFromStored(k), own: false };
}

/** The studio's active kit id, so the editor opens on the kit the person last used. */
export function activeKitId(raw: string | null): string | null {
  try { return raw ? ((JSON.parse(raw) as { activeId?: string }).activeId ?? null) : null; } catch { return null; }
}
