import { STUDIO_STORE_KEY } from "@/lib/design/kits";
import { importIntoStore, libraryFile, parseKitImport, storedKits } from "@/lib/kit-library";
import { SAMPLE_KIT } from "@/lib/kit";
import { saveBlob } from "./export";

/** Kit files in and out of this browser's library, for the editor and the dashboard. */
const studioRaw = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };

/** Adds the kits of a file. `raw` is the library after it (null when nothing was added), `said` what to tell the person. */
export async function addKits(file: File): Promise<{ raw: string | null; added?: string; said: string }> {
  const incoming = file.size < 60_000_000 ? parseKitImport(await file.text(), { src: SAMPLE_KIT.logo.src, aspect: SAMPLE_KIT.logo.aspect, name: "lumeo-icon.svg" }) : null;
  if (!incoming?.length) return { raw: null, said: "That file has no Lumeo kit in it." };
  const { raw, merge } = importIntoStore(studioRaw(), incoming), full = merge.reason === "limit" ? "the library is full" : "storage is full";
  if (!merge.added.length) return { raw: null, said: merge.refused ? `No kits added: ${full}.` : "Those kits are already in the library." };
  try { localStorage.setItem(STUDIO_STORE_KEY, raw); } catch { return { raw: null, said: "This browser's storage is full: the kits could not be saved." }; }
  return { raw, added: merge.added[0].id, said: `Imported ${merge.added.length} kit${merge.added.length > 1 ? "s" : ""}${merge.duplicates ? `, ${merge.duplicates} already here` : ""}${merge.refused ? `, ${merge.refused} not added (${full})` : ""}.` };
}

export function downloadKits() {
  const kits = storedKits(studioRaw());
  saveBlob(new Blob([libraryFile(kits)], { type: "application/json" }), `lumeo-kit-library-${kits.length}.lumeo-kits.json`);
}
