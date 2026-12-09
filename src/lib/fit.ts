import { formatById, type FormatId } from "./formats.ts";
import type { Kit } from "./kit.ts";
import { planLayouts } from "./layout.ts";
import { parseAnnouncement } from "./parse.ts";

/** The formats a post is tried in, most useful first. */
export const POST_FORMATS: FormatId[] = ["post-16x9", "square", "x-banner"];

/** The first format where the words pass all six checks in the kit (with a proof line and QR when given), or null. */
export function fittingFormat(kit: Kit, text: string, proof: { line: string; qr: string } | null, formats: FormatId[] = POST_FORMATS): FormatId | null {
  let p: ReturnType<typeof parseAnnouncement>;
  try { p = parseAnnouncement(text); } catch { return null; } // over the 160 characters any layout takes
  for (const id of formats) {
    const f = formatById(id)!;
    try {
      if (planLayouts(kit, f, p, 1, proof ? { proof: proof.line, qr: proof.qr } : {}).some((l) => l.pass)) return id;
    } catch { /* next format */ }
  }
  return null;
}
